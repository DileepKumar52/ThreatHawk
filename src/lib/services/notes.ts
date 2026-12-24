import type { NoteRecord } from '../../types/models';
import { deleteRecord, getAll, getById, putRecord } from '../db/database';
import { generateId, nowIso, parseTags } from '../utils';
import { logActivity } from './activities';

export interface NoteInput {
  title: string;
  content?: string;
  websiteId?: string | null;
  tags?: string[] | string;
}

export async function listNotes(): Promise<NoteRecord[]> {
  const list = await getAll('notes');
  return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getNote(id: string): Promise<NoteRecord | undefined> {
  return getById('notes', id);
}

export async function saveNote(input: NoteInput, id?: string): Promise<NoteRecord> {
  const title = (input.title ?? '').trim();
  if (!title) throw new Error('Note title is required.');

  const tags = Array.isArray(input.tags) ? input.tags : parseTags(input.tags ?? '');
  const existing = id ? await getById('notes', id) : undefined;
  const ts = nowIso();
  const record: NoteRecord = {
    id: existing?.id ?? generateId(),
    title,
    content: input.content ?? '',
    websiteId: input.websiteId ? input.websiteId : null,
    tags,
    createdAt: existing?.createdAt ?? ts,
    updatedAt: ts,
  };
  await putRecord('notes', record);
  await logActivity({
    entityType: 'note',
    entityId: record.id,
    websiteId: record.websiteId,
    action: existing ? 'updated' : 'created',
    summary: `${existing ? 'Updated' : 'Created'} note "${record.title}"`,
  });
  return record;
}

export async function deleteNote(id: string): Promise<void> {
  const existing = await getById('notes', id);
  if (!existing) return;
  await deleteRecord('notes', id);
  await logActivity({
    entityType: 'note',
    entityId: null,
    websiteId: existing.websiteId,
    action: 'deleted',
    summary: `Deleted note "${existing.title}"`,
  });
}
