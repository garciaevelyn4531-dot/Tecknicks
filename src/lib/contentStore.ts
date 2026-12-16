import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';

export interface HomepageContentItem {
  id: string;
  title: string;
  type: 'banner' | 'feature' | 'promo';
  url: string;
  description?: string;
}

export interface CarouselPoster {
  id: string;
  title: string;
  url: string;
}

export interface CarouselProduct {
  id: number;
  title: string;
  price: number;
  image: string;
  brand: string;
  tag: string;
  rating: number;
  reviews: number;
  likes: number;
  sold: number;
}

const defaultCarouselProducts: CarouselProduct[] = [
  { id: 1, title: 'Premium Wireless Headphones', price: 39.99, image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=200&h=200&fit=crop', brand: 'Amazon', tag: 'BOGO50', rating: 4.8, reviews: 12453, likes: 8921, sold: 45200 },
  { id: 2, title: 'Organic Skincare Night Cream', price: 29.99, image: 'https://images.unsplash.com/photo-1556228578-0d85b1a4d571?w=200&h=200&fit=crop', brand: 'SHEIN', tag: 'NEW', rating: 4.6, reviews: 8734, likes: 6540, sold: 32100 },
  { id: 3, title: 'Running Performance Sneakers', price: 49.99, image: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=200&h=200&fit=crop', brand: 'Nike', tag: 'HOT', rating: 4.9, reviews: 21500, likes: 15800, sold: 67800 },
  { id: 4, title: 'Smart Home Speaker System', price: 34.99, image: 'https://images.unsplash.com/photo-1558089687-f282ffcbc126?w=200&h=200&fit=crop', brand: 'Walmart', tag: 'SALE', rating: 4.5, reviews: 6320, likes: 4210, sold: 28900 },
  { id: 5, title: 'Luxury Scented Candle Set', price: 24.99, image: 'https://images.unsplash.com/photo-1602607753832-2a04e93591ea?w=200&h=200&fit=crop', brand: 'Target', tag: 'BOGO50', rating: 4.7, reviews: 9870, likes: 7650, sold: 38400 },
  { id: 6, title: 'Minimalist Leather Jacket', price: 59.99, image: 'https://images.unsplash.com/photo-1551028719-00167b16eac5?w=200&h=200&fit=crop', brand: 'Zara', tag: 'NEW', rating: 4.8, reviews: 15200, likes: 11300, sold: 52100 },
  { id: 7, title: 'Vintage Wristwatch Collection', price: 44.99, image: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200&h=200&fit=crop', brand: 'Alibaba', tag: 'HOT', rating: 4.4, reviews: 7450, likes: 5120, sold: 19800 },
  { id: 8, title: 'Designer Sunglasses Pack', price: 19.99, image: 'https://images.unsplash.com/photo-1585386959984-a4155224a1ad?w=200&h=200&fit=crop', brand: 'eBay', tag: 'SALE', rating: 4.6, reviews: 11200, likes: 8900, sold: 41500 },
];

type MembershipLevel = 'normal' | 'silver' | 'gold' | 'platinum' | 'diamond';
const MEMBERSHIP_LEVELS: MembershipLevel[] = ['normal', 'silver', 'gold', 'platinum', 'diamond'];

const CAROUSEL_PRODUCTS_KEY = (level: MembershipLevel) => `carousel_products_${level}`;
const carouselProductsCache = new Map<MembershipLevel, CarouselProduct[]>();

export async function readPlatformSetting<T>(key: string): Promise<{ found: boolean; value?: T }> {
  const { data, error } = await supabase
    .from('platform_settings')
    .select('value')
    .eq('key', key)
    .maybeSingle();
  if (error) throw error;
  return data ? { found: true, value: data.value as T } : { found: false };
}

export async function loadPlatformSetting<T>(key: string, fallback: T): Promise<T> {
  const setting = await readPlatformSetting<T>(key);
  return setting.found ? setting.value as T : fallback;
}

function hasTemporaryImageUrl(value: unknown): boolean {
  if (typeof value === 'string') return /^(blob:|data:image\/)/i.test(value.trim());
  if (Array.isArray(value)) return value.some(hasTemporaryImageUrl);
  if (typeof value === 'object' && value !== null) {
    return Object.values(value).some(hasTemporaryImageUrl);
  }
  return false;
}

export async function savePlatformSetting<T>(key: string, value: T): Promise<void> {
  if (hasTemporaryImageUrl(value)) {
    throw new Error('Temporary image URLs cannot be saved. Upload the image to platform media first.');
  }

  const { error } = await supabase
    .from('platform_settings')
    .upsert({ key, value: value as Json, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) throw error;
}

export function subscribePlatformSetting<T>(key: string, onChange: (value: T | undefined) => void): () => void {
  const channel = supabase
    .channel(`platform-setting-${key}-${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'platform_settings',
      filter: `key=eq.${key}`,
    }, (payload) => {
      if (payload.eventType === 'DELETE') {
        onChange(undefined);
        return;
      }
      onChange((payload.new as { value: T }).value);
    })
    .subscribe();

  return () => { void supabase.removeChannel(channel); };
}

export interface PlatformMediaUpload {
  path: string;
  url: string;
}

export interface BusinessLicense {
  name: string;
  url: string;
  storagePath?: string;
  bucket?: string;
}

export async function uploadPlatformMedia(file: File, folder: string): Promise<PlatformMediaUpload> {
  if (!file.type.startsWith('image/')) throw new Error('Only image files can be uploaded');
  const safeFolder = folder.split('/').filter(Boolean).map(part => part.replace(/[^a-zA-Z0-9_-]/g, '')).join('/');
  if (!safeFolder) throw new Error('Invalid image folder');

  const extension = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '')
    || file.type.split('/')[1]?.replace(/[^a-z0-9]/g, '')
    || 'img';
  const path = `${safeFolder}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage
    .from('platform-media')
    .upload(path, file, { upsert: false, contentType: file.type, cacheControl: '31536000' });
  if (error) throw error;

  return { path, url: supabase.storage.from('platform-media').getPublicUrl(path).data.publicUrl };
}

export async function removePlatformMedia(path: string): Promise<void> {
  const { error } = await supabase.storage.from('platform-media').remove([path]);
  if (error) throw error;
}

export async function loadBusinessLicenses(): Promise<BusinessLicense[]> {
  const saved = await readPlatformSetting<BusinessLicense[]>('business_licenses');
  if (saved.found) return Array.isArray(saved.value) ? saved.value : [];

  const { data, error } = await supabase.storage.from('certificates').list('licenses', {
    sortBy: { column: 'created_at', order: 'desc' },
  });
  if (error) throw error;
  return (data || []).filter(file => !file.name.startsWith('.')).map(file => ({
    name: file.name,
    url: supabase.storage.from('certificates').getPublicUrl(`licenses/${file.name}`).data.publicUrl,
    storagePath: `licenses/${file.name}`,
    bucket: 'certificates',
  }));
}

export async function saveBusinessLicenses(licenses: BusinessLicense[]): Promise<void> {
  await savePlatformSetting('business_licenses', licenses);
}

export function subscribeBusinessLicenses(onChange: (licenses: BusinessLicense[]) => void): () => void {
  return subscribePlatformSetting<BusinessLicense[]>('business_licenses', (value) => {
    if (Array.isArray(value)) onChange(value);
  });
}

function getCarouselKey(level: MembershipLevel): string {
  return `dm_carousel_products_${level}`;
}

function sanitizeCarouselProducts(value: unknown): CarouselProduct[] | null {
  if (!Array.isArray(value)) return null;
  return value.map((product) => {
    if (typeof product !== 'object' || product === null) return null;
    const item = product as CarouselProduct;
    return {
      ...item,
      image: typeof item.image === 'string' && !/^(blob:|data:image\/)/i.test(item.image.trim())
        ? item.image
        : '',
    };
  }).filter((product): product is CarouselProduct => product !== null);
}

export function getCarouselProducts(level?: MembershipLevel): CarouselProduct[] {
  if (level && carouselProductsCache.has(level)) return carouselProductsCache.get(level)!;
  if (!level) {
    try {
      const data = localStorage.getItem('dm_carousel_products');
      return data ? sanitizeCarouselProducts(JSON.parse(data)) ?? defaultCarouselProducts : defaultCarouselProducts;
    } catch { return defaultCarouselProducts; }
  }
  try {
    const data = localStorage.getItem(getCarouselKey(level));
    if (data) return sanitizeCarouselProducts(JSON.parse(data)) ?? defaultCarouselProducts;
    const legacy = localStorage.getItem('dm_carousel_products');
    return legacy ? sanitizeCarouselProducts(JSON.parse(legacy)) ?? defaultCarouselProducts : defaultCarouselProducts;
  } catch { return defaultCarouselProducts; }
}

export async function loadCarouselProducts(level: MembershipLevel): Promise<CarouselProduct[]> {
  const saved = await loadPlatformSetting<unknown>(CAROUSEL_PRODUCTS_KEY(level), null);
  const products = sanitizeCarouselProducts(saved) ?? getCarouselProducts(level);
  carouselProductsCache.set(level, products);
  return products;
}

export function subscribeCarouselProducts(
  level: MembershipLevel,
  onChange: (products: CarouselProduct[]) => void,
): () => void {
  return subscribePlatformSetting<unknown>(CAROUSEL_PRODUCTS_KEY(level), (value) => {
    if (value === undefined) return;
    const products = sanitizeCarouselProducts(value);
    if (!products) return;
    carouselProductsCache.set(level, products);
    onChange(products);
  });
}

export async function loadAllLevelCarouselProducts(): Promise<Record<MembershipLevel, CarouselProduct[]>> {
  const entries = await Promise.all(MEMBERSHIP_LEVELS.map(async level => [level, await loadCarouselProducts(level)] as const));
  const result = Object.fromEntries(entries) as Record<MembershipLevel, CarouselProduct[]>;
  return result;
}

export async function saveCarouselProducts(products: CarouselProduct[], level: MembershipLevel): Promise<void> {
  await savePlatformSetting(CAROUSEL_PRODUCTS_KEY(level), products);
  carouselProductsCache.set(level, products);
}

export { MEMBERSHIP_LEVELS, type MembershipLevel as ContentMembershipLevel };
