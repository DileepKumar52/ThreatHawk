import { test, expect } from '@playwright/test';
import { attachErrorMonitors } from './helpers';

test.describe('Phase 4: Informational pages, footer links & error states', () => {
  test('all footer links navigate to valid informational pages', async ({ page }) => {
    const errors = attachErrorMonitors(page);
    await page.goto('/');

    const links = [
      { name: 'About', url: /\/about\/$/, heading: 'About Website Manager' },
      { name: 'Contact', url: /\/contact\/$/, heading: 'Contact & Feedback' },
      { name: 'Privacy Policy', url: /\/privacy-policy\/$/, heading: 'Privacy Policy' },
      { name: 'Terms', url: /\/terms\/$/, heading: 'Terms of Use' },
    ];

    for (const item of links) {
      await page.locator('footer nav a', { hasText: item.name }).click();
      await expect(page).toHaveURL(item.url);
      await expect(page.getByRole('heading', { level: 1, name: item.heading })).toBeVisible();
    }

    errors.assertClean();
  });

  test('missing or invalid website detail ID shows recovery state', async ({ page }) => {
    const errors = attachErrorMonitors(page);

    await page.goto('/websites/detail/');
    await expect(page.locator('#wd-not-found')).toBeVisible();
    await expect(page.locator('#wd-not-found')).toContainText('Website not found');

    await page.goto('/websites/detail/?id=nonexistent-id-12345');
    await expect(page.locator('#wd-not-found')).toBeVisible();
    await expect(page.locator('#wd-not-found a[href="/websites/"]')).toBeVisible();

    errors.assertClean();
  });

  test('404 page renders clearly with link back to Overview', async ({ page }) => {
    await page.goto('/404');
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    await expect(page.locator('a[href="/"]', { hasText: 'Go to Overview' })).toBeVisible();
  });
});
