import { supabase } from '@/integrations/supabase/client';

type FundsAdjustmentMode =
  | 'add'
  | 'deduct'
  | 'add_onhold'
  | 'deduct_onhold'
  | 'add_today'
  | 'deduct_today'
  | 'clear_onhold';

const EDGE_FUNDS_ADJUSTMENT_MODES: Record<FundsAdjustmentMode, string> = {
  add: 'add_funds',
  deduct: 'deduct_funds',
  add_onhold: 'add_on_hold',
  deduct_onhold: 'deduct_on_hold',
  add_today: 'add_today',
  deduct_today: 'deduct_today',
  clear_onhold: 'return_balance',
};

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

async function getFunctionErrorMessage(error: unknown): Promise<string> {
  const fallback = error instanceof Error ? error.message : 'Funds adjustment failed';
  if (!error || typeof error !== 'object' || !('context' in error)) return fallback;

  const context = error.context;
  if (!(context instanceof Response)) return fallback;

  try {
    const body = await context.clone().text();
    if (!body) return fallback;

    try {
      const payload: unknown = JSON.parse(body);
      if (
        typeof payload === 'object'
        && payload !== null
        && 'error' in payload
        && typeof payload.error === 'string'
      ) {
        return payload.error;
      }
    } catch {
      return body;
    }

    return body;
  } catch (bodyError) {
    console.error('Could not read funds adjustment error response:', bodyError);
    return fallback;
  }
}

export async function adjustAdminFunds(input: FundsAdjustmentInput): Promise<FundsAdjustmentResult> {
  const { data, error } = await supabase.functions.invoke('admin-transactions', {
    body: {
      action: 'adjust_funds',
      ...input,
      mode: EDGE_FUNDS_ADJUSTMENT_MODES[input.mode],
    },
  });

  if (error) {
    console.error('Funds adjustment failed:', error);
    throw new Error(await getFunctionErrorMessage(error));
  }

  const response = data as FundsAdjustmentResponse | null;
  if (!response?.success || !response.result) {
    throw new Error(response?.error ?? 'Funds adjustment failed');
  }

  return response.result;
}