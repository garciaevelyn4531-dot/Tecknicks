import { createClient } from 'npm:@supabase/supabase-js@2';
import { isAdminRequest } from '../_shared/adminAuth.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const BUCKET = 'platform-media';
const LEGACY_BUCKET = 'platform-assets';
const FOLDER = 'testimonials';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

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
      // Upload action
      const form = await req.formData();
      const slotKey = String(form.get('slotKey') ?? '');
      const kind = String(form.get('kind') ?? '');
      const file = form.get('file');

      if (!(await isAdminRequest(req, adminClient))) {
        return json({ success: false, error: 'Unauthorized' }, 403);
      }
      if (!slotKey || (kind !== 'logo' && kind !== 'avatar')) {
        return json({ success: false, error: 'Invalid slot or kind' }, 400);
      }
      if (!(file instanceof File)) {
        return json({ success: false, error: 'Missing file' }, 400);
      }

      const path = buildPath(slotKey, kind, file.name);
      const { data: existing, error: existingError } = await adminClient
        .from('testimonial_media')
        .select('storage_path, url')
        .eq('slot_key', slotKey)
        .eq('kind', kind)
        .maybeSingle();
      if (existingError) return json({ success: false, error: `Could not read existing media: ${existingError.message}` }, 500);

      const { error: uploadError } = await adminClient.storage.from(BUCKET).upload(path, file, {
        contentType: file.type || 'image/png',
        upsert: true,
      });
      if (uploadError) return json({ success: false, error: `Upload failed: ${uploadError.message}` }, 500);

      const publicUrl = adminClient.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;

      const { data: row, error: upsertError } = await adminClient
        .from('testimonial_media')
        .upsert({ slot_key: slotKey, kind, url: publicUrl, storage_path: path }, { onConflict: 'slot_key,kind' })
        .select('id, slot_key, kind, url, storage_path, updated_at')
        .single();
      if (upsertError) {
        const { error: cleanupError } = await adminClient.storage.from(BUCKET).remove([path]);
        if (cleanupError) console.error('Failed to clean up unreferenced testimonial upload:', cleanupError);
        return json({ success: false, error: `DB upsert failed: ${upsertError.message}` }, 500);
      }

      if (existing?.storage_path && existing.storage_path !== path) {
        const oldBucket = existing.url?.includes(`/object/public/${LEGACY_BUCKET}/`) ? LEGACY_BUCKET : BUCKET;
        const { error: cleanupError } = await adminClient.storage.from(oldBucket).remove([existing.storage_path]);
        if (cleanupError) console.error('Failed to remove replaced testimonial media:', cleanupError);
      }

      return json({ success: true, row });
    }

    // JSON delete action
    let body;
    try {
      body = await req.json();
    } catch {
      return json({ success: false, error: 'Invalid JSON body' }, 400);
    }
    const { action, slotKey, kind } = body ?? {};

    if (!(await isAdminRequest(req, adminClient))) {
      return json({ success: false, error: 'Unauthorized' }, 403);
    }

    if (action === 'delete') {
      if (!slotKey || (kind !== 'logo' && kind !== 'avatar')) {
        return json({ success: false, error: 'Invalid slot or kind' }, 400);
      }

      const { data: existing, error: existingError } = await adminClient
        .from('testimonial_media')
        .select('storage_path, url')
        .eq('slot_key', slotKey)
        .eq('kind', kind)
        .maybeSingle();
      if (existingError) return json({ success: false, error: `Could not read existing media: ${existingError.message}` }, 500);

      const { error: deleteError } = await adminClient
        .from('testimonial_media')
        .delete()
        .eq('slot_key', slotKey)
        .eq('kind', kind);
      if (deleteError) return json({ success: false, error: `DB delete failed: ${deleteError.message}` }, 500);

      if (existing?.storage_path) {
        const oldBucket = existing.url?.includes(`/object/public/${LEGACY_BUCKET}/`) ? LEGACY_BUCKET : BUCKET;
        const { error: storageError } = await adminClient.storage.from(oldBucket).remove([existing.storage_path]);
        if (storageError) console.error('Failed to remove deleted testimonial media:', storageError);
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