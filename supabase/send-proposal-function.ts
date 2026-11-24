// Supabase Edge Function: send-proposal
// Emails the proposal link directly to the client via Resend.
//
// Setup (Supabase Dashboard):
// 1. Edge Functions -> Deploy new function -> name: send-proposal -> paste this file
// 2. Edge Functions -> send-proposal -> Secrets:
//      RESEND_API_KEY = re_xxx          (from resend.com -> API Keys)
//      FROM_EMAIL     = onboarding@resend.dev   (or your verified domain sender)
// 3. Done — the website calls this function automatically on Share.

import { createClient } from "npm:@supabase/supabase-js@2";

Deno.serve(async (req) => {
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  };
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    // must be a logged-in user (agent/admin)
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: req.headers.get("Authorization")! } } },
    );
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: "unauthorized" }),
        { status: 401, headers: { ...cors, "Content-Type": "application/json" } });
    }

    const { to, clientName, delegationName, arrival, departure, url } = await req.json();
    if (!to || !to.includes("@") || !url) {
      return new Response(JSON.stringify({ error: "bad request" }),
        { status: 400, headers: { ...cors, "Content-Type": "application/json" } });
    }

    const html = `
      <div style="font-family:Georgia,serif;max-width:560px;margin:0 auto;padding:32px;background:#FBF9F4;border:1px solid #e5decf">
        <p style="letter-spacing:.3em;font-size:11px;color:#B8924A;text-transform:uppercase">Private Proposal</p>
        <h1 style="margin:8px 0 4px;color:#1A1A1A">${delegationName || "Your delegation"}</h1>
        <p style="color:#555">${arrival || ""}${departure ? " – " + departure : ""}</p>
        <p style="color:#333;line-height:1.6">Dear ${clientName || "Client"},<br><br>
          Please review your private accommodation proposal. You can accept,
          request alternatives, or decline directly on the page.</p>
        <p style="margin:28px 0">
          <a href="${url}" style="background:#B8924A;color:#fff;padding:14px 28px;border-radius:999px;text-decoration:none;font-weight:bold">
            View Proposal
          </a>
        </p>
        <p style="font-size:12px;color:#999">If the button does not work, open this link:<br>${url}</p>
        <p style="font-size:11px;color:#bbb;letter-spacing:.2em;text-transform:uppercase;margin-top:28px">Confidential · Subject to NDA / NCA</p>
      </div>`;

    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: Deno.env.get("FROM_EMAIL") || "onboarding@resend.dev",
        to: [to],
        subject: `Private Proposal — ${delegationName || "Accommodation"}`,
        html,
      }),
    });
    const out = await r.json();
    return new Response(JSON.stringify(out),
      { status: r.ok ? 200 : 500, headers: { ...cors, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }),
      { status: 500, headers: { "Content-Type": "application/json" } });
  }
});
