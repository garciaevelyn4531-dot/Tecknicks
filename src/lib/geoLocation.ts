import { supabase } from '@/integrations/supabase/client';

export async function detectAndUpdateLocation(userId: string): Promise<void> {
  try {
    const res = await fetch('https://ipapi.co/json/', { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return;
    const data = await res.json();
    const location = [data.city, data.region, data.country_name].filter(Boolean).join(', ');
    if (location) {
      await supabase.from('profiles').update({ location }).eq('user_id', userId);
    }
  } catch {
    // Silently fail - location is non-critical
  }
}
