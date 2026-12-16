import { supabase } from '@/integrations/supabase/client';

type FundsAdjustmentMode =
  | 'add'
  | 'deduct'
  | 'add_onhold'
  | 'deduct_onhold'
  | 'add_today'
  | 'deduct_today'
  | 'clear_onhold';

interface FundsAdjustmentInput {
  userId: string;
  amount: number;
  mode: FundsAdjustmentMode;
}

interface FundsAdjustmentResult {
  balance: number;
  onHoldBalance: number;
  todayEarnings: number;
  negativeCleared: boolean;
}

interface FundsAdjustmentResponse {
  success?: boolean;
  error?: string;
  result?: FundsAdjustmentResult;
}

export async function adjustAdminFunds(input: FundsAdjustmentInput): Promise<FundsAdjustmentResult> {
  const { data, error } = await supabase.functions.invoke('admin-transactions', {
    body: {
      action: 'adjust_funds',
      ...input,
    },
  });

  if (error) {
    console.error('Funds adjustment failed:', error);
    throw new Error(error.message || 'Funds adjustment failed');
  }

  const response = data as FundsAdjustmentResponse | null;
  if (!response?.success || !response.result) {
    throw new Error(response?.error ?? 'Funds adjustment failed');
  }

  return response.result;
}