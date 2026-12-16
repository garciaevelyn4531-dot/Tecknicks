import { supabase } from '@/integrations/supabase/client';
import type { MembershipLevel } from '@/types/membership';

// In-memory profile cache with 5-second TTL to avoid redundant DB calls
const _profileCache = new Map<string, { data: ProfileData; ts: number }>();
const PROFILE_CACHE_TTL = 5000; // 5 seconds

function getCachedProfile(userId: string): ProfileData | null {
  const entry = _profileCache.get(userId);
  if (!entry) return null;
  if (Date.now() - entry.ts > PROFILE_CACHE_TTL) {
    _profileCache.delete(userId);
    return null;
  }
  return entry.data;
}

function setCachedProfile(userId: string, data: ProfileData) {
  _profileCache.set(userId, { data, ts: Date.now() });
}

export function invalidateProfileCache(userId?: string) {
  if (userId) _profileCache.delete(userId);
  else _profileCache.clear();
}

const PROFILES_CACHE_KEY = 'dm_profiles_cache';

function readCachedProfiles(): ProfileData[] {
  try {
    const raw = localStorage.getItem(PROFILES_CACHE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeCachedProfiles(profiles: ProfileData[]) {
  try {
    localStorage.setItem(PROFILES_CACHE_KEY, JSON.stringify(profiles));
  } catch {
    // Ignore cache write issues
  }
}

function publishProfileUpdate(userId: string, updates: Record<string, unknown>) {
  if (typeof window === 'undefined') return;

  const cachedProfiles = readCachedProfiles();
  const index = cachedProfiles.findIndex((profile) => profile.user_id === userId);
  if (index >= 0) {
    cachedProfiles[index] = { ...cachedProfiles[index], ...updates } as ProfileData;
    writeCachedProfiles(cachedProfiles);
    setCachedProfile(userId, cachedProfiles[index]);
  }

  const balance = updates.balance;
  const onHoldBalance = updates.on_hold_balance;
  if (typeof balance === 'number' || typeof onHoldBalance === 'number') {
    const balanceKey = `dm_balance_cache_${userId}`;
    try {
      const previous = JSON.parse(localStorage.getItem(balanceKey) || '{}');
      localStorage.setItem(balanceKey, JSON.stringify({
        balance: typeof balance === 'number' ? balance : Number(previous.balance ?? 0),
        onHoldBalance: typeof onHoldBalance === 'number' ? onHoldBalance : Number(previous.onHoldBalance ?? 0),
      }));
    } catch {}
  }

  window.dispatchEvent(new CustomEvent('profile:updated', { detail: { userId, updates } }));
}

export interface ProfileData {
  id: string;
  user_id: string;
  name: string;
  username: string;
  email: string;
  phone: string;
  membership: MembershipLevel;
  balance: number;
  credit_score: number;
  referred_by: string;
  invitation_code: string;
  location: string;
  status: 'active' | 'suspended';
  transaction_password: string;
  avatar_url: string;
  is_training: boolean;
  joined_at: string;
  on_hold_balance: number;
  negative_cleared: boolean;
  role: string;
  referral_commission_enabled?: boolean;
  total_earnings?: number;
  today_earnings?: number;
}

export interface AdminFundsAdjustmentResult {
  balance: number;
  on_hold_balance: number;
  negative_cleared: boolean;
  applied_to_negative: number;
  moved_to_on_hold: number;
}

function mapProfileRow(p: any): ProfileData {
  return {
    id: p.id,
    user_id: p.user_id,
    name: p.name,
    username: p.username,
    email: p.email,
    phone: p.phone || '',
    membership: p.membership as MembershipLevel,
    balance: Number(p.balance),
    credit_score: p.credit_score,
    referred_by: p.referred_by || '',
    invitation_code: p.invitation_code,
    location: p.location || '',
    status: p.status as 'active' | 'suspended',
    transaction_password: p.transaction_password,
    avatar_url: p.avatar_url || '',
    is_training: p.is_training,
    joined_at: p.joined_at,
    on_hold_balance: Number(p.on_hold_balance ?? 0),
    negative_cleared: !!p.negative_cleared,
    role: (p as any).role || 'user',
    referral_commission_enabled: !!(p as any).referral_commission_enabled,
    total_earnings: Number((p as any).total_earnings ?? 0),
    today_earnings: Number((p as any).today_earnings ?? (p as any).total_earnings ?? 0),
  };
}

async function fetchAllProfilesViaAdmin(): Promise<ProfileData[] | undefined> {
  const { data, error } = await supabase.functions.invoke('admin-profiles', {
    body: {
      action: 'list',
    },
  });

  if (error) {
    console.error('Admin profile fetch failed:', error);
    return undefined;
  }

  if (!data?.success || !Array.isArray(data.profiles)) {
    console.error('Admin profile fetch failed:', data?.error || 'Invalid response');
    return undefined;
  }

  return data.profiles.map(mapProfileRow);
}

// Fetch all profiles from Supabase
export async function fetchAllProfiles(): Promise<ProfileData[]> {
  const adminProfiles = await fetchAllProfilesViaAdmin();

  // Always query the complete profiles table as well. The admin function may
  // return a limited page, while the management screen must show every user.
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('joined_at', { ascending: false });

  if (error) {
    console.error('Error fetching profiles:', error);
    if (adminProfiles && adminProfiles.length > 0) {
      writeCachedProfiles(adminProfiles);
      return adminProfiles;
    }
    return readCachedProfiles();
  }

  if (!data || data.length === 0) {
    // DB returned empty — keep cache to prevent data disappearing during concurrent writes
    const cached = readCachedProfiles();
    if (cached.length > 0) return cached;
    return [];
  }

  const databaseProfiles = (data ?? []).map(mapProfileRow);
  const cachedByUserId = new Map(readCachedProfiles().map((profile) => [profile.user_id, profile]));
  const profiles = databaseProfiles.map((profile) => {
    const cached = cachedByUserId.get(profile.user_id);
    if (!cached) return profile;
    return {
      ...profile,
      // Keep cached values only for local fallback writes. A fresh database
      // response must remain the canonical value in production.
      balance: profile.balance,
      on_hold_balance: profile.on_hold_balance,
      total_earnings: profile.total_earnings ?? cached.total_earnings,
      today_earnings: profile.today_earnings ?? cached.today_earnings,
    };
  });

  writeCachedProfiles(profiles);
  return profiles;
}

// Fetch a single profile by user_id
export async function fetchProfile(userId: string, skipCache = false): Promise<ProfileData | null> {
  if (!skipCache) {
    const cached = getCachedProfile(userId);
    if (cached) return cached;
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('user_id', userId)
    .single();

  if (error || !data) {
    const cached = readCachedProfiles().find((profile) => profile.user_id === userId);
    return cached ?? null;
  }

  const profile: ProfileData = {
    id: data.id,
    user_id: data.user_id,
    name: data.name,
    username: data.username,
    email: data.email,
    phone: data.phone || '',
    membership: data.membership as MembershipLevel,
    balance: Number(data.balance),
    credit_score: data.credit_score,
    referred_by: data.referred_by || '',
    invitation_code: data.invitation_code,
    location: data.location || '',
    status: data.status as 'active' | 'suspended',
    transaction_password: data.transaction_password,
    avatar_url: data.avatar_url || '',
    is_training: data.is_training,
    joined_at: data.joined_at,
    on_hold_balance: Number(data.on_hold_balance ?? 0),
    negative_cleared: !!data.negative_cleared,
    role: (data as any).role || 'user',
    referral_commission_enabled: !!(data as any).referral_commission_enabled,
    total_earnings: Number((data as any).total_earnings ?? 0),
    today_earnings: Number((data as any).today_earnings ?? (data as any).total_earnings ?? 0),
  };

  // A successful fresh database read is authoritative. Cached balances are only
  // used when the database is unavailable; merging them here could overwrite a
  // newer server value with an older browser value.
  setCachedProfile(userId, profile);
  return profile;
}

// Update a profile in Supabase (client-side - works for own profile only due to RLS)
type ProfileUpdate = Partial<Omit<ProfileData, 'total_earnings' | 'today_earnings'>>;

export async function updateProfile(userId: string, updates: ProfileUpdate): Promise<boolean> {
  invalidateProfileCache(userId);
  const { error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('user_id', userId);

  if (error) {
    console.error('Error updating profile:', error);
    return false;
  }
  invalidateProfileCache(userId);
  return true;
}

// Admin-privileged profile update via backend function (bypasses RLS)
export async function adminUpdateProfile(
  userId: string,
  updates: Record<string, unknown>,
  password?: string,
): Promise<boolean> {
  const requiresAuthUpdate = Boolean(password) || typeof updates.email === 'string';
  try {
    const { data, error } = await supabase.functions.invoke('admin-update-profile', {
      body: { userId, updates, password },
    });

    if (!error && data?.success) {
      invalidateProfileCache(userId);
      publishProfileUpdate(userId, updates);
      return true;
    }

    if (requiresAuthUpdate) {
      console.error('Admin credential update failed:', error || data?.error);
      return false;
    }

    console.warn('Admin profile function unavailable; using shared local profile state.', error || data?.error);
  } catch (error) {
    if (requiresAuthUpdate) {
      console.error('Admin credential update failed:', error);
      return false;
    }

    console.warn('Admin profile function unavailable; using shared local profile state.', error);
  }

  // The app is also run without integrations. Keep one shared profile cache so
  // admin and user panels see the same result immediately in that mode.
  const current = readCachedProfiles().find((profile) => profile.user_id === userId)
    ?? await fetchProfile(userId, true);
  if (!current) return false;

  const next = { ...current, ...updates } as ProfileData;
  const profiles = readCachedProfiles();
  const index = profiles.findIndex((profile) => profile.user_id === userId);
  if (index >= 0) profiles[index] = next;
  else profiles.push(next);
  writeCachedProfiles(profiles);
  setCachedProfile(userId, next);
  publishProfileUpdate(userId, updates);
  return true;
}

// Update balance directly in Supabase
export async function updateBalance(userId: string, newBalance: number): Promise<boolean> {
  const { error } = await supabase
    .from('profiles')
    .update({ balance: newBalance })
    .eq('user_id', userId);

  if (error) {
    console.error('Error updating balance:', error);
    return false;
  }
  return true;
}

export async function clearNegativeBalance(userId: string): Promise<boolean> {
  const profile = await fetchProfile(userId);
  if (!profile) return false;
  if (profile.balance >= 0) return true;

  const { data, error } = await supabase.functions.invoke('admin-clear-negative', {
    body: {
      userId,
    },
  });

  if (error) {
    console.error('Error clearing negative balance via backend function:', error);
    return false;
  }

  return !!data?.success && Number(data?.balance ?? 0) >= 0;
}

export async function applyAdminFundsAdjustment(
  userId: string,
  amount: number,
  mode: 'add' | 'deduct'
): Promise<AdminFundsAdjustmentResult | null> {
  const profile = (await fetchProfile(userId, true)) ?? readCachedProfiles().find((cached) => cached.user_id === userId) ?? null;
  if (!profile || amount <= 0) return null;

  let updates: Record<string, unknown>;
  let result: AdminFundsAdjustmentResult;

  if (mode === 'deduct') {
    const nextBalance = profile.balance - amount;
    updates = {
      balance: nextBalance,
      negative_cleared: nextBalance < 0 ? false : profile.negative_cleared,
    };
    result = {
      balance: nextBalance,
      on_hold_balance: profile.on_hold_balance,
      negative_cleared: nextBalance < 0 ? false : profile.negative_cleared,
      applied_to_negative: 0,
      moved_to_on_hold: 0,
    };
  } else if (profile.balance < 0) {
    const negativeAmount = Math.abs(profile.balance);

    if (amount < negativeAmount) {
      const nextBalance = profile.balance + amount;
      updates = { balance: nextBalance, negative_cleared: false };
      result = {
        balance: nextBalance,
        on_hold_balance: profile.on_hold_balance,
        negative_cleared: false,
        applied_to_negative: amount,
        moved_to_on_hold: 0,
      };
    } else {
      const remainder = amount - negativeAmount;
      const nextOnHold = profile.on_hold_balance + remainder;
      updates = { balance: 0, on_hold_balance: nextOnHold, negative_cleared: true };
      result = {
        balance: 0,
        on_hold_balance: nextOnHold,
        negative_cleared: true,
        applied_to_negative: negativeAmount,
        moved_to_on_hold: remainder,
      };
    }
  } else {
    const nextBalance = profile.balance + amount;
    updates = { balance: nextBalance };
    result = {
      balance: nextBalance,
      on_hold_balance: profile.on_hold_balance,
      negative_cleared: profile.negative_cleared,
      applied_to_negative: 0,
      moved_to_on_hold: 0,
    };
  }

  // Use privileged backend to bypass RLS
  const success = await adminUpdateProfile(userId, updates);
  if (!success) return null;

  setCachedProfile(userId, { ...profile, ...updates } as ProfileData);
  publishProfileUpdate(userId, updates);
  return result;
}

export async function holdFundsForTask(userId: string, amount: number): Promise<boolean> {
  const profile = await fetchProfile(userId, true);
  if (!profile || amount <= 0) return false;

  return updateProfile(userId, {
    balance: profile.balance - amount,
    on_hold_balance: profile.on_hold_balance + amount,
    negative_cleared: false,
  });
}

export async function releaseOnHoldFundsToBalance(userId: string, profitAmount: number): Promise<boolean> {
  const profile = await fetchProfile(userId, true);
  if (!profile) return false;

  return updateProfile(userId, {
    balance: Math.max(profile.balance, 0) + profile.on_hold_balance + profitAmount,
    on_hold_balance: 0,
    negative_cleared: false,
  });
}

// Add to balance (atomic-like via fetch + update)
export async function addToBalance(userId: string, amount: number): Promise<boolean> {
  const profile = await fetchProfile(userId, true);
  if (!profile) return false;
  return updateBalance(userId, profile.balance + amount);
}

// Deduct from balance
export async function deductFromBalance(userId: string, amount: number): Promise<boolean> {
  const profile = await fetchProfile(userId, true);
  if (!profile) return false;
  return updateBalance(userId, profile.balance - amount);
}

// Get balance
export async function getBalance(userId: string): Promise<number> {
  const profile = await fetchProfile(userId);
  return profile?.balance ?? 0;
}

// Resolve referrer by invitation code
export async function resolveReferrerCloud(code: string): Promise<string | null> {
  if (!code) return null;
  const { data } = await supabase
    .from('profiles')
    .select('name')
    .eq('invitation_code', code)
    .single();
  return data?.name || null;
}

// Credit referrer commission (only if submitter has referral_commission_enabled)
export async function creditReferrerCloud(referralCode: string, profitAmount: number, submitterUserId?: string): Promise<void> {
  if (!referralCode || profitAmount <= 0) return;

  const { data, error } = await supabase.functions.invoke('apply-referral-commission', {
    body: {
      submitterUserId,
      referralCode,
      profitAmount,
    },
  });

  if (error || data?.success === false) {
    console.error('Error crediting referral commission:', error || data?.error);
  }
}
