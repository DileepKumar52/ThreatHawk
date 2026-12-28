import { test, expect } from '@playwright/test';
import { attachErrorMonitors } from './helpers';

test.describe('Phase 2 UX refinements', () => {
  test('collapsible WebsiteModal sections work and preserve values on edit', async ({ page }) => {
    const errors = attachErrorMonitors(page);
    await page.goto('/websites/');

    await page.click('#ws-add-btn');
    await expect(page.locator('#wf-name')).toBeVisible();
    await expect(page.locator('details[data-wm-section="project"]')).not.toHaveAttribute('open', '');
    await expect(page.locator('details[data-wm-section="technology"]')).not.toHaveAttribute('open', '');
    await expect(page.locator('details[data-wm-section="infrastructure"]')).not.toHaveAttribute('open', '');
    await expect(page.locator('details[data-wm-section="links"]')).not.toHaveAttribute('open', '');

    // Fill basic + expand optional sections
    await page.fill('#wf-name', 'Phase2 Site');
    await page.fill('#wf-domain', 'phase2.example');
    await page.locator('details[data-wm-section="technology"] > summary').click();
    await page.fill('#wf-framework', 'Astro 7');
    await page.locator('details[data-wm-section="infrastructure"] > summary').click();
    await page.fill('#wf-host', 'Cloudflare');
    await page.locator('details[data-wm-section="links"] > summary').click();
    await page.fill('#wf-prod-url', 'https://phase2.example');
    await page.click('#wm-website-submit-btn');

    await expect(page.locator('#ws-grid')).toContainText('Phase2 Site');
    await expect(page.locator('#ws-grid')).toContainText('Astro 7');

    // Toggle List / Grid view
    await page.click('#ws-view-list');
    await expect(page.locator('#ws-grid table')).toBeVisible();
    await expect(page.locator('#ws-grid table')).toContainText('Phase2 Site');
    await page.click('#ws-view-grid');
    await expect(page.locator('#ws-grid article')).toHaveCount(1);

    // Edit and verify optional values persisted
    await page.locator('[data-ws-edit]').click();
    await page.locator('details[data-wm-section="technology"] > summary').click();
    await expect(page.locator('#wf-framework')).toHaveValue('Astro 7');
    await page.locator('details[data-wm-section="links"] > summary').click();
    await expect(page.locator('#wf-prod-url')).toHaveValue('https://phase2.example');

    errors.assertClean();
  });

  test('primary domain auto-syncs without overwriting additional domains', async ({ page }) => {
    const errors = attachErrorMonitors(page);

    // Create website with primary domain
    await page.goto('/websites/');
    await page.click('#ws-add-btn');
    await page.fill('#wf-name', 'Domain Sync App');
    await page.fill('#wf-domain', 'primary-one.example');
    await page.locator('details[data-wm-section="infrastructure"] > summary').click();
    await page.fill('#wf-registrar', 'Porkbun');
    await page.click('#wm-website-submit-btn');
    await expect(page.locator('#ws-grid')).toContainText('Domain Sync App');

    // Check Inventory -> Domains auto-populated with Primary badge
    await page.goto('/inventory/');
    await expect(page.locator('#inv-panel')).toContainText('primary-one.example');
    await expect(page.locator('#inv-panel')).toContainText('Primary');
    await expect(page.locator('#inv-panel')).toContainText('Porkbun');

    // Add an additional non-primary domain for the same website
    await page.click('#inv-add-btn');
    await page.fill('#df-name', 'extra-alias.example');
    await page.selectOption('#df-site', { label: 'Domain Sync App' });
    await page.fill('#df-reg', 'Namecheap');
    await page.click('#wm-domain-form button[type="submit"]');
    await expect(page.locator('#inv-panel')).toContainText('extra-alias.example');

    // Edit website's primary domain -> primary updates, extra-alias remains untouched!
    await page.goto('/websites/');
    await page.locator('[data-ws-edit]').click();
    await page.fill('#wf-domain', 'primary-two.example');
    await page.click('#wm-website-submit-btn');
    await expect(page.locator('#ws-grid')).toContainText('primary-two.example');

    await page.goto('/inventory/');
    await expect(page.locator('#inv-panel')).toContainText('primary-two.example');
    await expect(page.locator('#inv-panel')).not.toContainText('primary-one.example');
    await expect(page.locator('#inv-panel')).toContainText('extra-alias.example');

    // Reject duplicate conflicting domain
    await page.click('#inv-add-btn');
    await page.fill('#df-name', 'extra-alias.example');
    await page.click('#wm-domain-form button[type="submit"]');
    await expect(page.locator('#wm-domain-err')).toBeVisible();

    errors.assertClean();
  });

  test('global activity history shows field diffs and supports website & date filters', async ({ page }) => {
    const errors = attachErrorMonitors(page);

    await page.goto('/');
    await page.click('#ov-add-website-btn');
    await page.fill('#wf-name', 'Tracked Site');
    await page.selectOption('#wf-status', 'planning');
    await page.click('#wm-website-submit-btn');
    await expect(page.locator('#ov-websites-grid')).toContainText('Tracked Site');

    // Update status on detail page so a status diff is logged
    await page.locator('#ov-websites-grid a', { hasText: 'Tracked Site' }).first().click();
    await page.selectOption('#wd-quick-status', 'live');
    await expect(page.locator('#wd-status-badge')).toContainText('Live');

    // Navigate via Overview -> View all -> /activity/
    await page.goto('/');
    await page.click('a[href="/activity/"]');
    await expect(page).toHaveURL(/\/activity\/$/);
    await expect(page.locator('#act-list')).toContainText('Tracked Site');
    await expect(page.locator('#act-list')).toContainText('Planning');
    await expect(page.locator('#act-list')).toContainText('Live');

    // Filter by website & date
    await page.selectOption('#act-filter-website', { label: 'Tracked Site' });
    await page.selectOption('#act-filter-date', 'today');
    await expect(page.locator('#act-list')).toContainText('Tracked Site');

    // Responsive check on /activity/ at 320px
    await page.setViewportSize({ width: 320, height: 640 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
    );
    expect(overflow).toBe(false);

    errors.assertClean();
  });
});
