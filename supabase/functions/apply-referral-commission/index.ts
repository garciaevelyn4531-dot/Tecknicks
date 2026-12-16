import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!supabaseUrl || !serviceRoleKey) {
      return json({ success: false, error: 'Missing server configuration' }, 500);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const body = await req.json();

    const submitterUserId = typeof body?.submitterUserId === 'string' ? body.submitterUserId : '';
    const requestedReferralCode = typeof body?.referralCode === 'string' ? body.referralCode.trim() : '';
    const profitAmount = Number(body?.profitAmount ?? 0);

    if (!submitterUserId || !requestedReferralCode || !Number.isFinite(profitAmount) || profitAmount <= 0) {
      return json({ success: false, error: 'Invalid referral commission payload' }, 400);
    }

    const { data: submitterProfile, error: submitterError } = await adminClient
      .from('profiles')
      .select('referred_by, referral_commission_enabled, is_training')
      .eq('user_id', submitterUserId)
      .single();

    if (submitterError || !submitterProfile) {
      return json({ success: false, error: submitterError?.message || 'Submitter not found' }, 404);
    }

    const storedReferralCode = String(submitterProfile.referred_by || '').trim();
    if (!storedReferralCode || storedReferralCode !== requestedReferralCode) {
      return json({ success: true, skipped: true, reason: 'Referral code mismatch' });
    }

    if (submitterProfile.is_training && !submitterProfile.referral_commission_enabled) {
      return json({ success: true, skipped: true, reason: 'Training referral commission disabled' });
    }

    const { data: referrerProfile, error: referrerError } = await adminClient
      .from('profiles')
      .select('user_id, balance')
      .eq('invitation_code', storedReferralCode)
      .maybeSingle();

    if (referrerError) {
      return json({ success: false, error: referrerError.message }, 500);
    }

    if (!referrerProfile) {
      return json({ success: true, skipped: true, reason: 'Referrer not found' });
    }

    const commissionAmount = Number((profitAmount * 0.2).toFixed(2));
    const nextBalance = Number(referrerProfile.balance ?? 0) + commissionAmount;

    const { error: updateError } = await adminClient
      .from('profiles')
      .update({ balance: nextBalance })
      .eq('user_id', referrerProfile.user_id);

    if (updateError) {
      return json({ success: false, error: updateError.message }, 500);
    }

    return json({
      success: true,
      referrerUserId: referrerProfile.user_id,
      commissionAmount,
      balance: nextBalance,
    });
  } catch (error) {
    return json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      500,
    );
  }
});