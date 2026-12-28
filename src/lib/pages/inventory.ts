import type { DateFormat, DomainRecord, InfrastructureRecord, RepositoryRecord, Website } from '../../types/models';
import {
  deleteDomain,
  deleteInfrastructure,
  deleteRepository,
  listDomains,
  listInfrastructure,
  listRepositories,
  saveDomain,
  saveInfrastructure,
  saveRepository,
} from '../services/inventory';
import { getSettings } from '../services/settings';
import { listWebsites } from '../services/websites';
import { bindModalBackdropClose, closeModal, errorMessage, openModal, showConfirm, showToast } from '../ui/dom';
import { escapeHtml, formatDate, sanitizeHref } from '../utils';

type InvTab = 'domains' | 'infrastructure' | 'repositories' | 'stack';

let activeTab: InvTab = 'domains';
let dateFormat: DateFormat = 'MMM D, YYYY';
let websites: Website[] = [];
let domains: DomainRecord[] = [];
let infrastructure: InfrastructureRecord[] = [];
let repositories: RepositoryRecord[] = [];

function siteLink(siteId: string | null, siteMap: Map<string, Website>): string {
  if (!siteId) return '<span class="text-(--color-mute)">—</span>';
  const site = siteMap.get(siteId);
  if (!site) return '<span class="text-(--color-mute)">—</span>';
  return `<a href="/websites/detail/?id=${encodeURIComponent(site.id)}" class="text-(--color-accent-ink) no-underline hover:underline">${escapeHtml(site.name)}</a>`;
}

function syncSiteSelects(): void {
  const opts = `<option value="">None (unassigned)</option>${websites
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((w) => `<option value="${escapeHtml(w.id)}">${escapeHtml(w.name)}</option>`)
    .join('')}`;
  document.querySelectorAll<HTMLSelectElement>('[data-inv-site-select]').forEach((sel) => {
    const prev = sel.value;
    sel.innerHTML = opts;
    sel.value = prev;
  });
}

function renderPanel(): void {
  const panel = document.getElementById('inv-panel')!;
  const addBtn = document.getElementById('inv-add-btn') as HTMLButtonElement;
  const addLabel = document.getElementById('inv-add-label') as HTMLElement;
  const siteMap = new Map(websites.map((w) => [w.id, w]));

  if (activeTab === 'domains') {
    addBtn.hidden = false;
    addLabel.textContent = 'Add Domain';
    panel.innerHTML = domains.length
      ? `
      <div class="wm-card wm-table-wrap">
        <table class="wm-table">
          <thead><tr><th>Domain</th><th>Website</th><th>Registrar</th><th>Purchase</th><th>Renewal</th><th>Auto-renew</th><th></th></tr></thead>
          <tbody>
            ${domains
              .map(
                (d) => `
              <tr>
                <td class="font-medium text-(--color-ink)">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span>${escapeHtml(d.domainName)}</span>
                    ${d.isPrimary ? '<span class="wm-badge wm-status-development">Primary</span>' : ''}
                  </div>
                </td>
                <td>${siteLink(d.websiteId, siteMap)}</td>
                <td>${escapeHtml(d.registrar || '—')}</td>
                <td class="tabular-nums">${escapeHtml(formatDate(d.purchaseDate, dateFormat))}</td>
                <td class="tabular-nums">${escapeHtml(formatDate(d.renewalDate, dateFormat))}</td>
                <td>${d.autoRenew ? 'Yes' : 'No'}</td>
                <td class="text-right whitespace-nowrap">
                  <button type="button" class="wm-btn wm-btn-ghost wm-btn-sm" data-dom-edit="${escapeHtml(d.id)}">Edit</button>
                  <button type="button" class="wm-btn wm-btn-ghost wm-btn-sm text-(--color-danger)" data-dom-del="${escapeHtml(d.id)}">Delete</button>
                </td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>`
      : `<div class="wm-card p-8 text-center text-sm text-(--color-mute)">No domain records yet. Click “Add Domain” to record your first domain.</div>`;
  } else if (activeTab === 'infrastructure') {
    addBtn.hidden = false;
    addLabel.textContent = 'Add Hosting Record';
    panel.innerHTML = infrastructure.length
      ? `
      <div class="wm-card wm-table-wrap">
        <table class="wm-table">
          <thead><tr><th>Name</th><th>Website</th><th>Host</th><th>Platform</th><th>URLs</th><th></th></tr></thead>
          <tbody>
            ${infrastructure
              .map((r) => {
                const prod = sanitizeHref(r.productionUrl);
                const prev = sanitizeHref(r.previewUrl);
                const links = [
                  prod ? `<a href="${escapeHtml(prod)}" target="_blank" rel="noopener noreferrer" class="text-(--color-accent-ink) no-underline hover:underline">Prod ↗</a>` : '',
                  prev ? `<a href="${escapeHtml(prev)}" target="_blank" rel="noopener noreferrer" class="text-(--color-accent-ink) no-underline hover:underline">Preview ↗</a>` : '',
                ].filter(Boolean).join(' · ') || '—';
                return `
                  <tr>
                    <td class="font-medium text-(--color-ink)">${escapeHtml(r.name)}</td>
                    <td>${siteLink(r.websiteId, siteMap)}</td>
                    <td>${escapeHtml(r.hostingProvider || '—')}</td>
                    <td>${escapeHtml(r.deploymentPlatform || '—')}</td>
                    <td class="whitespace-nowrap">${links}</td>
                    <td class="text-right whitespace-nowrap">
                      <button type="button" class="wm-btn wm-btn-ghost wm-btn-sm" data-inf-edit="${escapeHtml(r.id)}">Edit</button>
                      <button type="button" class="wm-btn wm-btn-ghost wm-btn-sm text-(--color-danger)" data-inf-del="${escapeHtml(r.id)}">Delete</button>
                    </td>
                  </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>`
      : `<div class="wm-card p-8 text-center text-sm text-(--color-mute)">No hosting or deployment records yet.</div>`;
  } else if (activeTab === 'repositories') {
    addBtn.hidden = false;
    addLabel.textContent = 'Add Repository';
    panel.innerHTML = repositories.length
      ? `
      <div class="wm-card wm-table-wrap">
        <table class="wm-table">
          <thead><tr><th>Repository</th><th>Website</th><th>Branch</th><th>Link</th><th></th></tr></thead>
          <tbody>
            ${repositories
              .map((r) => {
                const href = sanitizeHref(r.url);
                return `
                  <tr>
                    <td class="font-medium text-(--color-ink)">${escapeHtml(r.name)}</td>
                    <td>${siteLink(r.websiteId, siteMap)}</td>
                    <td><code class="text-xs px-1.5 py-0.5 rounded bg-(--color-surface-muted)">${escapeHtml(r.defaultBranch)}</code></td>
                    <td>${href ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" class="text-(--color-accent-ink) no-underline hover:underline">Open ↗</a>` : '—'}</td>
                    <td class="text-right whitespace-nowrap">
                      <button type="button" class="wm-btn wm-btn-ghost wm-btn-sm" data-rep-edit="${escapeHtml(r.id)}">Edit</button>
                      <button type="button" class="wm-btn wm-btn-ghost wm-btn-sm text-(--color-danger)" data-rep-del="${escapeHtml(r.id)}">Delete</button>
                    </td>
                  </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>`
      : `<div class="wm-card p-8 text-center text-sm text-(--color-mute)">No repositories recorded yet.</div>`;
  } else {
    addBtn.hidden = true;
    const rows = websites.slice().sort((a, b) => a.name.localeCompare(b.name));
    panel.innerHTML = rows.length
      ? `
      <div class="wm-card wm-table-wrap">
        <table class="wm-table">
          <thead><tr><th>Website</th><th>Framework</th><th>Language</th><th>CSS</th><th>Database</th><th>Libraries</th></tr></thead>
          <tbody>
            ${rows
              .map(
                (w) => `
              <tr>
                <td class="font-medium"><a href="/websites/detail/?id=${encodeURIComponent(w.id)}" class="text-(--color-accent-ink) no-underline hover:underline">${escapeHtml(w.name)}</a></td>
                <td>${escapeHtml(w.framework || '—')}</td>
                <td>${escapeHtml(w.language || '—')}</td>
                <td>${escapeHtml(w.cssFramework || '—')}</td>
                <td>${escapeHtml(w.database || '—')}</td>
                <td>${escapeHtml(w.importantLibraries || '—')}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
      <p class="text-xs text-(--color-mute) mt-2">Technology stack values are synced directly from each website's Technical Details.</p>`
      : `<div class="wm-card p-8 text-center text-sm text-(--color-mute)">Add a website first to view its technology stack here.</div>`;
  }

  bindRowActions();
}

function bindRowActions(): void {
  const domDialog = document.getElementById('wm-domain-dialog') as HTMLDialogElement;
  const domForm = document.getElementById('wm-domain-form') as HTMLFormElement;
  const infDialog = document.getElementById('wm-infra-dialog') as HTMLDialogElement;
  const infForm = document.getElementById('wm-infra-form') as HTMLFormElement;
  const repDialog = document.getElementById('wm-repo-dialog') as HTMLDialogElement;
  const repForm = document.getElementById('wm-repo-form') as HTMLFormElement;

  document.querySelectorAll<HTMLButtonElement>('[data-dom-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const d = domains.find((x) => x.id === btn.dataset.domEdit);
      if (!d) return;
      (document.getElementById('wm-domain-err') as HTMLElement).hidden = true;
      (domForm.elements.namedItem('id') as HTMLInputElement).value = d.id;
      (domForm.elements.namedItem('domainName') as HTMLInputElement).value = d.domainName;
      (domForm.elements.namedItem('websiteId') as HTMLSelectElement).value = d.websiteId ?? '';
      (domForm.elements.namedItem('registrar') as HTMLInputElement).value = d.registrar;
      (domForm.elements.namedItem('purchaseDate') as HTMLInputElement).value = d.purchaseDate;
      (domForm.elements.namedItem('renewalDate') as HTMLInputElement).value = d.renewalDate;
      (domForm.elements.namedItem('autoRenew') as HTMLInputElement).checked = d.autoRenew;
      (domForm.elements.namedItem('notes') as HTMLTextAreaElement).value = d.notes;
      (document.getElementById('wm-domain-title') as HTMLElement).textContent = 'Edit Domain';
      openModal(domDialog);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-dom-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const { confirmed } = await showConfirm({ title: 'Delete domain?', message: 'This domain record will be removed.', confirmLabel: 'Delete', destructive: true });
      if (!confirmed) return;
      try { await deleteDomain(btn.dataset.domDel!); showToast('Domain deleted.', 'success'); await reload(); }
      catch (err) { showToast(errorMessage(err), 'error'); }
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-inf-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const r = infrastructure.find((x) => x.id === btn.dataset.infEdit);
      if (!r) return;
      (document.getElementById('wm-infra-err') as HTMLElement).hidden = true;
      (infForm.elements.namedItem('id') as HTMLInputElement).value = r.id;
      (infForm.elements.namedItem('name') as HTMLInputElement).value = r.name;
      (infForm.elements.namedItem('websiteId') as HTMLSelectElement).value = r.websiteId ?? '';
      (infForm.elements.namedItem('hostingProvider') as HTMLInputElement).value = r.hostingProvider;
      (infForm.elements.namedItem('deploymentPlatform') as HTMLInputElement).value = r.deploymentPlatform;
      (infForm.elements.namedItem('productionUrl') as HTMLInputElement).value = r.productionUrl;
      (infForm.elements.namedItem('previewUrl') as HTMLInputElement).value = r.previewUrl;
      (infForm.elements.namedItem('notes') as HTMLTextAreaElement).value = r.notes;
      (document.getElementById('wm-infra-title') as HTMLElement).textContent = 'Edit Hosting Record';
      openModal(infDialog);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-inf-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const { confirmed } = await showConfirm({ title: 'Delete hosting record?', message: 'This hosting record will be removed.', confirmLabel: 'Delete', destructive: true });
      if (!confirmed) return;
      try { await deleteInfrastructure(btn.dataset.infDel!); showToast('Record deleted.', 'success'); await reload(); }
      catch (err) { showToast(errorMessage(err), 'error'); }
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-rep-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const r = repositories.find((x) => x.id === btn.dataset.repEdit);
      if (!r) return;
      (document.getElementById('wm-repo-err') as HTMLElement).hidden = true;
      (repForm.elements.namedItem('id') as HTMLInputElement).value = r.id;
      (repForm.elements.namedItem('name') as HTMLInputElement).value = r.name;
      (repForm.elements.namedItem('url') as HTMLInputElement).value = r.url;
      (repForm.elements.namedItem('defaultBranch') as HTMLInputElement).value = r.defaultBranch;
      (repForm.elements.namedItem('websiteId') as HTMLSelectElement).value = r.websiteId ?? '';
      (repForm.elements.namedItem('notes') as HTMLTextAreaElement).value = r.notes;
      (document.getElementById('wm-repo-title') as HTMLElement).textContent = 'Edit Repository';
      openModal(repDialog);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-rep-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const { confirmed } = await showConfirm({ title: 'Delete repository?', message: 'This repository record will be removed.', confirmLabel: 'Delete', destructive: true });
      if (!confirmed) return;
      try { await deleteRepository(btn.dataset.repDel!); showToast('Repository deleted.', 'success'); await reload(); }
      catch (err) { showToast(errorMessage(err), 'error'); }
    });
  });
}

async function reload(): Promise<void> {
  const [settings, sites, doms, infra, repos] = await Promise.all([
    getSettings(), listWebsites(), listDomains(), listInfrastructure(), listRepositories(),
  ]);
  dateFormat = settings.dateFormat;
  websites = sites;
  domains = doms;
  infrastructure = infra;
  repositories = repos;
  syncSiteSelects();
  (document.getElementById('inv-loading') as HTMLElement).hidden = true;
  (document.getElementById('inv-panel') as HTMLElement).hidden = false;
  renderPanel();
}

export function initInventoryPage(): void {
  const domDialog = document.getElementById('wm-domain-dialog') as HTMLDialogElement;
  const infDialog = document.getElementById('wm-infra-dialog') as HTMLDialogElement;
  const repDialog = document.getElementById('wm-repo-dialog') as HTMLDialogElement;
  bindModalBackdropClose(domDialog);
  bindModalBackdropClose(infDialog);
  bindModalBackdropClose(repDialog);

  document.querySelectorAll<HTMLButtonElement>('[data-inv-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.invTab as InvTab;
      document.querySelectorAll<HTMLButtonElement>('[data-inv-tab]').forEach((b) => {
        b.setAttribute('aria-selected', String(b === btn));
      });
      renderPanel();
    });
  });

  document.getElementById('inv-add-btn')?.addEventListener('click', () => {
    if (activeTab === 'domains') {
      const f = document.getElementById('wm-domain-form') as HTMLFormElement;
      f.reset(); (f.elements.namedItem('id') as HTMLInputElement).value = '';
      (document.getElementById('wm-domain-err') as HTMLElement).hidden = true;
      (document.getElementById('wm-domain-title') as HTMLElement).textContent = 'Add Domain';
      openModal(domDialog);
    } else if (activeTab === 'infrastructure') {
      const f = document.getElementById('wm-infra-form') as HTMLFormElement;
      f.reset(); (f.elements.namedItem('id') as HTMLInputElement).value = '';
      (document.getElementById('wm-infra-err') as HTMLElement).hidden = true;
      (document.getElementById('wm-infra-title') as HTMLElement).textContent = 'Add Hosting Record';
      openModal(infDialog);
    } else if (activeTab === 'repositories') {
      const f = document.getElementById('wm-repo-form') as HTMLFormElement;
      f.reset(); (f.elements.namedItem('id') as HTMLInputElement).value = '';
      (document.getElementById('wm-repo-err') as HTMLElement).hidden = true;
      (document.getElementById('wm-repo-title') as HTMLElement).textContent = 'Add Repository';
      openModal(repDialog);
    }
  });

  document.getElementById('wm-domain-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target as HTMLFormElement;
    const fd = new FormData(f);
    const id = String(fd.get('id') ?? '').trim() || undefined;
    try {
      await saveDomain({
        domainName: String(fd.get('domainName') ?? ''),
        websiteId: String(fd.get('websiteId') ?? '') || null,
        registrar: String(fd.get('registrar') ?? ''),
        purchaseDate: String(fd.get('purchaseDate') ?? ''),
        renewalDate: String(fd.get('renewalDate') ?? ''),
        autoRenew: fd.get('autoRenew') === 'on',
        notes: String(fd.get('notes') ?? ''),
      }, id);
      closeModal(domDialog);
      showToast(id ? 'Domain updated.' : 'Domain added.', 'success');
      await reload();
    } catch (err) {
      const el = document.getElementById('wm-domain-err')!;
      el.textContent = errorMessage(err); el.hidden = false;
    }
  });

  document.getElementById('wm-infra-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target as HTMLFormElement;
    const fd = new FormData(f);
    const id = String(fd.get('id') ?? '').trim() || undefined;
    try {
      await saveInfrastructure({
        name: String(fd.get('name') ?? ''),
        websiteId: String(fd.get('websiteId') ?? '') || null,
        hostingProvider: String(fd.get('hostingProvider') ?? ''),
        deploymentPlatform: String(fd.get('deploymentPlatform') ?? ''),
        productionUrl: String(fd.get('productionUrl') ?? ''),
        previewUrl: String(fd.get('previewUrl') ?? ''),
        notes: String(fd.get('notes') ?? ''),
      }, id);
      closeModal(infDialog);
      showToast(id ? 'Hosting record updated.' : 'Hosting record added.', 'success');
      await reload();
    } catch (err) {
      const el = document.getElementById('wm-infra-err')!;
      el.textContent = errorMessage(err); el.hidden = false;
    }
  });

  document.getElementById('wm-repo-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target as HTMLFormElement;
    const fd = new FormData(f);
    const id = String(fd.get('id') ?? '').trim() || undefined;
    try {
      await saveRepository({
        name: String(fd.get('name') ?? ''),
        url: String(fd.get('url') ?? ''),
        defaultBranch: String(fd.get('defaultBranch') ?? 'main'),
        websiteId: String(fd.get('websiteId') ?? '') || null,
        notes: String(fd.get('notes') ?? ''),
      }, id);
      closeModal(repDialog);
      showToast(id ? 'Repository updated.' : 'Repository added.', 'success');
      await reload();
    } catch (err) {
      const el = document.getElementById('wm-repo-err')!;
      el.textContent = errorMessage(err); el.hidden = false;
    }
  });

  reload();
}
