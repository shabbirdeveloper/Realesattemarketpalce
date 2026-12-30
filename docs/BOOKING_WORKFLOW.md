# Booking workflow

```mermaid
sequenceDiagram
  participant A as Agent
  participant DB as Database
  participant W as Worker (/api/worker)
  participant V as Vendor
  participant Ad as Admin
  A->>Ad: proposal
  Ad->>DB: approve (nothing is booked)
  A->>DB: booking request (property, dates)
  DB->>DB: event booking.request.created
  W->>V: German e-mail "Verfügbarkeit: …" with the dates
  V->>W: reply (Gmail inbox)
  W->>DB: reply + classification
  alt clear yes
    DB->>A: offer with end time
  else clear no
    DB->>A: not available
  else anything else
    DB->>Ad: to check, with the mail
    Ad->>A: offer or not available
  end
  A->>DB: accept in time
  DB->>DB: dates reserved
```

## Status

```mermaid
stateDiagram-v2
  [*] --> pending
  pending --> awaiting_vendor: mail sent
  awaiting_vendor --> review
  awaiting_vendor --> offered
  awaiting_vendor --> unavailable
  review --> offered
  review --> unavailable
  offered --> accepted
  offered --> declined
  offered --> expired
  expired --> offered: admin offers again
  unavailable --> offered: admin
  accepted --> cancelled: admin
```
Every open status can also be cancelled. `move_request()` is the only code that changes a status; other moves are refused.

## Rules
- A request needs an approved proposal that contains the property.
- One open request per agent, property and dates. Several agents may ask for the same property.
- An offer by itself is made only when all of this is true: the reply came from the address we wrote to, the AI reads a clear yes (85% or more) for the asked dates, no condition, no higher vendor price, a list price exists, our calendar is free, the setting is "automatic". Otherwise the admin decides.
- Price of an automatic offer: our list price for 7 nights, by number of nights. Deposit 10%.
- Expiry uses the clock of the database. After the end time an offer cannot be accepted, even if the timer has not run.
- Accepting reserves a unit in the booking calendar. The database rule `no_overlap` makes a double booking impossible. Other open requests for a property that is full are closed.
- A property card shows Offered while an offer is open and Reserved after acceptance.

## Switch it on (once)
1. Supabase → SQL Editor: run `schema_inline_fix30.sql`, then `schema_requests_fix31.sql`, then `schema_worker_fix32.sql`, then `schema_ai_fix33.sql`.
2. fix32 shows a secret. Copy it to Vercel → Settings → Environment Variables → `WORKER_SECRET`. Do not send it to anybody.
3. Optional: `ANTHROPIC_API_KEY` in Vercel. Without it every reply waits under "To check".
4. Redeploy. Gmail: IMAP must be on (new Gmail accounts have it on).
5. **Before real vendors are used:** `VENDOR_EMAIL` still sends every mail to one test address.

## API
`POST /api/worker`, no body. `Authorization: Bearer <WORKER_SECRET>` (timer: mails and inbox) or a signed-in user's token (only sends waiting mails, answers `{ok:true}`).
401 not allowed · 405 wrong method · 503 not set up · 500 error (details only in the Vercel log).

## Limits
- No e-mail to the agent or the client yet; the agent gets a bell notification.
- The vendor is not told automatically that an offer was accepted.
- After acceptance the contract is still prepared by hand (phase 7).
- If the mail server accepts a mail and the database is unreachable in the same second, the mail is sent once more with the same message id.

## Contract, signatures, invoices (fix35, design 40)
1. The agent accepts the offer: the property is reserved and the contract `C-…` is issued with its amounts.
2. The agent signs (typed name, or photo of a signature). From here nobody can withdraw, also not the admin.
3. The admin signs for the landlord: the contract is frozen, `INV-…` and, if there is a deposit, `DEP-…` are issued.
4. The admin marks each invoice as paid when the money is in the account. No payment is taken on the website.

Pages: `/agent/bookings`, `/booking/:id` (tabs `info`, `contract`), `/inbox`, admin: `/admin/booking-requests`.
A signature here is a simple electronic signature (name, account, time, fingerprint of the contract), not a qualified one (QES).
Texts and amounts: `src/utils/bookings.js`. Terms of the client, word for word: `src/data/contractTerms.js`.
