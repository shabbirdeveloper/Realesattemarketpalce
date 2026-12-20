# Check Availability → e-mail to the vendor (Gmail, Nodemailer)

## How it works

```
Property page  ──"Check Availability"──►  POST /api/availability-request   (Vercel serverless function, Node ≥ 20)
(signed-in admin /                           │  body: { "propertyId": "<uuid>" } + Supabase access token
 approved agent / customer)                  │
                                             ├─ checks: POST, JSON, own site, valid UUID, valid token
                                             ├─ reads the property from Supabase WITH the user's token (row-level security)
                                             ├─ rpc begin_availability_request → role, duplicate, rate limit, log row 'pending'
                                             ├─ recipient = VENDOR_EMAIL (server only)
                                             ├─ Nodemailer → smtp.gmail.com:465 (TLS) as GMAIL_USER, plain text
                                             └─ rpc finish_availability_request → 'sent' + SMTP message id, or 'failed' + reason
```

Vendor replies go to the sending Gmail inbox (the From address is `GMAIL_USER`); Gmail also keeps a copy in "Sent".

## Files

| File | What |
|---|---|
| `api/availability-request.js` | Vercel function; Gmail transport (line ~15), handler entry (line ~39) |
| `server/availability/handler.js` | All checks + sending (`handleAvailabilityRequest`, line ~90; `sendMail`, line ~167) |
| `server/availability/email.js` | Subject/body (`buildAvailabilityEmail`), header-injection cleaning (`cleanLine`), recipient (`resolveVendorEmail`) |
| `supabase/schema_availability_fix26.sql` | Log table `availability_requests`, `begin_…` / `finish_…` functions |
| `src/services/availability.js` | Browser call to the API |
| `src/components/CheckAvailabilityButton.jsx` | Button: loading, disabled, success / failure text |
| `src/pages/PropertyDetailPage.jsx` | Button placed in the booking card (under "Request Book") |
| `vercel.json` | `/api/*` is no longer rewritten to `index.html` |
| `package.json`, `package-lock.json` | `nodemailer` (dependency); `smtp-server`, `@electric-sql/pglite` (tests only) |
| `.env.example`, `.gitignore` | Variable names only; `.env` stays out of Git |
| `tests/availability/*.test.mjs` | 18 automated tests (`npm run test:availability`) |

## API

`POST /api/availability-request`
Headers: `Content-Type: application/json`, `Authorization: Bearer <Supabase access token>`
Body: `{ "propertyId": "<uuid>" }` — any other field is ignored (the browser cannot set recipient, subject or text).

| Status | Body |
|---|---|
| 200 | `{ ok: true, message: "Your property availability request has been sent successfully.", requestId }` |
| 400 / 405 / 415 / 403 (other site) | `{ ok: false, error: "Invalid request." }` |
| 401 | `{ ok: false, error: "Please sign in again to send a request." }` |
| 403 | `{ ok: false, error: "Your account cannot send availability requests." }` |
| 404 | `{ ok: false, error: "This property could not be found." }` |
| 409 | `{ ok: false, error: "You already sent a request for this property in the last 24 hours." }` |
| 429 | `{ ok: false, error: "Too many requests. Please wait a few minutes and try again." }` |
| 502 / 503 / 500 | `{ ok: false, error: "Unable to send your request. Please try again." }` |

## E-mail

Subject: `Availability: <Property Name>, <n> Bedrooms, <n> Bathrooms` (singular for 1: "1 Bedroom").
Body: German (Swiss spelling) first, then a line, then the client-approved English text; property name / bedrooms / bathrooms from the database, signed with `EMAIL_SENDER_NAME`.
Plain text only (`text/plain; charset=utf-8`), no HTML part, no links, no site name, no logo, no tracking, no footer, no `X-Mailer` header.

## Environment variables (Vercel → Project → Settings → Environment Variables)

| Name | Value |
|---|---|
| `GMAIL_USER` | the sending Gmail address |
| `GMAIL_APP_PASSWORD` | 16-character Google App Password (spaces are fine) |
| `VENDOR_EMAIL` | testing: the one vendor address that receives every request |
| `EMAIL_SENDER_NAME` | name shown as sender and under "Best regards," |
| `ALLOWED_ORIGINS` | optional, extra site addresses (comma separated) |

`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (already set) are reused by the function. No service-role key is needed.

## Gmail App Password

1. Sign in to the sending Gmail account → Google Account → **Security**.
2. Turn on **2-Step Verification** (required for app passwords).
3. Open **App passwords** (search "App passwords" in the Google Account search box).
4. Create one named e.g. "Website requests" → copy the 16 characters → paste into `GMAIL_APP_PASSWORD` on Vercel.
5. Never put it in Git, in chat or in the website code. To revoke, delete it on the same page.

## Deploy

1. Supabase → SQL Editor → run `supabase/schema_availability_fix26.sql`.
2. Vercel → Settings → General → Node.js Version **20.x or newer** (Nodemailer 10 needs Node 20+).
3. Vercel → Settings → Environment Variables → add the 4 variables (Production + Preview) → **Redeploy**.
4. Sign in as an approved agent → open a property → **Check Availability** → check the vendor inbox, reply, check the reply arrives in `GMAIL_USER`.

## Later: one e-mail address per vendor

`resolveVendorEmail()` in `server/availability/email.js` is the only place that decides the recipient. Set `VENDOR_EMAIL_MODE=per-vendor` and pass a lookup (for example vendor e-mail by `property.vendor_code`) from the handler; `VENDOR_EMAIL` stays as the fallback.

## Security

Server-side validation (UUID, JSON, size of token) · property read with the user's own rights · log written only through two `security definer` functions (no direct insert/update) · rate limit 5 per 10 min and 30 per 24 h per user (database) + 20 per 10 min per IP (per instance) · duplicate block 24 h per user + property, advisory lock against double clicks · header-injection cleaning of every header value · recipient only from the server · origin check · generic error texts (SMTP details only in the log) · credentials only in Vercel environment variables · `.env` ignored by Git · Nodemailer file/URL access disabled.

Known limit: the finishing step runs with the user's token, so a user could mark their *own* pending log row (within 10 minutes) as sent or failed without an e-mail being sent; no e-mail can be sent that way.

## Test results (automated, `npm run test:availability`)

18/18 pass: real message through a local SMTP server (subject, From, To, plain text, no links / branding / X-Mailer), invalid ids, unknown / archived property, duplicate, rate limit, not allowed, SMTP authentication failure (generic message, reason logged), missing configuration, no / bad token, wrong method, other site, wrong content type, recipient injection from the browser, header injection, double click, plus the SQL functions run in a real Postgres (PGlite).

Live Gmail delivery, the vendor reply and the phone test are **pending** until the Gmail credentials are added on Vercel.
