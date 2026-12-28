import {
  DEFAULT_SETTINGS,
  type ActivityRecord,
  type AppSettings,
  type BackupPayload,
  type DomainRecord,
  type InfrastructureRecord,
  type NoteRecord,
  type Priority,
  type RepositoryRecord,
  type Task,
  type TaskStatus,
  type Website,
  type WebsiteCategory,
  type WebsiteStatus,
} from '../../types/models';
import { nowIso } from '../utils';
import { ALL_STORES, DB_VERSION, getAll, putRecord, runInTransaction } from './database';

export type ImportMode = 'merge' | 'replace';

export interface BackupValidationResult {
  valid: boolean;
  errors: string[];
  payload?: BackupPayload;
  summary?: {
    exportedAt: string;
    websites: number;
    tasks: number;
    domains: number;
    infrastructure: number;
    repositories: number;
    notes: number;
    activities: number;
  };
}

const VALID_WEBSITE_STATUSES = new Set<WebsiteStatus>([
  'planning', 'development', 'testing', 'live', 'paused', 'archived',
]);
const VALID_PRIORITIES = new Set<Priority>(['low', 'medium', 'high', 'urgent']);
const VALID_TASK_STATUSES = new Set<TaskStatus>(['todo', 'in_progress', 'completed']);
const VALID_CATEGORIES = new Set<WebsiteCategory>([
  'micro-tool', 'niche-site', 'content-site', 'micro-saas', 'portfolio', 'client-site', 'other',
]);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function asStr(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

function asNullableStr(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

export function validateBackupObject(raw: unknown): BackupValidationResult {
  const errors: string[] = [];

  if (!isRecord(raw)) {
    return { valid: false, errors: ['Backup file must be a JSON object.'] };
  }
  if (raw.app !== 'website-manager') {
    errors.push('Invalid backup identifier: expected "app": "website-manager".');
  }
  if (typeof raw.schemaVersion !== 'number' || raw.schemaVersion < 1) {
    errors.push('Invalid or missing schemaVersion.');
  }
  if (!isRecord(raw.data)) {
    errors.push('Missing "data" object in backup file.');
    return { valid: false, errors };
  }

  const d = raw.data;
  const requiredArrays = [
    'websites',
    'tasks',
    'domains',
    'infrastructure',
    'repositories',
    'notes',
    'activities',
  ] as const;

  for (const key of requiredArrays) {
    if (!Array.isArray(d[key])) {
      errors.push(`Backup data.${key} must be an array.`);
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const websiteIds = new Set<string>();
  const websites: Website[] = [];
  for (let i = 0; i < (d.websites as unknown[]).length; i++) {
    const item = (d.websites as unknown[])[i];
    if (!isRecord(item) || typeof item.id !== 'string' || !item.id || typeof item.name !== 'string' || !item.name.trim()) {
      errors.push(`Invalid website record at index ${i} (missing id or name).`);
      continue;
    }
    const status = VALID_WEBSITE_STATUSES.has(item.status as WebsiteStatus)
      ? (item.status as WebsiteStatus)
      : 'planning';
    const priority = VALID_PRIORITIES.has(item.priority as Priority)
      ? (item.priority as Priority)
      : 'medium';
    const category = VALID_CATEGORIES.has(item.category as WebsiteCategory)
      ? (item.category as WebsiteCategory)
      : 'other';

    websiteIds.add(item.id);
    websites.push({
      id: item.id,
      name: item.name.trim(),
      primaryDomain: asStr(item.primaryDomain),
      description: asStr(item.description),
      category,
      status,
      priority,
      nextAction: asStr(item.nextAction),
      progress: typeof item.progress === 'number' ? Math.max(0, Math.min(100, Math.round(item.progress))) : 0,
      startDate: asStr(item.startDate),
      launchDate: asStr(item.launchDate),
      createdAt: asStr(item.createdAt, nowIso()),
      updatedAt: asStr(item.updatedAt, nowIso()),
      framework: asStr(item.framework),
      language: asStr(item.language),
      cssFramework: asStr(item.cssFramework),
      database: asStr(item.database),
      importantLibraries: asStr(item.importantLibraries),
      hostingProvider: asStr(item.hostingProvider),
      deploymentPlatform: asStr(item.deploymentPlatform),
      domainRegistrar: asStr(item.domainRegistrar),
      dnsProvider: asStr(item.dnsProvider),
      githubRepoUrl: asStr(item.githubRepoUrl),
      productionUrl: asStr(item.productionUrl),
      previewUrl: asStr(item.previewUrl),
    });
  }

  const normalizeWebsiteRef = (v: unknown): string | null => {
    if (typeof v !== 'string' || !v) return null;
    return websiteIds.has(v) ? v : null;
  };

  const tasks: Task[] = [];
  for (let i = 0; i < (d.tasks as unknown[]).length; i++) {
    const item = (d.tasks as unknown[])[i];
    if (!isRecord(item) || typeof item.id !== 'string' || !item.id || typeof item.title !== 'string' || !item.title.trim()) {
      errors.push(`Invalid task record at index ${i} (missing id or title).`);
      continue;
    }
    tasks.push({
      id: item.id,
      title: item.title.trim(),
      description: asStr(item.description),
      websiteId: normalizeWebsiteRef(item.websiteId),
      priority: VALID_PRIORITIES.has(item.priority as Priority) ? (item.priority as Priority) : 'medium',
      status: VALID_TASK_STATUSES.has(item.status as TaskStatus) ? (item.status as TaskStatus) : 'todo',
      dueDate: asStr(item.dueDate),
      createdAt: asStr(item.createdAt, nowIso()),
      updatedAt: asStr(item.updatedAt, nowIso()),
      completedAt: asNullableStr(item.completedAt),
    });
  }

  const domains: DomainRecord[] = [];
  for (let i = 0; i < (d.domains as unknown[]).length; i++) {
    const item = (d.domains as unknown[])[i];
    if (!isRecord(item) || typeof item.id !== 'string' || !item.id || typeof item.domainName !== 'string' || !item.domainName.trim()) {
      errors.push(`Invalid domain record at index ${i} (missing id or domainName).`);
      continue;
    }
      domains.push({
      id: item.id,
      domainName: item.domainName.trim(),
      websiteId: normalizeWebsiteRef(item.websiteId),
      isPrimary: typeof item.isPrimary === 'boolean' ? item.isPrimary : undefined,
      registrar: asStr(item.registrar),
      purchaseDate: asStr(item.purchaseDate),
      renewalDate: asStr(item.renewalDate),
      autoRenew: Boolean(item.autoRenew),
      notes: asStr(item.notes),
      createdAt: asStr(item.createdAt, nowIso()),
      updatedAt: asStr(item.updatedAt, nowIso()),
    });
  }

  const infrastructure: InfrastructureRecord[] = [];
  for (let i = 0; i < (d.infrastructure as unknown[]).length; i++) {
    const item = (d.infrastructure as unknown[])[i];
    if (!isRecord(item) || typeof item.id !== 'string' || !item.id || typeof item.name !== 'string' || !item.name.trim()) {
      errors.push(`Invalid infrastructure record at index ${i} (missing id or name).`);
      continue;
    }
    infrastructure.push({
      id: item.id,
      name: item.name.trim(),
      websiteId: normalizeWebsiteRef(item.websiteId),
      hostingProvider: asStr(item.hostingProvider),
      deploymentPlatform: asStr(item.deploymentPlatform),
      productionUrl: asStr(item.productionUrl),
      previewUrl: asStr(item.previewUrl),
      notes: asStr(item.notes),
      createdAt: asStr(item.createdAt, nowIso()),
      updatedAt: asStr(item.updatedAt, nowIso()),
    });
  }

  const repositories: RepositoryRecord[] = [];
  for (let i = 0; i < (d.repositories as unknown[]).length; i++) {
    const item = (d.repositories as unknown[])[i];
    if (!isRecord(item) || typeof item.id !== 'string' || !item.id || typeof item.name !== 'string' || !item.name.trim()) {
      errors.push(`Invalid repository record at index ${i} (missing id or name).`);
      continue;
    }
    repositories.push({
      id: item.id,
      name: item.name.trim(),
      url: asStr(item.url),
      defaultBranch: asStr(item.defaultBranch, 'main'),
      websiteId: normalizeWebsiteRef(item.websiteId),
      notes: asStr(item.notes),
      createdAt: asStr(item.createdAt, nowIso()),
      updatedAt: asStr(item.updatedAt, nowIso()),
    });
  }

  const notes: NoteRecord[] = [];
  for (let i = 0; i < (d.notes as unknown[]).length; i++) {
    const item = (d.notes as unknown[])[i];
    if (!isRecord(item) || typeof item.id !== 'string' || !item.id || typeof item.title !== 'string' || !item.title.trim()) {
      errors.push(`Invalid note record at index ${i} (missing id or title).`);
      continue;
    }
    notes.push({
      id: item.id,
      title: item.title.trim(),
      content: asStr(item.content),
      websiteId: normalizeWebsiteRef(item.websiteId),
      tags: Array.isArray(item.tags) ? item.tags.filter((t): t is string => typeof t === 'string') : [],
      createdAt: asStr(item.createdAt, nowIso()),
      updatedAt: asStr(item.updatedAt, nowIso()),
    });
  }

  const activities: ActivityRecord[] = [];
  for (let i = 0; i < (d.activities as unknown[]).length; i++) {
    const item = (d.activities as unknown[])[i];
    if (!isRecord(item) || typeof item.id !== 'string' || !item.id || typeof item.summary !== 'string') {
      continue; // Skip malformed activity entries safely
    }
    const rawChanges = Array.isArray(item.changes)
      ? item.changes
          .filter(
            (c): c is { field: string; from: string; to: string } =>
              isRecord(c) && typeof c.field === 'string' && typeof c.from === 'string' && typeof c.to === 'string'
          )
          .map((c) => ({ field: c.field, from: c.from, to: c.to }))
      : undefined;

    activities.push({
      id: item.id,
      entityType: asStr(item.entityType, 'website') as ActivityRecord['entityType'],
      entityId: asNullableStr(item.entityId),
      websiteId: normalizeWebsiteRef(item.websiteId),
      action: asStr(item.action, 'updated'),
      summary: item.summary,
      ...(rawChanges && rawChanges.length > 0 ? { changes: rawChanges } : {}),
      createdAt: asStr(item.createdAt, nowIso()),
    });
  }

  const rawSettings = isRecord(d.settings) ? d.settings : {};
  const settings: AppSettings = {
    id: 'app-settings',
    theme: rawSettings.theme === 'light' || rawSettings.theme === 'dark' ? rawSettings.theme : 'system',
    dateFormat:
      rawSettings.dateFormat === 'YYYY-MM-DD' ||
      rawSettings.dateFormat === 'DD/MM/YYYY' ||
      rawSettings.dateFormat === 'MM/DD/YYYY' ||
      rawSettings.dateFormat === 'MMM D, YYYY'
        ? rawSettings.dateFormat
        : DEFAULT_SETTINGS.dateFormat,
    defaultWebsiteStatus: VALID_WEBSITE_STATUSES.has(rawSettings.defaultWebsiteStatus as WebsiteStatus)
      ? (rawSettings.defaultWebsiteStatus as WebsiteStatus)
      : 'planning',
    lastBackupAt: asNullableStr(rawSettings.lastBackupAt),
    updatedAt: asStr(rawSettings.updatedAt, nowIso()),
  };

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const exportedAt = asStr(raw.exportedAt, nowIso());
  const payload: BackupPayload = {
    app: 'website-manager',
    schemaVersion: raw.schemaVersion as number,
    exportedAt,
    data: {
      websites,
      tasks,
      domains,
      infrastructure,
      repositories,
      notes,
      activities,
      settings,
    },
  };

  return {
    valid: true,
    errors: [],
    payload,
    summary: {
      exportedAt,
      websites: websites.length,
      tasks: tasks.length,
      domains: domains.length,
      infrastructure: infrastructure.length,
      repositories: repositories.length,
      notes: notes.length,
      activities: activities.length,
    },
  };
}

export function validateBackupJson(jsonText: string): BackupValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { valid: false, errors: ['File is not valid JSON.'] };
  }
  return validateBackupObject(parsed);
}

export async function exportBackupPayload(): Promise<BackupPayload> {
  const [websites, tasks, domains, infrastructure, repositories, notes, activities, settingsList] =
    await Promise.all([
      getAll('websites'),
      getAll('tasks'),
      getAll('domains'),
      getAll('infrastructure'),
      getAll('repositories'),
      getAll('notes'),
      getAll('activities'),
      getAll('settings'),
    ]);

  const ts = nowIso();
  const currentSettings: AppSettings = settingsList[0] ?? { ...DEFAULT_SETTINGS, updatedAt: ts };
  const updatedSettings: AppSettings = { ...currentSettings, lastBackupAt: ts, updatedAt: ts };
  await putRecord('settings', updatedSettings);

  return {
    app: 'website-manager',
    schemaVersion: DB_VERSION,
    exportedAt: ts,
    data: {
      websites,
      tasks,
      domains,
      infrastructure,
      repositories,
      notes,
      activities,
      settings: updatedSettings,
    },
  };
}

export function downloadBackupFile(payload: BackupPayload): void {
  const dateStamp = payload.exportedAt.slice(0, 10);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `website-manager-backup-${dateStamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function importBackupPayload(
  payload: BackupPayload,
  mode: ImportMode
): Promise<{ importedCounts: Record<string, number> }> {
  const { data } = payload;

  await runInTransaction(ALL_STORES, 'readwrite', (tx) => {
    if (mode === 'replace') {
      for (const name of ALL_STORES) {
        tx.objectStore(name).clear();
      }
    }

    for (const r of data.websites) tx.objectStore('websites').put(r);
    for (const r of data.tasks) tx.objectStore('tasks').put(r);
    for (const r of data.domains) tx.objectStore('domains').put(r);
    for (const r of data.infrastructure) tx.objectStore('infrastructure').put(r);
    for (const r of data.repositories) tx.objectStore('repositories').put(r);
    for (const r of data.notes) tx.objectStore('notes').put(r);
    for (const r of data.activities) tx.objectStore('activities').put(r);
    if (mode === 'replace') {
      tx.objectStore('settings').put({ ...data.settings, id: 'app-settings', updatedAt: nowIso() });
    }
  });

  return {
    importedCounts: {
      websites: data.websites.length,
      tasks: data.tasks.length,
      domains: data.domains.length,
      infrastructure: data.infrastructure.length,
      repositories: data.repositories.length,
      notes: data.notes.length,
      activities: data.activities.length,
    },
  };
}
