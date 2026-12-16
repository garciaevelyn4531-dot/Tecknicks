import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { isAdminRequest } from "../_shared/adminAuth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const respond = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  try {
    const body = await req.json();
    const { action, userId: updateUserId, name, username, email, password, transactionPassword, membership, balance, referredBy, referralCommissionEnabled } = body;

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      (Deno.env.get("SERVICE_ROLE_KEY") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"))!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    if (!(await isAdminRequest(req, supabase))) {
      return respond({ error: "Unauthorized" }, 403);
    }

    // Handle delete-all-training action
    if (action === 'delete-all-training') {
      // Get all training/virtual profiles
      const { data: trainingProfiles, error: fetchErr } = await supabase
        .from("profiles")
        .select("user_id")
        .or("is_training.eq.true,status.eq.virtual");

      if (fetchErr) return respond({ error: fetchErr.message }, 400);

      const userIds = (trainingProfiles || []).map(p => p.user_id);
      let deleted = 0;

      for (const uid of userIds) {
        // Delete profile first
        await supabase.from("profiles").delete().eq("user_id", uid);
        // Delete related data
        await supabase.from("task_assignments").delete().eq("user_id", uid);
        await supabase.from("transactions").delete().eq("user_id", uid);
        await supabase.from("submissions").delete().eq("user_id", uid);
        await supabase.from("chat_messages").delete().eq("user_id", uid);
        // Delete auth user
        await supabase.auth.admin.deleteUser(uid);
        deleted++;
      }

      return respond({ success: true, deleted });
    }

    // Handle password update action
    if (action === 'update-password' && updateUserId && password) {
      const { error } = await supabase.auth.admin.updateUserById(updateUserId, { password });
      return error ? respond({ error: error.message }, 400) : respond({ success: true });
    }

    // Handle create training account
    if (!name || !username || !password) {
      return respond({ error: "Name, username and password are required" }, 400);
    }

    const finalEmail = email || `${username.toLowerCase().replace(/\s+/g, '')}@training.local`;

    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email: finalEmail,
      password,
      email_confirm: true,
      user_metadata: { name, username, transaction_password: transactionPassword || "000000", initial_balance: balance || 0 },
    });

    if (authError) {
      return respond({ error: authError.message }, 400);
    }

    const userId = authData.user.id;

    // Wait for profile trigger
    let retries = 0;
    let profileExists = false;
    while (retries < 8 && !profileExists) {
      await new Promise(r => setTimeout(r, 250));
      const { data: check } = await supabase.from("profiles").select("id").eq("user_id", userId).maybeSingle();
      if (check) profileExists = true;
      retries++;
    }

    if (profileExists) {
      await supabase
        .from("profiles")
        .update({
          membership: membership || "normal",
          balance: balance || 0,
          is_training: true,
          transaction_password: transactionPassword || "000000",
          referred_by: referredBy || "",
          referral_commission_enabled: !!referralCommissionEnabled,
        })
        .eq("user_id", userId);
    }

    const { data: profile } = await supabase.from("profiles").select("*").eq("user_id", userId).maybeSingle();

    return respond({ success: true, userId, profile });
  } catch (err: any) {
    console.error("Error:", err);
    return respond({ error: err.message || "Internal server error" }, 500);
  }
});
