// Supabase Edge Function: admin-create-agent
// Admin creates an agent login (email + password), optionally RESTRICTED
// to a hand-picked list of property ids.
//
// Deploy: Dashboard → Edge Functions → New function → name EXACTLY
// "admin-create-agent" → paste this file → Deploy.
// Settings: "Verify JWT with legacy secret" OFF (we verify the admin here).
// No extra secrets needed (uses the project's built-in service role env).

import { createClient } from "npm:@supabase/supabase-js@2";

// New Supabase API keys are auto-injected as JSON dictionaries; legacy names are fallbacks.
const pickKey = (dictVar: string, ...fallbacks: string[]) => {
  try {
    const o = JSON.parse(Deno.env.get(dictVar) ?? "{}");
    const v = o.default ?? Object.values(o)[0];
    if (v) return v as string;
  } catch { /* ignore */ }
  for (const f of fallbacks) { const v = Deno.env.get(f); if (v) return v; }
  return "";
};
const SECRET_KEY = () => pickKey("SUPABASE_SECRET_KEYS", "SB_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY");
const PUBLIC_KEY = () => pickKey("SUPABASE_PUBLISHABLE_KEYS", "SB_PUBLISHABLE_KEY", "SUPABASE_ANON_KEY");


const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const service = SECRET_KEY();
    const anon = PUBLIC_KEY();

    // 1) caller must be a signed-in admin
    const auth = req.headers.get("Authorization") || "";
    const caller = createClient(url, anon, { global: { headers: { Authorization: auth } } });
    const { data: me } = await caller.auth.getUser();
    if (!me?.user) throw new Error("Not signed in.");
    const admin = createClient(url, service);
    const { data: prof } = await admin
      .from("profiles").select("role").eq("id", me.user.id).maybeSingle();
    if (prof?.role !== "admin") throw new Error("Admins only.");

    // 2) payload
    const body = await req.json();
    const { email, password, name, restricted = false, propertyIds = [], kind = "agent", vendorPrefix = "" } = body;

    // ---- Change password of an existing agent / vendor login ----
    if (body.action === "set_password") {
      if (String(password || "").length < 6) throw new Error("Password must be at least 6 characters.");
      // find the login: by user id, else by the agent row, else by email
      let userId = String(body.userId || "");
      if (!userId && body.agentId) {
        const { data: ag } = await admin.from("agents").select("user_id").eq("id", body.agentId).maybeSingle();
        userId = ag?.user_id || "";
      }
      if (!userId && body.email) {
        const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
        userId = list?.users?.find((u) => (u.email || "").toLowerCase() === String(body.email).toLowerCase())?.id || "";
      }
      // No login yet ("Agent Profile Only") → create it now with this email + password
      if (!userId && body.email) {
        const { data: nu, error: nErr } = await admin.auth.admin.createUser({
          email: String(body.email).trim().toLowerCase(), password, email_confirm: true,
          user_metadata: { role: "agent", name: body.name || "" },
        });
        if (nErr) throw nErr;
        userId = nu.user.id;
        await admin.from("profiles").upsert({ id: userId, role: "agent", full_name: body.name || null });
        // the sign-up trigger may have made a second (pending) agent row — keep only the admin's one
        if (body.agentId) {
          await admin.from("agents").delete().eq("user_id", userId).neq("id", body.agentId);
          await admin.from("agents").update({ user_id: userId }).eq("id", body.agentId);
        }
      }
      if (!userId) throw new Error("This agent has no email — add one on the agent profile first.");

      const { data: target } = await admin.from("profiles").select("role").eq("id", userId).maybeSingle();
      if (target?.role === "admin") throw new Error("Admin passwords can't be changed here.");

      const { data: upd, error: pwErr } = await admin.auth.admin.updateUserById(userId, {
        password,
        email_confirm: true, // an unconfirmed email would block sign-in
      });
      if (pwErr) throw pwErr;
      const loginEmail = upd?.user?.email || "";

      // prove it: sign in once with the new password (fresh client, nothing stored)
      let verified = false;
      if (loginEmail) {
        const probe = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
        const { error: sErr } = await probe.auth.signInWithPassword({ email: loginEmail, password });
        verified = !sErr;
        if (!sErr) await probe.auth.signOut().catch(() => {});
      }
      const { data: agRow } = await admin.from("agents").select("approved").eq("user_id", userId).maybeSingle();
      return new Response(JSON.stringify({
        ok: true, verified, loginEmail, approved: agRow ? !!agRow.approved : null,
      }), { headers: { ...cors, "Content-Type": "application/json" } });
    }

    if (!email || !password || !name) throw new Error("name, email and password are required.");
    if (String(password).length < 6) throw new Error("Password must be at least 6 characters.");

    // ---- Vendor login: sees only its own properties (vendor code prefix) ----
    if (kind === "vendor") {
      const prefix = String(vendorPrefix || "").trim().toUpperCase();
      if (!/^[A-Z0-9]{1,12}$/.test(prefix)) throw new Error("Choose a vendor (e.g. EW).");
      const { data: vc, error: vErr } = await admin.auth.admin.createUser({
        email, password, email_confirm: true,
        user_metadata: { role: "vendor", name },
      });
      if (vErr) throw vErr;
      const vid = vc.user.id;
      // the sign-up trigger may have made a pending agent row — vendors are not agents
      await admin.from("agents").delete().eq("user_id", vid);
      await admin.from("profiles").upsert({ id: vid, role: "vendor", full_name: name });
      const { error: vrErr } = await admin.from("vendors")
        .upsert({ user_id: vid, vendor_prefix: prefix, name });
      if (vrErr) throw vrErr;
      return new Response(JSON.stringify({ ok: true, vendorUserId: vid }), {
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    // 3) create the auth user (confirmed — no email round-trip)
    const { data: created, error: cErr } = await admin.auth.admin.createUser({
      email, password, email_confirm: true,
      user_metadata: { role: "agent", name },
    });
    if (cErr) throw cErr;
    const uid = created.user.id;

    // 4) profile + agent row (approved immediately).
    // The sign-up trigger may already have created a (pending) agent row for
    // this user — update it instead of inserting a duplicate.
    await admin.from("profiles").upsert({ id: uid, role: "agent", full_name: name });
    const { data: existing } = await admin
      .from("agents").select("id").eq("user_id", uid).maybeSingle();
    let agentRow;
    if (existing) {
      const { error: uErr } = await admin
        .from("agents")
        .update({ name, email, approved: true, restricted: !!restricted })
        .eq("id", existing.id);
      if (uErr) throw uErr;
      agentRow = existing;
    } else {
      const { data: ins, error: aErr } = await admin
        .from("agents")
        .insert({ user_id: uid, name, email, approved: true, restricted: !!restricted })
        .select("id")
        .single();
      if (aErr) throw aErr;
      agentRow = ins;
    }

    // 5) allowed properties
    if (restricted && Array.isArray(propertyIds) && propertyIds.length) {
      const rows = propertyIds.map((property_id: string) => ({
        agent_id: agentRow.id, property_id,
      }));
      const { error: pErr } = await admin.from("agent_allowed_properties").insert(rows);
      if (pErr) throw pErr;
    }

    return new Response(JSON.stringify({ ok: true, agentId: agentRow.id }), {
      headers: { ...cors, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e?.message || e) }), {
      status: 400, headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});
