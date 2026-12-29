import type { ActivityRecord, DateFormat, Task, Website, WebsiteCategory, WebsiteStatus, Priority } from '../../types/models';
import { getRecentActivities } from '../services/activities';
import { getSettings } from '../services/settings';
import { computeTaskStats, listTasks, sortTasksByAttention, toggleTaskComplete } from '../services/tasks';
import { computeWebsiteStats, createWebsite, listWebsites, updateWebsite } from '../services/websites';
import { bindModalBackdropClose, closeModal, errorMessage, openModal, priorityBadge, showToast, websiteStatusBadge } from '../ui/dom';
import { escapeHtml, formatDate, formatRelativeTime, isTaskOverdue } from '../utils';

let currentDateFormat: DateFormat = 'MMM D, YYYY';

function renderWebsiteCard(site: Website): string {
  const metaParts = [site.framework, site.hostingProvider].filter(Boolean);
  const metaText = metaParts.length ? metaParts.join(' • ') : 'Stack not set';
  const nextText = site.nextAction || 'No next action set';

  return `
    <article class="wm-card p-4 flex flex-col gap-3" data-site-id="${escapeHtml(site.id)}">
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0">
          <a href="/websites/detail/?id=${encodeURIComponent(site.id)}" class="text-sm font-semibold text-(--color-ink) no-underline hover:text-(--color-accent-ink) block truncate">
            ${escapeHtml(site.name)}
          </a>
          <p class="font-mono text-[11px] text-(--color-mute) m-0 mt-0.5 truncate">${escapeHtml(site.primaryDomain || 'No domain yet')}</p>
        </div>
        ${websiteStatusBadge(site.status)}
      </div>

      <div class="flex flex-col gap-1.5">
        <div class="flex items-center justify-between text-xs text-(--color-mute)">
          <span class="truncate">${escapeHtml(metaText)}</span>
          <span class="tabular-nums shrink-0 ml-2">${site.progress}%</span>
        </div>
        <div class="wm-progress-track" aria-label="Progress ${site.progress}%">
          <div class="wm-progress-fill" style="width:${site.progress}%"></div>
        </div>
      </div>

      <div class="p-2.5 rounded-md bg-(--color-surface-muted) border border-(--color-border) flex flex-col gap-1.5">
        <div class="flex items-center justify-between gap-2">
          <span class="font-mono text-[10px] font-medium uppercase tracking-[0.04em] text-(--color-mute)">Next Action</span>
          <button type="button" class="text-[11px] font-medium text-(--color-accent-ink) bg-transparent border-0 p-0 cursor-pointer hover:underline" data-edit-next-action="${escapeHtml(site.id)}">
            Edit
          </button>
        </div>
        <p class="text-xs text-(--color-ink) m-0 leading-snug" data-next-action-text="${escapeHtml(site.id)}">${escapeHtml(nextText)}</p>
        <form class="flex gap-1.5" hidden data-next-action-form="${escapeHtml(site.id)}">
          <input type="text" class="wm-input text-xs min-h-[30px] py-1 px-2" aria-label="Next action for ${escapeHtml(site.name)}" value="${escapeHtml(site.nextAction)}" placeholder="What needs to happen next?" />
          <button type="submit" class="wm-btn wm-btn-primary wm-btn-sm">Save</button>
          <button type="button" class="wm-btn wm-btn-ghost wm-btn-sm" data-cancel-next-action="${escapeHtml(site.id)}">Cancel</button>
        </form>
      </div>

      <div class="flex items-center justify-between text-[11px] text-(--color-mute) pt-1 border-t border-(--color-border)">
        <span>Updated ${escapeHtml(formatDate(site.updatedAt, currentDateFormat))}</span>
        <a href="/websites/detail/?id=${encodeURIComponent(site.id)}" class="font-medium text-(--color-accent-ink) no-underline hover:underline">Open →</a>
      </div>
    </article>
  `;
}

function renderPriorityTasks(tasks: Task[], siteMap: Map<string, Website>): string {
  const open = sortTasksByAttention(tasks.filter((t) => t.status !== 'completed')).slice(0, 6);
  if (open.length === 0) {
    return `<p class="text-sm text-(--color-mute) m-0 py-3">No open tasks. Enjoy the clear queue.</p>`;
  }

  return open
    .map((task) => {
      const overdue = isTaskOverdue(task);
      const site = task.websiteId ? siteMap.get(task.websiteId) : undefined;
      return `
        <div class="flex items-start gap-2.5 p-2.5 rounded-md border border-(--color-border) bg-(--color-surface)">
          <input type="checkbox" class="mt-1 cursor-pointer" aria-label="Mark ${escapeHtml(task.title)} as completed" data-toggle-task="${escapeHtml(task.id)}" />
          <div class="flex-1 min-w-0">
            <p class="text-sm font-medium text-(--color-ink) m-0 break-words">${escapeHtml(task.title)}</p>
            <div class="flex flex-wrap items-center gap-2 mt-1 text-xs text-(--color-mute)">
              ${priorityBadge(task.priority)}
              ${site ? `<a href="/websites/detail/?id=${encodeURIComponent(site.id)}" class="text-(--color-accent-ink) no-underline hover:underline">${escapeHtml(site.name)}</a>` : '<span>General</span>'}
              ${task.dueDate ? `<span class="${overdue ? 'text-(--color-danger) font-medium' : ''}">${overdue ? 'Overdue: ' : 'Due '}${escapeHtml(formatDate(task.dueDate, currentDateFormat))}</span>` : ''}
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderActivities(activities: ActivityRecord[]): string {
  if (activities.length === 0) {
    return `<p class="text-sm text-(--color-mute) m-0 py-3">No activity recorded yet. Changes you make will appear here.</p>`;
  }
  return activities
    .map(
      (act) => `
      <div class="flex items-start justify-between gap-3 text-xs border-b border-(--color-border) pb-2.5 last:border-0 last:pb-0">
        <p class="text-(--color-body) m-0 leading-snug">${escapeHtml(act.summary)}</p>
        <span class="text-(--color-mute) shrink-0 tabular-nums">${escapeHtml(formatRelativeTime(act.createdAt))}</span>
      </div>
    `
    )
    .join('');
}

async function renderOverview(): Promise<void> {
  const loading = document.getElementById('ov-loading')!;
  const errorBox = document.getElementById('ov-error')!;
  const content = document.getElementById('ov-content')!;

  try {
    const [settings, websites, tasks, activities] = await Promise.all([
      getSettings(),
      listWebsites(),
      listTasks(),
      getRecentActivities(10),
    ]);
    currentDateFormat = settings.dateFormat;

    const wStats = computeWebsiteStats(websites);
    const tStats = computeTaskStats(tasks);
    (document.getElementById('stat-total') as HTMLElement).textContent = String(wStats.totalActive);
    (document.getElementById('stat-live') as HTMLElement).textContent = String(wStats.live);
    (document.getElementById('stat-dev') as HTMLElement).textContent = String(wStats.development);
    (document.getElementById('stat-paused') as HTMLElement).textContent = String(wStats.paused);
    (document.getElementById('stat-open-tasks') as HTMLElement).textContent = String(tStats.open);
    (document.getElementById('stat-overdue-tasks') as HTMLElement).textContent = String(tStats.overdue);

    const activeSites = websites
      .filter((w) => w.status !== 'archived')
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 6);

    const empty = document.getElementById('ov-empty')!;
    const sitesSection = document.getElementById('ov-websites-section')!;
    const sitesGrid = document.getElementById('ov-websites-grid')!;

    if (activeSites.length === 0) {
      empty.hidden = false;
      sitesSection.hidden = true;
    } else {
      empty.hidden = true;
      sitesSection.hidden = false;
      sitesGrid.innerHTML = activeSites.map(renderWebsiteCard).join('');
    }

    const siteMap = new Map(websites.map((w) => [w.id, w]));
    (document.getElementById('ov-priority-list') as HTMLElement).innerHTML = renderPriorityTasks(tasks, siteMap);
    (document.getElementById('ov-activity-list') as HTMLElement).innerHTML = renderActivities(activities);

    loading.hidden = true;
    errorBox.hidden = true;
    content.hidden = false;

    bindCardEvents();
  } catch (err) {
    loading.hidden = true;
    errorBox.hidden = false;
    errorBox.textContent = `Could not load workspace data: ${errorMessage(err)}`;
  }
}

function bindCardEvents(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-edit-next-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.editNextAction!;
      const text = document.querySelector<HTMLElement>(`[data-next-action-text="${id}"]`);
      const form = document.querySelector<HTMLFormElement>(`[data-next-action-form="${id}"]`);
      if (text && form) {
        text.hidden = true;
        btn.hidden = true;
        form.hidden = false;
        const input = form.querySelector('input') as HTMLInputElement;
        input.focus();
        input.select();
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-cancel-next-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.cancelNextAction!;
      const text = document.querySelector<HTMLElement>(`[data-next-action-text="${id}"]`);
      const editBtn = document.querySelector<HTMLElement>(`[data-edit-next-action="${id}"]`);
      const form = document.querySelector<HTMLFormElement>(`[data-next-action-form="${id}"]`);
      if (text && form && editBtn) {
        form.hidden = true;
        text.hidden = false;
        editBtn.hidden = false;
      }
    });
  });

  document.querySelectorAll<HTMLFormElement>('[data-next-action-form]').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = form.dataset.nextActionForm!;
      const input = form.querySelector('input') as HTMLInputElement;
      try {
        await updateWebsite(id, { nextAction: input.value });
        showToast('Next action updated.', 'success');
        await renderOverview();
      } catch (err) {
        showToast(errorMessage(err), 'error');
      }
    });
  });

  document.querySelectorAll<HTMLInputElement>('[data-toggle-task]').forEach((cb) => {
    cb.addEventListener('change', async () => {
      const id = cb.dataset.toggleTask!;
      try {
        await toggleTaskComplete(id);
        showToast('Task completed.', 'success');
        await renderOverview();
      } catch (err) {
        showToast(errorMessage(err), 'error');
      }
    });
  });
}

export function initOverviewPage(): void {
  const dialog = document.getElementById('wm-website-dialog') as HTMLDialogElement | null;
  const form = document.getElementById('wm-website-form') as HTMLFormElement | null;
  const formErr = document.getElementById('wm-website-form-error') as HTMLElement | null;
  bindModalBackdropClose(dialog);

  const openAddModal = async () => {
    if (!form || !dialog) return;
    form.reset();
    form.querySelectorAll<HTMLDetailsElement>('details.wm-form-section').forEach((d) => {
      d.open = false;
    });
    if (formErr) formErr.hidden = true;
    try {
      const settings = await getSettings();
      const statusSelect = form.elements.namedItem('status') as HTMLSelectElement;
      if (statusSelect) statusSelect.value = settings.defaultWebsiteStatus;
    } catch {
      // keep default
    }
    (document.getElementById('wm-website-dialog-title') as HTMLElement).textContent = 'Add Website';
    openModal(dialog);
  };

  document.getElementById('ov-add-website-btn')?.addEventListener('click', openAddModal);
  document.getElementById('ov-empty-add-btn')?.addEventListener('click', openAddModal);

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form) return;
    const fd = new FormData(form);
    try {
      await createWebsite({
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
      });
      closeModal(dialog);
      showToast('Website added.', 'success');
      await renderOverview();
    } catch (err) {
      if (formErr) {
        formErr.textContent = errorMessage(err);
        formErr.hidden = false;
      }
    }
  });

  renderOverview();
}
