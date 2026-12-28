import type { ActivityChange, Priority, Website, WebsiteCategory, WebsiteStatus } from '../../types/models';
import { deleteRecord, getAll, getById, putRecord, runInTransaction } from '../db/database';
import { generateId, isValidSafeUrl, normalizeDomain, nowIso, statusLabel } from '../utils';
import { logActivity } from './activities';
import { syncPrimaryDomainForWebsite } from './inventory';

export interface WebsiteInput {
  name: string;
  primaryDomain?: string;
  description?: string;
  category?: WebsiteCategory;
  status?: WebsiteStatus;
  priority?: Priority;
  nextAction?: string;
  progress?: number;
  startDate?: string;
  launchDate?: string;
  framework?: string;
  language?: string;
  cssFramework?: string;
  database?: string;
  importantLibraries?: string;
  hostingProvider?: string;
  deploymentPlatform?: string;
  domainRegistrar?: string;
  dnsProvider?: string;
  githubRepoUrl?: string;
  productionUrl?: string;
  previewUrl?: string;
}

export interface LinkedCounts {
  tasks: number;
  notes: number;
  domains: number;
  infrastructure: number;
  repositories: number;
}

export function validateWebsiteInput(input: WebsiteInput): string[] {
  const errors: string[] = [];
  if (!input.name || !input.name.trim()) {
    errors.push('Website name is required.');
  }
  if (input.githubRepoUrl && !isValidSafeUrl(input.githubRepoUrl)) {
    errors.push('GitHub repository URL must start with http:// or https://.');
  }
  if (input.productionUrl && !isValidSafeUrl(input.productionUrl)) {
    errors.push('Production URL must start with http:// or https://.');
  }
  if (input.previewUrl && !isValidSafeUrl(input.previewUrl)) {
    errors.push('Preview URL must start with http:// or https://.');
  }
  return errors;
}

export async function listWebsites(): Promise<Website[]> {
  return getAll('websites');
}

export async function getWebsite(id: string): Promise<Website | undefined> {
  return getById('websites', id);
}

export async function createWebsite(input: WebsiteInput): Promise<Website> {
  const errors = validateWebsiteInput(input);
  if (errors.length > 0) throw new Error(errors.join(' '));

  const ts = nowIso();
  const website: Website = {
    id: generateId(),
    name: input.name.trim(),
    primaryDomain: normalizeDomain(input.primaryDomain ?? ''),
    description: (input.description ?? '').trim(),
    category: input.category ?? 'micro-tool',
    status: input.status ?? 'planning',
    priority: input.priority ?? 'medium',
    nextAction: (input.nextAction ?? '').trim(),
    progress: Math.max(0, Math.min(100, Math.round(Number(input.progress ?? 0) || 0))),
    startDate: input.startDate ?? '',
    launchDate: input.launchDate ?? '',
    createdAt: ts,
    updatedAt: ts,
    framework: (input.framework ?? '').trim(),
    language: (input.language ?? '').trim(),
    cssFramework: (input.cssFramework ?? '').trim(),
    database: (input.database ?? '').trim(),
    importantLibraries: (input.importantLibraries ?? '').trim(),
    hostingProvider: (input.hostingProvider ?? '').trim(),
    deploymentPlatform: (input.deploymentPlatform ?? '').trim(),
    domainRegistrar: (input.domainRegistrar ?? '').trim(),
    dnsProvider: (input.dnsProvider ?? '').trim(),
    githubRepoUrl: (input.githubRepoUrl ?? '').trim(),
    productionUrl: (input.productionUrl ?? '').trim(),
    previewUrl: (input.previewUrl ?? '').trim(),
  };

  await putRecord('websites', website);
  if (website.primaryDomain) {
    await syncPrimaryDomainForWebsite({
      websiteId: website.id,
      previousPrimaryDomain: '',
      primaryDomain: website.primaryDomain,
      registrar: website.domainRegistrar,
    });
  }
  await logActivity({
    entityType: 'website',
    entityId: website.id,
    websiteId: website.id,
    action: 'created',
    summary: `Created website "${website.name}"`,
  });
  return website;
}

export async function updateWebsite(id: string, partial: Partial<WebsiteInput>): Promise<Website> {
  const existing = await getWebsite(id);
  if (!existing) throw new Error('Website not found.');

  const merged: WebsiteInput = { ...existing, ...partial };
  const errors = validateWebsiteInput(merged);
  if (errors.length > 0) throw new Error(errors.join(' '));

  const statusChanged = partial.status !== undefined && partial.status !== existing.status;
  const nextActionChanged =
    partial.nextAction !== undefined && partial.nextAction.trim() !== existing.nextAction;

  const updated: Website = {
    ...existing,
    name: (merged.name ?? existing.name).trim(),
    primaryDomain: normalizeDomain(merged.primaryDomain ?? existing.primaryDomain),
    description: (merged.description ?? '').trim(),
    category: merged.category ?? existing.category,
    status: merged.status ?? existing.status,
    priority: merged.priority ?? existing.priority,
    nextAction: (merged.nextAction ?? '').trim(),
    progress: Math.max(0, Math.min(100, Math.round(Number(merged.progress ?? existing.progress) || 0))),
    startDate: merged.startDate ?? existing.startDate,
    launchDate: merged.launchDate ?? existing.launchDate,
    framework: (merged.framework ?? '').trim(),
    language: (merged.language ?? '').trim(),
    cssFramework: (merged.cssFramework ?? '').trim(),
    database: (merged.database ?? '').trim(),
    importantLibraries: (merged.importantLibraries ?? '').trim(),
    hostingProvider: (merged.hostingProvider ?? '').trim(),
    deploymentPlatform: (merged.deploymentPlatform ?? '').trim(),
    domainRegistrar: (merged.domainRegistrar ?? '').trim(),
    dnsProvider: (merged.dnsProvider ?? '').trim(),
    githubRepoUrl: (merged.githubRepoUrl ?? '').trim(),
    productionUrl: (merged.productionUrl ?? '').trim(),
    previewUrl: (merged.previewUrl ?? '').trim(),
    updatedAt: nowIso(),
  };

  await putRecord('websites', updated);

  if (
    updated.primaryDomain !== existing.primaryDomain ||
    updated.domainRegistrar !== existing.domainRegistrar
  ) {
    await syncPrimaryDomainForWebsite({
      websiteId: updated.id,
      previousPrimaryDomain: existing.primaryDomain,
      primaryDomain: updated.primaryDomain,
      registrar: updated.domainRegistrar,
    });
  }

  const changes: ActivityChange[] = [];
  if (existing.status !== updated.status) {
    changes.push({ field: 'status', from: statusLabel(existing.status), to: statusLabel(updated.status) });
  }
  if (existing.nextAction !== updated.nextAction) {
    changes.push({ field: 'nextAction', from: existing.nextAction || '—', to: updated.nextAction || '—' });
  }
  if (existing.primaryDomain !== updated.primaryDomain) {
    changes.push({ field: 'primaryDomain', from: existing.primaryDomain || '—', to: updated.primaryDomain || '—' });
  }
  if (existing.priority !== updated.priority) {
    changes.push({ field: 'priority', from: existing.priority, to: updated.priority });
  }
  if (existing.progress !== updated.progress) {
    changes.push({ field: 'progress', from: `${existing.progress}%`, to: `${updated.progress}%` });
  }

  if (statusChanged) {
    await logActivity({
      entityType: 'website',
      entityId: updated.id,
      websiteId: updated.id,
      action: 'status_changed',
      summary: `Changed "${updated.name}" status from ${statusLabel(existing.status)} to ${statusLabel(updated.status)}`,
      changes,
    });
  } else if (nextActionChanged && Object.keys(partial).length === 1) {
    await logActivity({
      entityType: 'website',
      entityId: updated.id,
      websiteId: updated.id,
      action: 'next_action_changed',
      summary: updated.nextAction
        ? `Updated next action for "${updated.name}": ${updated.nextAction}`
        : `Cleared next action for "${updated.name}"`,
      changes,
    });
  } else {
    await logActivity({
      entityType: 'website',
      entityId: updated.id,
      websiteId: updated.id,
      action: 'updated',
      summary: `Updated website "${updated.name}"`,
      changes,
    });
  }

  return updated;
}

export async function archiveWebsite(id: string): Promise<Website> {
  const existing = await getWebsite(id);
  if (!existing) throw new Error('Website not found.');
  const updated: Website = { ...existing, status: 'archived', updatedAt: nowIso() };
  await putRecord('websites', updated);
  await logActivity({
    entityType: 'website',
    entityId: updated.id,
    websiteId: updated.id,
    action: 'archived',
    summary: `Archived website "${updated.name}"`,
  });
  return updated;
}

export async function restoreWebsite(id: string, restoreStatus: WebsiteStatus = 'development'): Promise<Website> {
  const existing = await getWebsite(id);
  if (!existing) throw new Error('Website not found.');
  const updated: Website = {
    ...existing,
    status: restoreStatus === 'archived' ? 'development' : restoreStatus,
    updatedAt: nowIso(),
  };
  await putRecord('websites', updated);
  await logActivity({
    entityType: 'website',
    entityId: updated.id,
    websiteId: updated.id,
    action: 'restored',
    summary: `Restored website "${updated.name}" to ${statusLabel(updated.status)}`,
  });
  return updated;
}

export async function getWebsiteLinkedCounts(websiteId: string): Promise<LinkedCounts> {
  const [tasks, notes, domains, infrastructure, repositories] = await Promise.all([
    getAll('tasks'),
    getAll('notes'),
    getAll('domains'),
    getAll('infrastructure'),
    getAll('repositories'),
  ]);
  return {
    tasks: tasks.filter((r) => r.websiteId === websiteId).length,
    notes: notes.filter((r) => r.websiteId === websiteId).length,
    domains: domains.filter((r) => r.websiteId === websiteId).length,
    infrastructure: infrastructure.filter((r) => r.websiteId === websiteId).length,
    repositories: repositories.filter((r) => r.websiteId === websiteId).length,
  };
}

/**
 * Safely deletes a website with an explicit policy for associated records:
 * - policy === 'unlink' (default): keeps all tasks/notes/domains/infrastructure/repositories as general records
 * - policy === 'cascade': explicitly deletes associated tasks/notes/domains/infrastructure/repositories
 */
export async function deleteWebsite(id: string, policy: 'unlink' | 'cascade' = 'unlink'): Promise<void> {
  const existing = await getWebsite(id);
  if (!existing) return;

  const [tasks, notes, domains, infrastructure, repositories] = await Promise.all([
    getAll('tasks'),
    getAll('notes'),
    getAll('domains'),
    getAll('infrastructure'),
    getAll('repositories'),
  ]);

  await runInTransaction(
    ['websites', 'tasks', 'notes', 'domains', 'infrastructure', 'repositories'],
    'readwrite',
    (tx) => {
      const handle = <T extends { id: string; websiteId: string | null }>(
        storeName: string,
        records: T[]
      ) => {
        const store = tx.objectStore(storeName);
        for (const r of records) {
          if (r.websiteId !== id) continue;
          if (policy === 'cascade') {
            store.delete(r.id);
          } else {
            store.put({ ...r, websiteId: null });
          }
        }
      };

      handle('tasks', tasks);
      handle('notes', notes);
      handle('domains', domains);
      handle('infrastructure', infrastructure);
      handle('repositories', repositories);
      tx.objectStore('websites').delete(id);
    }
  );

  await deleteRecord('websites', id).catch(() => {});

  await logActivity({
    entityType: 'website',
    entityId: null,
    websiteId: null,
    action: 'deleted',
    summary:
      policy === 'cascade'
        ? `Deleted website "${existing.name}" and its associated records`
        : `Deleted website "${existing.name}" (associated records kept as general)`,
  });
}

export function computeWebsiteStats(websites: Website[]) {
  const active = websites.filter((w) => w.status !== 'archived');
  return {
    totalActive: active.length,
    totalAll: websites.length,
    live: active.filter((w) => w.status === 'live').length,
    development: active.filter((w) => w.status === 'development' || w.status === 'testing' || w.status === 'planning').length,
    paused: active.filter((w) => w.status === 'paused').length,
    archived: websites.filter((w) => w.status === 'archived').length,
  };
}
