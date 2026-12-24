import type { DateFormat, Priority, Task, TaskStatus, WebsiteStatus } from '../types/models';

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function todayDateString(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function escapeHtml(input: string): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isValidSafeUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeHref(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDate(value: string | null | undefined, format: DateFormat = 'MMM D, YYYY'): string {
  if (!value) return '—';
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  let y: number;
  let m: number;
  let d: number;

  if (dateOnly) {
    y = Number(dateOnly[1]);
    m = Number(dateOnly[2]);
    d = Number(dateOnly[3]);
  } else {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return '—';
    y = parsed.getFullYear();
    m = parsed.getMonth() + 1;
    d = parsed.getDate();
  }

  const mm = String(m).padStart(2, '0');
  const dd = String(d).padStart(2, '0');

  switch (format) {
    case 'YYYY-MM-DD':
      return `${y}-${mm}-${dd}`;
    case 'DD/MM/YYYY':
      return `${dd}/${mm}/${y}`;
    case 'MM/DD/YYYY':
      return `${mm}/${dd}/${y}`;
    case 'MMM D, YYYY':
    default:
      return `${MONTHS_SHORT[m - 1]} ${d}, ${y}`;
  }
}

export function formatRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '—';
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return formatDate(iso, 'MMM D, YYYY');
}

export function isTaskOverdue(task: Pick<Task, 'status' | 'dueDate'>, today: string = todayDateString()): boolean {
  if (task.status === 'completed' || !task.dueDate) return false;
  return task.dueDate < today;
}

export function isTaskDueToday(task: Pick<Task, 'status' | 'dueDate'>, today: string = todayDateString()): boolean {
  if (task.status === 'completed' || !task.dueDate) return false;
  return task.dueDate === today;
}

export function isTaskUpcoming(task: Pick<Task, 'status' | 'dueDate'>, today: string = todayDateString()): boolean {
  if (task.status === 'completed' || !task.dueDate) return false;
  return task.dueDate > today;
}

export function priorityRank(priority: Priority): number {
  switch (priority) {
    case 'urgent': return 4;
    case 'high': return 3;
    case 'medium': return 2;
    case 'low': return 1;
  }
}

export function statusLabel(status: WebsiteStatus): string {
  const map: Record<WebsiteStatus, string> = {
    planning: 'Planning',
    development: 'Development',
    testing: 'Testing',
    live: 'Live',
    paused: 'Paused',
    archived: 'Archived',
  };
  return map[status];
}

export function taskStatusLabel(status: TaskStatus): string {
  const map: Record<TaskStatus, string> = {
    todo: 'To do',
    in_progress: 'In progress',
    completed: 'Completed',
  };
  return map[status];
}

export function priorityLabel(priority: Priority): string {
  const map: Record<Priority, string> = {
    low: 'Low',
    medium: 'Medium',
    high: 'High',
    urgent: 'Urgent',
  };
  return map[priority];
}

export function parseTags(input: string): string[] {
  return Array.from(
    new Set(
      input
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean)
    )
  ).slice(0, 12);
}

/**
 * Lightweight, XSS-safe Markdown renderer.
 * Escapes ALL raw HTML first before transforming headings, bold, italic,
 * inline code, safe http(s) links, and unordered/ordered lists.
 */
export function renderSafeMarkdown(raw: string): string {
  const lines = escapeHtml(raw ?? '').replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) { out.push('</ul>'); inUl = false; }
    if (inOl) { out.push('</ol>'); inOl = false; }
  };

  const inline = (text: string): string => {
    return text
      .replace(/`([^`]+)`/g, '<code class="px-1 py-0.5 rounded bg-(--color-surface-muted) font-mono text-[0.875em]">$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|\s)\*([^*\n]+)\*/g, '$1<em>$2</em>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_m, label: string, url: string) => {
        const unescapedUrl = url.replace(/&amp;/g, '&');
        const safe = sanitizeHref(unescapedUrl);
        if (!safe) return label;
        return `<a href="${escapeHtml(safe)}" target="_blank" rel="noopener noreferrer" class="underline text-(--color-accent) hover:opacity-80">${label}</a>`;
      });
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      closeLists();
      continue;
    }

    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      closeLists();
      const level = headingMatch[1].length;
      const cls =
        level === 1
          ? 'text-lg font-semibold mt-4 mb-1.5 text-(--color-ink)'
          : level === 2
            ? 'text-base font-semibold mt-3.5 mb-1 text-(--color-ink)'
            : 'text-sm font-semibold mt-3 mb-1 text-(--color-ink)';
      out.push(`<h${level + 1} class="${cls}">${inline(headingMatch[2])}</h${level + 1}>`);
      continue;
    }

    const ulMatch = /^[-*]\s+(.+)$/.exec(trimmed);
    if (ulMatch) {
      if (inOl) { out.push('</ol>'); inOl = false; }
      if (!inUl) { out.push('<ul class="list-disc pl-5 my-2 space-y-1">'); inUl = true; }
      out.push(`<li>${inline(ulMatch[1])}</li>`);
      continue;
    }

    const olMatch = /^\d+\.\s+(.+)$/.exec(trimmed);
    if (olMatch) {
      if (inUl) { out.push('</ul>'); inUl = false; }
      if (!inOl) { out.push('<ol class="list-decimal pl-5 my-2 space-y-1">'); inOl = true; }
      out.push(`<li>${inline(olMatch[1])}</li>`);
      continue;
    }

    closeLists();
    out.push(`<p class="my-1.5 leading-relaxed">${inline(trimmed)}</p>`);
  }

  closeLists();
  return out.join('\n') || '<p class="text-(--color-mute) italic">No content.</p>';
}

export function normalizeDomain(input: string): string {
  return input
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .toLowerCase();
}
