import { supabase } from '@/integrations/supabase/client';
import type { MembershipLevel } from '@/types/membership';

export interface UpgradeTarget {
  userId: string;
  targetLevel: MembershipLevel;
  setAt: string;
}

export interface UpgradeRequest {
  id: string;
  userId: string;
  userName: string;
  currentLevel: MembershipLevel;
  targetLevel: MembershipLevel;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: string;
}

// In-memory caches
let _targets: UpgradeTarget[] = [];
let _requests: UpgradeRequest[] = [];
let _targetsLoaded = false;
let _requestsLoaded = false;

export async function loadUpgradeTargets(): Promise<UpgradeTarget[]> {
  const { data, error } = await supabase.from('upgrade_targets').select('*');
  if (error) { console.error('Error fetching upgrade targets:', error); return _targets; }
  _targets = (data || []).map(r => ({
    userId: r.user_id,
    targetLevel: r.target_level as MembershipLevel,
    setAt: r.set_at,
  }));
  _targetsLoaded = true;
  return _targets;
}

export async function loadUpgradeRequests(): Promise<UpgradeRequest[]> {
  const { data, error } = await supabase
    .from('upgrade_requests')
    .select('*')
    .order('requested_at', { ascending: false });
  if (error) { console.error('Error fetching upgrade requests:', error); return _requests; }
  _requests = (data || []).map(r => ({
    id: r.id,
    userId: r.user_id,
    userName: r.user_name,
    currentLevel: r.current_level as MembershipLevel,
    targetLevel: r.target_level as MembershipLevel,
    status: r.status as 'pending' | 'approved' | 'rejected',
    requestedAt: r.requested_at,
  }));
  _requestsLoaded = true;
  return _requests;
}

// Sync getters
export function getUpgradeTargets(): UpgradeTarget[] {
  if (!_targetsLoaded) loadUpgradeTargets();
  return _targets;
}

export function getUpgradeRequests(): UpgradeRequest[] {
  if (!_requestsLoaded) loadUpgradeRequests();
  return _requests;
}

export function getUpgradeTarget(userId: string): UpgradeTarget | null {
  return getUpgradeTargets().find(t => t.userId === userId) || null;
}

export async function setUpgradeTarget(userId: string, targetLevel: MembershipLevel): Promise<void> {
  await supabase
    .from('upgrade_targets')
    .upsert({ user_id: userId, target_level: targetLevel, set_at: new Date().toISOString() }, { onConflict: 'user_id' });
  // Update cache
  _targets = _targets.filter(t => t.userId !== userId);
  _targets.push({ userId, targetLevel, setAt: new Date().toISOString() });
}

export async function clearUpgradeTarget(userId: string): Promise<void> {
  await supabase.from('upgrade_targets').delete().eq('user_id', userId);
  _targets = _targets.filter(t => t.userId !== userId);
}

export async function addUpgradeRequest(req: Omit<UpgradeRequest, 'id'> & { id?: string }): Promise<void> {
  const { data } = await supabase.from('upgrade_requests').insert({
    user_id: req.userId,
    user_name: req.userName,
    current_level: req.currentLevel,
    target_level: req.targetLevel,
    status: req.status,
    requested_at: req.requestedAt,
  }).select().single();
  if (data) {
    _requests.unshift({
      id: data.id,
      userId: data.user_id,
      userName: data.user_name,
      currentLevel: data.current_level as MembershipLevel,
      targetLevel: data.target_level as MembershipLevel,
      status: data.status as 'pending' | 'approved' | 'rejected',
      requestedAt: data.requested_at,
    });
  }
}

export async function updateUpgradeRequest(id: string, updates: Partial<UpgradeRequest>): Promise<void> {
  const dbUpdates: { status?: string; user_name?: string } = {};
  if (updates.status !== undefined) dbUpdates.status = updates.status;
  if (updates.userName !== undefined) dbUpdates.user_name = updates.userName;
  await supabase.from('upgrade_requests').update(dbUpdates).eq('id', id);
  const idx = _requests.findIndex(r => r.id === id);
  if (idx !== -1) _requests[idx] = { ..._requests[idx], ...updates };
}

export async function deleteUpgradeRequest(id: string): Promise<void> {
  await supabase.from('upgrade_requests').delete().eq('id', id);
  _requests = _requests.filter(r => r.id !== id);
}

// Legacy
export function saveUpgradeTargets(_targets: UpgradeTarget[]) {}
export function saveUpgradeRequests(_requests: UpgradeRequest[]) {}

// Membership deposit costs
export const MEMBERSHIP_DEPOSITS: Record<MembershipLevel, number> = {
  normal: 99,
  silver: 399,
  gold: 999,
  platinum: 3999,
  diamond: 7999,
};

const LEVEL_ORDER: MembershipLevel[] = ['normal', 'silver', 'gold', 'platinum', 'diamond'];

export function isHigherLevel(target: MembershipLevel, current: MembershipLevel): boolean {
  return LEVEL_ORDER.indexOf(target) > LEVEL_ORDER.indexOf(current);
}

export function getNextLevels(current: MembershipLevel): MembershipLevel[] {
  const idx = LEVEL_ORDER.indexOf(current);
  return LEVEL_ORDER.slice(idx + 1);
}
