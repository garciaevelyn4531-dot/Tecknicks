import { createClient } from 'npm:@supabase/supabase-js@2';
import { isAdminRequest } from '../_shared/adminAuth.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const BUCKET = 'warehouse-photos';
const FOLDER = 'warehouse';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

function buildPhotoPath(fileName: string) {
  const ext = (fileName.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  return `${FOLDER}/${Date.now()}-${crypto.randomUUID()}.${ext}`;
}

function normalizeEdit(raw: any) {
  if (!raw?.id || !raw?.level || !raw?.day || !raw?.grp) return null;

  const image = String(raw.image ?? '').trim();
  if (/^(blob|data):/i.test(image)) return null;

  return {
    id: String(raw.id),
    level: String(raw.level),
    day: Number(raw.day),
    grp: String(raw.grp),
    name: String(raw.name ?? ''),
    image,
    price: Number(raw.price ?? 0),
    description: String(raw.description ?? ''),
    commission: Number(raw.commission ?? 0),
    is_deleted: Boolean(raw.is_deleted),
    is_added: Boolean(raw.is_added),
    updated_at: new Date().toISOString(),
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return json({ success: false, error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    return json({ success: false, error: 'Missing server configuration' }, 500);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const contentType = req.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      const form = await req.formData();
      const body = Object.fromEntries(form.entries());

      if (!(await isAdminRequest(req, adminClient))) {
        return json({ success: false, error: 'Unauthorized' }, 403);
      }

      const action = String(form.get('action') ?? 'upload');
      if (action !== 'upload') {
        return json({ success: false, error: 'Unknown action' }, 400);
      }

      const file = form.get('file');
      if (!(file instanceof File)) {
        return json({ success: false, error: 'Missing file' }, 400);
      }

      const path = buildPhotoPath(file.name);
      const { error: uploadError } = await adminClient.storage
        .from(BUCKET)
        .upload(path, file, {
          cacheControl: '31536000',
          upsert: false,
          contentType: file.type || undefined,
        });

      if (uploadError) {
        return json({ success: false, error: uploadError.message }, 400);
      }

      const { data } = adminClient.storage.from(BUCKET).getPublicUrl(path);
      return json({ success: true, url: data.publicUrl, path });
    }

    const body = await req.json().catch(() => ({}));
    if (!(await isAdminRequest(req, adminClient))) {
      return json({ success: false, error: 'Unauthorized' }, 403);
    }

    if (body.action === 'save') {
      const edit = normalizeEdit(body.edit);
      if (!edit) return json({ success: false, error: 'Invalid warehouse edit' }, 400);

      const { error } = await adminClient
        .from('warehouse_edits')
        .upsert(edit, { onConflict: 'id' });

      if (error) return json({ success: false, error: error.message }, 400);
      return json({ success: true });
    }

    if (body.action === 'delete') {
      const id = String(body.id ?? '').trim();
      if (!id) return json({ success: false, error: 'Missing id' }, 400);

      const { error } = await adminClient
        .from('warehouse_edits')
        .delete()
        .eq('id', id);

      if (error) return json({ success: false, error: error.message }, 400);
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
