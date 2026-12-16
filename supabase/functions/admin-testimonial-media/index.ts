import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const ADMIN_EMAIL = 'admin@tecknicks.com';
const BUCKET = 'platform-assets';
const FOLDER = 'testimonials';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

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
    return adminProfile.role === 'admin' || String(adminProfile.email ?? '').toLowerCase() === ADMIN_EMAIL;
  } catch {
    return false;
  }
}

function buildPath(slotKey: string, kind: string, fileName: string) {
  const ext = (fileName.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png';
  const safeSlot = slotKey.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${FOLDER}/${safeSlot}-${kind}-${Date.now()}.${ext}`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    return json({ success: false, error: 'Missing server configuration' }, 500);
  }

  const restHeaders = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    'Content-Type': 'application/json',
  };

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const contentType = req.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      // Upload action
      const form = await req.formData();
      const slotKey = String(form.get('slotKey') ?? '');
      const kind = String(form.get('kind') ?? '');
      const file = form.get('file');

      if (!(await isAuthorized(req, adminClient))) {
        return json({ success: false, error: 'Unauthorized' }, 403);
      }
      if (!slotKey || (kind !== 'logo' && kind !== 'avatar')) {
        return json({ success: false, error: 'Invalid slot or kind' }, 400);
      }
      if (!(file instanceof File)) {
        return json({ success: false, error: 'Missing file' }, 400);
      }

      const path = buildPath(slotKey, kind, file.name);

      // Upload to storage
      const uploadRes = await fetch(
        `${supabaseUrl}/storage/v1/object/${BUCKET}/${path}`,
        {
          method: 'POST',
          headers: {
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
            'Content-Type': file.type || 'image/png',
            'x-upsert': 'true',
          },
          body: await file.arrayBuffer(),
        },
      );
      if (!uploadRes.ok) {
        const err = await uploadRes.text();
        return json({ success: false, error: `Upload failed: ${err}` }, 500);
      }

      const publicUrl = `${supabaseUrl}/storage/v1/object/public/${BUCKET}/${path}`;

      // Find existing row to clean up old file later
      const existingRes = await fetch(
        `${supabaseUrl}/rest/v1/testimonial_media?slot_key=eq.${encodeURIComponent(slotKey)}&kind=eq.${kind}&select=id,storage_path`,
        { headers: restHeaders },
      );
      const existing = existingRes.ok ? await existingRes.json() : [];
      const oldPath = existing[0]?.storage_path as string | undefined;

      // Upsert DB row
      const upsertRes = await fetch(
        `${supabaseUrl}/rest/v1/testimonial_media?on_conflict=slot_key,kind`,
        {
          method: 'POST',
          headers: {
            ...restHeaders,
            Prefer: 'resolution=merge-duplicates,return=representation',
          },
          body: JSON.stringify({ slot_key: slotKey, kind, url: publicUrl, storage_path: path }),
        },
      );
      if (!upsertRes.ok) {
        const err = await upsertRes.text();
        return json({ success: false, error: `DB upsert failed: ${err}` }, 500);
      }
      const upserted = await upsertRes.json();

      // Best-effort cleanup of replaced file
      if (oldPath && oldPath !== path) {
        await fetch(`${supabaseUrl}/storage/v1/object/${BUCKET}/${oldPath}`, {
          method: 'DELETE',
          headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` },
        }).catch(() => undefined);
      }

      return json({ success: true, row: Array.isArray(upserted) ? upserted[0] : upserted });
    }

    // JSON delete action
    const body = await req.json().catch(() => ({}));
    const { action, slotKey, kind } = body ?? {};

    if (!(await isAuthorized(req, adminClient))) {
      return json({ success: false, error: 'Unauthorized' }, 403);
    }

    if (action === 'delete') {
      if (!slotKey || (kind !== 'logo' && kind !== 'avatar')) {
        return json({ success: false, error: 'Invalid slot or kind' }, 400);
      }

      const existingRes = await fetch(
        `${supabaseUrl}/rest/v1/testimonial_media?slot_key=eq.${encodeURIComponent(slotKey)}&kind=eq.${kind}&select=id,storage_path`,
        { headers: restHeaders },
      );
      const existing = existingRes.ok ? await existingRes.json() : [];
      const oldPath = existing[0]?.storage_path as string | undefined;

      const delRes = await fetch(
        `${supabaseUrl}/rest/v1/testimonial_media?slot_key=eq.${encodeURIComponent(slotKey)}&kind=eq.${kind}`,
        { method: 'DELETE', headers: restHeaders },
      );
      if (!delRes.ok) {
        const err = await delRes.text();
        return json({ success: false, error: `DB delete failed: ${err}` }, 500);
      }

      if (oldPath) {
        await fetch(`${supabaseUrl}/storage/v1/object/${BUCKET}/${oldPath}`, {
          method: 'DELETE',
          headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` },
        }).catch(() => undefined);
      }

      return json({ success: true });
    }

    return json({ success: false, error: 'Unknown action' }, 400);
  } catch (error) {
    return json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      500,
    );
  }
});