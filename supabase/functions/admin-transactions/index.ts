import { createClient } from 'npm:@supabase/supabase-js@2';
import { getAdminRequestUserId } from '../_shared/adminAuth.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

const TRANSACTION_PAGE_SIZE = 1000;
const FUNDS_ADJUSTMENT_MODES = [
  'add',
  'deduct',
  'add_onhold',
  'deduct_onhold',
  'add_today',
  'deduct_today',
  'clear_onhold',
];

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

    if (action === 'adjust_funds') {
      if (typeof userId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) {
        return json({ success: false, error: 'Invalid userId' }, 400);
      }

      const adjustmentAmount = Number(amount);
      if (!Number.isFinite(adjustmentAmount) || adjustmentAmount <= 0 || !FUNDS_ADJUSTMENT_MODES.includes(mode)) {
        return json({ success: false, error: 'Invalid funds adjustment' }, 400);
      }

      const { data, error } = await adminClient.rpc('admin_adjust_funds_as', {
        _caller_user_id: adminUserId,
        _target_user_id: userId,
        _amount: adjustmentAmount,
        _mode: mode,
      });

      if (error) return json({ success: false, error: error.message }, 400);
      const row = data?.[0];
      if (!row) return json({ success: false, error: 'Funds adjustment failed' }, 400);

      return json({
        success: true,
        result: {
          balance: Number(row.balance),
          onHoldBalance: Number(row.on_hold_balance),
          todayEarnings: Number(row.today_earnings),
          negativeCleared: Boolean(row.negative_cleared),
        },
      });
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
