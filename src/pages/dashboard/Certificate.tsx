import { useState, useEffect } from 'react';
import { ShieldCheck, Loader2 } from 'lucide-react';
import { loadBusinessLicenses, subscribeBusinessLicenses, type BusinessLicense } from '@/lib/contentStore';

export default function Certificate() {
  const [licenses, setLicenses] = useState<BusinessLicense[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeBusinessLicenses(setLicenses);
    loadBusinessLicenses()
      .then(items => { if (active) setLicenses(items); })
      .catch(error => {
        console.error('Failed to load business licenses:', error);
        if (active) setLoadError(error instanceof Error ? error.message : 'Failed to load business licenses');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; unsubscribe(); };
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
      ) : loadError ? (
        <div className="text-center py-16 rounded-xl border bg-card text-destructive">
          <p>Unable to load business licenses: {loadError}</p>
        </div>
      ) : licenses.length === 0 ? (
        <div className="text-center py-16 rounded-xl border bg-card">
          <ShieldCheck className="h-12 w-12 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-muted-foreground">No business licenses available yet</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {licenses.map((license) => (
            <div key={license.storagePath || license.url} className="rounded-xl border bg-card overflow-hidden">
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
