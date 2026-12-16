import { supabase } from '@/integrations/supabase/client';

export interface Transaction {
  id: string;
  userId: string;
  userName: string;
  type: 'deposit' | 'withdraw' | 'upgrade';
  crypto: string;
  amount: number;
  status: 'pending' | 'under_review' | 'approved' | 'rejected';
  tracking: string;
  date: string;
  txHash: string;
  proofImage?: string;
  walletAddress?: string;
  upgradeTo?: string;
}

function mapRow(row: any): Transaction {
  return {
    id: row.id,
    userId: row.user_id,
    userName: row.user_name,
    type: row.type,
    crypto: row.crypto,
    amount: Number(row.amount),
    status: row.status,
    tracking: row.tracking,
    date: row.date,
    txHash: row.tx_hash,
    proofImage: row.proof_image || undefined,
    walletAddress: row.wallet_address || undefined,
    upgradeTo: row.upgrade_to || undefined,
  };
}

// In-memory cache
let _cache: Transaction[] = [];
let _loaded = false;

export async function loadTransactions(): Promise<Transaction[]> {
  const { data, error } = await supabase
    .from('transactions')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) { console.error('Error fetching transactions:', error); return _cache; }
  _cache = (data || []).map(mapRow);
  _loaded = true;
  return _cache;
}

// Sync getter - returns cached data
export function getTransactions(): Transaction[] {
  if (!_loaded) {
    loadTransactions(); // fire and forget
  }
  return _cache;
}

export function saveTransactions(_txs: Transaction[]) {
  // No-op for backward compat
}

export async function addTransaction(tx: Omit<Transaction, 'id'> & { id?: string }): Promise<Transaction | null> {
  const { data, error } = await supabase
    .from('transactions')
    .insert({
      user_id: tx.userId,
      user_name: tx.userName,
      type: tx.type,
      crypto: tx.crypto,
      amount: tx.amount,
      status: tx.status,
      tracking: tx.tracking,
      date: tx.date,
      tx_hash: tx.txHash,
      proof_image: tx.proofImage || '',
      wallet_address: tx.walletAddress || '',
      upgrade_to: tx.upgradeTo || '',
    })
    .select()
    .single();
  if (error) { console.error('Error adding transaction:', error); return null; }
  const mapped = mapRow(data);
  _cache.unshift(mapped);
  return mapped;
}

export async function updateTransaction(id: string, updates: Partial<Transaction>): Promise<boolean> {
  const dbUpdates: { status?: string; tracking?: string; amount?: number; tx_hash?: string } = {};
  if (updates.status !== undefined) dbUpdates.status = updates.status;
  if (updates.tracking !== undefined) dbUpdates.tracking = updates.tracking;
  if (updates.amount !== undefined) dbUpdates.amount = updates.amount;
  if (updates.txHash !== undefined) dbUpdates.tx_hash = updates.txHash;

  const { error } = await supabase.from('transactions').update(dbUpdates).eq('id', id);
  if (error) { console.error('Error updating transaction:', error); return false; }
  // Update cache
  const idx = _cache.findIndex(t => t.id === id);
  if (idx !== -1) _cache[idx] = { ..._cache[idx], ...updates };
  return true;
}

export async function deleteTransaction(id: string): Promise<boolean> {
  const { error } = await supabase.from('transactions').delete().eq('id', id);
  if (error) { console.error('Error deleting transaction:', error); return false; }
  _cache = _cache.filter(t => t.id !== id);
  return true;
}

export { loadTransactions as refreshTransactions };
