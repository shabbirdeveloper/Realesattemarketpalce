# Client requirements (meeting of 26 December 2026)

Source: `Swiss_Property_Client_Requirements_26_Dec_2026.pdf` plus the master implementation prompt.
Status words: **Done** = in the code and tested here · **Part** = some of it · **Open** = not started · **Blocked** = needs an answer (see PENDING_CLIENT_CONFIRMATIONS.md).
"Done" does not mean live: see "Not verified yet" in IMPLEMENTATION_PROGRESS.md.

The master prompt speaks of Next.js. The project is **React 18 + Vite + Vercel functions + Supabase**. It was not rewritten.

| # | Requirement | Status | Where |
|---|---|---|---|
| 1 | Edit a property directly on its page, save changes there | Done | `InlineEditor.jsx`, `PropertyDetailPage.jsx` |
| 1 | One place to manage properties | Done | `/admin`, `PropertyTable.jsx` |
| 1 | PDF button in a calmer style | Done | `v35.css`, `SitePdfExport.jsx` |
| 1 | "Add control" becomes a plus icon | Blocked | which control is meant? |
| 1 | Better three-tab booking view, invoice and payment view | Open | phase 8 |
| 1 | Client Request control moved | Done | now inside the Smart Finder |
| 2 | End clients get no login; vendors work by e-mail | Done | no client login is created by the new flow |
| 2 | Item "35" and other references | Blocked | not received |
| 3 | Smart Finder: guided questions, tap answers, plan | Done | `SmartFinder.jsx`, `planner.js` |
| 4 | Proposal separate from booking | Done | approval does not book; `SubmitRequests.jsx` |
| 5 | AI for planner and vendor mail | Part | vendor mail: built, needs an API key. Planner works without AI |
| 6 | Request → automatic vendor mail → reply read → timed offer → accept / reject / expire | Done | `schema_requests_fix31.sql`, `server/requests` |
| 6 | Result to agent and client by system / e-mail | Part | agent: bell and My Bookings. No e-mail to agent or client yet |
| 6, 9 | Contract right after acceptance, digital signature | Blocked | template and signature method |
| 7 | Offered / Reserved status follows the real state | Done | `property_stages()`; "Signed" and "Paid" step: Blocked |
| 8 | My Bookings with contract, invoice, deposit per property | Part | requests, offers, price and deposit are there; contract and invoice tabs open |
| 10 | Offer time: default, 24 h to 20 days, custom, per agent, reset, countdown, auto expiry | Done | "Offer settings" on `/admin/booking-requests` |
| 11 | Buyback with premium | Blocked | rules not decided |
