import { useEffect, useState } from 'react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { HelpCircle, Loader2 } from 'lucide-react';
import { loadPageContent, subscribePageContent, DEFAULT_FAQ, FaqItem } from '@/lib/pageContentStore';

export default function FAQ() {
  const [faqSections, setFaqSections] = useState<FaqItem[]>(DEFAULT_FAQ);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribePageContent<FaqItem[]>('faq', data => {
      if (Array.isArray(data)) setFaqSections(data);
    });
    loadPageContent<FaqItem[]>('faq', DEFAULT_FAQ)
      .then((d) => { if (active) setFaqSections(Array.isArray(d) ? d : DEFAULT_FAQ); })
      .catch(error => console.error('Failed to load FAQ:', error))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; unsubscribe(); };
  }, []);

  return (
    <div className="space-y-6 animate-fade-in max-w-3xl mx-auto">
      <div className="flex items-center gap-3">
        <HelpCircle className="h-7 w-7 text-primary" />
        <h1 className="font-display text-2xl font-bold">FAQ</h1>
      </div>

      {loading && <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>}

      <Accordion type="single" collapsible className="space-y-2">
        {faqSections.map((section, idx) => (
          <AccordionItem key={idx} value={`faq-${idx}`} className="rounded-lg border bg-card px-4">
            <AccordionTrigger className="text-left font-semibold text-sm sm:text-base">
              {section.question}
            </AccordionTrigger>
            <AccordionContent>
              {typeof section.answer === 'string' ? (
                <p className="text-muted-foreground text-sm">{section.answer}</p>
              ) : (
                <ul className="space-y-2 list-disc pl-5">
                  {section.answer.map((item, i) => (
                    <li key={i} className="text-muted-foreground text-sm">{item}</li>
                  ))}
                </ul>
              )}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>

      <div className="rounded-lg border bg-accent/30 p-4 text-center">
        <p className="text-sm text-muted-foreground">
          <strong>Notice:</strong> For further explanation, please click "Support" on the platform to contact our online customer service.
        </p>
      </div>
    </div>
  );
}
