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

/**
 * Ensures each website's `primaryDomain` is reflected as a single `isPrimary: true`
 * domain record without duplicating or overwriting additional non-primary domains.
 */
export async function syncPrimaryDomainForWebsite(params: {
  websiteId: string;
  previousPrimaryDomain: string;
  primaryDomain: string;
  registrar?: string;
}): Promise<void> {
  const nextDomain = normalizeDomain(params.primaryDomain);
  const prevDomain = normalizeDomain(params.previousPrimaryDomain);
  const all = await getAll('domains');

  const existingPrimary = all.find(
    (d) =>
      d.websiteId === params.websiteId &&
      (d.isPrimary === true || (prevDomain && normalizeDomain(d.domainName) === prevDomain))
  );

  if (!nextDomain) {
    // Primary domain cleared on website; leave user-entered renewal/notes records intact
    // by demoting isPrimary instead of silently deleting data.
    if (existingPrimary && existingPrimary.isPrimary) {
      await putRecord('domains', { ...existingPrimary, isPrimary: false, updatedAt: nowIso() });
    }
    return;
  }

  const ts = nowIso();
  if (existingPrimary) {
    await putRecord('domains', {
      ...existingPrimary,
      domainName: nextDomain,
      isPrimary: true,
      registrar: params.registrar !== undefined && params.registrar.trim()
        ? params.registrar.trim()
        : existingPrimary.registrar,
      updatedAt: ts,
    });
    return;
  }

  // Avoid duplicate domain record if one with the same normalized name already exists
  const matchingExisting = all.find((d) => normalizeDomain(d.domainName) === nextDomain);
  if (matchingExisting) {
    if (!matchingExisting.websiteId || matchingExisting.websiteId === params.websiteId) {
      await putRecord('domains', {
        ...matchingExisting,
        websiteId: params.websiteId,
        isPrimary: true,
        registrar: params.registrar !== undefined && params.registrar.trim()
          ? params.registrar.trim()
          : matchingExisting.registrar,
        updatedAt: ts,
      });
    }
    return;
  }

  await putRecord('domains', {
    id: generateId(),
    domainName: nextDomain,
    websiteId: params.websiteId,
    isPrimary: true,
    registrar: (params.registrar ?? '').trim(),
    purchaseDate: '',
    renewalDate: '',
    autoRenew: false,
    notes: '',
    createdAt: ts,
    updatedAt: ts,
  });
}

export async function saveDomain(input: DomainInput, id?: string): Promise<DomainRecord> {
  const domainName = normalizeDomain(input.domainName ?? '');
  if (!domainName) throw new Error('Domain name is required.');

  const all = await listDomains();
  let existing = id ? await getById('domains', id) : undefined;

  // Duplicate prevention:
  // If adding a new record whose domain matches an existing primary record on the same website,
  // merge metadata into that record instead of creating a duplicate.
  // Otherwise reject conflicting duplicate domain names.
  const duplicate = all.find((d) => d.domainName === domainName && d.id !== existing?.id);
  if (duplicate) {
    if (!existing && duplicate.isPrimary && duplicate.websiteId && duplicate.websiteId === (input.websiteId || null)) {
      existing = duplicate;
    } else {
      throw new Error(`Domain "${domainName}" is already in your inventory.`);
    }
  }

  const ts = nowIso();
  const record: DomainRecord = {
    id: existing?.id ?? generateId(),
    domainName,
    websiteId: input.websiteId ? input.websiteId : null,
    isPrimary: existing?.isPrimary,
    registrar: (input.registrar ?? '').trim(),
    purchaseDate: input.purchaseDate ?? '',
    renewalDate: input.renewalDate ?? '',
    autoRenew: Boolean(input.autoRenew),
    notes: (input.notes ?? '').trim(),
    createdAt: existing?.createdAt ?? ts,
    updatedAt: ts,
  };
  await putRecord('domains', record);

  const changes: { field: string; from: string; to: string }[] = [];
  if (existing) {
    if (existing.domainName !== record.domainName) changes.push({ field: 'domainName', from: existing.domainName, to: record.domainName });
    if (existing.registrar !== record.registrar) changes.push({ field: 'registrar', from: existing.registrar || '—', to: record.registrar || '—' });
    if (existing.renewalDate !== record.renewalDate) changes.push({ field: 'renewalDate', from: existing.renewalDate || '—', to: record.renewalDate || '—' });
  }

  await logActivity({
    entityType: 'domain',
    entityId: record.id,
    websiteId: record.websiteId,
    action: existing ? 'updated' : 'created',
    summary: `${existing ? 'Updated' : 'Added'} domain "${record.domainName}"`,
    changes,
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
