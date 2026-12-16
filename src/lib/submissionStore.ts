import { supabase } from '@/integrations/supabase/client';
import { notifyPendingProductUpdated, notifySubmissionsUpdated } from '@/lib/submissionEvents';

export interface ProductSubmissionRecord {
  id: string;
  userId: string;
  productName: string;
  productImage: string;
  cost: number;
  commission: number;
  profit: number;
  rating?: number;
  review?: string;
  submittedAt: string;
  group: string;
  isPremium: boolean;
}

export interface PendingProduct {
  userId: string;
  productName: string;
  productImage: string;
  cost: number;
  commission: number;
  profit: number;
  group: string;
  isPremium: boolean;
  productIndex: number;
  createdAt: string;
  secondProduct?: {
    name: string;
    image: string;
    cost: number;
    profit: number;
  };
}

function mapRow(row: any): ProductSubmissionRecord {
  return {
    id: row.id,
    userId: row.user_id,
    productName: row.product_name,
    productImage: row.product_image,
    cost: Number(row.cost),
    commission: Number(row.commission),
    profit: Number(row.profit),
    rating: row.rating ?? undefined,
    review: row.review || undefined,
    submittedAt: row.submitted_at,
    group: row.group,
    isPremium: row.is_premium,
  };
}

// In-memory cache
let _cache: ProductSubmissionRecord[] = [];
let _loaded = false;

function sortSubmissions(records: ProductSubmissionRecord[]): ProductSubmissionRecord[] {
  return [...records].sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
}

function replaceUserSubmissionsInCache(userId: string, records: ProductSubmissionRecord[]) {
  _cache = sortSubmissions([
    ...records,
    ..._cache.filter(submission => submission.userId !== userId),
  ]);
  _loaded = true;
}

export async function loadSubmissions(): Promise<ProductSubmissionRecord[]> {
  const { data, error } = await supabase
    .from('submissions')
    .select('*')
    .order('submitted_at', { ascending: false });
  if (error) { console.error('Error fetching submissions:', error); return _cache; }
  _cache = sortSubmissions((data || []).map(mapRow));
  _loaded = true;
  return _cache;
}

export async function loadUserSubmissions(userId: string): Promise<ProductSubmissionRecord[]> {
  const { data, error } = await supabase
    .from('submissions')
    .select('*')
    .eq('user_id', userId)
    .order('submitted_at', { ascending: false });
  if (error) { console.error('Error fetching user submissions:', error); return _cache.filter(s => s.userId === userId); }
  const mapped = (data || []).map(mapRow);
  replaceUserSubmissionsInCache(userId, mapped);
  return mapped;
}

// Sync getter
export function getSubmissions(): ProductSubmissionRecord[] {
  if (!_loaded) loadSubmissions();
  return _cache;
}

export function saveSubmissions(_subs: ProductSubmissionRecord[]): void {
  // No-op
}

// Delete all submissions for a user from cloud
export async function deleteUserSubmissions(userId: string): Promise<boolean> {
  const { error } = await supabase
    .from('submissions')
    .delete()
    .eq('user_id', userId);
  if (error) { console.error('Error deleting submissions:', error); return false; }
  _cache = _cache.filter(s => s.userId !== userId);
  notifySubmissionsUpdated(userId);
  return true;
}

export async function addSubmission(sub: Omit<ProductSubmissionRecord, 'id'> & { id?: string }): Promise<ProductSubmissionRecord | null> {
  const { data, error } = await supabase
    .from('submissions')
    .insert({
      user_id: sub.userId,
      product_name: sub.productName,
      product_image: sub.productImage,
      cost: sub.cost,
      commission: sub.commission,
      profit: sub.profit,
      rating: sub.rating ?? null,
      review: sub.review || '',
      submitted_at: sub.submittedAt,
      group: sub.group,
      is_premium: sub.isPremium,
    })
    .select()
    .single();
  if (error) { console.error('Error adding submission:', error); return null; }
  const mapped = mapRow(data);
  _cache = sortSubmissions([mapped, ..._cache.filter(record => record.id !== mapped.id)]);
  notifySubmissionsUpdated(mapped.userId);
  return mapped;
}

export function getUserSubmissions(userId: string): ProductSubmissionRecord[] {
  return getSubmissions().filter(s => s.userId === userId);
}

export function getTodaySubmissions(userId: string): ProductSubmissionRecord[] {
  const today = new Date().toISOString().split('T')[0];
  return getSubmissions().filter(s => s.userId === userId && s.submittedAt?.startsWith(today));
}

export function getGroupSubmissions(userId: string, group: string): ProductSubmissionRecord[] {
  if (!group) return [];
  return getSubmissions().filter(s => s.userId === userId && s.group === group);
}

// Pending product helpers — DB-backed with localStorage as write-through cache
const PENDING_KEY = 'dm_pending_product';

export function getPendingProduct(userId: string): PendingProduct | null {
  try {
    const data = localStorage.getItem(PENDING_KEY);
    if (!data) return null;
    const pending: PendingProduct = JSON.parse(data);
    return pending.userId === userId ? pending : null;
  } catch { return null; }
}

export async function fetchPendingProductFromDB(userId: string): Promise<PendingProduct | null> {
  const { data, error } = await supabase
    .from('pending_products')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    // On error, don't clear local cache — keep showing what we have
    console.error('Error fetching pending product:', error);
    return getPendingProduct(userId);
  }
  if (!data) {
    // DB confirms no pending product — clear local cache
    const local = getPendingProduct(userId);
    if (local) {
      localStorage.removeItem(PENDING_KEY);
      notifyPendingProductUpdated(userId);
    }
    return null;
  }
  const pending: PendingProduct = {
    userId: data.user_id,
    productName: data.product_name,
    productImage: data.product_image,
    cost: Number(data.cost),
    commission: Number(data.commission),
    profit: Number(data.profit),
    group: data.group,
    isPremium: data.is_premium,
    productIndex: data.product_index,
    createdAt: data.created_at,
    secondProduct: data.second_product as PendingProduct['secondProduct'] ?? undefined,
  };
  // Sync to localStorage
  localStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  return pending;
}

export async function setPendingProduct(pending: PendingProduct): Promise<void> {
  localStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  notifyPendingProductUpdated(pending.userId);
  // Upsert to DB
  const { error } = await supabase.from('pending_products').upsert({
    user_id: pending.userId,
    product_name: pending.productName,
    product_image: pending.productImage,
    cost: pending.cost,
    commission: pending.commission,
    profit: pending.profit,
    group: pending.group,
    is_premium: pending.isPremium,
    product_index: pending.productIndex,
    second_product: pending.secondProduct ?? null,
  }, { onConflict: 'user_id' });
  if (error) {
    console.error('Failed to save pending product to DB:', error);
  }
}

export async function clearPendingProduct(userId: string): Promise<void> {
  const pending = getPendingProduct(userId);
  if (pending) localStorage.removeItem(PENDING_KEY);
  notifyPendingProductUpdated(userId);
  await supabase.from('pending_products').delete().eq('user_id', userId);
}

// Hold amount helpers
const HOLD_KEY = 'dm_hold_amount';

export interface HoldData {
  userId: string;
  amount: number;
  productName: string;
  productIndex: number;
}

export function getHoldAmount(userId: string): HoldData | null {
  try {
    const data = localStorage.getItem(HOLD_KEY);
    if (!data) return null;
    const hold: HoldData = JSON.parse(data);
    return hold.userId === userId ? hold : null;
  } catch { return null; }
}

export function setHoldAmount(hold: HoldData): void {
  localStorage.setItem(HOLD_KEY, JSON.stringify(hold));
}

export function clearHoldAmount(userId: string): void {
  const hold = getHoldAmount(userId);
  if (hold) localStorage.removeItem(HOLD_KEY);
}

// Negative balance flags
const NEGATIVE_CLEARED_KEY = 'dm_negative_cleared';

export function isNegativeCleared(userId: string): boolean {
  try {
    const data = localStorage.getItem(NEGATIVE_CLEARED_KEY);
    if (!data) return false;
    const parsed = JSON.parse(data);
    return parsed.userId === userId && parsed.cleared === true;
  } catch { return false; }
}

export function setNegativeCleared(userId: string): void {
  localStorage.setItem(NEGATIVE_CLEARED_KEY, JSON.stringify({ userId, cleared: true }));
}

export function clearNegativeFlag(userId: string): void {
  try {
    const data = localStorage.getItem(NEGATIVE_CLEARED_KEY);
    if (data) {
      const parsed = JSON.parse(data);
      if (parsed.userId === userId) localStorage.removeItem(NEGATIVE_CLEARED_KEY);
    }
  } catch {}
}

export { loadSubmissions as refreshSubmissions };
