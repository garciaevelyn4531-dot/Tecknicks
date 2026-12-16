import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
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
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const { userId } = body;

    if (!userId) {
      return json({ success: false, error: 'Missing required fields' }, 400);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!supabaseUrl || !serviceRoleKey) {
      return json({ success: false, error: 'Missing server configuration' }, 500);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    if (!(await isAuthorized(req, adminClient))) {
      return json({ success: false, error: 'Unauthorized' }, 403);
    }

    const { data: profile, error: fetchError } = await adminClient
      .from('profiles')
      .select('balance, on_hold_balance, negative_cleared')
      .eq('user_id', userId)
      .single();

    if (fetchError || !profile) {
      return json({ success: false, error: 'Profile not found' }, 404);
    }

    if (Number(profile.balance) >= 0) {
      return json({
        success: true,
        balance: Number(profile.balance),
        on_hold_balance: Number(profile.on_hold_balance ?? 0),
        negative_cleared: !!profile.negative_cleared,
      });
    }

    // New role: clear negative, return on-hold to balance
    const onHold = Number(profile.on_hold_balance ?? 0);
    const newBalance = onHold; // negative wiped, on-hold returned to balance

    const { data: updated, error: updateError } = await adminClient
      .from('profiles')
      .update({
        balance: newBalance,
        on_hold_balance: 0,
        negative_cleared: true,
      })
      .eq('user_id', userId)
      .select('balance, on_hold_balance, negative_cleared')
      .single();

    if (updateError || !updated) {
      return json({ success: false, error: 'Failed to clear negative balance' }, 500);
    }

    return json({
      success: true,
      balance: Number(updated.balance),
      on_hold_balance: Number(updated.on_hold_balance ?? 0),
      negative_cleared: !!updated.negative_cleared,
    });
  } catch (error) {
    return json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      500,
    );
  }
});