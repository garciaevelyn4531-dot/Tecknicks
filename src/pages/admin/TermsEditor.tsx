import { useEffect, useState } from 'react';
import { Plus, Trash2, Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { loadPageContent, savePageContent, DEFAULT_TERMS, TermsSection } from '@/lib/pageContentStore';

export default function TermsEditor() {
  const [sections, setSections] = useState<TermsSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadPageContent<TermsSection[]>('terms', DEFAULT_TERMS)
      .then((d) => setSections(Array.isArray(d) ? d : DEFAULT_TERMS))
      .finally(() => setLoading(false));
  }, []);

  const updateSection = (i: number, patch: Partial<TermsSection>) =>
    setSections((s) => s.map((sec, idx) => (idx === i ? { ...sec, ...patch } : sec)));
  const updateItem = (i: number, j: number, val: string) =>
    setSections((s) => s.map((sec, idx) => idx === i ? { ...sec, items: sec.items.map((it, k) => k === j ? val : it) } : sec));
  const addItem = (i: number) => updateSection(i, { items: [...sections[i].items, ''] });
  const removeItem = (i: number, j: number) => updateSection(i, { items: sections[i].items.filter((_, k) => k !== j) });
  const addSection = () => setSections((s) => [...s, { title: 'New Section', items: [''] }]);
  const removeSection = (i: number) => setSections((s) => s.filter((_, idx) => idx !== i));

  const save = async () => {
    setSaving(true);
    try {
      await savePageContent('terms', sections);
      toast.success('Terms & Conditions saved');
    } catch (e: any) {
      toast.error('Save failed: ' + (e?.message || 'unknown'));
    } finally { setSaving(false); }
  };

  if (loading) return <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-4">
      {sections.map((sec, i) => (
        <div key={i} className="rounded-lg border p-3 space-y-2 bg-muted/30">
          <div className="flex items-center gap-2">
            <Input value={sec.title} onChange={(e) => updateSection(i, { title: e.target.value })} placeholder="Section title" className="flex-1 font-semibold" />
            <Button size="icon" variant="ghost" onClick={() => removeSection(i)} className="text-destructive"><Trash2 className="h-4 w-4" /></Button>
          </div>
          <div className="space-y-2">
            {sec.items.map((it, j) => (
              <div key={j} className="flex items-start gap-2">
                <Textarea value={it} onChange={(e) => updateItem(i, j, e.target.value)} rows={2} className="flex-1 text-xs" />
                <Button size="icon" variant="ghost" onClick={() => removeItem(i, j)} className="text-destructive"><Trash2 className="h-3 w-3" /></Button>
              </div>
            ))}
            <Button size="sm" variant="outline" onClick={() => addItem(i)}><Plus className="h-3 w-3 mr-1" /> Add item</Button>
          </div>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={addSection}><Plus className="h-4 w-4 mr-1" /> Add section</Button>
        <Button onClick={save} disabled={saving}>{saving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Save className="h-4 w-4 mr-1" />} Save Terms & Conditions</Button>
      </div>
    </div>
  );
}