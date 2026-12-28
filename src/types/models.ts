export type WebsiteStatus =
  | 'planning'
  | 'development'
  | 'testing'
  | 'live'
  | 'paused'
  | 'archived';

export type Priority = 'low' | 'medium' | 'high' | 'urgent';

export type TaskStatus = 'todo' | 'in_progress' | 'completed';

export type DateFormat = 'YYYY-MM-DD' | 'MMM D, YYYY' | 'DD/MM/YYYY' | 'MM/DD/YYYY';

export type ThemePreference = 'system' | 'light' | 'dark';

export type WebsiteCategory =
  | 'micro-tool'
  | 'niche-site'
  | 'content-site'
  | 'micro-saas'
  | 'portfolio'
  | 'client-site'
  | 'other';

export interface Website {
  id: string;
  name: string;
  primaryDomain: string;
  description: string;
  category: WebsiteCategory;
  status: WebsiteStatus;
  priority: Priority;
  nextAction: string;
  progress: number; // 0-100
  startDate: string; // YYYY-MM-DD or ''
  launchDate: string; // YYYY-MM-DD or ''
  createdAt: string; // ISO
  updatedAt: string; // ISO
  // Technical info (all optional)
  framework: string;
  language: string;
  cssFramework: string;
  database: string;
  importantLibraries: string;
  hostingProvider: string;
  deploymentPlatform: string;
  domainRegistrar: string;
  dnsProvider: string;
  githubRepoUrl: string;
  productionUrl: string;
  previewUrl: string;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  websiteId: string | null;
  priority: Priority;
  status: TaskStatus;
  dueDate: string; // YYYY-MM-DD or ''
  createdAt: string; // ISO
  updatedAt: string; // ISO
  completedAt: string | null; // ISO or null
}

export interface DomainRecord {
  id: string;
  domainName: string;
  websiteId: string | null;
  isPrimary?: boolean;
  registrar: string;
  purchaseDate: string; // YYYY-MM-DD or ''
  renewalDate: string; // YYYY-MM-DD or ''
  autoRenew: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface InfrastructureRecord {
  id: string;
  name: string;
  websiteId: string | null;
  hostingProvider: string;
  deploymentPlatform: string;
  productionUrl: string;
  previewUrl: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface RepositoryRecord {
  id: string;
  name: string;
  url: string;
  defaultBranch: string;
  websiteId: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface NoteRecord {
  id: string;
  title: string;
  content: string;
  websiteId: string | null;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export type ActivityEntityType =
  | 'website'
  | 'task'
  | 'domain'
  | 'infrastructure'
  | 'repository'
  | 'note'
  | 'settings'
  | 'backup';

export interface ActivityChange {
  field: string;
  from: string;
  to: string;
}

export interface ActivityRecord {
  id: string;
  entityType: ActivityEntityType;
  entityId: string | null;
  websiteId: string | null;
  action: string; // e.g., 'created', 'updated', 'completed', 'status_changed', 'archived', 'restored', 'deleted', 'exported', 'imported'
  summary: string;
  changes?: ActivityChange[];
  createdAt: string;
}

export interface AppSettings {
  id: 'app-settings';
  theme: ThemePreference;
  dateFormat: DateFormat;
  defaultWebsiteStatus: WebsiteStatus;
  lastBackupAt: string | null;
  updatedAt: string;
}

export interface BackupPayload {
  app: 'website-manager';
  schemaVersion: number;
  exportedAt: string;
  data: {
    websites: Website[];
    tasks: Task[];
    domains: DomainRecord[];
    infrastructure: InfrastructureRecord[];
    repositories: RepositoryRecord[];
    notes: NoteRecord[];
    activities: ActivityRecord[];
    settings: AppSettings;
  };
}

export type StoreName =
  | 'websites'
  | 'tasks'
  | 'domains'
  | 'infrastructure'
  | 'repositories'
  | 'notes'
  | 'activities'
  | 'settings';

export interface StoreMap {
  websites: Website;
  tasks: Task;
  domains: DomainRecord;
  infrastructure: InfrastructureRecord;
  repositories: RepositoryRecord;
  notes: NoteRecord;
  activities: ActivityRecord;
  settings: AppSettings;
}

export const WEBSITE_STATUSES: { value: WebsiteStatus; label: string }[] = [
  { value: 'planning', label: 'Planning' },
  { value: 'development', label: 'Development' },
  { value: 'testing', label: 'Testing' },
  { value: 'live', label: 'Live' },
  { value: 'paused', label: 'Paused' },
  { value: 'archived', label: 'Archived' },
];

export const PRIORITIES: { value: Priority; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
];

export const TASK_STATUSES: { value: TaskStatus; label: string }[] = [
  { value: 'todo', label: 'To do' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
];

export const WEBSITE_CATEGORIES: { value: WebsiteCategory; label: string }[] = [
  { value: 'micro-tool', label: 'Micro-tool' },
  { value: 'niche-site', label: 'Niche website' },
  { value: 'content-site', label: 'Content website' },
  { value: 'micro-saas', label: 'Micro-SaaS' },
  { value: 'portfolio', label: 'Portfolio' },
  { value: 'client-site', label: 'Client website' },
  { value: 'other', label: 'Other' },
];

export const DATE_FORMATS: { value: DateFormat; label: string }[] = [
  { value: 'MMM D, YYYY', label: 'Dec 24, 2026' },
  { value: 'YYYY-MM-DD', label: '2026-12-24' },
  { value: 'DD/MM/YYYY', label: '24/12/2026' },
  { value: 'MM/DD/YYYY', label: '12/24/2026' },
];

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'app-settings',
  theme: 'system',
  dateFormat: 'MMM D, YYYY',
  defaultWebsiteStatus: 'planning',
  lastBackupAt: null,
  updatedAt: new Date(0).toISOString(),
};
