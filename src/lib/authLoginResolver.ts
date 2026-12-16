import { supabase } from '@/integrations/supabase/client';

export interface ResolvedLoginTarget {
  email: string;
  profile: {
    user_id: string;
    name: string;
    username: string;
    email: string;
    role: string | null;
    membership: string | null;
    joined_at: string | null;
    avatar_url: string | null;
    status: string | null;
  } | null;
}

/**
 * Resolves an identifier (username or email) to the real Supabase Auth email.
 * Runs edge function and direct profile query in parallel for speed.
 */
export async function resolveLoginTarget(identifier: string): Promise<ResolvedLoginTarget | null> {
  const trimmed = identifier.trim();
  if (!trimmed) return null;

  // If it's an email, return immediately
  if (trimmed.includes('@')) {
    // Still try profile lookup for the auth email (may differ)
    try {
      const { data } = await supabase
        .from('profiles')
        .select('user_id, name, username, email, role, membership, joined_at, avatar_url, status')
        .eq('email', trimmed)
        .maybeSingle();
      if (data?.email) {
        return { email: data.email, profile: data };
      }
    } catch { /* ignore */ }
    return { email: trimmed, profile: null };
  }

  // Username login: the backend resolver uses privileged access and indexed lookup.
  // Do not race this with very short client-side timeouts: valid logins were being
  // reported as invalid while the backend was still resolving the account.
  const edgeResult = await supabase.functions
    .invoke('resolve-login-identifier', { body: { identifier: trimmed } })
    .then(({ data, error }) => {
      if (error || !data?.email) return null;
      return data as { email: string; profile: any };
    })
    .catch(() => null);

  if (edgeResult?.email) {
    return { email: edgeResult.email, profile: edgeResult.profile ?? null };
  }

  return null;
}
