import { test, expect } from '@playwright/test';
import { attachErrorMonitors } from './helpers';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test.describe('Backup, Theme, Navigation & Responsive QA', () => {
  test('export JSON backup, reject invalid file, and restore into clean database', async ({ browser }) => {
    const context1 = await browser.newContext({ acceptDownloads: true });
    const page1 = await context1.newPage();
    const err1 = attachErrorMonitors(page1);

    // Create sample website + task
    await page1.goto('/websites/');
    await page1.click('#ws-add-btn');
    await page1.fill('#wf-name', 'Backup Site');
    await page1.fill('#wf-domain', 'backup.example');
    await page1.click('#wm-website-submit-btn');

    await page1.goto('/tasks/');
    await page1.click('#tk-add-btn');
    await page1.fill('#tf-title', 'Backup Task');
    await page1.selectOption('#tf-website', { label: 'Backup Site' });
    await page1.click('#wm-task-form button[type="submit"]');

    // Export backup
    await page1.goto('/settings/');
    const [download] = await Promise.all([
      page1.waitForEvent('download'),
      page1.click('#set-export-btn'),
    ]);
    const tmpPath = path.join(os.tmpdir(), download.suggestedFilename());
    await download.saveAs(tmpPath);

    const rawJson = await fs.readFile(tmpPath, 'utf8');
    const parsed = JSON.parse(rawJson);
    expect(parsed.app).toBe('website-manager');
    expect(parsed.data.websites).toHaveLength(1);
    expect(parsed.data.tasks).toHaveLength(1);
    err1.assertClean();
    await context1.close();

    // Import into a brand-new isolated context
    const context2 = await browser.newContext();
    const page2 = await context2.newPage();
    const err2 = attachErrorMonitors(page2);
    await page2.goto('/settings/');

    // Reject invalid file first
    const invalidPath = path.join(os.tmpdir(), 'invalid-wm-backup.json');
    await fs.writeFile(invalidPath, '{"app":"wrong-app"}', 'utf8');
    await page2.setInputFiles('#set-import-file', invalidPath);
    await expect(page2.locator('#set-import-error')).toBeVisible();

    // Import valid backup
    await page2.setInputFiles('#set-import-file', tmpPath);
    await expect(page2.locator('#set-import-preview')).toBeVisible();
    await expect(page2.locator('#set-import-summary')).toContainText('1');
    await page2.click('#set-import-confirm-btn');
    await expect(page2.locator('#set-import-preview')).toBeHidden();

    // Confirm restored records on Overview
    await page2.goto('/');
    await expect(page2.locator('#stat-total')).toHaveText('1');
    await expect(page2.locator('#stat-open-tasks')).toHaveText('1');
    await expect(page2.locator('#ov-websites-grid')).toContainText('Backup Site');

    err2.assertClean();
    await context2.close();
    await fs.unlink(tmpPath).catch(() => {});
    await fs.unlink(invalidPath).catch(() => {});
  });

  test('theme switching persists across reload and all primary nav links work', async ({ page }) => {
    const errors = attachErrorMonitors(page);
    await page.goto('/');

    // Wait until IndexedDB settings sync completes before toggling
    await expect(page.locator('#wm-theme-label')).toHaveText(/Light|Dark/);
    const initial = await page.locator('html').getAttribute('data-theme');
    const expectedNext = initial === 'dark' ? 'light' : 'dark';
    await page.click('#wm-theme-toggle');
    await expect(page.locator('html')).toHaveAttribute('data-theme', expectedNext);

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', expectedNext);

    // Walk every navigation link
    for (const href of ['/websites/', '/tasks/', '/inventory/', '/notes/', '/settings/', '/']) {
      await page.goto(href);
      await expect(page.locator('main#wm-main')).toBeVisible();
    }

    errors.assertClean();
  });

  const viewports = [
    { width: 320, height: 640 },
    { width: 375, height: 812 },
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 1024, height: 768 },
    { width: 1440, height: 900 },
  ];

  for (const vp of viewports) {
    test(`responsive check at ${vp.width}x${vp.height} has zero horizontal overflow`, async ({ page }) => {
      const errors = attachErrorMonitors(page);
      await page.setViewportSize(vp);

      for (const route of ['/', '/activity/', '/websites/', '/tasks/', '/inventory/', '/notes/', '/settings/']) {
        await page.goto(route, { waitUntil: 'networkidle' });
        await expect(page.locator('main#wm-main')).toBeVisible();
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
        );
        expect(overflow, `Horizontal overflow detected at ${vp.width}x${vp.height} on ${route}`).toBe(false);
      }

      // On mobile widths, verify drawer opens and closes via Escape
      if (vp.width < 1024) {
        await page.goto('/');
        await page.click('#wm-mobile-menu-btn');
        await expect(page.locator('#wm-sidebar')).toHaveClass(/is-open/);
        await page.keyboard.press('Escape');
        await expect(page.locator('#wm-sidebar')).not.toHaveClass(/is-open/);
      }

      errors.assertClean();
    });
  }
});
