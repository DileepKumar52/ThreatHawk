import { test, expect, type Page } from '@playwright/test';
import { attachErrorMonitors } from './helpers';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

interface StoreDump {
  websites: { id: string; name: string }[];
  tasks: { id: string; title: string; websiteId: string | null }[];
  domains: { id: string; domainName: string; websiteId: string | null }[];
  infrastructure: { id: string; name: string; websiteId: string | null }[];
  repositories: { id: string; name: string; websiteId: string | null }[];
  notes: { id: string; title: string; websiteId: string | null }[];
  activities: { id: string; summary: string }[];
  settings: { id: string; theme: string; dateFormat: string; defaultWebsiteStatus: string; lastBackupAt: string | null }[];
}

async function readAllStores(page: Page): Promise<StoreDump> {
  return page.evaluate(async () => {
    const stores = [
      'websites',
      'tasks',
      'domains',
      'infrastructure',
      'repositories',
      'notes',
      'activities',
      'settings',
    ] as const;

    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('website-manager-db');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    const out: Record<string, unknown[]> = {};
    for (const storeName of stores) {
      out[storeName] = await new Promise<unknown[]>((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    db.close();
    return out as unknown as StoreDump;
  });
}

async function seedFullDataset(page: Page): Promise<void> {
  // 1. Two websites
  await page.goto('/websites/');
  await page.click('#ws-add-btn');
  await page.fill('#wf-name', 'Alpha Site');
  await page.fill('#wf-domain', 'alpha.example');
  await page.locator('details[data-wm-section="technology"] > summary').click();
  await page.fill('#wf-framework', 'Astro');
  await page.click('#wm-website-submit-btn');
  await expect(page.locator('#ws-grid')).toContainText('Alpha Site');

  await page.click('#ws-add-btn');
  await page.fill('#wf-name', 'Beta Site');
  await page.fill('#wf-domain', 'beta.example');
  await page.locator('details[data-wm-section="technology"] > summary').click();
  await page.fill('#wf-framework', 'Next.js');
  await page.click('#wm-website-submit-btn');
  await expect(page.locator('#ws-grid')).toContainText('Beta Site');

  // 2. Two tasks (one linked to Alpha Site, one general)
  await page.goto('/tasks/');
  await page.click('#tk-add-btn');
  await page.fill('#tf-title', 'Alpha Task');
  await page.selectOption('#tf-website', { label: 'Alpha Site' });
  await page.click('#wm-task-form button[type="submit"]');
  await expect(page.locator('#tk-list')).toContainText('Alpha Task');

  await page.click('#tk-add-btn');
  await page.fill('#tf-title', 'General Task');
  await page.click('#wm-task-form button[type="submit"]');
  await expect(page.locator('#tk-list')).toContainText('General Task');

  // 3. Domain, Hosting, Repository
  await page.goto('/inventory/');
  await page.click('#inv-add-btn');
  await page.fill('#df-name', 'alpha.example');
  await page.selectOption('#df-site', { label: 'Alpha Site' });
  await page.fill('#df-reg', 'Cloudflare');
  await page.click('#wm-domain-form button[type="submit"]');
  await expect(page.locator('#inv-panel')).toContainText('alpha.example');

  await page.click('[data-inv-tab="infrastructure"]');
  await page.click('#inv-add-btn');
  await page.fill('#if-name', 'Beta Hosting');
  await page.selectOption('#if-site', { label: 'Beta Site' });
  await page.fill('#if-host', 'Vercel');
  await page.click('#wm-infra-form button[type="submit"]');
  await expect(page.locator('#inv-panel')).toContainText('Beta Hosting');

  await page.click('[data-inv-tab="repositories"]');
  await page.click('#inv-add-btn');
  await page.fill('#rf-name', 'owner/alpha-repo');
  await page.fill('#rf-url', 'https://github.com/owner/alpha-repo');
  await page.selectOption('#rf-site', { label: 'Alpha Site' });
  await page.click('#wm-repo-form button[type="submit"]');
  await expect(page.locator('#inv-panel')).toContainText('owner/alpha-repo');

  // 4. Note linked to Beta Site
  await page.goto('/notes/');
  await page.click('#nt-add-btn');
  await page.fill('#nf-title', 'Beta Launch Note');
  await page.selectOption('#nf-site', { label: 'Beta Site' });
  await page.fill('#nf-content', 'Initial **beta** checklist.');
  await page.click('#wm-note-form button[type="submit"]');
  await expect(page.locator('#nt-grid')).toContainText('Beta Launch Note');
}

test.describe('Data safety: replace-mode import & clear all data', () => {
  test('replace-mode backup import restores exact snapshot, removes post-backup additions, and preserves relationships', async ({ browser }) => {
    const context = await browser.newContext({ acceptDownloads: true });
    const page = await context.newPage();
    const errors = attachErrorMonitors(page);

    await seedFullDataset(page);

    // Export backup
    await page.goto('/settings/');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#set-export-btn'),
    ]);
    const tmpBackup = path.join(os.tmpdir(), `wm-replace-test-${Date.now()}.json`);
    await download.saveAs(tmpBackup);

    // Add extra records AFTER the backup
    await page.goto('/websites/');
    await page.click('#ws-add-btn');
    await page.fill('#wf-name', 'Gamma Extra');
    await page.click('#wm-website-submit-btn');
    await expect(page.locator('#ws-grid')).toContainText('Gamma Extra');

    await page.goto('/tasks/');
    await page.click('#tk-add-btn');
    await page.fill('#tf-title', 'Extra Post-Backup Task');
    await page.click('#wm-task-form button[type="submit"]');
    await expect(page.locator('#tk-list')).toContainText('Extra Post-Backup Task');

    await page.goto('/inventory/');
    await page.click('#inv-add-btn');
    await page.fill('#df-name', 'extra.example');
    await page.click('#wm-domain-form button[type="submit"]');
    await expect(page.locator('#inv-panel')).toContainText('extra.example');

    await page.goto('/notes/');
    await page.click('#nt-add-btn');
    await page.fill('#nf-title', 'Extra Post-Backup Note');
    await page.click('#wm-note-form button[type="submit"]');
    await expect(page.locator('#nt-grid')).toContainText('Extra Post-Backup Note');

    // Import original backup with Replace mode
    await page.goto('/settings/');
    await page.setInputFiles('#set-import-file', tmpBackup);
    await expect(page.locator('#set-import-preview')).toBeVisible();
    await page.check('input[name="importMode"][value="replace"]');
    await page.click('#set-import-confirm-btn');

    // Destructive replace confirmation dialog must appear
    await expect(page.locator('#wm-confirm-dialog')).toBeVisible();
    await page.click('#wm-confirm-dialog [data-confirm-ok]');
    await expect(page.locator('#set-import-preview')).toBeHidden();

    // Verify all stores & foreign-key relationships directly in IndexedDB
    const after = await readAllStores(page);
    expect(after.websites.map((w) => w.name).sort()).toEqual(['Alpha Site', 'Beta Site']);
    expect(after.tasks.map((t) => t.title).sort()).toEqual(['Alpha Task', 'General Task']);
    expect(after.domains.map((d) => d.domainName).sort()).toEqual(['alpha.example', 'beta.example']);
    expect(after.infrastructure.map((i) => i.name)).toEqual(['Beta Hosting']);
    expect(after.repositories.map((r) => r.name)).toEqual(['owner/alpha-repo']);
    expect(after.notes.map((n) => n.title)).toEqual(['Beta Launch Note']);

    const alphaId = after.websites.find((w) => w.name === 'Alpha Site')!.id;
    const betaId = after.websites.find((w) => w.name === 'Beta Site')!.id;
    expect(after.tasks.find((t) => t.title === 'Alpha Task')!.websiteId).toBe(alphaId);
    expect(after.tasks.find((t) => t.title === 'General Task')!.websiteId).toBeNull();
    expect(after.domains.find((d) => d.domainName === 'alpha.example')!.websiteId).toBe(alphaId);
    expect(after.domains.find((d) => d.domainName === 'beta.example')!.websiteId).toBe(betaId);
    expect(after.infrastructure[0].websiteId).toBe(betaId);
    expect(after.repositories[0].websiteId).toBe(alphaId);
    expect(after.notes[0].websiteId).toBe(betaId);

    // Reload and confirm persistence in UI
    await page.reload();
    const afterReload = await readAllStores(page);
    expect(afterReload.websites).toHaveLength(2);
    expect(afterReload.tasks).toHaveLength(2);
    expect(afterReload.domains).toHaveLength(2);
    expect(afterReload.infrastructure).toHaveLength(1);
    expect(afterReload.repositories).toHaveLength(1);
    expect(afterReload.notes).toHaveLength(1);

    await page.goto('/websites/');
    await expect(page.locator('#ws-grid')).toContainText('Alpha Site');
    await expect(page.locator('#ws-grid')).toContainText('Beta Site');
    await expect(page.locator('#ws-grid')).not.toContainText('Gamma Extra');

    errors.assertClean();
    await context.close();
    await fs.unlink(tmpBackup).catch(() => {});
  });

  test('clear all data cancels cleanly, then wipes every object store and resets settings to defaults', async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = attachErrorMonitors(page);

    await seedFullDataset(page);

    // Customize settings so we can verify reset to defaults
    await page.goto('/settings/');
    await page.selectOption('#set-theme', 'dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.selectOption('#set-date-format', 'YYYY-MM-DD');
    await page.selectOption('#set-default-status', 'live');

    const before = await readAllStores(page);
    expect(before.websites.length).toBeGreaterThan(0);
    expect(before.tasks.length).toBeGreaterThan(0);
    expect(before.domains.length).toBeGreaterThan(0);
    expect(before.infrastructure.length).toBeGreaterThan(0);
    expect(before.repositories.length).toBeGreaterThan(0);
    expect(before.notes.length).toBeGreaterThan(0);
    expect(before.activities.length).toBeGreaterThan(0);

    // Cancel first — nothing should be deleted
    await page.click('#set-clear-btn');
    await expect(page.locator('#wm-confirm-dialog')).toBeVisible();
    await page.click('#wm-confirm-dialog [data-confirm-cancel]');
    await expect(page.locator('#wm-confirm-dialog')).toBeHidden();

    const afterCancel = await readAllStores(page);
    expect(afterCancel.websites).toHaveLength(before.websites.length);
    expect(afterCancel.tasks).toHaveLength(before.tasks.length);
    expect(afterCancel.domains).toHaveLength(before.domains.length);
    expect(afterCancel.infrastructure).toHaveLength(before.infrastructure.length);
    expect(afterCancel.repositories).toHaveLength(before.repositories.length);
    expect(afterCancel.notes).toHaveLength(before.notes.length);

    // Confirm wipe
    await page.click('#set-clear-btn');
    await expect(page.locator('#wm-confirm-dialog')).toBeVisible();
    await page.click('#wm-confirm-dialog [data-confirm-ok]');
    await expect(page.locator('#set-last-backup')).toHaveText('Never');

    // Verify all data stores emptied & settings reset to defaults
    const afterClear = await readAllStores(page);
    expect(afterClear.websites).toHaveLength(0);
    expect(afterClear.tasks).toHaveLength(0);
    expect(afterClear.domains).toHaveLength(0);
    expect(afterClear.infrastructure).toHaveLength(0);
    expect(afterClear.repositories).toHaveLength(0);
    expect(afterClear.notes).toHaveLength(0);
    expect(afterClear.activities).toHaveLength(0);
    expect(afterClear.settings[0].theme).toBe('system');
    expect(afterClear.settings[0].dateFormat).toBe('MMM D, YYYY');
    expect(afterClear.settings[0].defaultWebsiteStatus).toBe('planning');
    expect(afterClear.settings[0].lastBackupAt).toBeNull();

    // Reload and verify empty Overview dashboard with zero counts
    await page.goto('/');
    await page.reload();
    await expect(page.locator('#ov-empty')).toBeVisible();
    await expect(page.locator('#stat-total')).toHaveText('0');
    await expect(page.locator('#stat-live')).toHaveText('0');
    await expect(page.locator('#stat-dev')).toHaveText('0');
    await expect(page.locator('#stat-paused')).toHaveText('0');
    await expect(page.locator('#stat-open-tasks')).toHaveText('0');
    await expect(page.locator('#stat-overdue-tasks')).toHaveText('0');

    // Verify default settings persist on /settings/
    await page.goto('/settings/');
    await expect(page.locator('#set-theme')).toHaveValue('system');
    await expect(page.locator('#set-date-format')).toHaveValue('MMM D, YYYY');
    await expect(page.locator('#set-default-status')).toHaveValue('planning');
    await expect(page.locator('#set-last-backup')).toHaveText('Never');

    errors.assertClean();
    await context.close();
  });
});
