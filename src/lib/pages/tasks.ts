import type { DateFormat, Priority, Task, TaskStatus, Website } from '../../types/models';
import { getSettings } from '../services/settings';
import {
  computeTaskStats,
  createTask,
  deleteTask,
  filterTasksByView,
  listTasks,
  sortTasksByAttention,
  toggleTaskComplete,
  updateTask,
  type TaskViewFilter,
} from '../services/tasks';
import { listWebsites } from '../services/websites';
import {
  bindModalBackdropClose,
  closeModal,
  errorMessage,
  openModal,
  priorityBadge,
  showConfirm,
  showToast,
  taskStatusBadge,
} from '../ui/dom';
import { escapeHtml, formatDate, isTaskOverdue } from '../utils';

let allTasks: Task[] = [];
let allWebsites: Website[] = [];
let currentView: TaskViewFilter = 'all';
let dateFormat: DateFormat = 'MMM D, YYYY';

function syncWebsiteSelects(): void {
  const filterSel = document.getElementById('tk-filter-website') as HTMLSelectElement;
  const formSel = document.getElementById('tf-website') as HTMLSelectElement;
  const prevFilter = filterSel.value;
  const prevForm = formSel.value;

  const opts = allWebsites
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((w) => `<option value="${escapeHtml(w.id)}">${escapeHtml(w.name)}</option>`)
    .join('');

  filterSel.innerHTML = `<option value="all">All websites + general</option><option value="__general__">General tasks only</option>${opts}`;
  formSel.innerHTML = `<option value="">General task (no website)</option>${opts}`;
  filterSel.value = prevFilter || 'all';
  formSel.value = prevForm || '';
}

function renderTasks(): void {
  const stats = computeTaskStats(allTasks);
  (document.getElementById('tk-cnt-all') as HTMLElement).textContent = `(${stats.total})`;
  (document.getElementById('tk-cnt-today') as HTMLElement).textContent = `(${stats.today})`;
  (document.getElementById('tk-cnt-upcoming') as HTMLElement).textContent = `(${stats.upcoming})`;
  (document.getElementById('tk-cnt-overdue') as HTMLElement).textContent = `(${stats.overdue})`;
  (document.getElementById('tk-cnt-completed') as HTMLElement).textContent = `(${stats.completed})`;

  const search = (document.getElementById('tk-search') as HTMLInputElement).value.trim().toLowerCase();
  const prio = (document.getElementById('tk-filter-priority') as HTMLSelectElement).value;
  const siteFilter = (document.getElementById('tk-filter-website') as HTMLSelectElement).value;

  let filtered = filterTasksByView(allTasks, currentView).filter((t) => {
    if (prio !== 'all' && t.priority !== prio) return false;
    if (siteFilter === '__general__' && t.websiteId !== null) return false;
    if (siteFilter !== 'all' && siteFilter !== '__general__' && t.websiteId !== siteFilter) return false;
    if (!search) return true;
    return `${t.title} ${t.description}`.toLowerCase().includes(search);
  });

  filtered = sortTasksByAttention(filtered);
  const siteMap = new Map(allWebsites.map((w) => [w.id, w]));
  const listEl = document.getElementById('tk-list')!;
  const emptyEl = document.getElementById('tk-empty')!;

  if (filtered.length === 0) {
    listEl.hidden = true;
    emptyEl.hidden = false;
    return;
  }

  emptyEl.hidden = true;
  listEl.hidden = false;
  listEl.innerHTML = filtered
    .map((task) => {
      const done = task.status === 'completed';
      const over = isTaskOverdue(task);
      const site = task.websiteId ? siteMap.get(task.websiteId) : undefined;
      return `
        <article class="wm-card p-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div class="flex items-start gap-2.5 min-w-0 flex-1">
            <input type="checkbox" ${done ? 'checked' : ''} data-tk-toggle="${escapeHtml(task.id)}" aria-label="Toggle ${escapeHtml(task.title)}" class="mt-1 cursor-pointer shrink-0" />
            <div class="min-w-0 flex-1">
              <p class="text-sm font-medium m-0 break-words ${done ? 'line-through text-(--color-mute)' : 'text-(--color-ink)'}">${escapeHtml(task.title)}</p>
              ${task.description ? `<p class="text-xs text-(--color-body) m-0 mt-1 leading-relaxed break-words">${escapeHtml(task.description)}</p>` : ''}
              <div class="flex flex-wrap items-center gap-2 mt-2 text-xs text-(--color-mute)">
                ${priorityBadge(task.priority)}
                ${taskStatusBadge(task.status)}
                ${site ? `<a href="/websites/detail/?id=${encodeURIComponent(site.id)}" class="text-(--color-accent-ink) no-underline hover:underline">${escapeHtml(site.name)}</a>` : '<span>General</span>'}
                ${task.dueDate ? `<span class="${over ? 'text-(--color-danger) font-medium' : ''}">${over ? 'Overdue: ' : 'Due '}${escapeHtml(formatDate(task.dueDate, dateFormat))}</span>` : ''}
                ${done && task.completedAt ? `<span>Completed ${escapeHtml(formatDate(task.completedAt, dateFormat))}</span>` : ''}
              </div>
            </div>
          </div>
          <div class="flex items-center gap-1 shrink-0 pl-6 sm:pl-0">
            <button type="button" class="wm-btn wm-btn-ghost wm-btn-sm" data-tk-edit="${escapeHtml(task.id)}">Edit</button>
            <button type="button" class="wm-btn wm-btn-ghost wm-btn-sm text-(--color-danger)" data-tk-del="${escapeHtml(task.id)}">Delete</button>
          </div>
        </article>
      `;
    })
    .join('');

  bindTaskActions();
}

function bindTaskActions(): void {
  const dialog = document.getElementById('wm-task-dialog') as HTMLDialogElement;
  const form = document.getElementById('wm-task-form') as HTMLFormElement;
  const errEl = document.getElementById('wm-task-form-error') as HTMLElement;

  document.querySelectorAll<HTMLInputElement>('[data-tk-toggle]').forEach((cb) => {
    cb.addEventListener('change', async () => {
      try {
        const updated = await toggleTaskComplete(cb.dataset.tkToggle!);
        showToast(updated.status === 'completed' ? 'Task completed.' : 'Task reopened.', 'success');
        await reload();
      } catch (err) {
        showToast(errorMessage(err), 'error');
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-tk-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const task = allTasks.find((t) => t.id === btn.dataset.tkEdit);
      if (!task) return;
      errEl.hidden = true;
      (form.elements.namedItem('id') as HTMLInputElement).value = task.id;
      (form.elements.namedItem('title') as HTMLInputElement).value = task.title;
      (form.elements.namedItem('description') as HTMLTextAreaElement).value = task.description;
      (form.elements.namedItem('websiteId') as HTMLSelectElement).value = task.websiteId ?? '';
      (form.elements.namedItem('priority') as HTMLSelectElement).value = task.priority;
      (form.elements.namedItem('status') as HTMLSelectElement).value = task.status;
      (form.elements.namedItem('dueDate') as HTMLInputElement).value = task.dueDate;
      (document.getElementById('wm-task-dialog-title') as HTMLElement).textContent = 'Edit Task';
      openModal(dialog);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-tk-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const task = allTasks.find((t) => t.id === btn.dataset.tkDel);
      if (!task) return;
      const { confirmed } = await showConfirm({
        title: 'Delete task?',
        message: `"${task.title}" will be permanently removed.`,
        confirmLabel: 'Delete',
        destructive: true,
      });
      if (!confirmed) return;
      try {
        await deleteTask(task.id);
        showToast('Task deleted.', 'success');
        await reload();
      } catch (err) {
        showToast(errorMessage(err), 'error');
      }
    });
  });
}

async function reload(): Promise<void> {
  const [settings, tasks, sites] = await Promise.all([getSettings(), listTasks(), listWebsites()]);
  dateFormat = settings.dateFormat;
  allTasks = tasks;
  allWebsites = sites;
  syncWebsiteSelects();
  (document.getElementById('tk-loading') as HTMLElement).hidden = true;
  renderTasks();
}

export function initTasksPage(): void {
  const dialog = document.getElementById('wm-task-dialog') as HTMLDialogElement | null;
  const form = document.getElementById('wm-task-form') as HTMLFormElement | null;
  const errEl = document.getElementById('wm-task-form-error') as HTMLElement | null;
  bindModalBackdropClose(dialog);

  const openAdd = () => {
    if (!form || !dialog) return;
    form.reset();
    (form.elements.namedItem('id') as HTMLInputElement).value = '';
    if (errEl) errEl.hidden = true;
    (document.getElementById('wm-task-dialog-title') as HTMLElement).textContent = 'Add Task';
    openModal(dialog);
  };

  document.getElementById('tk-add-btn')?.addEventListener('click', openAdd);
  document.getElementById('tk-empty-add-btn')?.addEventListener('click', openAdd);
  document.getElementById('tk-search')?.addEventListener('input', renderTasks);
  document.getElementById('tk-filter-priority')?.addEventListener('change', renderTasks);
  document.getElementById('tk-filter-website')?.addEventListener('change', renderTasks);

  document.querySelectorAll<HTMLButtonElement>('[data-tk-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentView = btn.dataset.tkView as TaskViewFilter;
      document.querySelectorAll<HTMLButtonElement>('[data-tk-view]').forEach((b) => {
        b.setAttribute('aria-selected', String(b === btn));
      });
      renderTasks();
    });
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form) return;
    const fd = new FormData(form);
    const id = String(fd.get('id') ?? '').trim();
    const payload = {
      title: String(fd.get('title') ?? ''),
      description: String(fd.get('description') ?? ''),
      websiteId: String(fd.get('websiteId') ?? '') || null,
      priority: String(fd.get('priority') ?? 'medium') as Priority,
      status: String(fd.get('status') ?? 'todo') as TaskStatus,
      dueDate: String(fd.get('dueDate') ?? ''),
    };
    try {
      if (id) {
        await updateTask(id, payload);
        showToast('Task updated.', 'success');
      } else {
        await createTask(payload);
        showToast('Task added.', 'success');
      }
      closeModal(dialog);
      await reload();
    } catch (err) {
      if (errEl) {
        errEl.textContent = errorMessage(err);
        errEl.hidden = false;
      }
    }
  });

  reload();
}
