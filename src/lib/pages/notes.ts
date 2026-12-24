import type { DateFormat, NoteRecord, Website } from '../../types/models';
import { deleteNote, listNotes, saveNote } from '../services/notes';
import { getSettings } from '../services/settings';
import { listWebsites } from '../services/websites';
import { bindModalBackdropClose, closeModal, errorMessage, openModal, showConfirm, showToast } from '../ui/dom';
import { escapeHtml, formatDate, renderSafeMarkdown } from '../utils';

let allNotes: NoteRecord[] = [];
let allWebsites: Website[] = [];
let dateFormat: DateFormat = 'MMM D, YYYY';

function syncSiteSelects(): void {
  const filterSel = document.getElementById('nt-filter-site') as HTMLSelectElement;
  const formSel = document.getElementById('nf-site') as HTMLSelectElement;
  const prevFilter = filterSel.value;
  const opts = allWebsites
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((w) => `<option value="${escapeHtml(w.id)}">${escapeHtml(w.name)}</option>`)
    .join('');
  filterSel.innerHTML = `<option value="all">All websites + general</option><option value="__general__">General notes only</option>${opts}`;
  formSel.innerHTML = `<option value="">General note</option>${opts}`;
  filterSel.value = prevFilter || 'all';
}

function renderNotes(): void {
  const search = (document.getElementById('nt-search') as HTMLInputElement).value.trim().toLowerCase();
  const siteFilter = (document.getElementById('nt-filter-site') as HTMLSelectElement).value;
  const siteMap = new Map(allWebsites.map((w) => [w.id, w]));

  const filtered = allNotes.filter((n) => {
    if (siteFilter === '__general__' && n.websiteId !== null) return false;
    if (siteFilter !== 'all' && siteFilter !== '__general__' && n.websiteId !== siteFilter) return false;
    if (!search) return true;
    const hay = `${n.title} ${n.content} ${n.tags.join(' ')}`.toLowerCase();
    return hay.includes(search);
  });

  const grid = document.getElementById('nt-grid')!;
  const empty = document.getElementById('nt-empty')!;

  if (filtered.length === 0) {
    grid.hidden = true;
    empty.hidden = false;
    return;
  }

  empty.hidden = true;
  grid.hidden = false;
  grid.innerHTML = filtered
    .map((n) => {
      const site = n.websiteId ? siteMap.get(n.websiteId) : undefined;
      return `
        <article class="wm-card p-4 flex flex-col gap-3">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <h2 class="text-base font-semibold m-0 break-words">${escapeHtml(n.title)}</h2>
              <div class="flex flex-wrap items-center gap-2 mt-1 text-xs text-(--color-mute)">
                ${site ? `<a href="/websites/detail/?id=${encodeURIComponent(site.id)}" class="text-(--color-accent-ink) no-underline hover:underline">${escapeHtml(site.name)}</a>` : '<span>General</span>'}
                <span>• Updated ${escapeHtml(formatDate(n.updatedAt, dateFormat))}</span>
              </div>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button type="button" class="wm-btn wm-btn-ghost wm-btn-sm" data-nt-edit="${escapeHtml(n.id)}">Edit</button>
              <button type="button" class="wm-btn wm-btn-ghost wm-btn-sm text-(--color-danger)" data-nt-del="${escapeHtml(n.id)}">Delete</button>
            </div>
          </div>

          <div class="text-sm text-(--color-body) border-t border-(--color-border) pt-2 max-h-60 overflow-y-auto">
            ${renderSafeMarkdown(n.content)}
          </div>

          ${
            n.tags.length
              ? `<div class="flex flex-wrap gap-1.5 pt-1">${n.tags
                  .map((t) => `<span class="wm-badge wm-status-planning">#${escapeHtml(t)}</span>`)
                  .join('')}</div>`
              : ''
          }
        </article>
      `;
    })
    .join('');

  bindNoteActions();
}

function bindNoteActions(): void {
  const dialog = document.getElementById('wm-note-dialog') as HTMLDialogElement;
  const form = document.getElementById('wm-note-form') as HTMLFormElement;
  const errEl = document.getElementById('wm-note-err') as HTMLElement;

  document.querySelectorAll<HTMLButtonElement>('[data-nt-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const note = allNotes.find((n) => n.id === btn.dataset.ntEdit);
      if (!note) return;
      errEl.hidden = true;
      (form.elements.namedItem('id') as HTMLInputElement).value = note.id;
      (form.elements.namedItem('title') as HTMLInputElement).value = note.title;
      (form.elements.namedItem('websiteId') as HTMLSelectElement).value = note.websiteId ?? '';
      (form.elements.namedItem('tags') as HTMLInputElement).value = note.tags.join(', ');
      (form.elements.namedItem('content') as HTMLTextAreaElement).value = note.content;
      (document.getElementById('wm-note-dialog-title') as HTMLElement).textContent = 'Edit Note';
      openModal(dialog);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-nt-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const note = allNotes.find((n) => n.id === btn.dataset.ntDel);
      if (!note) return;
      const { confirmed } = await showConfirm({
        title: 'Delete note?',
        message: `"${note.title}" will be permanently removed.`,
        confirmLabel: 'Delete',
        destructive: true,
      });
      if (!confirmed) return;
      try {
        await deleteNote(note.id);
        showToast('Note deleted.', 'success');
        await reload();
      } catch (err) {
        showToast(errorMessage(err), 'error');
      }
    });
  });
}

async function reload(): Promise<void> {
  const [settings, notes, sites] = await Promise.all([getSettings(), listNotes(), listWebsites()]);
  dateFormat = settings.dateFormat;
  allNotes = notes;
  allWebsites = sites;
  syncSiteSelects();
  (document.getElementById('nt-loading') as HTMLElement).hidden = true;
  renderNotes();
}

export function initNotesPage(): void {
  const dialog = document.getElementById('wm-note-dialog') as HTMLDialogElement | null;
  const form = document.getElementById('wm-note-form') as HTMLFormElement | null;
  const errEl = document.getElementById('wm-note-err') as HTMLElement | null;
  bindModalBackdropClose(dialog);

  const openAdd = () => {
    if (!form || !dialog) return;
    form.reset();
    (form.elements.namedItem('id') as HTMLInputElement).value = '';
    if (errEl) errEl.hidden = true;
    (document.getElementById('wm-note-dialog-title') as HTMLElement).textContent = 'New Note';
    openModal(dialog);
  };

  document.getElementById('nt-add-btn')?.addEventListener('click', openAdd);
  document.getElementById('nt-empty-add-btn')?.addEventListener('click', openAdd);
  document.getElementById('nt-search')?.addEventListener('input', renderNotes);
  document.getElementById('nt-filter-site')?.addEventListener('change', renderNotes);

  document.querySelectorAll<HTMLButtonElement>('[data-md-insert]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const textarea = document.getElementById('nf-content') as HTMLTextAreaElement;
      const snippet = btn.dataset.mdInsert ?? '';
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      textarea.setRangeText(snippet, start, end, 'end');
      textarea.focus();
    });
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form) return;
    const fd = new FormData(form);
    const id = String(fd.get('id') ?? '').trim() || undefined;
    try {
      await saveNote(
        {
          title: String(fd.get('title') ?? ''),
          websiteId: String(fd.get('websiteId') ?? '') || null,
          tags: String(fd.get('tags') ?? ''),
          content: String(fd.get('content') ?? ''),
        },
        id
      );
      closeModal(dialog);
      showToast(id ? 'Note updated.' : 'Note created.', 'success');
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
