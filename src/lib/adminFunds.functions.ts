import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

const fundsInput = z.object({
  userId: z.string().uuid(),
  amount: z.number().positive(),
  mode: z.enum(['add', 'deduct', 'add_onhold', 'deduct_onhold', 'add_today', 'deduct_today', 'clear_onhold']),
});

export const adjustAdminFunds = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => fundsInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: role, error: roleError } = await context.supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', context.userId)
      .eq('role', 'admin')
      .maybeSingle();

    if (roleError || role?.role !== 'admin') throw new Error('Forbidden');

    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: result, error } = await supabaseAdmin.rpc('admin_adjust_funds_as', {
      _caller_user_id: context.userId,
      _target_user_id: data.userId,
      _amount: data.amount,
      _mode: data.mode,
    });

    const row = result?.[0];
    if (error || !row) throw new Error(error?.message ?? 'Funds adjustment failed');

    return {
      balance: Number(row.balance),
      onHoldBalance: Number(row.on_hold_balance),
      todayEarnings: Number(row.today_earnings),
      negativeCleared: Boolean(row.negative_cleared),
    };
  });