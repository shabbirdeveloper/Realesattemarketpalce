// Supabase Edge Function: send-proposal  (Gmail SMTP version)
// Sends the proposal link to ANY email address from your own Gmail account.
//
// Setup:
// 1. Google Account -> Security -> 2-Step Verification: turn ON (required)
// 2. Google Account -> Security -> App passwords -> create one (16 letters)
// 3. Supabase -> Edge Functions -> send-proposal -> paste this code -> Deploy
// 4. Secrets:
//      GMAIL_USER         = shabbirabroud@gmail.com   (your Gmail)
//      GMAIL_APP_PASSWORD = the 16-letter app password (no spaces)

import { createClient } from "npm:@supabase/supabase-js@2";
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";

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


Deno.serve(async (req) => {
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  };
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    // only logged-in agents/admins may trigger emails
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      PUBLIC_KEY(),
      { global: { headers: { Authorization: req.headers.get("Authorization")! } } },
    );
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: "unauthorized" }),
        { status: 401, headers: { ...cors, "Content-Type": "application/json" } });
    }
    // only admins and agents — customers/self-signups cannot use our mailer
    const { data: prof } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (!prof || !["admin", "agent"].includes(prof.role)) {
      return new Response(JSON.stringify({ error: "forbidden" }),
        { status: 403, headers: { ...cors, "Content-Type": "application/json" } });
    }

    const { to, clientName, delegationName, arrival, departure, url } = await req.json();
    if (!to || !to.includes("@") || !url) {
      return new Response(JSON.stringify({ error: "bad request" }),
        { status: 400, headers: { ...cors, "Content-Type": "application/json" } });
    }

    const gmailUser = Deno.env.get("GMAIL_USER")!;
    const gmailPass = Deno.env.get("GMAIL_APP_PASSWORD")!;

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

    const client = new SMTPClient({
      connection: {
        hostname: "smtp.gmail.com",
        port: 465,
        tls: true,
        auth: { username: gmailUser, password: gmailPass },
      },
    });

    await client.send({
      from: `Rebook <${gmailUser}>`,
      to,
      subject: `Private Proposal — ${delegationName || "Accommodation"}`,
      html,
      content: `Please review your private accommodation proposal: ${url}`,
    });
    await client.close();

    return new Response(JSON.stringify({ ok: true }),
      { status: 200, headers: { ...cors, "Content-Type": "application/json" } });
  } catch (e) {
    console.error("send-proposal error:", e);
    return new Response(JSON.stringify({ error: String(e) }),
      { status: 500, headers: { "Content-Type": "application/json" } });
  }
});
