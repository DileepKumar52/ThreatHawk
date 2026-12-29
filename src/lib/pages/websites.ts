import type { DateFormat, Priority, Website, WebsiteCategory, WebsiteStatus } from '../../types/models';
import { getSettings } from '../services/settings';
import {
  archiveWebsite,
  createWebsite,
  deleteWebsite,
  getWebsiteLinkedCounts,
  listWebsites,
  restoreWebsite,
  updateWebsite,
  type WebsiteInput,
} from '../services/websites';
import {
  bindModalBackdropClose,
  closeModal,
  errorMessage,
  openModal,
  priorityBadge,
  showConfirm,
  showToast,
  websiteStatusBadge,
} from '../ui/dom';
import { escapeHtml, formatDate } from '../utils';

let allWebsites: Website[] = [];
let dateFormat: DateFormat = 'MMM D, YYYY';
let viewMode: 'grid' | 'list' = 'grid';

function readWebsiteForm(form: HTMLFormElement): WebsiteInput {
  const fd = new FormData(form);
  return {
    name: String(fd.get('name') ?? ''),
    primaryDomain: String(fd.get('primaryDomain') ?? ''),
    description: String(fd.get('description') ?? ''),
    category: String(fd.get('category') ?? 'micro-tool') as WebsiteCategory,
    status: String(fd.get('status') ?? 'planning') as WebsiteStatus,
    priority: String(fd.get('priority') ?? 'medium') as Priority,
    nextAction: String(fd.get('nextAction') ?? ''),
    progress: Number(fd.get('progress') ?? 0),
    startDate: String(fd.get('startDate') ?? ''),
    launchDate: String(fd.get('launchDate') ?? ''),
    framework: String(fd.get('framework') ?? ''),
    language: String(fd.get('language') ?? ''),
    cssFramework: String(fd.get('cssFramework') ?? ''),
    database: String(fd.get('database') ?? ''),
    importantLibraries: String(fd.get('importantLibraries') ?? ''),
    hostingProvider: String(fd.get('hostingProvider') ?? ''),
    deploymentPlatform: String(fd.get('deploymentPlatform') ?? ''),
    domainRegistrar: String(fd.get('domainRegistrar') ?? ''),
    dnsProvider: String(fd.get('dnsProvider') ?? ''),
    githubRepoUrl: String(fd.get('githubRepoUrl') ?? ''),
    productionUrl: String(fd.get('productionUrl') ?? ''),
    previewUrl: String(fd.get('previewUrl') ?? ''),
  };
}

function populateWebsiteForm(form: HTMLFormElement, site: Website): void {
  const setVal = (name: string, val: string | number) => {
    const el = form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;
    if (el) el.value = String(val ?? '');
  };
  setVal('id', site.id);
  setVal('name', site.name);
  setVal('primaryDomain', site.primaryDomain);
  setVal('description', site.description);
  setVal('category', site.category);
  setVal('status', site.status);
  setVal('priority', site.priority);
  setVal('nextAction', site.nextAction);
  setVal('progress', site.progress);
  setVal('startDate', site.startDate);
  setVal('launchDate', site.launchDate);
  setVal('framework', site.framework);
  setVal('language', site.language);
  setVal('cssFramework', site.cssFramework);
  setVal('database', site.database);
  setVal('importantLibraries', site.importantLibraries);
  setVal('hostingProvider', site.hostingProvider);
  setVal('deploymentPlatform', site.deploymentPlatform);
  setVal('domainRegistrar', site.domainRegistrar);
  setVal('dnsProvider', site.dnsProvider);
  setVal('githubRepoUrl', site.githubRepoUrl);
  setVal('productionUrl', site.productionUrl);
  setVal('previewUrl', site.previewUrl);
}

function renderFiltered(): void {
  const search = (document.getElementById('ws-search') as HTMLInputElement).value.trim().toLowerCase();
  const statusFilter = (document.getElementById('ws-filter-status') as HTMLSelectElement).value;
  const sortBy = (document.getElementById('ws-sort') as HTMLSelectElement).value;

  let filtered = allWebsites.filter((w) => {
    if (statusFilter === 'active' && w.status === 'archived') return false;
    if (statusFilter !== 'active' && statusFilter !== 'all' && w.status !== statusFilter) return false;
    if (!search) return true;
    const hay = `${w.name} ${w.primaryDomain} ${w.framework} ${w.hostingProvider} ${w.nextAction} ${w.description}`.toLowerCase();
    return hay.includes(search);
  });

  filtered = [...filtered].sort((a, b) => {
    if (sortBy === 'name') return a.name.localeCompare(b.name);
    if (sortBy === 'created') return b.createdAt.localeCompare(a.createdAt);
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  const grid = document.getElementById('ws-grid')!;
  const empty = document.getElementById('ws-empty')!;
  const emptyTitle = document.getElementById('ws-empty-title')!;
  const emptyDesc = document.getElementById('ws-empty-desc')!;

  if (filtered.length === 0) {
    grid.hidden = true;
    empty.hidden = false;
    if (allWebsites.length === 0) {
      emptyTitle.textContent = 'No websites in your portfolio yet';
      emptyDesc.textContent = 'Add your first website to track status, tasks, tech stack, and next actions.';
    } else {
      emptyTitle.textContent = 'No matching websites';
      emptyDesc.textContent = 'Try clearing your search query or changing the status filter.';
    }
    return;
  }

  empty.hidden = true;
  grid.hidden = false;

  if (viewMode === 'list') {
    grid.className = 'wm-card wm-table-wrap';
    grid.innerHTML = `
      <table class="wm-table">
        <thead>
          <tr><th>Website</th><th>Status</th><th>Next Action</th><th>Stack</th><th>Updated</th><th></th></tr>
        </thead>
        <tbody>
          ${filtered
            .map((site) => {
              const stack = [site.framework, site.hostingProvider].filter(Boolean).join(' • ') || '—';
              const isArchived = site.status === 'archived';
              return `
                <tr>
                  <td>
                    <a href="/websites/detail/?id=${encodeURIComponent(site.id)}" class="font-medium text-(--color-ink) no-underline hover:text-(--color-accent-ink) block">${escapeHtml(site.name)}</a>
                    <span class="text-xs text-(--color-mute)">${escapeHtml(site.primaryDomain || 'No domain')}</span>
                  </td>
                  <td>${websiteStatusBadge(site.status)}</td>
                  <td class="max-w-[260px] text-xs text-(--color-body)">${escapeHtml(site.nextAction || '—')}</td>
                  <td class="text-xs text-(--color-mute)">${escapeHtml(stack)}</td>
                  <td class="text-xs text-(--color-mute) tabular-nums whitespace-nowrap">${escapeHtml(formatDate(site.updatedAt, dateFormat))}</td>
                  <td class="text-right whitespace-nowrap">
                    <button type="button" class="wm-btn wm-btn-ghost wm-btn-sm" data-ws-edit="${escapeHtml(site.id)}">Edit</button>
                    ${
                      isArchived
                        ? `<button type="button" class="wm-btn wm-btn-ghost wm-btn-sm" data-ws-restore="${escapeHtml(site.id)}">Restore</button>`
                        : `<button type="button" class="wm-btn wm-btn-ghost wm-btn-sm" data-ws-archive="${escapeHtml(site.id)}">Archive</button>`
                    }
                    <button type="button" class="wm-btn wm-btn-ghost wm-btn-sm text-(--color-danger)" data-ws-delete="${escapeHtml(site.id)}">Delete</button>
                  </td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    `;
    bindCardActions();
    return;
  }

  grid.className = 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4';
  grid.innerHTML = filtered
    .map((site) => {
      const stack = [site.framework, site.language, site.hostingProvider].filter(Boolean).join(' • ') || 'Stack not specified';
      const isArchived = site.status === 'archived';
      return `
        <article class="wm-card p-4 flex flex-col gap-3">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <a href="/websites/detail/?id=${encodeURIComponent(site.id)}" class="text-sm font-semibold text-(--color-ink) no-underline hover:text-(--color-accent-ink) block truncate">
                ${escapeHtml(site.name)}
              </a>
              <p class="font-mono text-[11px] text-(--color-mute) m-0 mt-0.5 truncate">${escapeHtml(site.primaryDomain || 'No domain yet')}</p>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              ${websiteStatusBadge(site.status)}
            </div>
          </div>

          <div class="flex items-center justify-between gap-2 text-xs text-(--color-mute)">
            <span class="truncate">${escapeHtml(stack)}</span>
            ${priorityBadge(site.priority)}
          </div>

          <div class="flex flex-col gap-1">
            <div class="flex justify-between text-xs text-(--color-mute)">
              <span>Progress</span>
              <span class="tabular-nums">${site.progress}%</span>
            </div>
            <div class="wm-progress-track">
              <div class="wm-progress-fill" style="width:${site.progress}%"></div>
            </div>
          </div>

          <div class="p-2.5 rounded-md bg-(--color-surface-muted) border border-(--color-border) flex flex-col gap-1.5">
            <div class="flex items-center justify-between gap-2">
              <span class="font-mono text-[10px] font-medium uppercase tracking-[0.04em] text-(--color-mute)">Next Action</span>
              <button type="button" class="text-[11px] font-medium text-(--color-accent-ink) bg-transparent border-0 p-0 cursor-pointer hover:underline" data-ws-edit-next="${escapeHtml(site.id)}">Edit</button>
            </div>
            <p class="text-xs text-(--color-ink) m-0 leading-snug" data-ws-next-text="${escapeHtml(site.id)}">${escapeHtml(site.nextAction || 'No next action set')}</p>
            <form class="flex gap-1.5" hidden data-ws-next-form="${escapeHtml(site.id)}">
              <input type="text" class="wm-input text-xs min-h-[30px] py-1 px-2" aria-label="Next action for ${escapeHtml(site.name)}" value="${escapeHtml(site.nextAction)}" />
              <button type="submit" class="wm-btn wm-btn-primary wm-btn-sm">Save</button>
              <button type="button" class="wm-btn wm-btn-ghost wm-btn-sm" data-ws-cancel-next="${escapeHtml(site.id)}">Cancel</button>
            </form>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-(--color-border) text-xs">
            <span class="text-(--color-mute)">${escapeHtml(formatDate(site.updatedAt, dateFormat))}</span>
            <div class="flex items-center gap-1">
              <a href="/websites/detail/?id=${encodeURIComponent(site.id)}" class="wm-btn wm-btn-ghost wm-btn-sm">Open</a>
              <button type="button" class="wm-btn wm-btn-ghost wm-btn-sm" data-ws-edit="${escapeHtml(site.id)}">Edit</button>
              ${
                isArchived
                  ? `<button type="button" class="wm-btn wm-btn-ghost wm-btn-sm" data-ws-restore="${escapeHtml(site.id)}">Restore</button>`
                  : `<button type="button" class="wm-btn wm-btn-ghost wm-btn-sm" data-ws-archive="${escapeHtml(site.id)}">Archive</button>`
              }
              <button type="button" class="wm-btn wm-btn-ghost wm-btn-sm text-(--color-danger)" data-ws-delete="${escapeHtml(site.id)}">Delete</button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  bindCardActions();
}

function bindCardActions(): void {
  const dialog = document.getElementById('wm-website-dialog') as HTMLDialogElement;
  const form = document.getElementById('wm-website-form') as HTMLFormElement;
  const formErr = document.getElementById('wm-website-form-error') as HTMLElement;

  document.querySelectorAll<HTMLButtonElement>('[data-ws-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const site = allWebsites.find((w) => w.id === btn.dataset.wsEdit);
      if (!site) return;
      formErr.hidden = true;
      populateWebsiteForm(form, site);
      (document.getElementById('wm-website-dialog-title') as HTMLElement).textContent = 'Edit Website';
      openModal(dialog);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-ws-archive]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const site = allWebsites.find((w) => w.id === btn.dataset.wsArchive);
      if (!site) return;
      const { confirmed } = await showConfirm({
        title: 'Archive website?',
        message: `"${site.name}" will be moved to Archived and excluded from active dashboard statistics. All linked tasks, notes, and inventory records will be preserved.`,
        confirmLabel: 'Archive',
      });
      if (!confirmed) return;
      try {
        await archiveWebsite(site.id);
        showToast(`Archived "${site.name}".`, 'success');
        await reload();
      } catch (err) {
        showToast(errorMessage(err), 'error');
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-ws-restore]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const site = allWebsites.find((w) => w.id === btn.dataset.wsRestore);
      if (!site) return;
      try {
        await restoreWebsite(site.id, 'development');
        showToast(`Restored "${site.name}".`, 'success');
        await reload();
      } catch (err) {
        showToast(errorMessage(err), 'error');
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-ws-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const site = allWebsites.find((w) => w.id === btn.dataset.wsDelete);
      if (!site) return;
      const counts = await getWebsiteLinkedCounts(site.id);
      const totalLinked = counts.tasks + counts.notes + counts.domains + counts.infrastructure + counts.repositories;
      const linkedNote =
        totalLinked > 0
          ? ` Associated records: ${counts.tasks} task(s), ${counts.notes} note(s), ${counts.domains} domain(s), ${counts.infrastructure} hosting record(s), ${counts.repositories} repo(s). By default they are kept as general records.`
          : ' No associated records found.';

      const { confirmed, checked } = await showConfirm({
        title: `Delete "${site.name}"?`,
        message: `This permanently deletes the website record.${linkedNote}`,
        confirmLabel: 'Delete Website',
        destructive: true,
        checkboxLabel: totalLinked > 0 ? 'Also permanently delete all associated tasks, notes, and inventory records' : undefined,
      });
      if (!confirmed) return;
      try {
        await deleteWebsite(site.id, checked ? 'cascade' : 'unlink');
        showToast(`Deleted "${site.name}".`, 'success');
        await reload();
      } catch (err) {
        showToast(errorMessage(err), 'error');
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-ws-edit-next]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.wsEditNext!;
      const text = document.querySelector<HTMLElement>(`[data-ws-next-text="${id}"]`);
      const formEl = document.querySelector<HTMLFormElement>(`[data-ws-next-form="${id}"]`);
      if (text && formEl) {
        text.hidden = true;
        btn.hidden = true;
        formEl.hidden = false;
        const input = formEl.querySelector('input') as HTMLInputElement;
        input.focus();
        input.select();
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-ws-cancel-next]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.wsCancelNext!;
      const text = document.querySelector<HTMLElement>(`[data-ws-next-text="${id}"]`);
      const editBtn = document.querySelector<HTMLElement>(`[data-ws-edit-next="${id}"]`);
      const formEl = document.querySelector<HTMLFormElement>(`[data-ws-next-form="${id}"]`);
      if (text && editBtn && formEl) {
        formEl.hidden = true;
        text.hidden = false;
        editBtn.hidden = false;
      }
    });
  });

  document.querySelectorAll<HTMLFormElement>('[data-ws-next-form]').forEach((formEl) => {
    formEl.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = formEl.dataset.wsNextForm!;
      const input = formEl.querySelector('input') as HTMLInputElement;
      try {
        await updateWebsite(id, { nextAction: input.value });
        showToast('Next action updated.', 'success');
        await reload();
      } catch (err) {
        showToast(errorMessage(err), 'error');
      }
    });
  });
}

async function reload(): Promise<void> {
  const loading = document.getElementById('ws-loading')!;
  const errBox = document.getElementById('ws-error')!;
  try {
    const [settings, sites] = await Promise.all([getSettings(), listWebsites()]);
    dateFormat = settings.dateFormat;
    allWebsites = sites;
    loading.hidden = true;
    errBox.hidden = true;
    renderFiltered();
  } catch (err) {
    loading.hidden = true;
    errBox.hidden = false;
    errBox.textContent = `Could not load websites: ${errorMessage(err)}`;
  }
}

export function initWebsitesPage(): void {
  const dialog = document.getElementById('wm-website-dialog') as HTMLDialogElement | null;
  const form = document.getElementById('wm-website-form') as HTMLFormElement | null;
  const formErr = document.getElementById('wm-website-form-error') as HTMLElement | null;
  bindModalBackdropClose(dialog);

  const openAdd = async () => {
    if (!form || !dialog) return;
    form.reset();
    form.querySelectorAll<HTMLDetailsElement>('details.wm-form-section').forEach((d) => {
      d.open = false;
    });
    (form.elements.namedItem('id') as HTMLInputElement).value = '';
    if (formErr) formErr.hidden = true;
    try {
      const settings = await getSettings();
      (form.elements.namedItem('status') as HTMLSelectElement).value = settings.defaultWebsiteStatus;
    } catch {
      // ignore
    }
    (document.getElementById('wm-website-dialog-title') as HTMLElement).textContent = 'Add Website';
    openModal(dialog);
  };

  document.getElementById('ws-add-btn')?.addEventListener('click', openAdd);
  document.getElementById('ws-empty-add-btn')?.addEventListener('click', openAdd);
  document.getElementById('ws-search')?.addEventListener('input', renderFiltered);
  document.getElementById('ws-filter-status')?.addEventListener('change', renderFiltered);
  document.getElementById('ws-sort')?.addEventListener('change', renderFiltered);

  const gridBtn = document.getElementById('ws-view-grid');
  const listBtn = document.getElementById('ws-view-list');
  const setView = (mode: 'grid' | 'list') => {
    viewMode = mode;
    gridBtn?.setAttribute('aria-pressed', String(mode === 'grid'));
    listBtn?.setAttribute('aria-pressed', String(mode === 'list'));
    renderFiltered();
  };
  gridBtn?.addEventListener('click', () => setView('grid'));
  listBtn?.addEventListener('click', () => setView('list'));

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form) return;
    const id = String(new FormData(form).get('id') ?? '').trim();
    const data = readWebsiteForm(form);
    try {
      if (id) {
        await updateWebsite(id, data);
        showToast('Website updated.', 'success');
      } else {
        await createWebsite(data);
        showToast('Website added.', 'success');
      }
      closeModal(dialog);
      await reload();
    } catch (err) {
      if (formErr) {
        formErr.textContent = errorMessage(err);
        formErr.hidden = false;
      }
    }
  });

  reload();
}
