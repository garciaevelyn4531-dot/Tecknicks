import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { User } from '@/types/membership';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { getSuperAdmin, loadTrialBonusEnabled, loadTrialBonusAmount, SUPER_ADMIN_LOGIN_EMAIL } from '@/lib/userStore';
import { detectAndUpdateLocation } from '@/lib/geoLocation';
import { resolveLoginTarget } from '@/lib/authLoginResolver';
import { fetchProfile } from '@/lib/profileStore';
import { loadPlatformSetting } from '@/lib/contentStore';
import type { Database } from '@/integrations/supabase/types';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  impersonating: boolean;
  impersonatedUserId: string | null;
  startImpersonation: (userId: string) => Promise<void>;
  stopImpersonation: () => void;
  login: (identifier: string, password: string, portal?: 'user' | 'admin') => Promise<{ success: boolean; error?: string; redirectTo?: string }>;
  signup: (data: { name: string; username: string; email: string; password: string; transactionPassword: string; referralCode?: string; phone?: string }) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  updateUser: (updates: Partial<User>) => void;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);
const AUTH_PROFILE_SELECT = 'user_id, name, username, email, role, membership, joined_at, avatar_url, status';
type AuthProfile = Pick<
  Database['public']['Tables']['profiles']['Row'],
  'user_id' | 'name' | 'username' | 'email' | 'role' | 'membership' | 'joined_at' | 'avatar_url'
>;

function clearStoredAuthState() {
  if (typeof window === 'undefined') return;

  const storageTargets = [window.localStorage, window.sessionStorage];

  storageTargets.forEach((storage) => {
    const keysToRemove: string[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (!key) continue;

      if (
        key === 'supabase.auth.token'
        || (key.startsWith('sb-') && (key.includes('auth-token') || key.includes('code-verifier')))
      ) {
        keysToRemove.push(key);
      }
    }

    keysToRemove.forEach((key) => storage.removeItem(key));
  });
}

function isRetryableAuthFailure(error: unknown): boolean {
  const status = Number((error as { status?: number } | null)?.status ?? 0);
  const message = String((error as { message?: string } | null)?.message ?? '').toLowerCase();

  return status >= 500
    || message.includes('timed out')
    || message.includes('authretryablefetcherror')
    || message.includes('upstream request timeout')
    || message.includes('failed to fetch');
}

function getLoginErrorMessage(error: unknown): string {
  if (isRetryableAuthFailure(error)) {
    return 'Login timed out. Please try again now.';
  }

  const message = String((error as { message?: string } | null)?.message ?? '').trim();
  return message && message !== '{}' ? message : 'Invalid credentials';
}

function isCredentialFailureMessage(message: string | undefined): boolean {
  const normalized = String(message ?? '').trim().toLowerCase();
  return normalized.includes('invalid credentials')
    || normalized.includes('account not found')
    || normalized.includes('missing credentials')
    || normalized.includes('suspended');
}

async function mapProfileToUser(profile: AuthProfile): Promise<User> {
  let isAdmin = profile.role === 'admin' || profile.role === 'super_admin';
  if (!isAdmin && profile.user_id) {
    const { data: roles, error } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', profile.user_id)
      .in('role', ['admin', 'super_admin']);
    if (error) {
      console.error('Unable to load user roles:', error);
    } else {
      isAdmin = (roles ?? []).some((role) => role.role === 'admin' || role.role === 'super_admin');
    }
  }

  return {
    id: profile.user_id,
    name: profile.name,
    username: profile.username,
    email: profile.email,
    role: isAdmin ? 'admin' : 'user',
    membership: profile.membership as User['membership'],
    joinedAt: profile.joined_at?.split('T')[0] || '',
    avatar: profile.avatar_url || undefined,
  };
}

function readCachedUser(): User | null {
  try {
    const raw = localStorage.getItem('dm_user');
    if (!raw) return null;
    return JSON.parse(raw) as User;
  } catch { return null; }
}

function writeCachedUser(u: User | null) {
  try {
    if (u) localStorage.setItem('dm_user', JSON.stringify(u));
    else localStorage.removeItem('dm_user');
  } catch { /* ignore */ }
}

function clearPopupSeenState(userId?: string) {
  if (typeof window === 'undefined') return;

  if (userId) {
    window.sessionStorage.removeItem(`dm_popup_seen_${userId}`);
    return;
  }

  const keysToRemove: string[] = [];
  for (let index = 0; index < window.sessionStorage.length; index += 1) {
    const key = window.sessionStorage.key(index);
    if (key?.startsWith('dm_popup_seen_')) {
      keysToRemove.push(key);
    }
  }

  keysToRemove.forEach((key) => window.sessionStorage.removeItem(key));
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserRaw] = useState<User | null>(() => readCachedUser());
  const [isLoading, setIsLoading] = useState(() => readCachedUser() === null);

  const setUser = React.useCallback((value: User | null | ((prev: User | null) => User | null)) => {
    setUserRaw(prev => {
      const next = typeof value === 'function' ? value(prev) : value;
      writeCachedUser(next);
      return next;
    });
  }, []);
  const [impersonating, setImpersonating] = useState(false);
  const [impersonatedUserId, setImpersonatedUserId] = useState<string | null>(null);
  const [originalAdmin, setOriginalAdmin] = useState<User | null>(null);
  const hydrationAttemptedRef = React.useRef(false);
  const authSyncVersionRef = React.useRef(0);
  const ignoreSignedOutUntilRef = React.useRef(0);
  const loginInProgress = React.useRef(false);

  const finishLoading = useCallback(() => {
    setIsLoading(false);
  }, []);

  const withTimeout = useCallback(async <T,>(promise: PromiseLike<T>, timeoutMs: number, timeoutMessage: string): Promise<T> => {
    let timer: number | undefined;

    try {
      return await Promise.race([
        Promise.resolve(promise),
        new Promise<T>((_, reject) => {
          timer = window.setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs);
        }),
      ]);
    } finally {
      if (timer !== undefined) window.clearTimeout(timer);
    }
  }, []);

  const stopAuthAutoRefresh = useCallback(() => {
    try {
      supabase.auth.stopAutoRefresh();
    } catch {
      // Ignore if auto refresh is already stopped.
    }
  }, []);

  const startAuthAutoRefresh = useCallback(() => {
    try {
      supabase.auth.startAutoRefresh();
    } catch {
      // Ignore if auto refresh cannot be started here.
    }
  }, []);

  const resetLocalAuthState = useCallback(async (skipVersionBump = false, suppressSignedOutEvent = false) => {
    if (!skipVersionBump) {
      authSyncVersionRef.current += 1;
    }

    if (suppressSignedOutEvent) {
      ignoreSignedOutUntilRef.current = Date.now() + 4000;
    }

    stopAuthAutoRefresh();
    clearStoredAuthState();

    try {
      await withTimeout(supabase.auth.signOut({ scope: 'local' }), 700, 'Local sign out timed out');
    } catch {
      // Ignore local cleanup failures — removing persisted auth state is enough.
    }

    clearStoredAuthState();
    setUser(null);
  }, [stopAuthAutoRefresh, withTimeout]);

  const signInWithPasswordResilient = useCallback(async (email: string, password: string) => {
    let result = await withTimeout(
      supabase.auth.signInWithPassword({ email, password }),
      15000,
      'Password sign in timed out',
    );

    if (!result.error || !isRetryableAuthFailure(result.error)) {
      return result;
    }

    authSyncVersionRef.current += 1;
    await resetLocalAuthState(true);
    result = await withTimeout(
      supabase.auth.signInWithPassword({ email, password }),
      15000,
      'Password sign in timed out',
    );
    return result;
  }, [resetLocalAuthState, withTimeout]);

  // Load profile from backend when session exists
  const loadProfile = useCallback(async (userId: string, applyToState = true): Promise<any> => {
    const { data: profile } = await withTimeout(
      supabase
        .from('profiles')
        .select(AUTH_PROFILE_SELECT)
        .eq('user_id', userId)
        .single(),
      15000,
      'Profile lookup timed out',
    );

    if (profile && applyToState) {
      setUser(await mapProfileToUser(profile));
    }
    return profile ?? null;
  }, [withTimeout]);

  // Restore session on app load
  useEffect(() => {
    let mounted = true;

    const syncSession = async (session: Session | null, syncVersion = authSyncVersionRef.current) => {
      if (!mounted || syncVersion !== authSyncVersionRef.current) return;
      if (session?.user) {
        const sessionEmail = (session.user.email ?? '').toLowerCase();
        const isSA = sessionEmail === getSuperAdmin().email.toLowerCase() || sessionEmail === SUPER_ADMIN_LOGIN_EMAIL.toLowerCase();
        if (isSA) {
          let profile = null;
          try {
            profile = await loadProfile(session.user.id, false);
          } catch {
            profile = null;
          }
          if (!mounted || syncVersion !== authSyncVersionRef.current) return;
          if (profile) {
            const mapped = await mapProfileToUser(profile);
            if (mounted) setUser(mapped.role === 'admin' ? mapped : { ...mapped, role: 'admin' });
          } else {
            if (mounted) setUser(null);
          }
        } else {
          // Render the verified cached identity immediately, then refresh profile data.
          // This keeps navigation responsive without trusting a stale user for auth.
          const cachedUser = readCachedUser();
          if (cachedUser?.id === session.user.id && mounted) {
            setUser(cachedUser);
            finishLoading();
          }

          try {
            await loadProfile(session.user.id);
          } catch {
            if (!mounted || syncVersion !== authSyncVersionRef.current) return;
            if (!cachedUser && mounted) setUser(null);
          }
        }
      } else {
        if (syncVersion !== authSyncVersionRef.current) return;
        setUser(null);
      }
      if (mounted) finishLoading();
    };

    // Listen first so auth state changes are not missed during hydration
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        if (Date.now() < ignoreSignedOutUntilRef.current) {
          return;
        }

        if (mounted) {
          setUser(null);
          finishLoading();
        }
        return;
      }

      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION' || event === 'USER_UPDATED') {
        if (loginInProgress.current) return;
        const syncVersion = authSyncVersionRef.current;
        void syncSession(session, syncVersion);
      }
    });

    // Then hydrate from the persisted session
    const hydrationVersion = authSyncVersionRef.current;
    // Give the session plenty of time to restore — do NOT nuke it on timeout
    const hydrationTimeout = window.setTimeout(() => {
      if (!mounted || hydrationAttemptedRef.current || hydrationVersion !== authSyncVersionRef.current) return;
      hydrationAttemptedRef.current = true;
      setUser(null);
      finishLoading();
    }, 8000);

    withTimeout(supabase.auth.getSession(), 6000, 'Session hydration timed out')
      .then(({ data: { session } }) => {
        if (!mounted || hydrationVersion !== authSyncVersionRef.current) return;
        hydrationAttemptedRef.current = true;
        window.clearTimeout(hydrationTimeout);
        void syncSession(session, hydrationVersion);
      })
      .catch(() => {
        if (!mounted || hydrationVersion !== authSyncVersionRef.current) return;
        hydrationAttemptedRef.current = true;
        window.clearTimeout(hydrationTimeout);
        setUser(null);
        finishLoading();
      });

    return () => {
      mounted = false;
      window.clearTimeout(hydrationTimeout);
      subscription.unsubscribe();
    };
  }, [finishLoading, loadProfile, withTimeout]);

  const login = useCallback(async (identifier: string, password: string, portal: 'user' | 'admin' = 'user'): Promise<{ success: boolean; error?: string; redirectTo?: string }> => {
    if (loginInProgress.current) return { success: false, error: 'Login already in progress' };
    loginInProgress.current = true;
    try {
      const trimmedIdentifier = identifier.trim();
      const normalizedIdentifier = trimmedIdentifier.toLowerCase();
      const superAdmin = getSuperAdmin();

      authSyncVersionRef.current += 1;
      hydrationAttemptedRef.current = true;
      await resetLocalAuthState(true, true);
      finishLoading();
      const rejectAuthenticatedLogin = async () => {
        authSyncVersionRef.current += 1;
        await resetLocalAuthState(true, true);
        finishLoading();
        return { success: false, error: 'Invalid login credentials' };
      };

      // --- Helper: after successful signInWithPassword, load profile & navigate ---
      const finalizeLogin = async (
        authUser: { id: string; email?: string | null },
        prefetchedProfile?: any | null,
      ): Promise<{ success: boolean; error?: string; redirectTo?: string }> => {
        const authEmail = (authUser.email ?? '').toLowerCase();
        const isSA = authEmail === superAdmin.email.toLowerCase() || authEmail === SUPER_ADMIN_LOGIN_EMAIL.toLowerCase();

        let profile = prefetchedProfile?.user_id === authUser.id ? prefetchedProfile : null;
        if (!profile) {
          profile = await loadProfile(authUser.id, false);
        }

        if (profile?.status === 'suspended') {
          await supabase.auth.signOut();
          return { success: false, error: 'Your account has been suspended. Please contact support.' };
        }

        if (!profile) {
          return { success: false, error: 'Unable to load account profile' };
        }

        let hasAdminRole = profile.role === 'admin' || profile.role === 'super_admin';
        if (!hasAdminRole) {
          const { data: roleRows, error: roleError } = await supabase
            .from('user_roles')
            .select('role')
            .eq('user_id', authUser.id)
            .in('role', ['admin', 'super_admin']);
          if (roleError) {
            console.error('Unable to verify login role:', roleError);
            return rejectAuthenticatedLogin();
          }
          hasAdminRole = (roleRows ?? []).some(row => row.role === 'admin' || row.role === 'super_admin');
        }

        const isAdmin = isSA || hasAdminRole;
        if ((portal === 'user' && isAdmin) || (portal === 'admin' && !isAdmin)) {
          return rejectAuthenticatedLogin();
        }

        const mappedUser = await mapProfileToUser(profile);
        setUser(mappedUser);

        void detectAndUpdateLocation(authUser.id);

        clearPopupSeenState(authUser.id);
        startAuthAutoRefresh();
        return { success: true, redirectTo: isAdmin ? '/admin' : '/dashboard' };
      };

      // --- 1. Direct email login ---
      if (trimmedIdentifier.includes('@')) {
        const { data: directAuth, error } = await signInWithPasswordResilient(trimmedIdentifier, password);
        if (!error && directAuth.user) return finalizeLogin(directAuth.user);
        if (error && isRetryableAuthFailure(error)) {
          return { success: false, error: getLoginErrorMessage(error) };
        }
        // Don't return yet — the profile email may differ from the auth email
      }

      // --- 2. Resolve username/email via backend (handles training accounts too) ---
      const resolved = await resolveLoginTarget(trimmedIdentifier);
      const resolvedEmail = resolved?.email?.trim();

      if (!resolvedEmail) {
        return { success: false, error: 'Invalid credentials' };
      }

      const alreadyTriedDirectEmail = trimmedIdentifier.includes('@') && resolvedEmail.toLowerCase() === normalizedIdentifier;
      if (alreadyTriedDirectEmail) {
        return { success: false, error: 'Invalid credentials' };
      }

      const { data: authData, error } = await signInWithPasswordResilient(resolvedEmail, password);
      if (error || !authData.user) {
        return { success: false, error: getLoginErrorMessage(error) };
      }

      return finalizeLogin(authData.user, resolved?.profile);
    } finally {
      loginInProgress.current = false;
    }
  }, [finishLoading, loadProfile, resetLocalAuthState, signInWithPasswordResilient, startAuthAutoRefresh]);

  const signup = useCallback(async (data: { name: string; username: string; email: string; password: string; transactionPassword: string; referralCode?: string; phone?: string }): Promise<{ success: boolean; error?: string }> => {
    let trialEnabled: boolean;
    let trialAmount: number;
    try {
      const registrationsAllowed = await loadPlatformSetting<boolean>('allow_registrations', true);
      if (registrationsAllowed === false) {
        return { success: false, error: 'New registrations are currently disabled' };
      }
      [trialEnabled, trialAmount] = await Promise.all([
        loadTrialBonusEnabled(),
        loadTrialBonusAmount(),
      ]);
    } catch (error) {
      console.error('Failed to load registration settings:', error);
      return { success: false, error: 'Unable to verify registration settings. Please try again.' };
    }
    const bonus = trialEnabled
      ? { enabled: true, amount: trialAmount }
      : { enabled: false, amount: 0 };

    const { data: authData, error } = await supabase.auth.signUp({
      email: data.email,
      password: data.password,
      options: {
        emailRedirectTo: window.location.origin,
        data: {
          name: data.name,
          username: data.username,
          transaction_password: data.transactionPassword,
          initial_balance: bonus.enabled ? bonus.amount : 0,
        },
      },
    });

    if (error) return { success: false, error: error.message };
    if (!authData.user) return { success: false, error: 'Signup failed' };

    let createdProfile: any = null;
    if (authData.session?.user) {
      const { data: profileResult, error: profileError } = await supabase.functions.invoke('create-signup-profile', {
        body: {
          name: data.name,
          username: data.username,
          phone: data.phone,
          transactionPassword: data.transactionPassword,
          referralCode: data.referralCode,
          initialBalance: bonus.enabled ? bonus.amount : 0,
        },
      });

      if (profileError || !profileResult?.success) {
        return { success: false, error: profileResult?.error || profileError?.message || 'Unable to create account profile' };
      }

      createdProfile = profileResult.profile ?? null;
    } else {
      return { success: false, error: 'Please confirm your email, then sign in to continue.' };
    }

    if (createdProfile) {
      setUser(await mapProfileToUser(createdProfile));
    } else {
      await loadProfile(authData.user.id);
    }
    if (authData.session?.user) {
      detectAndUpdateLocation(authData.user.id);
    }

    // Flag bonus for first-login popup
    if (bonus.enabled && bonus.amount > 0) {
      try {
        localStorage.setItem(`dm_bonus_pending_${authData.user.id}`, String(bonus.amount));
      } catch {}
    }

    return { success: true };
  }, [loadProfile]);

  const logout = useCallback(async () => {
    const currentUserId = user?.id;
    if (currentUserId) clearPopupSeenState(currentUserId);
    setUser(null);
    localStorage.removeItem('dm_user');
    await resetLocalAuthState(true);
  }, [resetLocalAuthState, user]);

  const updateUser = useCallback((updates: Partial<User>) => {
    setUser(prev => {
      if (!prev) return prev;
      const updated = { ...prev, ...updates };

      // If not super admin, update in Supabase
      if (prev.id !== getSuperAdmin().id) {
        const profileUpdates: { name?: string; username?: string; email?: string; membership?: string; avatar_url?: string } = {};
        if (updates.name) profileUpdates.name = updates.name;
        if (updates.username) profileUpdates.username = updates.username;
        if (updates.email) profileUpdates.email = updates.email;
        if (updates.membership) profileUpdates.membership = updates.membership;
        if (updates.avatar !== undefined) profileUpdates.avatar_url = updates.avatar;
        if (Object.keys(profileUpdates).length > 0) {
          supabase.from('profiles').update(profileUpdates).eq('user_id', prev.id).then();
        }
      }
      return updated;
    });
  }, []);

  const startImpersonation = useCallback(async (userId: string) => {
    if (!user) return;
    // Save the current admin user
    setOriginalAdmin(user);
    setImpersonatedUserId(userId);
    setImpersonating(true);

    // Load the target user's profile and set it as current user
  const { data: profile } = await supabase
  .from('profiles')
  .select('*')
  .eq('user_id', userId)
  .maybeSingle();
  const currentProfile = profile ?? (await fetchProfile(userId, true));

  if (currentProfile) {
      const impersonatedUser: User = {
  id: currentProfile.user_id,
  name: currentProfile.name,
  username: currentProfile.username,
  email: currentProfile.email,
  role: 'user', // Always show as user when impersonating
  membership: currentProfile.membership as User['membership'],
  joinedAt: currentProfile.joined_at?.split('T')[0] || '',
  avatar: currentProfile.avatar_url || undefined,
      };
      setUser(impersonatedUser);
    }
  }, [user]);

  const stopImpersonation = useCallback(() => {
    if (originalAdmin) {
      setUser(originalAdmin);
      setOriginalAdmin(null);
    }
    setImpersonating(false);
    setImpersonatedUserId(null);
  }, [originalAdmin]);

  const refreshProfile = useCallback(async () => {
    if (!user || user.id === getSuperAdmin().id || impersonating) return;
    await loadProfile(user.id);
  }, [user, loadProfile, impersonating]);

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: !!user, isLoading, login, signup, logout, updateUser, refreshProfile, impersonating, impersonatedUserId, startImpersonation, stopImpersonation }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
