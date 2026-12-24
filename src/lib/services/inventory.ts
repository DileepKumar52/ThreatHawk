import type { DomainRecord, InfrastructureRecord, RepositoryRecord } from '../../types/models';
import { deleteRecord, getAll, getById, putRecord } from '../db/database';
import { generateId, isValidSafeUrl, normalizeDomain, nowIso } from '../utils';
import { logActivity } from './activities';

// Domains
export interface DomainInput {
  domainName: string;
  websiteId?: string | null;
  registrar?: string;
  purchaseDate?: string;
  renewalDate?: string;
  autoRenew?: boolean;
  notes?: string;
}

export async function listDomains(): Promise<DomainRecord[]> {
  const list = await getAll('domains');
  return list.sort((a, b) => a.domainName.localeCompare(b.domainName));
}

export async function saveDomain(input: DomainInput, id?: string): Promise<DomainRecord> {
  const domainName = normalizeDomain(input.domainName ?? '');
  if (!domainName) throw new Error('Domain name is required.');

  const existing = id ? await getById('domains', id) : undefined;
  const ts = nowIso();
  const record: DomainRecord = {
    id: existing?.id ?? generateId(),
    domainName,
    websiteId: input.websiteId ? input.websiteId : null,
    registrar: (input.registrar ?? '').trim(),
    purchaseDate: input.purchaseDate ?? '',
    renewalDate: input.renewalDate ?? '',
    autoRenew: Boolean(input.autoRenew),
    notes: (input.notes ?? '').trim(),
    createdAt: existing?.createdAt ?? ts,
    updatedAt: ts,
  };
  await putRecord('domains', record);
  await logActivity({
    entityType: 'domain',
    entityId: record.id,
    websiteId: record.websiteId,
    action: existing ? 'updated' : 'created',
    summary: `${existing ? 'Updated' : 'Added'} domain "${record.domainName}"`,
  });
  return record;
}

export async function deleteDomain(id: string): Promise<void> {
  const existing = await getById('domains', id);
  if (!existing) return;
  await deleteRecord('domains', id);
  await logActivity({
    entityType: 'domain',
    entityId: null,
    websiteId: existing.websiteId,
    action: 'deleted',
    summary: `Deleted domain "${existing.domainName}"`,
  });
}

// Infrastructure / Hosting & Deployment
export interface InfrastructureInput {
  name: string;
  websiteId?: string | null;
  hostingProvider?: string;
  deploymentPlatform?: string;
  productionUrl?: string;
  previewUrl?: string;
  notes?: string;
}

export async function listInfrastructure(): Promise<InfrastructureRecord[]> {
  const list = await getAll('infrastructure');
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

export async function saveInfrastructure(
  input: InfrastructureInput,
  id?: string
): Promise<InfrastructureRecord> {
  const name = (input.name ?? '').trim();
  if (!name) throw new Error('Name is required.');
  if (input.productionUrl && !isValidSafeUrl(input.productionUrl)) {
    throw new Error('Production URL must start with http:// or https://.');
  }
  if (input.previewUrl && !isValidSafeUrl(input.previewUrl)) {
    throw new Error('Preview URL must start with http:// or https://.');
  }

  const existing = id ? await getById('infrastructure', id) : undefined;
  const ts = nowIso();
  const record: InfrastructureRecord = {
    id: existing?.id ?? generateId(),
    name,
    websiteId: input.websiteId ? input.websiteId : null,
    hostingProvider: (input.hostingProvider ?? '').trim(),
    deploymentPlatform: (input.deploymentPlatform ?? '').trim(),
    productionUrl: (input.productionUrl ?? '').trim(),
    previewUrl: (input.previewUrl ?? '').trim(),
    notes: (input.notes ?? '').trim(),
    createdAt: existing?.createdAt ?? ts,
    updatedAt: ts,
  };
  await putRecord('infrastructure', record);
  await logActivity({
    entityType: 'infrastructure',
    entityId: record.id,
    websiteId: record.websiteId,
    action: existing ? 'updated' : 'created',
    summary: `${existing ? 'Updated' : 'Added'} hosting record "${record.name}"`,
  });
  return record;
}

export async function deleteInfrastructure(id: string): Promise<void> {
  const existing = await getById('infrastructure', id);
  if (!existing) return;
  await deleteRecord('infrastructure', id);
  await logActivity({
    entityType: 'infrastructure',
    entityId: null,
    websiteId: existing.websiteId,
    action: 'deleted',
    summary: `Deleted hosting record "${existing.name}"`,
  });
}

// Repositories
export interface RepositoryInput {
  name: string;
  url?: string;
  defaultBranch?: string;
  websiteId?: string | null;
  notes?: string;
}

export async function listRepositories(): Promise<RepositoryRecord[]> {
  const list = await getAll('repositories');
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

export async function saveRepository(input: RepositoryInput, id?: string): Promise<RepositoryRecord> {
  const name = (input.name ?? '').trim();
  if (!name) throw new Error('Repository name is required.');
  if (input.url && !isValidSafeUrl(input.url)) {
    throw new Error('Repository URL must start with http:// or https://.');
  }

  const existing = id ? await getById('repositories', id) : undefined;
  const ts = nowIso();
  const record: RepositoryRecord = {
    id: existing?.id ?? generateId(),
    name,
    url: (input.url ?? '').trim(),
    defaultBranch: (input.defaultBranch ?? '').trim() || 'main',
    websiteId: input.websiteId ? input.websiteId : null,
    notes: (input.notes ?? '').trim(),
    createdAt: existing?.createdAt ?? ts,
    updatedAt: ts,
  };
  await putRecord('repositories', record);
  await logActivity({
    entityType: 'repository',
    entityId: record.id,
    websiteId: record.websiteId,
    action: existing ? 'updated' : 'created',
    summary: `${existing ? 'Updated' : 'Added'} repository "${record.name}"`,
  });
  return record;
}

export async function deleteRepository(id: string): Promise<void> {
  const existing = await getById('repositories', id);
  if (!existing) return;
  await deleteRecord('repositories', id);
  await logActivity({
    entityType: 'repository',
    entityId: null,
    websiteId: existing.websiteId,
    action: 'deleted',
    summary: `Deleted repository "${existing.name}"`,
  });
}
