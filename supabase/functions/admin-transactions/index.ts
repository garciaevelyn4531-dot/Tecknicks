import { createClient } from 'npm:@supabase/supabase-js@2';
import { getAdminRequestUserId } from '../_shared/adminAuth.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

const TRANSACTION_PAGE_SIZE = 1000;
type TodayEarningsResult =
  | { ok: true; total: number }
  | { ok: false; error: { message: string } };
type FundsAdjustmentOutcome =
  | {
    result: {
      balance: number;
      onHoldBalance: number;
      todayEarnings: number;
      negativeCleared: boolean;
    };
  }
  | { error: string; status: number };
const FUNDS_ADJUSTMENT_MODE: Record<string, string> = {
  add_funds: 'add',
  add: 'add',
  deduct_funds: 'deduct',
  deduct: 'deduct',
  return_balance: 'clear_onhold',
  clear_onhold: 'clear_onhold',
  add_today: 'add_today',
  deduct_today: 'deduct_today',
  add_on_hold: 'add_onhold',
  add_onhold: 'add_onhold',
  deduct_on_hold: 'deduct_onhold',
  deduct_onhold: 'deduct_onhold',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

const normalizeTransaction = (row: any) => ({
  id: row.id,
  userId: row.user_id,
  userName: row.user_name,
  type: row.type,
  crypto: row.crypto,
  amount: Number(row.amount ?? 0),
  status: row.status,
  tracking: row.tracking ?? '',
  date: row.date ?? '',
  txHash: row.tx_hash ?? '',
  proofImage: row.proof_image || undefined,
  walletAddress: row.wallet_address || undefined,
  upgradeTo: row.upgrade_to || undefined,
});

const toDbUpdates = (updates: any) => {
  const dbUpdates: Record<string, unknown> = {};

  if (updates.status !== undefined) dbUpdates.status = updates.status;
  if (updates.tracking !== undefined) dbUpdates.tracking = updates.tracking;
  if (updates.amount !== undefined) dbUpdates.amount = updates.amount;
  if (updates.txHash !== undefined) dbUpdates.tx_hash = updates.txHash;
  if (updates.proofImage !== undefined) dbUpdates.proof_image = updates.proofImage || '';
  if (updates.walletAddress !== undefined) dbUpdates.wallet_address = updates.walletAddress || '';
  if (updates.upgradeTo !== undefined) dbUpdates.upgrade_to = updates.upgradeTo || '';

  return dbUpdates;
};

async function fetchAllTransactions(adminClient: any) {
  const rows: any[] = [];
  let offset = 0;

  while (true) {
    const { data, error } = await adminClient
      .from('transactions')
      .select('*')
      .order('created_at', { ascending: false })
      .range(offset, offset + TRANSACTION_PAGE_SIZE - 1);

    if (error) {
      return { error };
    }

    const batch = data ?? [];
    rows.push(...batch);

    if (batch.length < TRANSACTION_PAGE_SIZE) {
      break;
    }

    offset += TRANSACTION_PAGE_SIZE;
  }

  return { data: rows };
}

async function getTodayEarnings(adminClient: any, userId: string): Promise<TodayEarningsResult> {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  let total = 0;

  for (let offset = 0; ; offset += TRANSACTION_PAGE_SIZE) {
    const { data, error } = await adminClient
      .from('submissions')
      .select('profit')
      .eq('user_id', userId)
      .gte('submitted_at', start.toISOString())
      .range(offset, offset + TRANSACTION_PAGE_SIZE - 1);

    if (error) return { ok: false, error };
    const batch = data ?? [];
    total += batch.reduce((sum: number, row: any) => sum + Number(row.profit ?? 0), 0);
    if (batch.length < TRANSACTION_PAGE_SIZE) break;
  }

  return { ok: true, total };
}

async function adjustFundsDirectly(
  adminClient: any,
  userId: string,
  amount: number,
  mode: string,
): Promise<FundsAdjustmentOutcome> {
  if (mode === 'add_today' || mode === 'deduct_today') {
    const { data: profile, error: profileError } = await adminClient
      .from('profiles')
      .select('balance,on_hold_balance,negative_cleared')
      .eq('user_id', userId)
      .maybeSingle();
    if (profileError) return { error: profileError.message, status: 500 };
    if (!profile) return { error: 'Profile not found', status: 404 };

    const today = await getTodayEarnings(adminClient, userId);
    if (!today.ok) return { error: today.error.message, status: 500 };
    if (mode === 'deduct_today' && amount > today.total) {
      return { error: 'Insufficient today earnings', status: 400 };
    }

    const signedAmount = mode === 'add_today' ? amount : -amount;
    const { error } = await adminClient.from('submissions').insert({
      user_id: userId,
      product_name: signedAmount > 0 ? 'Admin Earnings Adjustment' : 'Admin Earnings Deduction',
      product_image: '',
      cost: 0,
      commission: 0,
      profit: signedAmount,
      group: 'admin_adjustment',
      is_premium: false,
    });
    if (error) return { error: error.message, status: 500 };

    const updatedToday = await getTodayEarnings(adminClient, userId);
    if (!updatedToday.ok) return { error: updatedToday.error.message, status: 500 };
    return {
      result: {
        balance: Number(profile.balance ?? 0),
        onHoldBalance: Number(profile.on_hold_balance ?? 0),
        todayEarnings: updatedToday.total,
        negativeCleared: Boolean(profile.negative_cleared),
      },
    };
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { data: profile, error: profileError } = await adminClient
      .from('profiles')
      .select('balance,on_hold_balance,negative_cleared')
      .eq('user_id', userId)
      .maybeSingle();
    if (profileError) return { error: profileError.message, status: 500 };
    if (!profile) return { error: 'Profile not found', status: 404 };

    const balance = Number(profile.balance ?? 0);
    const onHoldBalance = Number(profile.on_hold_balance ?? 0);
    const updates: Record<string, number | boolean> = {};

    if (mode === 'add') {
      updates.balance = balance + amount;
    } else if (mode === 'deduct') {
      const nextBalance = balance - amount;
      updates.balance = nextBalance;
      if (nextBalance < 0) updates.negative_cleared = false;
    } else if (mode === 'add_onhold') {
      updates.on_hold_balance = onHoldBalance + amount;
    } else if (mode === 'deduct_onhold') {
      if (amount > onHoldBalance) return { error: 'Insufficient on-hold balance', status: 400 };
      updates.on_hold_balance = onHoldBalance - amount;
    } else if (mode === 'clear_onhold') {
      updates.balance = balance + onHoldBalance;
      updates.on_hold_balance = 0;
    } else {
      return { error: 'Invalid funds adjustment', status: 400 };
    }

    const { data, error } = await adminClient
      .from('profiles')
      .update(updates)
      .eq('user_id', userId)
      .eq('balance', profile.balance)
      .eq('on_hold_balance', profile.on_hold_balance)
      .select('balance,on_hold_balance,negative_cleared')
      .maybeSingle();
    if (error) return { error: error.message, status: 500 };
    if (!data) continue;

    const today = await getTodayEarnings(adminClient, userId);
    if (!today.ok) return { error: today.error.message, status: 500 };
    return {
      result: {
        balance: Number(data.balance ?? 0),
        onHoldBalance: Number(data.on_hold_balance ?? 0),
        todayEarnings: today.total,
        negativeCleared: Boolean(data.negative_cleared),
      },
    };
  }

  return { error: 'Profile changed during adjustment; please retry', status: 409 };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const { action, transactionId, updates, userId, amount, mode } = body;

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !serviceRoleKey) {
      return json({ success: false, error: 'Missing server configuration' }, 500);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const adminUserId = await getAdminRequestUserId(req, adminClient);
    if (!adminUserId) {
      return json({ success: false, error: 'Unauthorized' }, 403);
    }

    const isFundsAdjustment = action === 'adjust_funds'
      || (typeof action === 'string' && Object.prototype.hasOwnProperty.call(FUNDS_ADJUSTMENT_MODE, action));
    if (isFundsAdjustment) {
      if (typeof userId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) {
        return json({ success: false, error: 'Invalid userId' }, 400);
      }

      const requestedMode = action === 'adjust_funds' ? mode : action;
      const adjustmentMode = typeof requestedMode === 'string' ? FUNDS_ADJUSTMENT_MODE[requestedMode] : undefined;
      const adjustmentAmount = Number(amount);
      if (!Number.isFinite(adjustmentAmount) || adjustmentAmount <= 0 || !adjustmentMode) {
        return json({ success: false, error: 'Invalid funds adjustment' }, 400);
      }

      const adjustment = await adjustFundsDirectly(adminClient, userId, adjustmentAmount, adjustmentMode);
      if ('error' in adjustment) {
        return json({ success: false, error: adjustment.error }, adjustment.status);
      }
      return json({ success: true, result: adjustment.result });
    }

    if (action === 'list') {
      const result = await fetchAllTransactions(adminClient);
      if (result.error) return json({ success: false, error: result.error.message }, 400);
      return json({ success: true, records: (result.data ?? []).map(normalizeTransaction) });
    }

    if (action === 'update') {
      if (!transactionId) return json({ success: false, error: 'Missing transactionId' }, 400);

      // Fetch current transaction to check previous status
      const { data: currentTx, error: fetchErr } = await adminClient
        .from('transactions')
        .select('*')
        .eq('id', transactionId)
        .maybeSingle();

      if (fetchErr || !currentTx) {
        return json({ success: false, error: fetchErr?.message || 'Transaction not found' }, 400);
      }

      const dbUpdates = toDbUpdates(updates ?? {});
      if (Object.keys(dbUpdates).length === 0) {
        return json({ success: false, error: 'No valid updates' }, 400);
      }

      const { data, error } = await adminClient
        .from('transactions')
        .update(dbUpdates)
        .eq('id', transactionId)
        .select('*')
        .maybeSingle();

      if (error) return json({ success: false, error: error.message }, 400);

      // If status is changing TO approved (and wasn't already approved), adjust balance
      const newStatus = updates?.status;
      const wasApproved = currentTx.status === 'approved';

      if (newStatus === 'approved' && !wasApproved && data) {
        const userId = data.user_id;
        const amount = Number(data.amount ?? 0);
        const txType = data.type;

        // Fetch current profile balance
        const { data: profile, error: profileErr } = await adminClient
          .from('profiles')
          .select('balance')
          .eq('user_id', userId)
          .maybeSingle();

        if (!profileErr && profile) {
          let newBalance = Number(profile.balance ?? 0);

          if (txType === 'deposit' || txType === 'upgrade') {
            newBalance += amount;
          } else if (txType === 'withdraw') {
            newBalance -= amount;
          }

          await adminClient
            .from('profiles')
            .update({ balance: newBalance })
            .eq('user_id', userId);

          console.log(`Balance updated for user ${userId}: ${txType} ${amount}, new balance: ${newBalance}`);
        }
      }

      return json({ success: true, record: data ? normalizeTransaction(data) : null });
    }

    if (action === 'delete') {
      if (!transactionId) return json({ success: false, error: 'Missing transactionId' }, 400);

      const { error } = await adminClient
        .from('transactions')
        .delete()
        .eq('id', transactionId);

      if (error) return json({ success: false, error: error.message }, 400);
      return json({ success: true });
    }

    return json({ success: false, error: 'Unsupported action' }, 400);
  } catch (error) {
    return json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      500,
    );
  }
});
