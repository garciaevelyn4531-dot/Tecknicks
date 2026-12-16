import { createClient } from 'npm:@supabase/supabase-js@2';
import { isAdminRequest } from '../_shared/adminAuth.ts';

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
    const body = await req.json();
    const { userId: targetUserId, updates } = body;
    const password = body.password ?? body.newPassword;

    if (!targetUserId) {
      return json({ success: false, error: 'Missing required fields' }, 400);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = (Deno.env.get('SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'))!;

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    if (!(await isAdminRequest(req, supabaseAdmin))) {
      return json({ success: false, error: 'Unauthorized' }, 403);
    }

    if (updates?.role !== undefined && !['admin', 'super_admin', 'user'].includes(updates.role)) {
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
    const authUpdates: { password?: string; email?: string; email_confirm?: boolean } = {};
    if (typeof password === 'string' && password.length > 0) authUpdates.password = password;
    if (typeof safeUpdates.email === 'string' && safeUpdates.email.trim()) {
      authUpdates.email = safeUpdates.email.trim();
      authUpdates.email_confirm = true;
    }

    if (Object.keys(authUpdates).length > 0) {
      const { error: authUpdateError } = await supabaseAdmin.auth.admin.updateUserById(targetUserId, authUpdates);
      if (authUpdateError) {
        return json({ success: false, error: 'Auth update failed: ' + authUpdateError.message }, 500);
      }
    }

    if (Object.keys(safeUpdates).length === 0 && !password) {
      return json({ success: false, error: 'No valid fields to update' }, 400);
    }

    if (Object.keys(safeUpdates).length === 0) {
      return json({ success: true, password_updated: true });
    }

    const { data, error: updateError } = await supabaseAdmin
      .from('profiles')
      .update(safeUpdates)
      .eq('user_id', targetUserId)
      .select('balance,on_hold_balance,negative_cleared')
      .maybeSingle();

    if (updateError) {
      return json({ success: false, error: 'Update failed: ' + updateError.message }, 500);
    }

    if (!data) {
      return json({ success: false, error: 'Profile not found' }, 404);
    }

    if (safeUpdates.role === 'admin' || safeUpdates.role === 'super_admin') {
      const { error: roleError } = await supabaseAdmin
        .from('user_roles')
        .upsert({ user_id: targetUserId, role: safeUpdates.role }, { onConflict: 'user_id,role' });
      if (roleError) {
        return json({ success: false, error: 'Role update failed: ' + roleError.message }, 500);
      }
    } else if (safeUpdates.role === 'user') {
      const { error: roleError } = await supabaseAdmin
        .from('user_roles')
        .delete()
        .eq('user_id', targetUserId)
        .in('role', ['admin', 'super_admin']);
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
