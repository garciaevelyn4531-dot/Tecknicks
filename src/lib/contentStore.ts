import { supabase } from '@/integrations/supabase/client';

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

// Keep using localStorage for carousel products for now (they contain no sensitive data and work well sync)
function getCarouselKey(level: MembershipLevel): string {
  return `dm_carousel_products_${level}`;
}

export function getCarouselProducts(level?: MembershipLevel): CarouselProduct[] {
  if (!level) {
    try {
      const data = localStorage.getItem('dm_carousel_products');
      return data ? JSON.parse(data) : defaultCarouselProducts;
    } catch { return defaultCarouselProducts; }
  }
  try {
    const data = localStorage.getItem(getCarouselKey(level));
    if (data) return JSON.parse(data);
    const legacy = localStorage.getItem('dm_carousel_products');
    return legacy ? JSON.parse(legacy) : defaultCarouselProducts;
  } catch { return defaultCarouselProducts; }
}

export function saveCarouselProducts(products: CarouselProduct[], level?: MembershipLevel) {
  if (level) {
    localStorage.setItem(getCarouselKey(level), JSON.stringify(products));
  } else {
    localStorage.setItem('dm_carousel_products', JSON.stringify(products));
  }
}

export function getAllLevelCarouselProducts(): Record<MembershipLevel, CarouselProduct[]> {
  const result = {} as Record<MembershipLevel, CarouselProduct[]>;
  for (const level of MEMBERSHIP_LEVELS) {
    result[level] = getCarouselProducts(level);
  }
  return result;
}

export { MEMBERSHIP_LEVELS, type MembershipLevel as ContentMembershipLevel };
