import { useEffect, useState } from 'react';
import { Plus, Trash2, Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { loadPageContent, savePageContent, DEFAULT_FAQ, FaqItem } from '@/lib/pageContentStore';

interface EditableFaq { question: string; answer: string[] }

const normalize = (list: FaqItem[]): EditableFaq[] =>
  list.map((f) => ({ question: f.question, answer: Array.isArray(f.answer) ? f.answer : [f.answer] }));

export default function FaqEditor() {
  const [items, setItems] = useState<EditableFaq[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadPageContent<FaqItem[]>('faq', DEFAULT_FAQ)
      .then((d) => setItems(normalize(Array.isArray(d) ? d : DEFAULT_FAQ)))
      .finally(() => setLoading(false));
  }, []);

  const updateQuestion = (i: number, q: string) => setItems((s) => s.map((f, idx) => idx === i ? { ...f, question: q } : f));
  const updateAnswer = (i: number, j: number, val: string) =>
    setItems((s) => s.map((f, idx) => idx === i ? { ...f, answer: f.answer.map((a, k) => k === j ? val : a) } : f));
  const addAnswer = (i: number) => setItems((s) => s.map((f, idx) => idx === i ? { ...f, answer: [...f.answer, ''] } : f));
  const removeAnswer = (i: number, j: number) => setItems((s) => s.map((f, idx) => idx === i ? { ...f, answer: f.answer.filter((_, k) => k !== j) } : f));
  const addFaq = () => setItems((s) => [...s, { question: 'New question', answer: [''] }]);
  const removeFaq = (i: number) => setItems((s) => s.filter((_, idx) => idx !== i));

  const save = async () => {
    setSaving(true);
    try {
      const payload: FaqItem[] = items.map((f) => ({
        question: f.question,
        answer: f.answer.length === 1 ? f.answer[0] : f.answer,
      }));
      await savePageContent('faq', payload);
      toast.success('FAQ saved');
    } catch (e: any) {
      toast.error('Save failed: ' + (e?.message || 'unknown'));
    } finally { setSaving(false); }
  };

  if (loading) return <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-4">
      {items.map((f, i) => (
        <div key={i} className="rounded-lg border p-3 space-y-2 bg-muted/30">
          <div className="flex items-center gap-2">
            <Input value={f.question} onChange={(e) => updateQuestion(i, e.target.value)} placeholder="Question" className="flex-1 font-semibold" />
            <Button size="icon" variant="ghost" onClick={() => removeFaq(i)} className="text-destructive"><Trash2 className="h-4 w-4" /></Button>
          </div>
          <div className="space-y-2">
            {f.answer.map((a, j) => (
              <div key={j} className="flex items-start gap-2">
                <Textarea value={a} onChange={(e) => updateAnswer(i, j, e.target.value)} rows={2} className="flex-1 text-xs" placeholder="Answer paragraph" />
                <Button size="icon" variant="ghost" onClick={() => removeAnswer(i, j)} className="text-destructive"><Trash2 className="h-3 w-3" /></Button>
              </div>
            ))}
            <Button size="sm" variant="outline" onClick={() => addAnswer(i)}><Plus className="h-3 w-3 mr-1" /> Add paragraph</Button>
          </div>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={addFaq}><Plus className="h-4 w-4 mr-1" /> Add FAQ</Button>
        <Button onClick={save} disabled={saving}>{saving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Save className="h-4 w-4 mr-1" />} Save FAQ</Button>
      </div>
    </div>
  );
}