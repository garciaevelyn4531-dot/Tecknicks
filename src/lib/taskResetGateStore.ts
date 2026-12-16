import { supabase } from '@/integrations/supabase/client';

const TASK_RESET_GATE_PREFIX = 'task_reset_gate:';
const cache = new Map<string, boolean>();

export function getTaskResetGateKey(userId: string) {
  return `${TASK_RESET_GATE_PREFIX}${userId}`;
}

export async function getTaskResetBlocked(userId: string, forceRefresh = false): Promise<boolean> {
  if (!userId) return false;

  const cacheKey = getTaskResetGateKey(userId);
  if (!forceRefresh && cache.has(cacheKey)) return cache.get(cacheKey) ?? false;

  const { data, error } = await supabase
    .from('platform_settings')
    .select('value')
    .eq('key', cacheKey)
    .maybeSingle();

  if (error) {
    console.error('Error loading task reset gate:', error);
    return cache.get(cacheKey) ?? false;
  }

  const blocked = Boolean((data?.value as { blocked?: boolean } | null)?.blocked);
  cache.set(cacheKey, blocked);
  return blocked;
}

export async function setTaskResetBlocked(userId: string, blocked: boolean): Promise<boolean> {
  if (!userId) return false;

  const key = getTaskResetGateKey(userId);
  const updatedAt = new Date().toISOString();
  const value = {
    blocked,
    updated_at: updatedAt,
  };

  const { error } = await supabase
    .from('platform_settings')
    .upsert({ key, value, updated_at: updatedAt }, { onConflict: 'key' });

  if (error) {
    console.error('Error saving task reset gate:', error);
    return false;
  }

  cache.set(key, blocked);
  return true;
}

export function primeTaskResetBlocked(userId: string, blocked: boolean) {
  if (!userId) return;
  cache.set(getTaskResetGateKey(userId), blocked);
}
