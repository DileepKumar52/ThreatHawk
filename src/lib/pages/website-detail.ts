import { WEBSITE_CATEGORIES, type DateFormat, type Priority, type Website, type WebsiteCategory, type WebsiteStatus } from '../../types/models';
import { getActivitiesForWebsite } from '../services/activities';
import { deleteNote, listNotes, saveNote } from '../services/notes';
import { getSettings } from '../services/settings';
import { createTask, deleteTask, listTasks, sortTasksByAttention, toggleTaskComplete } from '../services/tasks';
import {
  archiveWebsite,
  deleteWebsite,
  getWebsite,
  getWebsiteLinkedCounts,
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
import { escapeHtml, formatDate, formatRelativeTime, isTaskOverdue, renderSafeMarkdown, sanitizeHref } from '../utils';

let currentSite: Website | null = null;
let dateFormat: DateFormat = 'MMM D, YYYY';

function setActiveTab(tabName: string): void {
  document.querySelectorAll<HTMLButtonElement>('[data-tab-btn]').forEach((btn) => {
    const active = btn.dataset.tabBtn === tabName;
    btn.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll<HTMLElement>('[data-tab-panel]').forEach((panel) => {
    panel.hidden = panel.dataset.tabPanel !== tabName;
  });
}

function populateWebsiteForm(form: HTMLFormElement, site: Website): void {
  const fields: (keyof Website)[] = [
    'id', 'name', 'primaryDomain', 'description', 'category', 'status', 'priority',
    'nextAction', 'progress', 'startDate', 'launchDate', 'framework', 'language',
    'cssFramework', 'database', 'importantLibraries', 'hostingProvider',
    'deploymentPlatform', 'domainRegistrar', 'dnsProvider', 'githubRepoUrl',
    'productionUrl', 'previewUrl',
  ];
  for (const key of fields) {
    const el = form.elements.namedItem(key) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;
    if (el) el.value = String(site[key] ?? '');
  }
}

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

async function renderDetail(websiteId: string): Promise<void> {
  const loading = document.getElementById('wd-loading')!;
  const notFound = document.getElementById('wd-not-found')!;
  const content = document.getElementById('wd-content')!;

  try {
    const [settings, site, allTasks, allNotes, activities] = await Promise.all([
      getSettings(),
      getWebsite(websiteId),
      listTasks(),
      listNotes(),
      getActivitiesForWebsite(websiteId, 40),
    ]);

    if (!site) {
      loading.hidden = true;
      content.hidden = true;
      notFound.hidden = false;
      return;
    }

    currentSite = site;
    dateFormat = settings.dateFormat;
    document.title = `${site.name} | Website Manager`;

    const tasks = sortTasksByAttention(allTasks.filter((t) => t.websiteId === site.id));
    const notes = allNotes.filter((n) => n.websiteId === site.id);

    (document.getElementById('wd-name') as HTMLElement).textContent = site.name;
    (document.getElementById('wd-status-badge') as HTMLElement).innerHTML = websiteStatusBadge(site.status);
    (document.getElementById('wd-domain') as HTMLElement).textContent = site.primaryDomain || 'No primary domain configured';
    (document.getElementById('wd-quick-status') as HTMLSelectElement).value = site.status;
    (document.getElementById('wd-archive-btn') as HTMLButtonElement).textContent =
      site.status === 'archived' ? 'Restore' : 'Archive';

    (document.getElementById('wd-next-action-input') as HTMLInputElement).value = site.nextAction;
    (document.getElementById('wd-description') as HTMLElement).textContent = site.description || 'No description added yet.';
    (document.getElementById('wd-progress-label') as HTMLElement).textContent = `${site.progress}%`;
    (document.getElementById('wd-progress-fill') as HTMLElement).style.width = `${site.progress}%`;

    const catLabel = WEBSITE_CATEGORIES.find((c) => c.value === site.category)?.label ?? site.category;
    (document.getElementById('wd-category') as HTMLElement).textContent = catLabel;
    (document.getElementById('wd-start-date') as HTMLElement).textContent = formatDate(site.startDate, dateFormat);
    (document.getElementById('wd-launch-date') as HTMLElement).textContent = formatDate(site.launchDate, dateFormat);

    // Links
    const links: { label: string; href: string | null }[] = [
      { label: 'Production URL', href: sanitizeHref(site.productionUrl) },
      { label: 'Preview / Staging', href: sanitizeHref(site.previewUrl) },
      { label: 'GitHub Repository', href: sanitizeHref(site.githubRepoUrl) },
    ].filter((l) => Boolean(l.href));

    const linksEl = document.getElementById('wd-links')!;
    linksEl.innerHTML = links.length
      ? links
          .map(
            (l) => `<a href="${escapeHtml(l.href!)}" target="_blank" rel="noopener noreferrer" class="text-(--color-accent-ink) no-underline hover:underline truncate">${escapeHtml(l.label)} ↗</a>`
          )
          .join('')
      : `<p class="text-xs text-(--color-mute) m-0">No URLs added yet. Edit website details to add links.</p>`;

    // Counts
    (document.getElementById('wd-tasks-count') as HTMLElement).textContent = `(${tasks.length})`;
    (document.getElementById('wd-notes-count') as HTMLElement).textContent = `(${notes.length})`;

    // Overview pending & completed tasks
    const pending = tasks.filter((t) => t.status !== 'completed');
    const completed = tasks.filter((t) => t.status === 'completed').slice(0, 5);

    (document.getElementById('wd-ov-pending') as HTMLElement).innerHTML = pending.length
      ? pending
          .slice(0, 5)
          .map((t) => {
            const over = isTaskOverdue(t);
            return `
              <div class="flex items-center justify-between gap-2 text-sm border-b border-(--color-border) pb-2 last:border-0 last:pb-0">
                <span class="truncate text-(--color-ink)">${escapeHtml(t.title)}</span>
                <div class="flex items-center gap-1.5 shrink-0">
                  ${priorityBadge(t.priority)}
                  ${over ? '<span class="text-xs text-(--color-danger) font-medium">Overdue</span>' : ''}
                </div>
              </div>
            `;
          })
          .join('')
      : `<p class="text-xs text-(--color-mute) m-0">No pending tasks for this website.</p>`;

    (document.getElementById('wd-ov-completed') as HTMLElement).innerHTML = completed.length
      ? completed
          .map(
            (t) => `
            <div class="flex items-center justify-between gap-2 text-sm border-b border-(--color-border) pb-2 last:border-0 last:pb-0">
              <span class="truncate text-(--color-mute) line-through">${escapeHtml(t.title)}</span>
              <span class="text-xs text-(--color-mute) shrink-0">${escapeHtml(formatDate(t.completedAt, dateFormat))}</span>
            </div>
          `
          )
          .join('')
      : `<p class="text-xs text-(--color-mute) m-0">No completed tasks yet.</p>`;

    // Full Tasks tab
    const tasksList = document.getElementById('wd-tasks-list')!;
    tasksList.innerHTML = tasks.length
      ? tasks
          .map((t) => {
            const done = t.status === 'completed';
            const over = isTaskOverdue(t);
            return `
              <div class="flex items-center justify-between gap-3 p-2.5 rounded-md border border-(--color-border)">
                <div class="flex items-center gap-2.5 min-w-0">
                  <input type="checkbox" ${done ? 'checked' : ''} data-wd-toggle-task="${escapeHtml(t.id)}" aria-label="Toggle ${escapeHtml(t.title)}" class="cursor-pointer" />
                  <div class="min-w-0">
                    <p class="text-sm m-0 truncate ${done ? 'line-through text-(--color-mute)' : 'text-(--color-ink) font-medium'}">${escapeHtml(t.title)}</p>
                    <div class="flex flex-wrap gap-2 mt-0.5 text-xs text-(--color-mute)">
                      ${priorityBadge(t.priority)}
                      ${t.dueDate ? `<span class="${over ? 'text-(--color-danger)' : ''}">${over ? 'Overdue ' : 'Due '}${escapeHtml(formatDate(t.dueDate, dateFormat))}</span>` : ''}
                    </div>
                  </div>
                </div>
                <button type="button" class="wm-btn wm-btn-ghost wm-btn-sm text-(--color-danger)" data-wd-del-task="${escapeHtml(t.id)}">Delete</button>
              </div>
            `;
          })
          .join('')
      : `<p class="text-sm text-(--color-mute) m-0">No tasks linked to this website yet.</p>`;

    // Technical Details tab
    const techItems: [string, string][] = [
      ['Framework', site.framework],
      ['Language', site.language],
      ['CSS Framework', site.cssFramework],
      ['Database', site.database],
      ['Important Libraries', site.importantLibraries],
      ['Hosting Provider', site.hostingProvider],
      ['Deployment Platform', site.deploymentPlatform],
      ['Domain Registrar', site.domainRegistrar],
      ['DNS Provider', site.dnsProvider],
      ['GitHub Repo', site.githubRepoUrl],
      ['Production URL', site.productionUrl],
      ['Preview URL', site.previewUrl],
    ];
    (document.getElementById('wd-tech-grid') as HTMLElement).innerHTML = techItems
      .map(
        ([label, val]) => `
        <div class="p-3 rounded-md bg-(--color-surface-muted) border border-(--color-border)">
          <dt class="text-xs text-(--color-mute) mb-1">${escapeHtml(label)}</dt>
          <dd class="m-0 font-medium text-(--color-ink) break-all">${escapeHtml(val || '—')}</dd>
        </div>
      `
      )
      .join('');

    // Notes tab
    (document.getElementById('wd-notes-list') as HTMLElement).innerHTML = notes.length
      ? notes
          .map(
            (n) => `
            <article class="wm-card p-4">
              <div class="flex items-start justify-between gap-2 mb-2">
                <div>
                  <h3 class="text-sm font-semibold m-0">${escapeHtml(n.title)}</h3>
                  <p class="text-[11px] text-(--color-mute) m-0 mt-0.5">Updated ${escapeHtml(formatDate(n.updatedAt, dateFormat))}</p>
                </div>
                <button type="button" class="wm-btn wm-btn-ghost wm-btn-sm text-(--color-danger)" data-wd-del-note="${escapeHtml(n.id)}">Delete</button>
              </div>
              <div class="text-sm text-(--color-body)">${renderSafeMarkdown(n.content)}</div>
            </article>
          `
          )
          .join('')
      : `<div class="wm-card p-4 text-sm text-(--color-mute)">No notes for this website yet.</div>`;

    // Activity tab
    (document.getElementById('wd-activity-list') as HTMLElement).innerHTML = activities.length
      ? activities
          .map(
            (a) => `
            <div class="flex items-start justify-between gap-3 text-sm border-b border-(--color-border) pb-2 last:border-0 last:pb-0">
              <span class="text-(--color-body)">${escapeHtml(a.summary)}</span>
              <span class="text-xs text-(--color-mute) shrink-0 tabular-nums">${escapeHtml(formatRelativeTime(a.createdAt))}</span>
            </div>
          `
          )
          .join('')
      : `<p class="text-sm text-(--color-mute) m-0">No activity recorded for this website yet.</p>`;

    // Bind dynamic task/note actions
    document.querySelectorAll<HTMLInputElement>('[data-wd-toggle-task]').forEach((cb) => {
      cb.addEventListener('change', async () => {
        try {
          await toggleTaskComplete(cb.dataset.wdToggleTask!);
          await renderDetail(site.id);
        } catch (err) {
          showToast(errorMessage(err), 'error');
        }
      });
    });

    document.querySelectorAll<HTMLButtonElement>('[data-wd-del-task]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const { confirmed } = await showConfirm({
          title: 'Delete task?',
          message: 'This task will be permanently removed.',
          confirmLabel: 'Delete',
          destructive: true,
        });
        if (!confirmed) return;
        try {
          await deleteTask(btn.dataset.wdDelTask!);
          showToast('Task deleted.', 'success');
          await renderDetail(site.id);
        } catch (err) {
          showToast(errorMessage(err), 'error');
        }
      });
    });

    document.querySelectorAll<HTMLButtonElement>('[data-wd-del-note]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const { confirmed } = await showConfirm({
          title: 'Delete note?',
          message: 'This note will be permanently removed.',
          confirmLabel: 'Delete',
          destructive: true,
        });
        if (!confirmed) return;
        try {
          await deleteNote(btn.dataset.wdDelNote!);
          showToast('Note deleted.', 'success');
          await renderDetail(site.id);
        } catch (err) {
          showToast(errorMessage(err), 'error');
        }
      });
    });

    loading.hidden = true;
    notFound.hidden = true;
    content.hidden = false;
  } catch (err) {
    loading.hidden = true;
    notFound.hidden = false;
    showToast(errorMessage(err), 'error');
  }
}

export function initWebsiteDetailPage(): void {
  const params = new URLSearchParams(window.location.search);
  const websiteId = params.get('id')?.trim() ?? '';

  if (!websiteId) {
    (document.getElementById('wd-loading') as HTMLElement).hidden = true;
    (document.getElementById('wd-not-found') as HTMLElement).hidden = false;
    return;
  }

  document.querySelectorAll<HTMLButtonElement>('[data-tab-btn]').forEach((btn) => {
    btn.addEventListener('click', () => setActiveTab(btn.dataset.tabBtn!));
  });

  const dialog = document.getElementById('wm-website-dialog') as HTMLDialogElement | null;
  const form = document.getElementById('wm-website-form') as HTMLFormElement | null;
  const formErr = document.getElementById('wm-website-form-error') as HTMLElement | null;
  bindModalBackdropClose(dialog);

  const openEdit = () => {
    if (!currentSite || !form || !dialog) return;
    if (formErr) formErr.hidden = true;
    populateWebsiteForm(form, currentSite);
    (document.getElementById('wm-website-dialog-title') as HTMLElement).textContent = 'Edit Website';
    openModal(dialog);
  };

  document.getElementById('wd-edit-btn')?.addEventListener('click', openEdit);
  document.getElementById('wd-tech-edit-btn')?.addEventListener('click', openEdit);

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentSite || !form) return;
    try {
      await updateWebsite(currentSite.id, readWebsiteForm(form));
      closeModal(dialog);
      showToast('Website updated.', 'success');
      await renderDetail(currentSite.id);
    } catch (err) {
      if (formErr) {
        formErr.textContent = errorMessage(err);
        formErr.hidden = false;
      }
    }
  });

  document.getElementById('wd-quick-status')?.addEventListener('change', async (e) => {
    if (!currentSite) return;
    const status = (e.target as HTMLSelectElement).value as WebsiteStatus;
    try {
      await updateWebsite(currentSite.id, { status });
      showToast('Status updated.', 'success');
      await renderDetail(currentSite.id);
    } catch (err) {
      showToast(errorMessage(err), 'error');
    }
  });

  document.getElementById('wd-next-action-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentSite) return;
    const input = document.getElementById('wd-next-action-input') as HTMLInputElement;
    try {
      await updateWebsite(currentSite.id, { nextAction: input.value });
      showToast('Next action updated.', 'success');
      await renderDetail(currentSite.id);
    } catch (err) {
      showToast(errorMessage(err), 'error');
    }
  });

  document.getElementById('wd-archive-btn')?.addEventListener('click', async () => {
    if (!currentSite) return;
    try {
      if (currentSite.status === 'archived') {
        await restoreWebsite(currentSite.id, 'development');
        showToast('Website restored.', 'success');
      } else {
        await archiveWebsite(currentSite.id);
        showToast('Website archived.', 'success');
      }
      await renderDetail(currentSite.id);
    } catch (err) {
      showToast(errorMessage(err), 'error');
    }
  });

  document.getElementById('wd-delete-btn')?.addEventListener('click', async () => {
    if (!currentSite) return;
    const counts = await getWebsiteLinkedCounts(currentSite.id);
    const totalLinked = counts.tasks + counts.notes + counts.domains + counts.infrastructure + counts.repositories;
    const { confirmed, checked } = await showConfirm({
      title: `Delete "${currentSite.name}"?`,
      message:
        totalLinked > 0
          ? `Found ${totalLinked} associated record(s). By default they are kept as general records.`
          : 'This website has no associated records and will be permanently removed.',
      confirmLabel: 'Delete Website',
      destructive: true,
      checkboxLabel: totalLinked > 0 ? 'Also permanently delete all associated records' : undefined,
    });
    if (!confirmed) return;
    try {
      await deleteWebsite(currentSite.id, checked ? 'cascade' : 'unlink');
      window.location.href = '/websites/';
    } catch (err) {
      showToast(errorMessage(err), 'error');
    }
  });

  document.getElementById('wd-quick-task-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentSite) return;
    const titleEl = document.getElementById('wd-task-title') as HTMLInputElement;
    const prioEl = document.getElementById('wd-task-priority') as HTMLSelectElement;
    try {
      await createTask({
        title: titleEl.value,
        priority: prioEl.value as Priority,
        websiteId: currentSite.id,
      });
      titleEl.value = '';
      showToast('Task added.', 'success');
      await renderDetail(currentSite.id);
    } catch (err) {
      showToast(errorMessage(err), 'error');
    }
  });

  document.getElementById('wd-quick-note-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentSite) return;
    const titleEl = document.getElementById('wd-note-title') as HTMLInputElement;
    const contentEl = document.getElementById('wd-note-content') as HTMLTextAreaElement;
    try {
      await saveNote({
        title: titleEl.value,
        content: contentEl.value,
        websiteId: currentSite.id,
      });
      titleEl.value = '';
      contentEl.value = '';
      showToast('Note saved.', 'success');
      await renderDetail(currentSite.id);
    } catch (err) {
      showToast(errorMessage(err), 'error');
    }
  });

  renderDetail(websiteId);
}
