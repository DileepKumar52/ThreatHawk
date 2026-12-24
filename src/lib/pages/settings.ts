import type { BackupPayload, DateFormat, ThemePreference, WebsiteStatus } from '../../types/models';
import {
  downloadBackupFile,
  exportBackupPayload,
  importBackupPayload,
  validateBackupJson,
  type ImportMode,
} from '../db/backup';
import { clearAllStores } from '../db/database';
import { logActivity } from '../services/activities';
import { applyThemeToDocument, getSettings, updateSettings } from '../services/settings';
import { errorMessage, showConfirm, showToast } from '../ui/dom';
import { escapeHtml, formatDate } from '../utils';

let pendingPayload: BackupPayload | null = null;

async function refreshSettingsUI(): Promise<void> {
  const settings = await getSettings();
  (document.getElementById('set-theme') as HTMLSelectElement).value = settings.theme;
  (document.getElementById('set-date-format') as HTMLSelectElement).value = settings.dateFormat;
  (document.getElementById('set-default-status') as HTMLSelectElement).value = settings.defaultWebsiteStatus;
  (document.getElementById('set-last-backup') as HTMLElement).textContent = settings.lastBackupAt
    ? formatDate(settings.lastBackupAt, settings.dateFormat)
    : 'Never';
}

export function initSettingsPage(): void {
  const themeSel = document.getElementById('set-theme') as HTMLSelectElement;
  const dateSel = document.getElementById('set-date-format') as HTMLSelectElement;
  const statusSel = document.getElementById('set-default-status') as HTMLSelectElement;
  const exportBtn = document.getElementById('set-export-btn') as HTMLButtonElement;
  const fileInput = document.getElementById('set-import-file') as HTMLInputElement;
  const fileNameEl = document.getElementById('set-import-filename') as HTMLElement;
  const importErr = document.getElementById('set-import-error') as HTMLElement;
  const importPreview = document.getElementById('set-import-preview') as HTMLElement;
  const importSummary = document.getElementById('set-import-summary') as HTMLElement;
  const confirmImportBtn = document.getElementById('set-import-confirm-btn') as HTMLButtonElement;
  const cancelImportBtn = document.getElementById('set-import-cancel-btn') as HTMLButtonElement;
  const clearBtn = document.getElementById('set-clear-btn') as HTMLButtonElement;

  const resetImportUI = () => {
    pendingPayload = null;
    fileInput.value = '';
    fileNameEl.textContent = 'No file selected';
    importErr.hidden = true;
    importPreview.hidden = true;
  };

  themeSel.addEventListener('change', async () => {
    const theme = themeSel.value as ThemePreference;
    try {
      await updateSettings({ theme });
      const effective = applyThemeToDocument(theme);
      const label = document.getElementById('wm-theme-label');
      if (label) label.textContent = effective === 'dark' ? 'Dark' : 'Light';
      showToast('Theme preference saved.', 'success');
    } catch (err) {
      showToast(errorMessage(err), 'error');
    }
  });

  dateSel.addEventListener('change', async () => {
    try {
      await updateSettings({ dateFormat: dateSel.value as DateFormat });
      await refreshSettingsUI();
      showToast('Date format updated.', 'success');
    } catch (err) {
      showToast(errorMessage(err), 'error');
    }
  });

  statusSel.addEventListener('change', async () => {
    try {
      await updateSettings({ defaultWebsiteStatus: statusSel.value as WebsiteStatus });
      showToast('Default website status updated.', 'success');
    } catch (err) {
      showToast(errorMessage(err), 'error');
    }
  });

  exportBtn.addEventListener('click', async () => {
    try {
      const payload = await exportBackupPayload();
      downloadBackupFile(payload);
      await logActivity({
        entityType: 'backup',
        entityId: null,
        websiteId: null,
        action: 'exported',
        summary: `Exported JSON backup (${payload.data.websites.length} websites, ${payload.data.tasks.length} tasks)`,
      });
      await refreshSettingsUI();
      showToast('Backup exported.', 'success');
    } catch (err) {
      showToast(errorMessage(err), 'error');
    }
  });

  fileInput.addEventListener('change', async () => {
    importErr.hidden = true;
    importPreview.hidden = true;
    pendingPayload = null;

    const file = fileInput.files?.[0];
    if (!file) {
      fileNameEl.textContent = 'No file selected';
      return;
    }

    fileNameEl.textContent = file.name;
    try {
      const text = await file.text();
      const result = validateBackupJson(text);
      if (!result.valid || !result.payload || !result.summary) {
        importErr.textContent = `Invalid backup file: ${result.errors.join(' ')}`;
        importErr.hidden = false;
        return;
      }

      pendingPayload = result.payload;
      const s = result.summary;
      importSummary.innerHTML = [
        ['Websites', s.websites],
        ['Tasks', s.tasks],
        ['Domains', s.domains],
        ['Hosting', s.infrastructure],
        ['Repositories', s.repositories],
        ['Notes', s.notes],
        ['Activities', s.activities],
      ]
        .map(
          ([k, v]) =>
            `<div class="p-2 rounded bg-(--color-surface) border border-(--color-border)"><span class="text-(--color-mute) block">${escapeHtml(String(k))}</span><strong class="text-(--color-ink) tabular-nums">${v}</strong></div>`
        )
        .join('');
      importPreview.hidden = false;
    } catch (err) {
      importErr.textContent = `Could not read file: ${errorMessage(err)}`;
      importErr.hidden = false;
    }
  });

  cancelImportBtn.addEventListener('click', resetImportUI);

  confirmImportBtn.addEventListener('click', async () => {
    if (!pendingPayload) return;
    const modeInput = document.querySelector<HTMLInputElement>('input[name="importMode"]:checked');
    const mode: ImportMode = modeInput?.value === 'replace' ? 'replace' : 'merge';

    if (mode === 'replace') {
      const { confirmed } = await showConfirm({
        title: 'Replace all existing data?',
        message: 'All current local records will be erased and replaced by the contents of this backup file.',
        confirmLabel: 'Replace All Data',
        destructive: true,
      });
      if (!confirmed) return;
    }

    try {
      const res = await importBackupPayload(pendingPayload, mode);
      await logActivity({
        entityType: 'backup',
        entityId: null,
        websiteId: null,
        action: 'imported',
        summary: `Imported backup (${mode}): ${res.importedCounts.websites} websites, ${res.importedCounts.tasks} tasks`,
      });
      resetImportUI();
      await refreshSettingsUI();
      showToast('Backup imported successfully.', 'success');
    } catch (err) {
      showToast(`Import failed: ${errorMessage(err)}`, 'error');
    }
  });

  clearBtn.addEventListener('click', async () => {
    const { confirmed } = await showConfirm({
      title: 'Clear ALL application data?',
      message:
        'This will permanently delete every website, task, domain, hosting record, repository, note, activity log, and setting from this browser. Export a backup first if you want to keep your data.',
      confirmLabel: 'Erase Everything',
      destructive: true,
    });
    if (!confirmed) return;

    try {
      await clearAllStores();
      applyThemeToDocument('system');
      await refreshSettingsUI();
      showToast('All local application data has been cleared.', 'success');
    } catch (err) {
      showToast(errorMessage(err), 'error');
    }
  });

  refreshSettingsUI().catch((err) => showToast(errorMessage(err), 'error'));
}
