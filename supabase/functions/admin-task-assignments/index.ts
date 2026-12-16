import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

const SUPER_ADMIN_EMAIL = 'admin@tecknicks.com';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

const normalizeRow = (row: any) => ({
  id: row.id,
  userId: row.user_id,
  userName: row.user_name,
  membership: row.membership,
  maxSubmissions: Number(row.max_submissions ?? 0),
  premiumTasks: Number(row.premium_tasks ?? 0),
  group: row.assigned_group ?? '',
  premiumProduct: row.premium_product ?? null,
});

const toDbRow = (assignment: any) => ({
  user_id: assignment.userId,
  user_name: assignment.userName,
  membership: assignment.membership,
  max_submissions: assignment.maxSubmissions,
  premium_tasks: assignment.premiumTasks,
  assigned_group: assignment.group,
  premium_product: assignment.premiumProduct ?? null,
  updated_at: new Date().toISOString(),
});

const toDbUpdates = (updates: any) => {
  const dbUpdates: Record<string, unknown> = { updated_at: new Date().toISOString() };

  if (updates.premiumTasks !== undefined) dbUpdates.premium_tasks = updates.premiumTasks;
  if (updates.premiumProduct !== undefined) dbUpdates.premium_product = updates.premiumProduct;
  if (updates.group !== undefined) dbUpdates.assigned_group = updates.group;

  return dbUpdates;
};

const normalizeSubmissionCounts = (rows: any[]) => {
  const counts = new Map<string, number>();

  rows.forEach((row) => {
    const normalizedUserId = String(row.user_id ?? '').trim();
    if (!normalizedUserId) return;

    counts.set(normalizedUserId, (counts.get(normalizedUserId) ?? 0) + 1);
  });

  return Array.from(counts.entries()).map(([userId, totalSubmitted]) => ({
    userId,
    totalSubmitted,
  }));
};

async function isAuthorized(req: Request, adminClient: any) {
  const authHeader = req.headers.get('Authorization') ?? '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) return false;

  try {
    const { data, error } = await adminClient.auth.getUser(token);
    if (error || !data.user) return false;

    const { data: profile, error: profileError } = await adminClient
      .from('profiles')
      .select('role, email')
      .eq('user_id', data.user.id)
      .maybeSingle();

    if (profileError || !profile) return false;

    const adminProfile = profile as { role?: string; email?: string };
    return adminProfile.role === 'admin' || String(adminProfile.email ?? '').toLowerCase() === SUPER_ADMIN_EMAIL;
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const { action, userId, userIds, assignment, assignments, updates } = body;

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

    if (action === 'list') {
      const { data, error } = await adminClient
        .from('task_assignments')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) return json({ success: false, error: error.message }, 400);
      return json({ success: true, records: (data ?? []).map(normalizeRow) });
    }

    if (action === 'get') {
      if (!userId) return json({ success: false, error: 'Missing userId' }, 400);

      const { data, error } = await adminClient
        .from('task_assignments')
        .select('*')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) return json({ success: false, error: error.message }, 400);
      return json({ success: true, record: data ? normalizeRow(data) : null });
    }

    if (action === 'submission-counts') {
      const normalizedUserIds = Array.isArray(userIds)
        ? userIds.map((value) => String(value ?? '').trim()).filter(Boolean)
        : [];

      // If specific user IDs provided, count each one exactly using head:true (no row limit issues)
      if (normalizedUserIds.length > 0) {
        const counts = await Promise.all(
          normalizedUserIds.map(async (uid) => {
            const { count, error } = await adminClient
              .from('submissions')
              .select('*', { count: 'exact', head: true })
              .eq('user_id', uid);
            if (error) return { userId: uid, totalSubmitted: 0 };
            return { userId: uid, totalSubmitted: count ?? 0 };
          }),
        );
        return json({ success: true, counts });
      }

      // For all users: paginate through every row to avoid the 1000-row default cap
      const PAGE_SIZE = 1000;
      const counts = new Map<string, number>();
      let from = 0;
      // Loop until a partial page is returned
      // eslint-disable-next-line no-constant-condition
      while (true) {
        const { data, error } = await adminClient
          .from('submissions')
          .select('user_id')
          .range(from, from + PAGE_SIZE - 1);
        if (error) return json({ success: false, error: error.message }, 400);
        const rows = data ?? [];
        rows.forEach((row: any) => {
          const id = String(row.user_id ?? '').trim();
          if (!id) return;
          counts.set(id, (counts.get(id) ?? 0) + 1);
        });
        if (rows.length < PAGE_SIZE) break;
        from += PAGE_SIZE;
      }

      const records = Array.from(counts.entries()).map(([userId, totalSubmitted]) => ({ userId, totalSubmitted }));
      return json({ success: true, counts: records });
    }

    if (action === 'upsert') {
      if (!assignment?.userId) return json({ success: false, error: 'Missing assignment payload' }, 400);

      const { data, error } = await adminClient
        .from('task_assignments')
        .upsert(toDbRow(assignment), { onConflict: 'user_id' })
        .select('*')
        .maybeSingle();

      if (error) return json({ success: false, error: error.message }, 400);
      return json({ success: true, record: data ? normalizeRow(data) : null });
    }

    if (action === 'upsert-many') {
      if (!Array.isArray(assignments) || assignments.length === 0) {
        return json({ success: false, error: 'Missing assignments payload' }, 400);
      }

      const rows = assignments.map(toDbRow);
      const { data, error } = await adminClient
        .from('task_assignments')
        .upsert(rows, { onConflict: 'user_id' })
        .select('*');

      if (error) return json({ success: false, error: error.message }, 400);
      return json({ success: true, records: (data ?? []).map(normalizeRow) });
    }

    if (action === 'update') {
      if (!userId) return json({ success: false, error: 'Missing userId' }, 400);

      const { data, error } = await adminClient
        .from('task_assignments')
        .update(toDbUpdates(updates ?? {}))
        .eq('user_id', userId)
        .select('*')
        .maybeSingle();

      if (error) return json({ success: false, error: error.message }, 400);
      return json({ success: true, record: data ? normalizeRow(data) : null });
    }

    if (action === 'delete') {
      if (!userId) return json({ success: false, error: 'Missing userId' }, 400);

      const { error } = await adminClient
        .from('task_assignments')
        .delete()
        .eq('user_id', userId);

      if (error) return json({ success: false, error: error.message }, 400);
      return json({ success: true });
    }

    if (action === 'clear-records') {
      if (!userId) return json({ success: false, error: 'Missing userId' }, 400);

      // Delete all submissions
      const { error: subErr } = await adminClient
        .from('submissions')
        .delete()
        .eq('user_id', userId);
      if (subErr) return json({ success: false, error: 'Failed to delete submissions: ' + subErr.message }, 400);

      // Delete pending product
      await adminClient.from('pending_products').delete().eq('user_id', userId);

      // Reset on_hold_balance on profile
      await adminClient.from('profiles').update({ on_hold_balance: 0 }).eq('user_id', userId);

      // Delete the task assignment
      await adminClient.from('task_assignments').delete().eq('user_id', userId);

      return json({ success: true });
    }

    return json({ success: false, error: 'Unsupported action' }, 400);
  } catch (error) {
    return json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      500,
    );
  }
});