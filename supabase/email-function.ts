// SwissProperty — "send-email" Supabase Edge Function.
// Triggered by a Database Webhook whenever a row is inserted into
// public.notifications. Sends the same notification by email via Resend.
//
// Secrets needed (Edge Functions -> Secrets):
//   RESEND_API_KEY  = re_...            (from resend.com)
//   ADMIN_EMAIL     = your@email.com    (where admin alerts go)
//   FROM_EMAIL      = SwissProperty <onboarding@resend.dev>
//     (resend.dev sender works without a domain; add your own domain
//      in Resend later for a branded sender)
//
// Setup steps are in supabase/EMAIL_SETUP.md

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


Deno.serve(async (req) => {
  try {
    const payload = await req.json();
    const row = payload.record;
    if (!row) return new Response("no record", { status: 200 });

    const RESEND = Deno.env.get("RESEND_API_KEY");
    const ADMIN = Deno.env.get("ADMIN_EMAIL");
    const FROM = Deno.env.get("FROM_EMAIL") || "SwissProperty <onboarding@resend.dev>";
    if (!RESEND) return new Response("missing RESEND_API_KEY", { status: 200 });

    // Work out the destination email
    let to = null;
    if (row.audience === "admins") {
      to = ADMIN;
    } else if (row.recipient) {
      const supa = createClient(
        Deno.env.get("SUPABASE_URL")!,
        SECRET_KEY()
      );
      const { data } = await supa.auth.admin.getUserById(row.recipient);
      to = data?.user?.email || null;
    }
    if (!to) return new Response("no recipient email", { status: 200 });

    const link = row.link
      ? `https://swisproperty.vercel.app${row.link}`
      : "https://swisproperty.vercel.app";

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto">
        <div style="background:#1F2329;padding:20px 28px">
          <span style="color:#B8924A;font-size:12px;letter-spacing:4px">SWISSPROPERTY</span>
        </div>
        <div style="padding:28px;border:1px solid #eee;border-top:none">
          <h2 style="color:#1F2329;margin:0 0 10px">${row.title}</h2>
          <p style="color:#555;line-height:1.6">${row.body || ""}</p>
          <a href="${link}"
             style="display:inline-block;margin-top:18px;background:#B8924A;color:#fff;
                    padding:11px 22px;text-decoration:none;border-radius:6px;font-weight:bold">
            Open in SwissProperty
          </a>
        </div>
        <p style="color:#999;font-size:11px;text-align:center;padding:14px">
          SwissProperty · Premium Swiss Real Estate
        </p>
      </div>`;

    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from: FROM, to: [to], subject: row.title, html }),
    });

    return new Response(await r.text(), { status: 200 });
  } catch (e) {
    return new Response("error: " + (e?.message || e), { status: 200 });
  }
});
