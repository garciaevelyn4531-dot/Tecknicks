import { supabase } from '@/integrations/supabase/client';
import type { MembershipLevel } from '@/types/membership';

export interface PremiumTaskProduct {
  name: string;
  name2?: string;
  image?: string;
  image2?: string;
  price1?: number;
  price2?: number;
  position: number;
  amount: number;
  commission: number;
}

export interface AdminTaskAssignmentRecord {
  id: string;
  userId: string;
  userName: string;
  membership: MembershipLevel;
  maxSubmissions: number;
  premiumTasks: number;
  group: string;
  premiumProduct?: PremiumTaskProduct | PremiumTaskProduct[] | null;
}

export interface AdminTaskAssignmentUpdate {
  premiumTasks?: number;
  premiumProduct?: PremiumTaskProduct | PremiumTaskProduct[] | null;
  group?: string;
}

export interface AdminSubmissionCountRecord {
  userId: string;
  totalSubmitted: number;
}

interface AdminTaskAssignmentResponse {
  success?: boolean;
  error?: string;
  record?: AdminTaskAssignmentRecord | null;
  records?: AdminTaskAssignmentRecord[];
  counts?: AdminSubmissionCountRecord[];
}

async function invokeAdminTaskAssignmentRequest(
  action: 'list' | 'get' | 'submission-counts' | 'upsert' | 'upsert-many' | 'update' | 'delete' | 'clear-records',
  payload: Record<string, unknown> = {},
): Promise<AdminTaskAssignmentResponse | undefined> {
  const { data, error } = await supabase.functions.invoke('admin-task-assignments', {
    body: {
      action,
      ...payload,
    },
  });

  if (error) {
    console.error('Admin task assignment request failed:', error);
    return undefined;
  }

  const response = (data ?? undefined) as AdminTaskAssignmentResponse | undefined;
  if (response?.success === false) {
    console.error('Admin task assignment request failed:', response.error || 'Unknown error');
    return undefined;
  }

  return response;
}

export async function adminFetchAllTaskAssignments(): Promise<AdminTaskAssignmentRecord[] | undefined> {
  const response = await invokeAdminTaskAssignmentRequest('list');
  if (!response) return undefined;
  return response.records ?? [];
}

export async function adminFetchTaskAssignment(userId: string): Promise<AdminTaskAssignmentRecord | null | undefined> {
  const response = await invokeAdminTaskAssignmentRequest('get', { userId });
  if (!response) return undefined;
  return response.record ?? null;
}

export async function adminFetchSubmissionCounts(userIds?: string[]): Promise<AdminSubmissionCountRecord[] | undefined> {
  const response = await invokeAdminTaskAssignmentRequest(
    'submission-counts',
    userIds && userIds.length > 0 ? { userIds } : {},
  );
  if (!response) return undefined;
  return response.counts ?? [];
}

export async function adminUpsertTaskAssignment(
  assignment: Omit<AdminTaskAssignmentRecord, 'id'>,
): Promise<AdminTaskAssignmentRecord | undefined> {
  const response = await invokeAdminTaskAssignmentRequest('upsert', { assignment });
  return response?.record ?? undefined;
}

export async function adminUpsertMultipleTaskAssignments(
  assignments: Omit<AdminTaskAssignmentRecord, 'id'>[],
): Promise<AdminTaskAssignmentRecord[] | undefined> {
  const response = await invokeAdminTaskAssignmentRequest('upsert-many', { assignments });
  if (!response) return undefined;
  return response.records ?? [];
}

export async function adminDeleteTaskAssignment(userId: string): Promise<boolean> {
  const response = await invokeAdminTaskAssignmentRequest('delete', { userId });
  return !!response;
}

export async function adminClearRecords(userId: string): Promise<boolean> {
  const response = await invokeAdminTaskAssignmentRequest('clear-records', { userId });
  return !!response;
}

export async function adminUpdateTaskAssignment(
  userId: string,
  updates: AdminTaskAssignmentUpdate,
): Promise<AdminTaskAssignmentRecord | undefined> {
  const response = await invokeAdminTaskAssignmentRequest('update', { userId, updates });
  return response?.record ?? undefined;
}