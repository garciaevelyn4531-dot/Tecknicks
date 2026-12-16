import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

const SUPER_ADMIN_EMAIL = 'admin@tecknicks.com';

async function isAuthorized(req: Request, adminClient: any): Promise<boolean> {
  const authHeader = req.headers.get('Authorization') ?? '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) return false;
  try {
    const { data, error } = await adminClient.auth.getUser(token);
    if (error || !data.user) return false;
    const { data: profile } = await adminClient
      .from('profiles')
      .select('role, email')
      .eq('user_id', data.user.id)
      .maybeSingle();
    if (!profile) return false;
    return profile.role === 'admin' || String(profile.email ?? '').toLowerCase() === SUPER_ADMIN_EMAIL;
  } catch {
    return false;
  }
}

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
    const body = await req.json();
    const { page, data: content } = body;
    if (!page || typeof page !== 'string') {
      return json({ success: false, error: 'Missing page key' }, 400);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    if (!(await isAuthorized(req, adminClient))) {
      return json({ success: false, error: 'Unauthorized' }, 403);
    }

    const { error } = await adminClient
      .from('page_content')
      .upsert({ page, data: content, updated_at: new Date().toISOString() });

    if (error) {
      return json({ success: false, error: error.message }, 500);
    }
    return json({ success: true });
  } catch (error) {
    return json({ success: false, error: error instanceof Error ? error.message : 'Unknown error' }, 500);
  }
});