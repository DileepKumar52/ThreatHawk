import type { Priority, Task, TaskStatus } from '../../types/models';
import { deleteRecord, getAll, getById, putRecord } from '../db/database';
import { generateId, isTaskDueToday, isTaskOverdue, isTaskUpcoming, nowIso, priorityRank } from '../utils';
import { logActivity } from './activities';

export interface TaskInput {
  title: string;
  description?: string;
  websiteId?: string | null;
  priority?: Priority;
  status?: TaskStatus;
  dueDate?: string;
}

export type TaskViewFilter = 'all' | 'today' | 'upcoming' | 'overdue' | 'completed';

export async function listTasks(): Promise<Task[]> {
  return getAll('tasks');
}

export async function getTask(id: string): Promise<Task | undefined> {
  return getById('tasks', id);
}

export async function createTask(input: TaskInput): Promise<Task> {
  if (!input.title || !input.title.trim()) {
    throw new Error('Task title is required.');
  }
  const ts = nowIso();
  const status = input.status ?? 'todo';
  const task: Task = {
    id: generateId(),
    title: input.title.trim(),
    description: (input.description ?? '').trim(),
    websiteId: input.websiteId ? input.websiteId : null,
    priority: input.priority ?? 'medium',
    status,
    dueDate: input.dueDate ?? '',
    createdAt: ts,
    updatedAt: ts,
    completedAt: status === 'completed' ? ts : null,
  };
  await putRecord('tasks', task);
  await logActivity({
    entityType: 'task',
    entityId: task.id,
    websiteId: task.websiteId,
    action: 'created',
    summary: `Created task "${task.title}"`,
  });
  return task;
}

export async function updateTask(id: string, partial: Partial<TaskInput>): Promise<Task> {
  const existing = await getTask(id);
  if (!existing) throw new Error('Task not found.');

  const title = partial.title !== undefined ? partial.title.trim() : existing.title;
  if (!title) throw new Error('Task title is required.');

  const nextStatus = partial.status ?? existing.status;
  const ts = nowIso();
  let completedAt = existing.completedAt;
  if (nextStatus === 'completed' && existing.status !== 'completed') {
    completedAt = ts;
  } else if (nextStatus !== 'completed' && existing.status === 'completed') {
    completedAt = null;
  }

  const updated: Task = {
    ...existing,
    title,
    description: partial.description !== undefined ? partial.description.trim() : existing.description,
    websiteId: partial.websiteId !== undefined ? (partial.websiteId || null) : existing.websiteId,
    priority: partial.priority ?? existing.priority,
    status: nextStatus,
    dueDate: partial.dueDate !== undefined ? partial.dueDate : existing.dueDate,
    updatedAt: ts,
    completedAt,
  };

  await putRecord('tasks', updated);

  if (nextStatus === 'completed' && existing.status !== 'completed') {
    await logActivity({
      entityType: 'task',
      entityId: updated.id,
      websiteId: updated.websiteId,
      action: 'completed',
      summary: `Completed task "${updated.title}"`,
    });
  } else if (nextStatus !== 'completed' && existing.status === 'completed') {
    await logActivity({
      entityType: 'task',
      entityId: updated.id,
      websiteId: updated.websiteId,
      action: 'reopened',
      summary: `Reopened task "${updated.title}"`,
    });
  } else {
    await logActivity({
      entityType: 'task',
      entityId: updated.id,
      websiteId: updated.websiteId,
      action: 'updated',
      summary: `Updated task "${updated.title}"`,
    });
  }

  return updated;
}

export async function toggleTaskComplete(id: string): Promise<Task> {
  const existing = await getTask(id);
  if (!existing) throw new Error('Task not found.');
  return updateTask(id, {
    status: existing.status === 'completed' ? 'todo' : 'completed',
  });
}

export async function deleteTask(id: string): Promise<void> {
  const existing = await getTask(id);
  if (!existing) return;
  await deleteRecord('tasks', id);
  await logActivity({
    entityType: 'task',
    entityId: null,
    websiteId: existing.websiteId,
    action: 'deleted',
    summary: `Deleted task "${existing.title}"`,
  });
}

export function filterTasksByView(tasks: Task[], view: TaskViewFilter): Task[] {
  switch (view) {
    case 'today':
      return tasks.filter((t) => isTaskDueToday(t));
    case 'upcoming':
      return tasks.filter((t) => isTaskUpcoming(t));
    case 'overdue':
      return tasks.filter((t) => isTaskOverdue(t));
    case 'completed':
      return tasks.filter((t) => t.status === 'completed');
    case 'all':
    default:
      return tasks;
  }
}

export function sortTasksByAttention(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    const aDone = a.status === 'completed' ? 1 : 0;
    const bDone = b.status === 'completed' ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;

    const aOver = isTaskOverdue(a) ? 1 : 0;
    const bOver = isTaskOverdue(b) ? 1 : 0;
    if (aOver !== bOver) return bOver - aOver;

    const pDiff = priorityRank(b.priority) - priorityRank(a.priority);
    if (pDiff !== 0) return pDiff;

    if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
    if (a.dueDate) return -1;
    if (b.dueDate) return 1;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export function computeTaskStats(tasks: Task[]) {
  const open = tasks.filter((t) => t.status !== 'completed');
  return {
    total: tasks.length,
    open: open.length,
    overdue: open.filter((t) => isTaskOverdue(t)).length,
    today: open.filter((t) => isTaskDueToday(t)).length,
    upcoming: open.filter((t) => isTaskUpcoming(t)).length,
    completed: tasks.filter((t) => t.status === 'completed').length,
  };
}
