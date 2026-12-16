import { useState, useRef, useEffect } from 'react';
import { Plus, Trash2, Edit, Image as ImageIcon, Star, Heart, Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { toast } from 'sonner';
import { getCarouselProducts, loadAllLevelCarouselProducts, saveCarouselProducts, subscribeCarouselProducts, uploadPlatformMedia, MEMBERSHIP_LEVELS, type CarouselProduct, type ContentMembershipLevel } from '@/lib/contentStore';

const brandColors: Record<string, string> = {
  SHEIN: '0 0% 10%', Amazon: '33 100% 50%', Walmart: '210 80% 45%',
  Alibaba: '25 90% 52%', eBay: '0 72% 50%', Target: '0 72% 50%',
  Nike: '0 0% 15%', Zara: '0 0% 10%',
};

const levelLabels: Record<ContentMembershipLevel, string> = {
  normal: 'Normal', silver: 'Silver', gold: 'Gold', platinum: 'Platinum', diamond: 'Diamond',
};

const levelColors: Record<ContentMembershipLevel, string> = {
  normal: 'bg-muted', silver: 'bg-gray-300', gold: 'bg-amber-400', platinum: 'bg-cyan-300', diamond: 'bg-purple-400',
};

export default function CarouselPosters() {
  const [activeLevel, setActiveLevel] = useState<ContentMembershipLevel>('normal');
  const [productsByLevel, setProductsByLevel] = useState<Record<ContentMembershipLevel, CarouselProduct[]>>(() => {
    const result = {} as Record<ContentMembershipLevel, CarouselProduct[]>;
    for (const level of MEMBERSHIP_LEVELS) {
      result[level] = getCarouselProducts(level);
    }
    return result;
  });
  const [editProduct, setEditProduct] = useState<CarouselProduct | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [savingProducts, setSavingProducts] = useState(false);
  const [form, setForm] = useState({ title: '', image: '', price: '', brand: '', tag: '', rating: '', reviews: '', likes: '', sold: '' });
  const fileRef = useRef<HTMLInputElement>(null);
  const editFileRef = useRef<HTMLInputElement>(null);

  const products = productsByLevel[activeLevel];

  useEffect(() => {
    let active = true;
    const unsubscribe = MEMBERSHIP_LEVELS.map(level =>
      subscribeCarouselProducts(level, products => {
        setProductsByLevel(current => ({ ...current, [level]: products }));
      })
    );
    loadAllLevelCarouselProducts()
      .then((loaded) => { if (active) setProductsByLevel(loaded); })
      .catch((error) => {
        console.error('Failed to load carousel products:', error);
        toast.error(error instanceof Error ? error.message : 'Failed to load carousel products');
      });
    return () => {
      active = false;
      unsubscribe.forEach(unsubscribeLevel => unsubscribeLevel());
    };
  }, []);

  const persist = async (items: CarouselProduct[], level = activeLevel) => {
    setSavingProducts(true);
    try {
      await saveCarouselProducts(items, level);
      setProductsByLevel(current => ({ ...current, [level]: items }));
    } finally {
      setSavingProducts(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, target: 'add' | 'edit') => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const { url } = await uploadPlatformMedia(file, 'carousel-posters');
      if (target === 'add') setForm(p => ({ ...p, image: url }));
      else if (editProduct) setEditProduct({ ...editProduct, image: url });
      toast.success('Carousel image uploaded');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Image upload failed');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleAdd = async () => {
    if (!form.title.trim()) { toast.error('Title required'); return; }
    const product: CarouselProduct = {
      id: Date.now(), title: form.title.trim(), image: form.image,
      price: parseFloat(form.price) || 0, brand: form.brand || 'Amazon',
      tag: form.tag || 'NEW', rating: parseFloat(form.rating) || 4.5,
      reviews: parseInt(form.reviews) || 0, likes: parseInt(form.likes) || 0, sold: parseInt(form.sold) || 0,
    };
    try {
      await persist([...products, product]);
      toast.success(`Product added to ${levelLabels[activeLevel]} carousel`);
      setForm({ title: '', image: '', price: '', brand: '', tag: '', rating: '', reviews: '', likes: '', sold: '' });
      setAddOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to add carousel product');
    }
  };

  const handleEditSave = async () => {
    if (!editProduct) return;
    try {
      await persist(products.map(p => p.id === editProduct.id ? editProduct : p));
      toast.success('Product updated');
      setEditProduct(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to save carousel product');
    }
  };

  const handleDelete = async (id: number, level: ContentMembershipLevel) => {
    try {
      await persist(productsByLevel[level].filter(p => p.id !== id), level);
      toast.success('Product removed');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to remove carousel product');
    }
  };

  return (
    <div className="space-y-4">

      <Accordion type="multiple" className="space-y-2">
        {MEMBERSHIP_LEVELS.map(level => (
          <AccordionItem key={level} value={level} className="border rounded-xl overflow-hidden">
            <AccordionTrigger className="px-4 py-3 hover:no-underline">
              <div className="flex items-center gap-2">
                <span className={`h-3 w-3 rounded-full ${levelColors[level]}`} />
                <span className="font-display font-bold text-sm">{levelLabels[level]}</span>
                <span className="text-xs text-muted-foreground">({productsByLevel[level].length} products)</span>
              </div>
            </AccordionTrigger>
            <AccordionContent className="px-4 pb-4">
              <Button className="gap-2 mb-4" size="sm" disabled={savingProducts} onClick={() => { setActiveLevel(level); setAddOpen(true); }}><Plus className="h-4 w-4" /> Add Product</Button>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {productsByLevel[level].map(p => (
                  <div key={p.id} className="rounded-xl border bg-card overflow-hidden shadow-sm">
                    <div className="relative h-32 bg-muted">
                      {p.image ? <img src={p.image} alt={p.title} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center"><ImageIcon className="h-8 w-8 text-muted-foreground/40" /></div>}
                      <span className="absolute top-1.5 left-1.5 text-[8px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-accent text-accent-foreground">{p.tag}</span>
                      <span className="absolute top-1.5 right-1.5 text-[8px] font-bold uppercase px-1.5 py-0.5 rounded-full text-white" style={{ backgroundColor: `hsl(${brandColors[p.brand] || '0 0% 50%'})` }}>{p.brand}</span>
                    </div>
                    <div className="p-2.5 space-y-1.5">
                      <p className="text-xs font-semibold truncate">{p.title}</p>
                      <div className="flex items-center gap-1">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        <span className="text-[10px] font-bold">{p.rating}</span>
                        <span className="text-[9px] text-muted-foreground">({(p.reviews / 1000).toFixed(1)}k)</span>
                      </div>
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <span className="flex items-center gap-0.5 text-[9px]"><Heart className="h-2.5 w-2.5 fill-destructive text-destructive" />{(p.likes / 1000).toFixed(1)}k</span>
                        <span className="flex items-center gap-0.5 text-[9px]"><Eye className="h-2.5 w-2.5" />{(p.sold / 1000).toFixed(1)}k sold</span>
                      </div>
                      <span className="text-sm font-bold text-primary">${p.price}</span>
                    </div>
                    <div className="border-t flex">
                      <button onClick={() => { setActiveLevel(level); setEditProduct({ ...p }); }} className="flex-1 py-2 flex items-center justify-center text-xs text-muted-foreground hover:bg-muted/50 transition-colors gap-1"><Edit className="h-3.5 w-3.5" /> Edit</button>
                      <button disabled={savingProducts} onClick={() => void handleDelete(p.id, level)} className="flex-1 py-2 flex items-center justify-center text-xs text-destructive hover:bg-destructive/10 border-l transition-colors gap-1 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" /> Delete</button>
                    </div>
                  </div>
                ))}
              </div>

              {productsByLevel[level].length === 0 && <div className="text-center py-8 text-muted-foreground text-sm">No carousel products for {levelLabels[level]} level yet.</div>}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>

      {/* Add Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-sm max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Add Product to {levelLabels[activeLevel]}</DialogTitle><DialogDescription>This product will appear in the {levelLabels[activeLevel]} level carousel.</DialogDescription></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1"><Label className="text-xs">Title</Label><Input value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} placeholder="Product title" /></div>
            <div className="space-y-1">
              <Label className="text-xs">Image URL</Label>
              <Input value={form.image} onChange={e => setForm(p => ({ ...p, image: e.target.value }))} placeholder="https://..." />
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => handleFileUpload(e, 'add')} />
              <Button size="sm" variant="outline" className="text-xs w-full" disabled={uploadingImage} onClick={() => fileRef.current?.click()}>Upload Image</Button>
            </div>
            {form.image && <div className="rounded-lg overflow-hidden h-32 bg-muted"><img src={form.image} alt="Preview" className="w-full h-full object-cover" /></div>}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label className="text-xs">Price ($)</Label><Input type="number" min="0" step="0.01" value={form.price} onChange={e => setForm(p => ({ ...p, price: e.target.value }))} /></div>
              <div className="space-y-1"><Label className="text-xs">Brand</Label><Input value={form.brand} onChange={e => setForm(p => ({ ...p, brand: e.target.value }))} placeholder="Amazon, Nike..." /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label className="text-xs">Tag</Label><Input value={form.tag} onChange={e => setForm(p => ({ ...p, tag: e.target.value }))} placeholder="NEW, HOT, SALE" /></div>
              <div className="space-y-1"><Label className="text-xs">Rating</Label><Input type="number" min="0" max="5" step="0.1" value={form.rating} onChange={e => setForm(p => ({ ...p, rating: e.target.value }))} /></div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1"><Label className="text-xs">Reviews</Label><Input type="number" min="0" value={form.reviews} onChange={e => setForm(p => ({ ...p, reviews: e.target.value }))} /></div>
              <div className="space-y-1"><Label className="text-xs">Likes</Label><Input type="number" min="0" value={form.likes} onChange={e => setForm(p => ({ ...p, likes: e.target.value }))} /></div>
              <div className="space-y-1"><Label className="text-xs">Sold</Label><Input type="number" min="0" value={form.sold} onChange={e => setForm(p => ({ ...p, sold: e.target.value }))} /></div>
            </div>
          </div>
          <DialogFooter><Button variant="outline" size="sm" disabled={savingProducts || uploadingImage} onClick={() => setAddOpen(false)}>Cancel</Button><Button size="sm" disabled={savingProducts || uploadingImage} onClick={handleAdd}>Add Product</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={!!editProduct} onOpenChange={() => setEditProduct(null)}>
        <DialogContent className="max-w-sm max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Edit Carousel Product</DialogTitle><DialogDescription>Changes reflect instantly on the Starting page.</DialogDescription></DialogHeader>
          {editProduct && (
            <div className="space-y-3">
              <div className="space-y-1"><Label className="text-xs">Title</Label><Input value={editProduct.title} onChange={e => setEditProduct({ ...editProduct, title: e.target.value })} /></div>
              <div className="space-y-1">
                <Label className="text-xs">Image URL</Label>
                <Input value={editProduct.image} onChange={e => setEditProduct({ ...editProduct, image: e.target.value })} />
                <input ref={editFileRef} type="file" accept="image/*" className="hidden" onChange={e => handleFileUpload(e, 'edit')} />
                <Button size="sm" variant="outline" className="text-xs w-full" disabled={uploadingImage} onClick={() => editFileRef.current?.click()}>Upload Image</Button>
              </div>
              {editProduct.image && <div className="rounded-lg overflow-hidden h-32 bg-muted"><img src={editProduct.image} alt="Preview" className="w-full h-full object-cover" /></div>}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1"><Label className="text-xs">Price ($)</Label><Input type="number" min="0" step="0.01" value={editProduct.price} onChange={e => setEditProduct({ ...editProduct, price: parseFloat(e.target.value) || 0 })} /></div>
                <div className="space-y-1"><Label className="text-xs">Brand</Label><Input value={editProduct.brand} onChange={e => setEditProduct({ ...editProduct, brand: e.target.value })} /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1"><Label className="text-xs">Tag</Label><Input value={editProduct.tag} onChange={e => setEditProduct({ ...editProduct, tag: e.target.value })} /></div>
                <div className="space-y-1"><Label className="text-xs">Rating</Label><Input type="number" min="0" max="5" step="0.1" value={editProduct.rating} onChange={e => setEditProduct({ ...editProduct, rating: parseFloat(e.target.value) || 0 })} /></div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1"><Label className="text-xs">Reviews</Label><Input type="number" min="0" value={editProduct.reviews} onChange={e => setEditProduct({ ...editProduct, reviews: parseInt(e.target.value) || 0 })} /></div>
                <div className="space-y-1"><Label className="text-xs">Likes</Label><Input type="number" min="0" value={editProduct.likes} onChange={e => setEditProduct({ ...editProduct, likes: parseInt(e.target.value) || 0 })} /></div>
                <div className="space-y-1"><Label className="text-xs">Sold</Label><Input type="number" min="0" value={editProduct.sold} onChange={e => setEditProduct({ ...editProduct, sold: parseInt(e.target.value) || 0 })} /></div>
              </div>
            </div>
          )}
          <DialogFooter><Button className="w-full" disabled={savingProducts || uploadingImage} onClick={handleEditSave}>Save Changes</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
