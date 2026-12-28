import { test, expect } from '@playwright/test';
import { attachErrorMonitors, dateOffset } from './helpers';

test.describe('Tasks, Technical Inventory, and Notes', () => {
  test('tasks CRUD, priorities, complete/reopen, and Today/Upcoming/Overdue/Completed views', async ({ page }) => {
    const errors = attachErrorMonitors(page);

    // Seed one website first
    await page.goto('/websites/');
    await page.click('#ws-add-btn');
    await page.fill('#wf-name', 'Site One');
    await page.click('#wm-website-submit-btn');
    await expect(page.locator('#ws-grid')).toContainText('Site One');

    await page.goto('/tasks/');

    // Overdue task (linked to Site One)
    await page.click('#tk-add-btn');
    await page.fill('#tf-title', 'Overdue SEO Fix');
    await page.selectOption('#tf-website', { label: 'Site One' });
    await page.selectOption('#tf-priority', 'urgent');
    await page.fill('#tf-due', dateOffset(-3));
    await page.click('#wm-task-form button[type="submit"]');

    // Today task (general)
    await page.click('#tk-add-btn');
    await page.fill('#tf-title', 'Today General Check');
    await page.selectOption('#tf-priority', 'high');
    await page.fill('#tf-due', dateOffset(0));
    await page.click('#wm-task-form button[type="submit"]');

    // Upcoming task
    await page.click('#tk-add-btn');
    await page.fill('#tf-title', 'Upcoming Domain Review');
    await page.fill('#tf-due', dateOffset(5));
    await page.click('#wm-task-form button[type="submit"]');

    // Verify counts & view tabs
    await page.click('[data-tk-view="overdue"]');
    await expect(page.locator('#tk-list')).toContainText('Overdue SEO Fix');
    await expect(page.locator('#tk-list')).not.toContainText('Today General Check');

    await page.click('[data-tk-view="today"]');
    await expect(page.locator('#tk-list')).toContainText('Today General Check');

    await page.click('[data-tk-view="upcoming"]');
    await expect(page.locator('#tk-list')).toContainText('Upcoming Domain Review');

    // Complete Today task
    await page.click('[data-tk-view="all"]');
    const todayCard = page.locator('#tk-list article', { hasText: 'Today General Check' });
    await todayCard.locator('[data-tk-toggle]').click();

    await page.click('[data-tk-view="completed"]');
    await expect(page.locator('#tk-list')).toContainText('Today General Check');

    // Reopen it
    await page.locator('#tk-list article', { hasText: 'Today General Check' }).locator('[data-tk-toggle]').click();
    await expect(page.locator('#tk-empty')).toBeVisible();

    // Persistence after reload
    await page.reload();
    await expect(page.locator('#tk-cnt-all')).toHaveText('(3)');

    errors.assertClean();
  });

  test('technical inventory CRUD for domains, hosting, repositories, and stack sync', async ({ page }) => {
    const errors = attachErrorMonitors(page);

    await page.goto('/websites/');
    await page.click('#ws-add-btn');
    await page.fill('#wf-name', 'Infra Site');
    await page.locator('details[data-wm-section="technology"] > summary').click();
    await page.fill('#wf-framework', 'Astro 7');
    await page.fill('#wf-language', 'TypeScript');
    await page.click('#wm-website-submit-btn');
    await expect(page.locator('#ws-grid')).toContainText('Infra Site');

    await page.goto('/inventory/');

    // Domain
    await page.click('#inv-add-btn');
    await page.fill('#df-name', 'infra.example');
    await page.selectOption('#df-site', { label: 'Infra Site' });
    await page.fill('#df-reg', 'Cloudflare');
    await page.click('#wm-domain-form button[type="submit"]');
    await expect(page.locator('#inv-panel')).toContainText('infra.example');
    await expect(page.locator('#inv-panel')).toContainText('Infra Site');

    // Hosting / Deployment
    await page.click('[data-inv-tab="infrastructure"]');
    await page.click('#inv-add-btn');
    await page.fill('#if-name', 'Prod Static Worker');
    await page.selectOption('#if-site', { label: 'Infra Site' });
    await page.fill('#if-host', 'Cloudflare');
    await page.fill('#if-plat', 'Workers Static Assets');
    await page.fill('#if-prod', 'https://infra.example');
    await page.click('#wm-infra-form button[type="submit"]');
    await expect(page.locator('#inv-panel')).toContainText('Prod Static Worker');

    // Repository
    await page.click('[data-inv-tab="repositories"]');
    await page.click('#inv-add-btn');
    await page.fill('#rf-name', 'owner/infra-site');
    await page.fill('#rf-url', 'https://github.com/owner/infra-site');
    await page.selectOption('#rf-site', { label: 'Infra Site' });
    await page.click('#wm-repo-form button[type="submit"]');
    await expect(page.locator('#inv-panel')).toContainText('owner/infra-site');

    // Technology Stack synced from website
    await page.click('[data-inv-tab="stack"]');
    await expect(page.locator('#inv-panel')).toContainText('Astro 7');
    await expect(page.locator('#inv-panel')).toContainText('TypeScript');

    // Reload persistence
    await page.reload();
    await expect(page.locator('#inv-panel')).toContainText('infra.example');

    errors.assertClean();
  });

  test('notes CRUD, search, and XSS prevention', async ({ page }) => {
    const errors = attachErrorMonitors(page);
    let xssTriggered = false;
    await page.exposeFunction('__markXss', () => {
      xssTriggered = true;
    });

    await page.goto('/notes/');
    await page.click('#nt-add-btn');
    await page.fill('#nf-title', 'Security Note');
    await page.fill('#nf-tags', 'security, test');
    await page.fill(
      '#nf-content',
      '## Safe Check\n<img src=x onerror="window.__markXss()">\n[Bad Link](javascript:window.__markXss())\n[Good Link](https://example.com)'
    );
    await page.click('#wm-note-form button[type="submit"]');

    await expect(page.locator('#nt-grid')).toContainText('Security Note');
    await expect(page.locator('#nt-grid')).toContainText('#security');
    await expect(page.locator('#nt-grid a[href="https://example.com/"]')).toBeVisible();
    expect(xssTriggered).toBe(false);
    expect(await page.locator('#nt-grid img').count()).toBe(0);

    // Search filter
    await page.fill('#nt-search', 'nonexistent-query');
    await expect(page.locator('#nt-empty')).toBeVisible();
    await page.fill('#nt-search', 'security');
    await expect(page.locator('#nt-grid')).toContainText('Security Note');

    // Delete with confirmation
    await page.locator('[data-nt-del]').click();
    await page.locator('#wm-confirm-dialog [data-confirm-ok]').click();
    await expect(page.locator('#nt-empty')).toBeVisible();

    errors.assertClean();
  });
});
