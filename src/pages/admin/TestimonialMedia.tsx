import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/context/AuthContext';
import { Image as ImageIcon, Upload, Trash2, Loader2 } from 'lucide-react';
import {
  fetchAllTestimonialMedia,
  subscribeTestimonialMedia,
  uploadTestimonialMedia,
  deleteTestimonialMedia,
  type TestimonialMediaMap,
} from '@/lib/testimonialMediaStore';
import { cardSlots, carouselSlots, type TestimonialSlot } from '@/lib/testimonialSlots';

function SlotCard({
  slot,
  url,
  onUpload,
  onDelete,
  busy,
}: {
  slot: TestimonialSlot;
  url?: string;
  onUpload: (file: File) => Promise<void>;
  onDelete: () => Promise<void>;
  busy: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const handlePick = () => inputRef.current?.click();
  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      await onUpload(f);
    } finally {
      e.target.value = '';
    }
  };

  const isCircle = slot.shape === 'circle';

  return (
    <div className="rounded-lg border border-border bg-card p-4 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-foreground">{slot.label}</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {slot.kind === 'logo' ? 'Brand logo' : 'Person photo'} · slot:{' '}
            <code className="text-[10px]">{slot.key}/{slot.kind}</code>
          </p>
        </div>
      </div>

      <div className="flex items-center gap-4">
        <div
          className={`flex items-center justify-center bg-muted/40 border border-border/60 ${
            isCircle ? 'rounded-full h-20 w-20' : 'rounded-md h-20 w-32'
          }`}
        >
          {url ? (
            <img
              src={url}
              alt={slot.label}
              className={
                isCircle
                  ? 'h-20 w-20 rounded-full object-cover'
                  : 'h-20 w-32 object-contain p-2'
              }
            />
          ) : (
            <ImageIcon className="h-6 w-6 text-muted-foreground/60" />
          )}
        </div>

        <div className="flex flex-col gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFile}
          />
          <Button size="sm" onClick={handlePick} disabled={busy}>
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
            ) : (
              <Upload className="h-3.5 w-3.5 mr-1.5" />
            )}
            {url ? 'Replace' : 'Upload'}
          </Button>
          {url && (
            <Button
              size="sm"
              variant="outline"
              onClick={onDelete}
              disabled={busy}
              className="text-destructive hover:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5 mr-1.5" />
              Remove
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function TestimonialMedia() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [media, setMedia] = useState<TestimonialMediaMap>({});
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const isAdmin = user?.role === 'admin';

  const reload = useCallback(async () => {
    try {
      const m = await fetchAllTestimonialMedia();
      setMedia(m);
    } catch (err) {
      console.error(err);
      toast({
        title: 'Could not load photos',
        description: (err as Error).message,
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const unsubscribe = subscribeTestimonialMedia(setMedia);
    void reload();
    return unsubscribe;
  }, [reload]);

  const slotKey = (slot: TestimonialSlot) => `${slot.key}::${slot.kind}`;

  const handleUpload = async (slot: TestimonialSlot, file: File) => {
    if (!isAdmin) return;
    setBusyKey(slotKey(slot));
    try {
      const row = await uploadTestimonialMedia(slot.key, slot.kind, file);
      setMedia((prev) => ({
        ...prev,
        [slot.key]: { ...prev[slot.key], [slot.kind]: row },
      }));
      toast({ title: 'Photo uploaded' });
    } catch (err) {
      toast({
        title: 'Upload failed',
        description: (err as Error).message,
        variant: 'destructive',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDelete = async (slot: TestimonialSlot) => {
    if (!isAdmin) return;
    if (!confirm(`Remove ${slot.label}?`)) return;
    setBusyKey(slotKey(slot));
    try {
      await deleteTestimonialMedia(slot.key, slot.kind);
      setMedia((prev) => {
        const next = { ...prev };
        if (next[slot.key]) {
          const inner = { ...next[slot.key] };
          delete inner[slot.kind];
          next[slot.key] = inner;
        }
        return next;
      });
      toast({ title: 'Photo removed' });
    } catch (err) {
      toast({
        title: 'Could not remove',
        description: (err as Error).message,
        variant: 'destructive',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const cardGroups = useMemo(() => {
    const groups: Record<string, TestimonialSlot[]> = {};
    cardSlots.forEach((s) => {
      if (!groups[s.key]) groups[s.key] = [];
      groups[s.key].push(s);
    });
    return groups;
  }, []);

  if (!isAdmin) {
    return (
      <div className="max-w-3xl">
        <h1 className="text-2xl font-bold mb-2">Testimonial Photos</h1>
        <p className="text-muted-foreground">
          You do not have permission to manage testimonial photos.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Testimonial Photos</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Upload, replace, or remove the brand logos and author photos shown on the public
          Testimonials page. Only admins can manage these images.
        </p>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-muted-foreground text-sm">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading photos…
        </div>
      ) : (
        <>
          <section className="space-y-4">
            <h2 className="text-lg font-semibold">Testimonial cards</h2>
            <div className="grid gap-6 md:grid-cols-2">
              {Object.entries(cardGroups).map(([key, slots]) => (
                <div key={key} className="rounded-xl border border-border/60 bg-background/40 p-4">
                  <p className="text-xs uppercase tracking-wider text-muted-foreground mb-3">
                    {key}
                  </p>
                  <div className="space-y-3">
                    {slots.map((slot) => {
                      const url = media[slot.key]?.[slot.kind]?.url;
                      const sk = slotKey(slot);
                      return (
                        <SlotCard
                          key={sk}
                          slot={slot}
                          url={url}
                          busy={busyKey === sk}
                          onUpload={(f) => handleUpload(slot, f)}
                          onDelete={() => handleDelete(slot)}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="text-lg font-semibold">Clients carousel slides</h2>
            <p className="text-sm text-muted-foreground">
              Optional. Upload an image to replace one of the 7 client-grid slides on the public
              page. Leave empty to keep the default image.
            </p>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {carouselSlots.map((slot) => {
                const url = media[slot.key]?.[slot.kind]?.url;
                const sk = slotKey(slot);
                return (
                  <SlotCard
                    key={sk}
                    slot={slot}
                    url={url}
                    busy={busyKey === sk}
                    onUpload={(f) => handleUpload(slot, f)}
                    onDelete={() => handleDelete(slot)}
                  />
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}