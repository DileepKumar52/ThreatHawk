import type { ActivityRecord, DateFormat, Website } from '../../types/models';
import { listAllActivities } from '../services/activities';
import { getSettings } from '../services/settings';
import { listWebsites } from '../services/websites';
import { errorMessage, showToast } from '../ui/dom';
import { escapeHtml, formatDate, formatRelativeTime } from '../utils';

let allActivities: ActivityRecord[] = [];
let allWebsites: Website[] = [];
let dateFormat: DateFormat = 'MMM D, YYYY';

function matchesDateFilter(iso: string, range: string): boolean {
  if (range === 'all') return true;
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return false;
  const now = new Date();
  if (range === 'today') {
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return ts >= startOfDay;
  }
  const days = range === '7d' ? 7 : 30;
  return Date.now() - ts <= days * 24 * 60 * 60 * 1000;
}

function renderActivities(): void {
  const siteFilter = (document.getElementById('act-filter-website') as HTMLSelectElement).value;
  const dateFilter = (document.getElementById('act-filter-date') as HTMLSelectElement).value;
  const siteMap = new Map(allWebsites.map((w) => [w.id, w]));

  const filtered = allActivities.filter((a) => {
    if (siteFilter !== 'all' && a.websiteId !== siteFilter) return false;
    return matchesDateFilter(a.createdAt, dateFilter);
  });

  const countEl = document.getElementById('act-count')!;
  countEl.textContent = `${filtered.length} ${filtered.length === 1 ? 'event' : 'events'}`;

  const empty = document.getElementById('act-empty')!;
  const list = document.getElementById('act-list')!;

  if (filtered.length === 0) {
    list.hidden = true;
    empty.hidden = false;
    return;
  }

  empty.hidden = true;
  list.hidden = false;
  list.innerHTML = filtered
    .map((a) => {
      const site = a.websiteId ? siteMap.get(a.websiteId) : undefined;
      const changesHtml =
        a.changes && a.changes.length > 0
          ? `<div class="flex flex-wrap gap-1.5 mt-1.5">
              ${a.changes
                .map(
                  (c) =>
                    `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-(--color-surface-muted) text-[11px] text-(--color-body)">
                      <strong class="font-medium text-(--color-ink)">${escapeHtml(c.field)}:</strong>
                      <span>${escapeHtml(c.from)}</span>
                      <span aria-hidden="true">→</span>
                      <span class="text-(--color-ink)">${escapeHtml(c.to)}</span>
                    </span>`
                )
                .join('')}
            </div>`
          : '';

      return `
        <div class="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-2 border-b border-(--color-border) last:border-b-0">
          <div class="min-w-0 flex-1">
            <p class="text-sm text-(--color-ink) m-0 leading-snug">${escapeHtml(a.summary)}</p>
            ${changesHtml}
            <div class="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-(--color-mute)">
              <span class="wm-badge wm-status-planning">${escapeHtml(a.entityType)}</span>
              ${site ? `<a href="/websites/detail/?id=${encodeURIComponent(site.id)}" class="text-(--color-accent-ink) no-underline hover:underline">${escapeHtml(site.name)}</a>` : ''}
            </div>
          </div>
          <div class="text-xs text-(--color-mute) shrink-0 sm:text-right tabular-nums">
            <div>${escapeHtml(formatRelativeTime(a.createdAt))}</div>
            <div class="text-[11px]">${escapeHtml(formatDate(a.createdAt, dateFormat))}</div>
          </div>
        </div>
      `;
    })
    .join('');
}

export async function initActivityPage(): Promise<void> {
  try {
    const [settings, activities, websites] = await Promise.all([
      getSettings(),
      listAllActivities(),
      listWebsites(),
    ]);
    dateFormat = settings.dateFormat;
    allActivities = activities;
    allWebsites = websites;

    const sel = document.getElementById('act-filter-website') as HTMLSelectElement;
    sel.innerHTML = `<option value="all">All websites &amp; general</option>${websites
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((w) => `<option value="${escapeHtml(w.id)}">${escapeHtml(w.name)}</option>`)
      .join('')}`;

    sel.addEventListener('change', renderActivities);
    document.getElementById('act-filter-date')?.addEventListener('change', renderActivities);

    (document.getElementById('act-loading') as HTMLElement).hidden = true;
    renderActivities();
  } catch (err) {
    (document.getElementById('act-loading') as HTMLElement).hidden = true;
    showToast(errorMessage(err), 'error');
  }
}
