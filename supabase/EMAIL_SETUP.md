# Email notifications setup (Resend) — 10 minutes, sab dashboard se

Jab bhi system mein koi notification banti hai (nayi booking, price request,
cancellation, agent registration), wohi email par bhi chali jayegi.

## Step 1 — Resend account (free)
1. https://resend.com par jao → Sign up (free plan: 100 emails/day, kaafi hai).
2. Login ke baad left menu → **API Keys** → **Create API Key** → naam `swissproperty` → Create.
3. Jo key bani (`re_...` se shuru) usay copy kar lo. **Yeh secret hai — kisi ko mat dena.**

## Step 2 — Edge Function banao (Supabase Dashboard)
1. https://supabase.com/dashboard → apna project → left menu **Edge Functions**.
2. **Deploy a new function** → "Via Editor" / "Create function" chuno.
3. Function ka naam: `send-email`
4. Editor mein jo default code hai usay poora delete karo aur is file ka poora
   code paste karo: `supabase/email-function.ts`
5. **Deploy** dabao.

## Step 3 — Secrets add karo
1. Edge Functions page par **Secrets** (ya Settings → Edge Functions → Secrets).
2. Yeh 3 secrets add karo:
   - `RESEND_API_KEY` = Step 1 wali key (re_...)
   - `ADMIN_EMAIL` = aapka email (jahan admin alerts aayen)
   - `FROM_EMAIL` = `SwissProperty <onboarding@resend.dev>`
     (baad mein apna domain Resend mein add kar ke isse badal sakte ho)

## Step 4 — Database Webhook banao
1. Dashboard → **Database** → **Webhooks** → **Create a new hook**.
2. Name: `email-on-notification`
3. Table: `public.notifications` — Events: sirf **Insert** tick karo.
4. Type: **Supabase Edge Function** → function: `send-email` chuno.
5. **Create** dabao.

## Test
Kisi agent se ek price request bhejo ya booking karo — admin email par
SwissProperty ka email aa jana chahiye. Agar na aaye:
Edge Functions → send-email → **Logs** mein error dikh jayega.
