import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { ShieldCheck, Loader2 } from 'lucide-react';

interface License {
  name: string;
  url: string;
}

export default function Certificate() {
  const [licenses, setLicenses] = useState<License[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchLicenses = async () => {
      const { data } = await supabase.storage.from('certificates').list('licenses', {
        sortBy: { column: 'created_at', order: 'desc' },
      });
      const items = (data || [])
        .filter(f => !f.name.startsWith('.'))
        .map(f => ({
          name: f.name,
          url: supabase.storage.from('certificates').getPublicUrl(`licenses/${f.name}`).data.publicUrl,
        }));
      setLicenses(items);
      setLoading(false);
    };
    fetchLicenses();
  }, []);

  return (
    <div className="space-y-6 animate-fade-in max-w-4xl mx-auto">
      <div className="flex items-center gap-3">
        <ShieldCheck className="h-7 w-7 text-primary" />
        <div>
          <h1 className="text-2xl font-bold">Business Licenses & Certificates</h1>
          <p className="text-muted-foreground text-sm">Official business documentation and certifications</p>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : licenses.length === 0 ? (
        <div className="text-center py-16 rounded-xl border bg-card">
          <ShieldCheck className="h-12 w-12 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-muted-foreground">No business licenses available yet</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {licenses.map((license) => (
            <div key={license.name} className="rounded-xl border bg-card overflow-hidden">
              <img
                src={license.url}
                alt="Business License"
                className="w-full object-contain max-h-[600px]"
                loading="lazy"
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
