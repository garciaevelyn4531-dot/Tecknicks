import { supabase } from '@/integrations/supabase/client';

export type TestimonialMediaKind = 'logo' | 'avatar';

export interface TestimonialMediaRow {
  id: string;
  slot_key: string;
  kind: TestimonialMediaKind;
  url: string;
  storage_path: string | null;
  updated_at: string;
}

export type TestimonialMediaMap = Record<string, Partial<Record<TestimonialMediaKind, TestimonialMediaRow>>>;

export async function fetchAllTestimonialMedia(): Promise<TestimonialMediaMap> {
  const { data, error } = await supabase
    .from('testimonial_media')
    .select('id, slot_key, kind, url, storage_path, updated_at');
  if (error) throw error;
  const map: TestimonialMediaMap = {};
  (data || []).forEach((row) => {
    const r = row as TestimonialMediaRow;
    if (!map[r.slot_key]) map[r.slot_key] = {};
    map[r.slot_key][r.kind] = r;
  });
  return map;
}

export function subscribeTestimonialMedia(onChange: (media: TestimonialMediaMap) => void): () => void {
  const channel = supabase
    .channel('testimonial-media-changes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'testimonial_media' }, () => {
      fetchAllTestimonialMedia()
        .then(onChange)
        .catch(error => console.error('Failed to refresh testimonial media:', error));
    })
    .subscribe();
  return () => { void supabase.removeChannel(channel); };
}

export async function uploadTestimonialMedia(
  slotKey: string,
  kind: TestimonialMediaKind,
  file: File,
): Promise<TestimonialMediaRow> {
  const form = new FormData();
  form.append('slotKey', slotKey);
  form.append('kind', kind);
  form.append('file', file, file.name);

  const { data, error } = await supabase.functions.invoke('admin-testimonial-media', {
    body: form,
  });
  if (error) throw error;
  if (!data?.success) throw new Error(data?.error || 'Upload failed');
  return data.row as TestimonialMediaRow;
}

export async function deleteTestimonialMedia(slotKey: string, kind: TestimonialMediaKind): Promise<void> {
  const { data, error } = await supabase.functions.invoke('admin-testimonial-media', {
    body: {
      action: 'delete',
      slotKey,
      kind,
    },
  });
  if (error) throw error;
  if (!data?.success) throw new Error(data?.error || 'Delete failed');
}