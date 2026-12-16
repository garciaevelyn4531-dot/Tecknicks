import { useEffect, useState } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { loadPageContent, subscribePageContent, DEFAULT_TERMS, TermsSection } from '@/lib/pageContentStore';

export default function TermsConditions() {
  const navigate = useNavigate();
  const [sections, setSections] = useState<TermsSection[]>(DEFAULT_TERMS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribePageContent<TermsSection[]>('terms', data => {
      if (Array.isArray(data)) setSections(data);
    });
    loadPageContent<TermsSection[]>('terms', DEFAULT_TERMS)
      .then((d) => { if (active) setSections(Array.isArray(d) ? d : DEFAULT_TERMS); })
      .catch(error => console.error('Failed to load terms:', error))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; unsubscribe(); };
  }, []);

  return (
    <div className="space-y-6 animate-fade-in max-w-3xl mx-auto">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate('/dashboard')}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <h1 className="font-display text-2xl font-bold">Terms and Conditions</h1>
      </div>

      <div className="rounded-xl border bg-card p-4 sm:p-6 space-y-6">
        {loading && <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>}
        {!loading && sections.map((section, si) => (
          <div key={si}>
            <h2 className="font-display text-base font-bold text-primary mb-3">{section.title}</h2>
            <ul className="space-y-2">
              {section.items.map((item, i) => (
                <li key={i} className="text-sm text-foreground/80 leading-relaxed pl-2">
                  {item}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
