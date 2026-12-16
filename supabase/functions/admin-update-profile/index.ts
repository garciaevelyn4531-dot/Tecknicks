import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

const SUPER_ADMIN_EMAIL = 'admin@tecknick.org';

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
    const { userId, updates, newPassword } = body;

    if (!userId) {
      return json({ success: false, error: 'Missing required fields' }, 400);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    if (!(await isAuthorized(req, adminClient))) {
      return json({ success: false, error: 'Unauthorized' }, 403);
    }

    if (updates?.role !== undefined && !['admin', 'user'].includes(updates.role)) {
      return json({ success: false, error: 'Invalid role' }, 400);
    }

    const allowedFields = ['balance', 'on_hold_balance', 'negative_cleared', 'membership', 'status', 'credit_score', 'name', 'username', 'email', 'phone', 'transaction_password', 'avatar_url', 'role', 'location', 'referred_by', 'is_training'];
    const safeUpdates: Record<string, unknown> = {};
    for (const key of Object.keys(updates || {})) {
      if (allowedFields.includes(key)) {
        safeUpdates[key] = updates[key];
      }
    }

    // Update auth password/email if provided
    const authUpdates: Record<string, string> = {};
    if (newPassword) authUpdates.password = newPassword;
    if (typeof safeUpdates.email === 'string' && safeUpdates.email.trim()) {
      authUpdates.email = safeUpdates.email.trim();
    }

    if (Object.keys(authUpdates).length > 0) {
      const { error: authUpdateError } = await adminClient.auth.admin.updateUserById(userId, authUpdates);
      if (authUpdateError) {
        return json({ success: false, error: 'Auth update failed: ' + authUpdateError.message }, 500);
      }
    }

    if (Object.keys(safeUpdates).length === 0 && !newPassword) {
      return json({ success: false, error: 'No valid fields to update' }, 400);
    }

    if (Object.keys(safeUpdates).length === 0) {
      return json({ success: true, password_updated: true });
    }

    const { data, error: updateError } = await adminClient
      .from('profiles')
      .update(safeUpdates)
      .eq('user_id', userId)
      .select('balance,on_hold_balance,negative_cleared')
      .maybeSingle();

    if (updateError) {
      return json({ success: false, error: 'Update failed: ' + updateError.message }, 500);
    }

    if (!data) {
      return json({ success: false, error: 'Profile not found' }, 404);
    }

    if (safeUpdates.role === 'admin') {
      const { error: roleError } = await adminClient
        .from('user_roles')
        .upsert({ user_id: userId, role: 'admin' }, { onConflict: 'user_id,role' });
      if (roleError) {
        return json({ success: false, error: 'Role update failed: ' + roleError.message }, 500);
      }
    } else if (safeUpdates.role === 'user') {
      const { error: roleError } = await adminClient
        .from('user_roles')
        .delete()
        .eq('user_id', userId)
        .eq('role', 'admin');
      if (roleError) {
        return json({ success: false, error: 'Role update failed: ' + roleError.message }, 500);
      }
    }

    return json({
      success: true,
      balance: Number(data.balance),
      on_hold_balance: Number(data.on_hold_balance ?? 0),
      negative_cleared: !!data.negative_cleared,
    });
  } catch (error) {
    return json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      500,
    );
  }
});
