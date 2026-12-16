import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, Loader2, Save, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { loadPageContent, savePageContent, uploadPageImage, DEFAULT_ABOUT, AboutContent } from '@/lib/pageContentStore';

export default function AboutEditor() {
  const [content, setContent] = useState<AboutContent>(DEFAULT_ABOUT);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingHero, setUploadingHero] = useState(false);
  const [uploadingTeam, setUploadingTeam] = useState(false);
  const heroRef = useRef<HTMLInputElement>(null);
  const teamRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadPageContent<AboutContent>('about', DEFAULT_ABOUT)
      .then((d) => setContent({ ...DEFAULT_ABOUT, ...d }))
      .finally(() => setLoading(false));
  }, []);

  const set = <K extends keyof AboutContent>(key: K, val: AboutContent[K]) =>
    setContent((c) => ({ ...c, [key]: val }));

  const setPara = (i: number, val: string) =>
    set('heroParagraphs', content.heroParagraphs.map((p, k) => k === i ? val : p));
  const setTrust = (i: number, patch: Partial<AboutContent['trustItems'][number]>) =>
    set('trustItems', content.trustItems.map((t, k) => k === i ? { ...t, ...patch } : t));

  const handleImage = async (kind: 'hero' | 'team', file?: File | null) => {
    if (!file) return;
    const setUploading = kind === 'hero' ? setUploadingHero : setUploadingTeam;
    setUploading(true);
    try {
      const url = await uploadPageImage(file);
      set(kind === 'hero' ? 'heroImageUrl' : 'teamImageUrl', url);
      toast.success('Image uploaded');
    } catch (e: any) {
      toast.error('Upload failed: ' + (e?.message || 'unknown'));
    } finally { setUploading(false); }
  };

  const save = async () => {
    setSaving(true);
    try {
      await savePageContent('about', content);
      toast.success('About page saved');
    } catch (e: any) {
      toast.error('Save failed: ' + (e?.message || 'unknown'));
    } finally { setSaving(false); }
  };

  if (loading) return <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Label className="text-xs">Hero title</Label>
        <Input value={content.heroTitle} onChange={(e) => set('heroTitle', e.target.value)} />
        <Label className="text-xs">Hero subtitle</Label>
        <Input value={content.heroSubtitle} onChange={(e) => set('heroSubtitle', e.target.value)} />
      </div>

      <div className="space-y-2">
        <Label className="text-xs">Hero image</Label>
        {content.heroImageUrl && <img src={content.heroImageUrl} alt="Hero" className="w-full max-h-48 object-cover rounded-md border" />}
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => heroRef.current?.click()} disabled={uploadingHero}>
            {uploadingHero ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <Upload className="h-3 w-3 mr-1" />} Upload
          </Button>
          {content.heroImageUrl && <Button size="sm" variant="ghost" onClick={() => set('heroImageUrl', '')} className="text-destructive"><Trash2 className="h-3 w-3 mr-1" /> Remove</Button>}
          <input ref={heroRef} type="file" accept="image/*" hidden onChange={(e) => handleImage('hero', e.target.files?.[0])} />
        </div>
        <p className="text-xs text-muted-foreground">Leave empty to use the default hero image.</p>
      </div>

      <div className="space-y-2">
        <Label className="text-xs">Hero paragraphs</Label>
        {content.heroParagraphs.map((p, i) => (
          <div key={i} className="flex items-start gap-2">
            <Textarea value={p} onChange={(e) => setPara(i, e.target.value)} rows={3} className="flex-1 text-xs" />
            <Button size="icon" variant="ghost" onClick={() => set('heroParagraphs', content.heroParagraphs.filter((_, k) => k !== i))} className="text-destructive"><Trash2 className="h-3 w-3" /></Button>
          </div>
        ))}
        <Button size="sm" variant="outline" onClick={() => set('heroParagraphs', [...content.heroParagraphs, ''])}><Plus className="h-3 w-3 mr-1" /> Add paragraph</Button>
      </div>

      <div className="space-y-2">
        <Label className="text-xs">Trust section title</Label>
        <Input value={content.trustTitle} onChange={(e) => set('trustTitle', e.target.value)} />
        <Label className="text-xs">Trust items</Label>
        {content.trustItems.map((t, i) => (
          <div key={i} className="rounded-lg border p-2 space-y-1 bg-muted/30">
            <div className="flex items-center gap-2">
              <Input value={t.title} onChange={(e) => setTrust(i, { title: e.target.value })} placeholder="Item title" className="flex-1 font-semibold" />
              <Button size="icon" variant="ghost" onClick={() => set('trustItems', content.trustItems.filter((_, k) => k !== i))} className="text-destructive"><Trash2 className="h-3 w-3" /></Button>
            </div>
            <Textarea value={t.body} onChange={(e) => setTrust(i, { body: e.target.value })} rows={2} className="text-xs" />
          </div>
        ))}
        <Button size="sm" variant="outline" onClick={() => set('trustItems', [...content.trustItems, { title: '', body: '' }])}><Plus className="h-3 w-3 mr-1" /> Add item</Button>
      </div>

      <div className="space-y-2">
        <Label className="text-xs">CTA heading</Label>
        <Input value={content.ctaHeading} onChange={(e) => set('ctaHeading', e.target.value)} />
        <Label className="text-xs">CTA link text</Label>
        <Input value={content.ctaLinkText} onChange={(e) => set('ctaLinkText', e.target.value)} />
      </div>

      <div className="space-y-2">
        <Label className="text-xs">Team section title</Label>
        <Input value={content.teamTitle} onChange={(e) => set('teamTitle', e.target.value)} />
        <Label className="text-xs">Team image</Label>
        {content.teamImageUrl && <img src={content.teamImageUrl} alt="Team" className="w-full max-h-48 object-cover rounded-md border" />}
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => teamRef.current?.click()} disabled={uploadingTeam}>
            {uploadingTeam ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <Upload className="h-3 w-3 mr-1" />} Upload
          </Button>
          {content.teamImageUrl && <Button size="sm" variant="ghost" onClick={() => set('teamImageUrl', '')} className="text-destructive"><Trash2 className="h-3 w-3 mr-1" /> Remove</Button>}
          <input ref={teamRef} type="file" accept="image/*" hidden onChange={(e) => handleImage('team', e.target.files?.[0])} />
        </div>
      </div>

      <div className="space-y-2">
        <Label className="text-xs">Awards section title</Label>
        <Input value={content.awardsTitle} onChange={(e) => set('awardsTitle', e.target.value)} />
      </div>

      <div className="space-y-2">
        <Label className="text-xs">Giving Back title</Label>
        <Input value={content.givingBackTitle} onChange={(e) => set('givingBackTitle', e.target.value)} />
        <Label className="text-xs">Giving Back intro</Label>
        <Textarea value={content.givingBackIntro} onChange={(e) => set('givingBackIntro', e.target.value)} rows={3} />
        <Label className="text-xs">Giving Back outro</Label>
        <Textarea value={content.givingBackOutro} onChange={(e) => set('givingBackOutro', e.target.value)} rows={3} />
      </div>

      <Button onClick={save} disabled={saving} className="w-full sm:w-auto">
        {saving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Save className="h-4 w-4 mr-1" />} Save About Page
      </Button>
    </div>
  );
}