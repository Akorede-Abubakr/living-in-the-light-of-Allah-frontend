import React, { useEffect, useRef, useState } from 'react';
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy, type RenderTask } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { apiBaseUrl } from '../../api/config';

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface OriginalDocumentPageProps {
  bookId: string;
  pageNumber: number;
  documentVersion?: string;
  accessibleText?: string;
  prefetchNext?: boolean;
  onPageChange?: (pageNumber: number) => void;
}

interface PdfPageCanvasProps {
  document: PDFDocumentProxy;
  pageNumber: number;
  width: number;
  onVisible?: (pageNumber: number) => void;
}

const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({ document, pageNumber, width, onVisible }) => {
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const onVisibleRef = useRef(onVisible);
  const [nearViewport, setNearViewport] = useState(false);
  const [aspectRatio, setAspectRatio] = useState(3 / 4);
  const [renderError, setRenderError] = useState(false);

  useEffect(() => { onVisibleRef.current = onVisible; }, [onVisible]);

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const renderObserver = new IntersectionObserver(([entry]) => setNearViewport(entry.isIntersecting), { rootMargin: '100% 0px' });
    renderObserver.observe(element);
    const activeObserver = onVisible
      ? new IntersectionObserver(([entry]) => { if (entry.isIntersecting) onVisibleRef.current?.(pageNumber); }, { rootMargin: '-42% 0px -42% 0px' })
      : null;
    activeObserver?.observe(element);
    return () => { renderObserver.disconnect(); activeObserver?.disconnect(); };
  }, [pageNumber]);

  useEffect(() => {
    const target = canvas.current;
    if (!nearViewport || !target || width < 1) {
      if (target) { target.width = 0; target.height = 0; }
      return;
    }
    let cancelled = false;
    let task: RenderTask | undefined;
    setRenderError(false);
    document.getPage(pageNumber).then(page => {
      if (cancelled || !canvas.current) return;
      const base = page.getViewport({ scale: 1 });
      setAspectRatio(base.width / base.height);
      const viewport = page.getViewport({ scale: Math.min(width / base.width, 2) });
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      const canvasElement = canvas.current;
      canvasElement.width = Math.ceil(viewport.width * pixelRatio);
      canvasElement.height = Math.ceil(viewport.height * pixelRatio);
      canvasElement.style.width = `${Math.ceil(viewport.width)}px`;
      canvasElement.style.height = `${Math.ceil(viewport.height)}px`;
      const context = canvasElement.getContext('2d', { alpha: false });
      if (!context) throw new Error('Canvas is unavailable');
      task = page.render({ canvas: canvasElement, canvasContext: context, viewport, transform: [pixelRatio, 0, 0, pixelRatio, 0, 0], background: '#ffffff' });
      return task.promise;
    }).catch(() => { if (!cancelled) setRenderError(true); });
    return () => { cancelled = true; task?.cancel(); };
  }, [document, pageNumber, width, nearViewport]);

  return (
    <div
      ref={frame}
      id={`reader-pdf-page-${pageNumber}`}
      data-reader-page={pageNumber}
      className="relative mx-auto w-full overflow-hidden border border-stone-200 bg-white shadow-lg"
      style={{ aspectRatio }}
      aria-label={`Book page ${pageNumber}`}
    >
      <canvas ref={canvas} aria-label={`Original document, page ${pageNumber}`} className="absolute inset-0 block h-full w-full" />
      {renderError && <div role="alert" className="absolute inset-0 grid place-items-center bg-white/90 p-5 text-center text-sm text-rose-800">Could not display page {pageNumber}. Scroll away and back to retry.</div>}
    </div>
  );
};

export const OriginalDocumentPage: React.FC<OriginalDocumentPageProps> = ({
  bookId,
  pageNumber,
  documentVersion = '',
  accessibleText,
  prefetchNext = false,
  onPageChange,
}) => {
  const [document, setDocument] = useState<PDFDocumentProxy | null>(null);
  const [width, setWidth] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const frame = useRef<HTMLDivElement>(null);
  const onPageChangeRef = useRef(onPageChange);
  const initialPage = useRef(pageNumber);

  useEffect(() => { onPageChangeRef.current = onPageChange; }, [onPageChange]);

  useEffect(() => {
    const container = frame.current;
    if (!container) return;
    const observer = new ResizeObserver(entries => setWidth(entries[0]?.contentRect.width || container.clientWidth));
    observer.observe(container);
    setWidth(container.clientWidth);
    return () => observer.disconnect();
  }, [document]);

  useEffect(() => {
    let cancelled = false;
    setDocument(null);
    setLoading(true);
    setError('');
    const token = localStorage.getItem('brightmind_token');
    const loadingTask = getDocument({
      url: `${apiBaseUrl}/reader/${bookId}/document`,
      httpHeaders: token ? { Authorization: `Bearer ${token}` } : {},
      withCredentials: true,
      rangeChunkSize: 128 * 1024,
      disableStream: true,
      disableAutoFetch: true,
      isEvalSupported: false,
    });
    loadingTask.promise.then(pdf => {
      if (cancelled) { void pdf.destroy(); return; }
      setDocument(pdf);
      setLoading(false);
    }).catch(() => {
      if (!cancelled) {
        setError('Could not load the original book file. Check your access and retry.');
        setLoading(false);
      }
    });
    return () => { cancelled = true; void loadingTask.destroy(); };
  }, [bookId, documentVersion, attempt]);

  useEffect(() => {
    if (!document || !prefetchNext || pageNumber >= document.numPages) return;
    let cancelled = false;
    void document.getPage(pageNumber + 1).then(page => cancelled ? undefined : page.getOperatorList()).catch(() => {});
    return () => { cancelled = true; };
  }, [document, pageNumber, prefetchNext]);

  useEffect(() => {
    if (!document || window.innerWidth >= 768) return;
    requestAnimationFrame(() => window.document.getElementById(`reader-pdf-page-${initialPage.current}`)?.scrollIntoView({ block: 'start' }));
  }, [document]);

  if (error) return <div role="alert" className="p-8 text-center space-y-3"><p>{error}</p><button className="underline" onClick={() => setAttempt(value => value + 1)}>Retry book file</button></div>;
  if (loading || !document) return <div role="status" className="min-h-[60vh] grid place-items-center bg-white text-stone-600">Loading book file…</div>;

  return <div ref={frame}>
    <div className="relative md:hidden space-y-4" aria-label="Scrollable book pages">
      {Array.from({ length: document.numPages }, (_, index) => (
        <PdfPageCanvas
          key={index + 1}
          document={document}
          pageNumber={index + 1}
          width={width}
          onVisible={page => onPageChangeRef.current?.(page)}
        />
      ))}
    </div>
    <div className="hidden md:block">
      <PdfPageCanvas document={document} pageNumber={pageNumber} width={width} />
    </div>
    {accessibleText && <p className="sr-only">{accessibleText}</p>}
  </div>;
};
