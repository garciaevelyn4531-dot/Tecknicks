import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

const PROFILE_SELECT = 'user_id, name, username, email, role, membership, joined_at, avatar_url, status';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

function cleanText(value: unknown, maxLength = 255) {
  return String(value ?? '').trim().slice(0, maxLength);
}

function cleanAmount(value: unknown) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
}

function generateInvitationCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let index = 0; index < 8; index += 1) {
    suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `SH${suffix}`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return json({ success: false, error: 'Method not allowed' }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !serviceRoleKey) {
      return json({ success: false, error: 'Missing server configuration' }, 500);
    }

    const authHeader = req.headers.get('Authorization') ?? '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return json({ success: false, error: 'Authentication required' }, 401);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: authUserData, error: authError } = await adminClient.auth.getUser(token);
    const authUser = authUserData?.user;
    if (authError || !authUser) {
      return json({ success: false, error: 'Invalid session' }, 401);
    }

    const body = await req.json().catch(() => ({}));
    const name = cleanText(body.name, 120);
    const username = cleanText(body.username, 60);
    const phone = cleanText(body.phone, 40);
    const transactionPassword = cleanText(body.transactionPassword, 80);
    const referredBy = cleanText(body.referralCode, 80);
    const initialBalance = cleanAmount(body.initialBalance);
    const email = cleanText(authUser.email, 255).toLowerCase();

    if (!name || !username || !email) {
      return json({ success: false, error: 'Missing required profile fields' }, 400);
    }

    const { data: duplicateUsername, error: duplicateError } = await adminClient
      .from('profiles')
      .select('user_id')
      .eq('username', username)
      .neq('user_id', authUser.id)
      .maybeSingle();

    if (duplicateError) {
      return json({ success: false, error: 'Unable to validate username' }, 500);
    }

    if (duplicateUsername) {
      return json({ success: false, error: 'Username is already taken' }, 409);
    }

    let lastError: unknown = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const invitationCode = generateInvitationCode();
      const { data: profile, error: upsertError } = await adminClient
        .from('profiles')
        .upsert({
          user_id: authUser.id,
          name,
          username,
          email,
          phone,
          transaction_password: transactionPassword,
          referred_by: referredBy,
          balance: initialBalance,
          credit_score: 100,
          invitation_code: invitationCode,
          role: 'user',
          membership: 'normal',
          status: 'active',
        }, { onConflict: 'user_id' })
        .select(PROFILE_SELECT)
        .maybeSingle();

      if (!upsertError && profile) {
        return json({ success: true, profile });
      }

      lastError = upsertError;
      const message = String(upsertError?.message ?? '').toLowerCase();
      if (!message.includes('invitation_code')) break;
    }

    return json({
      success: false,
      error: lastError instanceof Error ? lastError.message : 'Unable to create profile',
    }, 500);
  } catch (error) {
    return json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      500,
    );
  }
});