import { test, expect } from '@playwright/test';
import { attachErrorMonitors } from './helpers';

test.describe('Website management & Overview lifecycle', () => {
  test('shows real zero empty state on first visit', async ({ page }) => {
    const errors = attachErrorMonitors(page);
    await page.goto('/');

    await expect(page.locator('#stat-total')).toHaveText('0');
    await expect(page.locator('#stat-live')).toHaveText('0');
    await expect(page.locator('#stat-open-tasks')).toHaveText('0');
    await expect(page.locator('#ov-empty')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Add your first website' })).toBeVisible();

    errors.assertClean();
  });

  test('full website CRUD, inline next action, search/filter, archive/restore, and safe delete', async ({ page }) => {
    const errors = attachErrorMonitors(page);
    await page.goto('/');

    // Create website from Overview
    await page.locator('#ov-add-website-btn').click();
    await page.fill('#wf-name', 'Alpha Tool');
    await page.fill('#wf-domain', 'https://alpha-tool.example');
    await page.fill('#wf-next-action', 'Publish landing page');
    await page.selectOption('#wf-status', 'development');
    await page.locator('details[data-wm-section="project"] > summary').click();
    await page.fill('#wf-progress', '45');
    await page.locator('details[data-wm-section="technology"] > summary').click();
    await page.fill('#wf-framework', 'Astro');
    await page.locator('details[data-wm-section="infrastructure"] > summary').click();
    await page.fill('#wf-host', 'Cloudflare');
    await page.click('#wm-website-submit-btn');

    // Verify stats and domain normalization
    await expect(page.locator('#stat-total')).toHaveText('1');
    await expect(page.locator('#stat-dev')).toHaveText('1');
    await expect(page.locator('#ov-websites-grid')).toContainText('Alpha Tool');
    await expect(page.locator('#ov-websites-grid')).toContainText('alpha-tool.example');
    await expect(page.locator('#ov-websites-grid')).toContainText('Publish landing page');

    // Inline Next Action edit on Overview card
    await page.locator('[data-edit-next-action]').first().click();
    const inlineInput = page.locator('[data-next-action-form] input').first();
    await inlineInput.fill('Verify sitemap indexing');
    await page.locator('[data-next-action-form] button[type="submit"]').first().click();
    await expect(page.locator('#ov-websites-grid')).toContainText('Verify sitemap indexing');

    // Persistence after reload
    await page.reload();
    await expect(page.locator('#stat-total')).toHaveText('1');
    await expect(page.locator('#ov-websites-grid')).toContainText('Verify sitemap indexing');

    // Open dedicated Website Detail page
    await page.locator('#ov-websites-grid a', { hasText: 'Alpha Tool' }).first().click();
    await expect(page).toHaveURL(/\/websites\/detail\/\?id=/);
    await expect(page.locator('#wd-name')).toHaveText('Alpha Tool');

    // Quick status change to Live
    await page.selectOption('#wd-quick-status', 'live');
    await expect(page.locator('#wd-status-badge')).toContainText('Live');

    // Add a task and note from detail tabs
    await page.locator('[data-tab-btn="tasks"]').click();
    await page.fill('#wd-task-title', 'Run accessibility check');
    await page.click('#wd-quick-task-form button[type="submit"]');
    await expect(page.locator('#wd-tasks-list')).toContainText('Run accessibility check');

    await page.locator('[data-tab-btn="notes"]').click();
    await page.fill('#wd-note-title', 'Launch Checklist');
    await page.fill('#wd-note-content', '- Verify DNS\n- Check **robots.txt**');
    await page.click('#wd-quick-note-form button[type="submit"]');
    await expect(page.locator('#wd-notes-list')).toContainText('Launch Checklist');
    await expect(page.locator('#wd-notes-list strong')).toHaveText('robots.txt');

    // Check Technical Details & Activity tabs
    await page.locator('[data-tab-btn="technical"]').click();
    await expect(page.locator('#wd-tech-grid')).toContainText('Astro');
    await expect(page.locator('#wd-tech-grid')).toContainText('Cloudflare');
    await page.locator('[data-tab-btn="activity"]').click();
    await expect(page.locator('#wd-activity-list')).toContainText('Alpha Tool');

    // Edit website details from /websites/
    await page.goto('/websites/');
    await page.locator('#ws-add-btn').click();
    await page.fill('#wf-name', 'Beta Docs');
    await page.fill('#wf-domain', 'beta.example');
    await page.selectOption('#wf-status', 'paused');
    await page.click('#wm-website-submit-btn');

    await expect(page.locator('#ws-grid')).toContainText('Alpha Tool');
    await expect(page.locator('#ws-grid')).toContainText('Beta Docs');

    // Search & filter
    await page.fill('#ws-search', 'Beta');
    await expect(page.locator('#ws-grid')).toContainText('Beta Docs');
    await expect(page.locator('#ws-grid')).not.toContainText('Alpha Tool');
    await page.fill('#ws-search', '');

    await page.selectOption('#ws-filter-status', 'live');
    await expect(page.locator('#ws-grid')).toContainText('Alpha Tool');
    await expect(page.locator('#ws-grid')).not.toContainText('Beta Docs');
    await page.selectOption('#ws-filter-status', 'active');

    // Archive & restore Beta Docs
    const betaCard = page.locator('#ws-grid article', { hasText: 'Beta Docs' });
    await betaCard.locator('[data-ws-archive]').click();
    await page.locator('#wm-confirm-dialog [data-confirm-ok]').click();
    await expect(page.locator('#ws-grid')).not.toContainText('Beta Docs');

    await page.selectOption('#ws-filter-status', 'archived');
    await expect(page.locator('#ws-grid')).toContainText('Beta Docs');
    await page.locator('[data-ws-restore]').click();
    await page.selectOption('#ws-filter-status', 'active');
    await expect(page.locator('#ws-grid')).toContainText('Beta Docs');

    // Delete Alpha Tool with default unlink policy — associated task & note must survive!
    const alphaCard = page.locator('#ws-grid article', { hasText: 'Alpha Tool' });
    await alphaCard.locator('[data-ws-delete]').click();
    await expect(page.locator('#wm-confirm-dialog')).toContainText('1 task(s), 1 note(s), 1 domain(s)');
    await page.locator('#wm-confirm-dialog [data-confirm-ok]').click();
    await expect(page.locator('#ws-grid')).not.toContainText('Alpha Tool');

    await page.goto('/tasks/');
    await expect(page.locator('#tk-list')).toContainText('Run accessibility check');
    await page.goto('/notes/');
    await expect(page.locator('#nt-grid')).toContainText('Launch Checklist');

    errors.assertClean();
  });
});
