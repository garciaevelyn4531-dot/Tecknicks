import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/context/AuthContext';
import { fetchProfile } from '@/lib/profileStore';
import { SUBMISSIONS_UPDATED_EVENT } from '@/lib/submissionEvents';

interface BalanceState {
  balance: number;
  onHoldBalance: number;
  todayEarnings: number;
  loaded: boolean;
}

interface BalanceContextType extends BalanceState {
  refreshBalance: () => Promise<void>;
  refreshTodayEarnings: () => Promise<void>;
}

const CACHE_KEY = 'dm_balance_cache';

function startOfTodayISO(): string {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now.toISOString();
}

function readCache(userId: string): BalanceState | null {
  try {
    const raw = localStorage.getItem(`${CACHE_KEY}_${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return {
      balance: parsed.balance ?? 0,
      onHoldBalance: parsed.onHoldBalance ?? 0,
      todayEarnings: parsed.todayEarnings ?? 0,
      loaded: true,
    };
  } catch { return null; }
}

function writeCache(userId: string, state: BalanceState) {
  try {
    const raw = localStorage.getItem(`${CACHE_KEY}_${userId}`);
    const previous = raw ? JSON.parse(raw) : {};
    localStorage.setItem(`${CACHE_KEY}_${userId}`, JSON.stringify({
      ...previous,
      balance: state.balance,
      onHoldBalance: state.onHoldBalance,
      todayEarnings: state.todayEarnings,
    }));
  } catch { /* ignore */ }
}

const BalanceContext = createContext<BalanceContextType>({
  balance: 0,
  onHoldBalance: 0,
  todayEarnings: 0,
  loaded: false,
  refreshBalance: async () => {},
  refreshTodayEarnings: async () => {},
});

export function BalanceProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [state, setState] = useState<BalanceState>({ balance: 0, onHoldBalance: 0, todayEarnings: 0, loaded: false });
  const mountedRef = useRef(true);
  const stateRef = useRef(state);
  stateRef.current = state;

  const fetchBalanceFromDB = useCallback(async () => {
    if (!user) return;
    const profile = await fetchProfile(user.id, true);
    if (!profile || !mountedRef.current) return;
    setState((current) => {
      const next: BalanceState = {
        ...current,
        balance: profile.balance,
        onHoldBalance: profile.on_hold_balance,
        loaded: true,
      };
      writeCache(user.id, next);
      return next;
    });
  }, [user]);

  const fetchTodayEarnings = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from('submissions')
      .select('profit')
      .eq('user_id', user.id)
      .gte('submitted_at', startOfTodayISO());
    if (error || !mountedRef.current) return;
    const total = (data ?? []).reduce((sum, row: any) => sum + Number(row.profit ?? 0), 0);
    setState((current) => {
      const next: BalanceState = { ...current, todayEarnings: total, loaded: true };
      writeCache(user.id, next);
      return next;
    });
  }, [user]);

  // On mount / user change: read cache immediately, then fetch from DB
  useEffect(() => {
    mountedRef.current = true;
    if (!user) {
      setState({ balance: 0, onHoldBalance: 0, todayEarnings: 0, loaded: false });
      return;
    }

    // Instant: read cached balance
    const cached = readCache(user.id);
    if (cached) setState(cached);

    // Then fetch fresh
    fetchBalanceFromDB();
    fetchTodayEarnings();

    return () => { mountedRef.current = false; };
  }, [user, fetchBalanceFromDB, fetchTodayEarnings]);

  // Apply same-tab and cross-tab admin changes immediately, then confirm from the database.
  useEffect(() => {
    if (!user) return;

    const applyProfileUpdate = (event: Event) => {
      const detail = (event as CustomEvent<{ userId?: string; updates?: Record<string, unknown> }>).detail;
      if (detail?.userId !== user.id || !detail.updates) return;
      const updates = detail.updates;
      setState((current) => ({
        ...current,
        balance: typeof updates.balance === 'number' ? updates.balance : current.balance,
        onHoldBalance: typeof updates.on_hold_balance === 'number' ? updates.on_hold_balance : current.onHoldBalance,
        loaded: true,
      }));
      void fetchBalanceFromDB();
    };

    const handleSubmissionsUpdate = () => { void fetchTodayEarnings(); };

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== `dm_balance_cache_${user.id}` || !event.newValue) return;
      try {
        const cached = JSON.parse(event.newValue);
        setState((current) => ({ ...current, ...cached, loaded: true }));
      } catch {}
    };

    window.addEventListener('profile:updated', applyProfileUpdate);
    window.addEventListener(SUBMISSIONS_UPDATED_EVENT, handleSubmissionsUpdate);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('profile:updated', applyProfileUpdate);
      window.removeEventListener(SUBMISSIONS_UPDATED_EVENT, handleSubmissionsUpdate);
      window.removeEventListener('storage', handleStorage);
    };
  }, [user, fetchBalanceFromDB, fetchTodayEarnings]);

  // Realtime subscription
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`balance-global-${user.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'profiles',
        filter: `user_id=eq.${user.id}`,
      }, (payload: any) => {
        // Try to extract balance directly from payload for instant update
        const newRow = payload?.new;
        if (newRow && typeof newRow.balance !== 'undefined') {
          setState((current) => {
            const next: BalanceState = {
              ...current,
              balance: Number(newRow.balance),
              onHoldBalance: Number(newRow.on_hold_balance ?? current.onHoldBalance),
              loaded: true,
            };
            writeCache(user.id, next);
            return next;
          });
        } else {
          // Fallback: refetch
          fetchBalanceFromDB();
        }
      })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'submissions',
        filter: `user_id=eq.${user.id}`,
      }, () => { void fetchTodayEarnings(); })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user, fetchBalanceFromDB, fetchTodayEarnings]);

  // Roll today's earnings over at midnight and keep long-lived sessions accurate.
  useEffect(() => {
    if (!user) return;
    const interval = setInterval(() => { void fetchTodayEarnings(); }, 60_000);
    const onFocus = () => { void fetchBalanceFromDB(); void fetchTodayEarnings(); };
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [user, fetchBalanceFromDB, fetchTodayEarnings]);

  return (
    <BalanceContext.Provider value={{ ...state, refreshBalance: fetchBalanceFromDB, refreshTodayEarnings: fetchTodayEarnings }}>
      {children}
    </BalanceContext.Provider>
  );
}

export function useBalance() {
  return useContext(BalanceContext);
}
