import { test, expect } from '@playwright/test';

test('anonymous visitors sign in and readers cannot open the publisher workspace', async ({ page }) => {
  await page.goto('/admin/books');
  await expect(page).toHaveURL(/\/login\?redirect=%2Fadmin%2Fbooks/);

  await page.addInitScript(() => localStorage.setItem('brightmind_token', 'reader-token'));
  await page.route('**/api/auth/me', route => route.fulfill({
    json: { success: true, user: { id: 'reader', name: 'Reader', email: 'reader@example.com', role: 'user' } },
  }));
  await page.goto('/admin/books');
  await expect(page).toHaveURL(/\/dashboard$/);
});

test('admin uses the shared session and reaches management pages on the same origin', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('brightmind_token', 'admin-token'));
  await page.route('**/api/auth/me', route => route.fulfill({
    json: { success: true, user: { id: 'admin', name: 'Publisher', email: 'publisher@example.com', role: 'admin' } },
  }));
  await page.route('**/api/admin/overview', route => {
    expect(route.request().headers().authorization).toBe('Bearer admin-token');
    return route.fulfill({ json: { success: true, data: { stats: {}, salesChart: [], topBooks: [], recentOrders: [], recentUsers: [] } } });
  });
  await page.route('**/api/books**', route => route.fulfill({ json: { success: true, data: [], pagination: { page: 1, limit: 15, total: 0, totalPages: 0 } } }));
  await page.route('**/api/categories**', route => route.fulfill({ json: { success: true, data: [] } }));
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Your publishing overview' })).toBeVisible();
  await page.getByRole('link', { name: 'Books Catalog', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/books$/);
  await expect(page.getByRole('heading', { name: 'Books Catalog', exact: true })).toBeVisible();
});

test('the normal sign-in sends an administrator to the workspace', async ({ page }) => {
  await page.route('**/api/auth/login', route => route.fulfill({ json: {
    success: true,
    token: 'signed-in-admin-token',
    user: { id: 'admin', name: 'Publisher', email: 'publisher@example.com', role: 'admin' },
  } }));
  await page.route('**/api/auth/me', route => route.fulfill({ json: {
    success: true,
    user: { id: 'admin', name: 'Publisher', email: 'publisher@example.com', role: 'admin' },
  } }));
  await page.route('**/api/admin/overview', route => route.fulfill({ json: {
    success: true, data: { stats: {}, salesChart: [], topBooks: [], recentOrders: [], recentUsers: [] },
  } }));
  await page.goto('/login');
  await page.getByPlaceholder('you@example.com').fill('publisher@example.com');
  await page.locator('input[type="password"]').fill('password');
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole('heading', { name: 'Your publishing overview' })).toBeVisible();
});
