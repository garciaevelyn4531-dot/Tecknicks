import { supabase } from '@/integrations/supabase/client';
import type { Transaction } from '@/lib/transactionStore';

interface AdminTransactionsResponse {
  success?: boolean;
  error?: string;
  record?: Transaction | null;
  records?: Transaction[];
}

async function invokeAdminTransactionsRequest(
  action: 'list' | 'update' | 'delete',
  payload: Record<string, unknown> = {},
): Promise<AdminTransactionsResponse | undefined> {
  const { data, error } = await supabase.functions.invoke('admin-transactions', {
    body: {
      action,
      ...payload,
    },
  });

  if (error) {
    console.error('Admin transactions request failed:', error);
    return undefined;
  }

  const response = (data ?? undefined) as AdminTransactionsResponse | undefined;
  if (response?.success === false) {
    console.error('Admin transactions request failed:', response.error || 'Unknown error');
    return undefined;
  }

  return response;
}

const STORAGE_KEY = 'dm_admin_payments';

function readLocalTransactions(): Transaction[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Transaction[]) : [];
  } catch {
    return [];
  }
}

function writeLocalTransactions(transactions: Transaction[]) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions)); } catch {}
}

export async function adminLoadTransactions(): Promise<Transaction[] | undefined> {
  const response = await invokeAdminTransactionsRequest('list');
  if (response) return response.records ?? [];
  return readLocalTransactions();
}

export async function adminUpdateTransaction(id: string, updates: Partial<Transaction>): Promise<boolean> {
  const response = await invokeAdminTransactionsRequest('update', { transactionId: id, updates });
  if (response) return true;

  const transactions = readLocalTransactions();
  const index = transactions.findIndex((transaction) => transaction.id === id);
  if (index === -1) return false;
  transactions[index] = { ...transactions[index], ...updates };
  writeLocalTransactions(transactions);
  return true;
}

export async function adminDeleteTransaction(id: string): Promise<boolean> {
  const response = await invokeAdminTransactionsRequest('delete', { transactionId: id });
  if (response) return true;

  const transactions = readLocalTransactions();
  const next = transactions.filter((transaction) => transaction.id !== id);
  if (next.length === transactions.length) return false;
  writeLocalTransactions(next);
  return true;
}
