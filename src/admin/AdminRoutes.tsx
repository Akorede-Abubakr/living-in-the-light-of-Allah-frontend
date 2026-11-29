import React from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AdminLayout } from './components/layout/AdminLayout';
import { DashboardOverviewPage } from './pages/DashboardOverviewPage';
import { BooksManagementPage } from './pages/BooksManagementPage';
import { ContentEditorPage } from './pages/ContentEditorPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { OrdersManagementPage } from './pages/OrdersManagementPage';
import { UsersManagementPage } from './pages/UsersManagementPage';
import { ReviewsManagementPage } from './pages/ReviewsManagementPage';
import { BlogsManagementPage } from './pages/BlogsManagementPage';
import './admin.css';

export const AdminRoutes: React.FC = () => {
  const { isAuthenticated, isAdmin, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <div role="status" className="min-h-screen flex items-center justify-center">Loading workspace…</div>;
  if (!isAuthenticated) {
    return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  }
  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  return (
    <Routes>
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<DashboardOverviewPage />} />
        <Route path="books" element={<BooksManagementPage />} />
        <Route path="blogs" element={<BlogsManagementPage />} />
        <Route path="content-editor" element={<ContentEditorPage />} />
        <Route path="categories" element={<CategoriesPage />} />
        <Route path="orders" element={<OrdersManagementPage />} />
        <Route path="users" element={<UsersManagementPage />} />
        <Route path="reviews" element={<ReviewsManagementPage />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Route>
    </Routes>
  );
};
