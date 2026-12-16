import { supabase } from '@/integrations/supabase/client';
import {
  adminDeleteTaskAssignment as deleteTaskAssignmentPrivileged,
  adminFetchAllTaskAssignments as fetchAllTaskAssignmentsPrivileged,
  adminFetchTaskAssignment as fetchTaskAssignmentPrivileged,
  adminUpsertMultipleTaskAssignments as upsertMultipleAssignmentsPrivileged,
  adminUpsertTaskAssignment as upsertTaskAssignmentPrivileged,
  adminUpdateTaskAssignment as updateTaskAssignmentPrivileged,
} from '@/lib/adminTaskAssignmentApi';
import type { MembershipLevel } from '@/types/membership';

const TASK_ASSIGNMENTS_CACHE_KEY = 'dm_task_assignments_cache';

export interface TaskAssignmentRecord {
  id: string;
  userId: string;
  userName: string;
  membership: MembershipLevel;
  maxSubmissions: number;
  premiumTasks: number;
  group: string;
  premiumProduct?: {
    name: string;
    name2?: string;
    image?: string;
    image2?: string;
    price1?: number;
    price2?: number;
    position: number;
    amount: number;
    commission: number;
  } | Array<{
    name: string;
    name2?: string;
    image?: string;
    image2?: string;
    price1?: number;
    price2?: number;
    position: number;
    amount: number;
    commission: number;
  }> | null;
}

interface TaskAssignmentMutationOptions {
  useAdminFallback?: boolean;
}

type TaskAssignmentUpdates = Partial<{
  premiumTasks: number;
  premiumProduct: any;
  group: string;
}>;

function mapRow(row: any): TaskAssignmentRecord {
  return {
    id: row.id,
    userId: row.user_id,
    userName: row.user_name,
    membership: row.membership as MembershipLevel,
    maxSubmissions: row.max_submissions,
    premiumTasks: row.premium_tasks,
    group: row.assigned_group,
    premiumProduct: row.premium_product || null,
  };
}

function readCachedTaskAssignments(): TaskAssignmentRecord[] {
  if (typeof localStorage === 'undefined') return [];

  try {
    const raw = localStorage.getItem(TASK_ASSIGNMENTS_CACHE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeCachedTaskAssignments(assignments: TaskAssignmentRecord[]) {
  if (typeof localStorage === 'undefined') return;

  try {
    localStorage.setItem(TASK_ASSIGNMENTS_CACHE_KEY, JSON.stringify(assignments));
  } catch {
    // Ignore cache write issues
  }
}

let _cache: TaskAssignmentRecord[] = readCachedTaskAssignments();
let _loaded = _cache.length > 0;

function replaceCache(records: TaskAssignmentRecord[]) {
  _cache = records;
  _loaded = true;
  writeCachedTaskAssignments(_cache);
}

function upsertCacheRecord(record: TaskAssignmentRecord) {
  const index = _cache.findIndex((item) => item.userId === record.userId);

  if (index === -1) {
    _cache = [record, ..._cache];
  } else {
    const next = [..._cache];
    next[index] = record;
    _cache = next;
  }

  _loaded = true;
  writeCachedTaskAssignments(_cache);
}

function mergeRecords(records: TaskAssignmentRecord[], baseRecords: TaskAssignmentRecord[]) {
  const updatedUserIds = new Set(records.map((record) => record.userId));

  return [
    ...records,
    ...baseRecords.filter((record) => !updatedUserIds.has(record.userId)),
  ];
}

function buildOptimisticRecords(assignments: Omit<TaskAssignmentRecord, 'id'>[]): TaskAssignmentRecord[] {
  const existingIds = new Map(_cache.map((item) => [item.userId, item.id]));

  return assignments.map((assignment, index) => ({
    id: existingIds.get(assignment.userId) || `optimistic-${assignment.userId}-${index}`,
    ...assignment,
  }));
}

function mergeTaskAssignmentRecord(record: TaskAssignmentRecord, updates: TaskAssignmentUpdates): TaskAssignmentRecord {
  return {
    ...record,
    premiumTasks: updates.premiumTasks ?? record.premiumTasks,
    premiumProduct: updates.premiumProduct ?? record.premiumProduct,
    group: updates.group ?? record.group,
  };
}

function toUpsertPayload(record: TaskAssignmentRecord): Omit<TaskAssignmentRecord, 'id'> {
  return {
    userId: record.userId,
    userName: record.userName,
    membership: record.membership,
    maxSubmissions: record.maxSubmissions,
    premiumTasks: record.premiumTasks,
    group: record.group,
    premiumProduct: record.premiumProduct ?? null,
  };
}

export function getCachedTaskAssignments(): TaskAssignmentRecord[] {
  return [..._cache];
}

export async function fetchAllTaskAssignments(options: TaskAssignmentMutationOptions = {}): Promise<TaskAssignmentRecord[]> {
  if (options.useAdminFallback) {
    const records = await fetchAllTaskAssignmentsPrivileged();
    if (records !== undefined) {
      replaceCache(records);
      return _cache;
    }

    return _cache;
  }

  const { data, error } = await supabase
    .from('task_assignments')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching task assignments:', error);
    return _cache;
  }

  if (!data || data.length === 0) {
    return _cache.length > 0 ? _cache : [];
  }

  replaceCache(data.map(mapRow));
  return _cache;
}

export async function fetchUserTaskAssignment(userId: string, options: TaskAssignmentMutationOptions = {}): Promise<TaskAssignmentRecord | null> {
  if (options.useAdminFallback) {
    const record = await fetchTaskAssignmentPrivileged(userId);

    if (record === undefined) {
      return _loaded ? _cache.find((item) => item.userId === userId) || null : null;
    }
    if (!record) return null;

    upsertCacheRecord(record);
    return record;
  }

  const { data, error } = await supabase
    .from('task_assignments')
    .select('*')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('Error fetching user task assignment:', error);
    return _loaded ? _cache.find((item) => item.userId === userId) || null : null;
  }
  if (!data) return null;

  const mapped = mapRow(data);
  upsertCacheRecord(mapped);
  return mapped;
}

export async function upsertTaskAssignment(
  assignment: Omit<TaskAssignmentRecord, 'id'>,
  options: TaskAssignmentMutationOptions = {},
): Promise<TaskAssignmentRecord | null> {
  const previousCache = [..._cache];
  const optimisticRecord = buildOptimisticRecords([assignment])[0];
  upsertCacheRecord(optimisticRecord);

  if (options.useAdminFallback) {
    const savedRecord = await upsertTaskAssignmentPrivileged(assignment);

    if (!savedRecord) {
      replaceCache(previousCache);
      return null;
    }

    upsertCacheRecord(savedRecord);
    return savedRecord;
  }

  const { data, error } = await supabase
    .from('task_assignments')
    .upsert({
      user_id: assignment.userId,
      user_name: assignment.userName,
      membership: assignment.membership,
      max_submissions: assignment.maxSubmissions,
      premium_tasks: assignment.premiumTasks,
      assigned_group: assignment.group,
      premium_product: assignment.premiumProduct || null,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' })
    .select()
    .single();

  if (error) {
    console.error('Error upserting task assignment:', error);
    replaceCache(previousCache);
    return null;
  }
  if (!data) return optimisticRecord;

  const mapped = mapRow(data);
  upsertCacheRecord(mapped);
  return mapped;
}

export async function upsertMultipleAssignments(
  assignments: Omit<TaskAssignmentRecord, 'id'>[],
  options: TaskAssignmentMutationOptions = {},
): Promise<boolean> {
  const rows = assignments.map((a) => ({
    user_id: a.userId,
    user_name: a.userName,
    membership: a.membership,
    max_submissions: a.maxSubmissions,
    premium_tasks: a.premiumTasks,
    assigned_group: a.group,
    premium_product: a.premiumProduct || null,
    updated_at: new Date().toISOString(),
  }));

  const previousCache = [..._cache];
  const optimisticRecords = buildOptimisticRecords(assignments);
  replaceCache([
    ...optimisticRecords,
    ..._cache.filter((item) => !assignments.some((assignment) => assignment.userId === item.userId)),
  ]);

  if (options.useAdminFallback) {
    const savedRecords = await upsertMultipleAssignmentsPrivileged(assignments);

    if (savedRecords === undefined) {
      replaceCache(previousCache);
      return false;
    }

    replaceCache(mergeRecords(savedRecords, previousCache));
    return true;
  }

  const { error } = await supabase
    .from('task_assignments')
    .upsert(rows, { onConflict: 'user_id' });

  if (error) {
    console.error('Error upserting assignments:', error);
    replaceCache(previousCache);
    return false;
  }

  return true;
}

export async function deleteTaskAssignment(userId: string, options: TaskAssignmentMutationOptions = {}): Promise<boolean> {
  const previousCache = [..._cache];
  replaceCache(_cache.filter((item) => item.userId !== userId));

  if (options.useAdminFallback) {
    const success = await deleteTaskAssignmentPrivileged(userId);

    if (!success) {
      replaceCache(previousCache);
      return false;
    }

    return true;
  }

  const { error } = await supabase
    .from('task_assignments')
    .delete()
    .eq('user_id', userId);

  if (error) {
    console.error('Error deleting task assignment:', error);
    replaceCache(previousCache);
    return false;
  }

  return true;
}

export async function updateTaskAssignment(
  userId: string,
  updates: TaskAssignmentUpdates,
  options: TaskAssignmentMutationOptions = {},
): Promise<boolean> {
  const previousCache = [..._cache];
  const previousRecord = previousCache.find((item) => item.userId === userId) ?? null;
  replaceCache(_cache.map((item) => item.userId === userId ? mergeTaskAssignmentRecord(item, updates) : item));

  const dbUpdates: { updated_at: string; premium_tasks?: number; premium_product?: any; assigned_group?: string } = { updated_at: new Date().toISOString() };
  if (updates.premiumTasks !== undefined) dbUpdates.premium_tasks = updates.premiumTasks;
  if (updates.premiumProduct !== undefined) dbUpdates.premium_product = updates.premiumProduct;
  if (updates.group !== undefined) dbUpdates.assigned_group = updates.group;

  if (options.useAdminFallback) {
    const updatedRecord = await updateTaskAssignmentPrivileged(userId, updates);

    if (!updatedRecord) {
      const baseRecord = previousRecord ?? await fetchTaskAssignmentPrivileged(userId);

      if (!baseRecord) {
        replaceCache(previousCache);
        return false;
      }

      const upsertedRecord = await upsertTaskAssignmentPrivileged(
        toUpsertPayload(mergeTaskAssignmentRecord(baseRecord, updates)),
      );

      if (!upsertedRecord) {
        replaceCache(previousCache);
        return false;
      }

      upsertCacheRecord(upsertedRecord);
      return true;
    }

    upsertCacheRecord(updatedRecord);
    return true;
  }

  const { error } = await supabase
    .from('task_assignments')
    .update(dbUpdates)
    .eq('user_id', userId);

  if (error) {
    console.error('Error updating task assignment:', error);
    replaceCache(previousCache);
    return false;
  }

  return true;
}
