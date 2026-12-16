import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { identifier } = await req.json();
    const trimmed = String(identifier ?? '').trim();
    const normalizedId = trimmed.toLowerCase();

    if (!normalizedId) {
      return json({ error: 'Identifier is required' }, 400);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !serviceRoleKey) {
      return json({ error: 'Missing server configuration' }, 500);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: profileRows, error: profileError } = await adminClient
      .rpc('resolve_login_profile', { _identifier: trimmed });

    if (profileError) {
      return json({ error: profileError.message }, 500);
    }

    const profile = Array.isArray(profileRows) ? profileRows[0] ?? null : null;

    if (profile?.user_id) {
      // Resolve the actual auth email from auth (may differ from profile email)
      const { data: authUserData } = await adminClient.auth.admin.getUserById(String(profile.user_id));
      return json({
        email: authUserData?.user?.email ?? profile.email,
        profile,
      });
    }

    // Fallback for super admin aliases. The standard password sign-in still validates the password.
    if (normalizedId === 'superadmin' || normalizedId === 'admin@tecknick.org') {
      return json({ email: 'admin@tecknick.org', profile: null });
    }

    // If it looks like an email, return it directly
    if (normalizedId.includes('@')) {
      return json({ email: normalizedId, profile: null });
    }

    // Return 200 with null so the client treats this as "not found" without throwing.
    return json({ email: null, profile: null, error: 'Account not found' }, 200);
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      500,
    );
  }
});