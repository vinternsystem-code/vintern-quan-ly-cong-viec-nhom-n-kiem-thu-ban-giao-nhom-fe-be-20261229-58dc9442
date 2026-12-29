import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

test('creates, edits and reloads a task on desktop and at 375 pixels', async () => {
  const browser = await chromium.launch({ executablePath: process.env.TEAM_CHROME_PATH || undefined });
  try {
    const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
    await page.goto('http://localhost:5173/tasks');
    await page.getByTestId('task-save').press('Enter');
    await page.getByTestId('task-error').getByText(/Nhập tiêu đề/).waitFor();
    assert.equal(await page.getByLabel('Tiêu đề').getAttribute('aria-invalid'), 'true');
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('name')), 'title');
    const title = `Công việc giao diện ${Date.now()}`;
    await page.getByTestId('task-title').fill(title);
    await page.getByTestId('task-save').press('Enter');
    const card = page.getByTestId('task-card').filter({ hasText: title });
    await card.waitFor();
    await card.getByRole('link', { name: 'Sửa' }).click();
    await page.getByRole('button', { name: 'Lưu thay đổi' }).waitFor();
    await page.getByLabel('Mô tả').fill('Giữ nội dung nhập khi sửa');
    await page.getByRole('button', { name: 'Lưu thay đổi' }).press('Enter');
    await card.getByText('Giữ nội dung nhập khi sửa').waitFor();
    await page.reload();
    await card.waitFor();

    const route = '**/api/tasks?*';
    await page.route(route, request => request.abort());
    await page.reload();
    await page.getByText('Không tải được công việc.').waitFor();
    await page.unroute(route);
    await page.getByRole('button', { name: 'Thử lại' }).press('Enter');
    await card.waitFor();
    await page.setViewportSize({ width: 375, height: 812 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  } finally { await browser.close(); }
});
