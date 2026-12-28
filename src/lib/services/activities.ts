import type { ActivityChange, ActivityEntityType, ActivityRecord } from '../../types/models';
import { getAll, getByIndex, putRecord } from '../db/database';
import { generateId, nowIso } from '../utils';

export async function logActivity(params: {
  entityType: ActivityEntityType;
  entityId: string | null;
  websiteId: string | null;
  action: string;
  summary: string;
  changes?: ActivityChange[];
}): Promise<ActivityRecord> {
  const record: ActivityRecord = {
    id: generateId(),
    entityType: params.entityType,
    entityId: params.entityId,
    websiteId: params.websiteId,
    action: params.action,
    summary: params.summary,
    ...(params.changes && params.changes.length > 0 ? { changes: params.changes } : {}),
    createdAt: nowIso(),
  };
  await putRecord('activities', record);
  return record;
}

export async function listAllActivities(): Promise<ActivityRecord[]> {
  const all = await getAll('activities');
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getRecentActivities(limit = 15): Promise<ActivityRecord[]> {
  const all = await listAllActivities();
  return all.slice(0, limit);
}

export async function getActivitiesForWebsite(websiteId: string, limit = 50): Promise<ActivityRecord[]> {
  const list = await getByIndex('activities', 'websiteId', websiteId);
  return list
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}
