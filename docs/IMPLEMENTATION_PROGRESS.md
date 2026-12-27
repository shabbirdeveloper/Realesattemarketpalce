# Progress (27 December 2026)

## Phase 1: Property management · built
- **Does:** one table for all properties (search, filters, sort, ID and visibility in place, 60 per page); edit on the property page itself with one save bar; new PDF buttons; every change is logged with old and new value.
- **Files:** `src/components/admin/{PropertyTable,InlineEditor}.jsx`, `inlineEdit.js`, `src/pages/admin/AdminDashboard.jsx`, `src/pages/{PropertyBrowser,PropertyDetailPage}.jsx`, `src/services/properties.js`, `src/hooks/useProperties.js`
- **Migration:** fix30 · **API, variables:** none
- **Security:** saving uses the admin's own login and the existing admin-only rules
- **Tests:** inline edit logic, audit log
- **Limits:** photos are still changed in the full form; "add control" open

## Phase 2: Smart Finder · built
- **Does:** asks for delegates, homes, VIPs, executives, dates, budget, place; three plans; proposal or offer from the plan; reads a pasted client message; works without AI.
- **Files:** `src/utils/planner.js`, `src/components/v35/SmartFinder.jsx`, `src/hooks/useOfferFlow.jsx`, `src/services/booking.js`
- **Migration, API, variables:** none · **Tests:** `tests/planner`
- **Limits:** VIP and executive get their own bedroom, others share two per room (our assumption)

## Phases 3 to 6: Requests, vendor mail, offers, status · built, not switched on
- **Does:** see BOOKING_WORKFLOW.md
- **Files:** `server/requests/*`, `server/ai/*`, `api/worker.js`, `src/components/booking/*`, `src/pages/admin/AdminBookingRequests.jsx`, `src/services/bookingRequests.js`, `src/utils/requests.js`
- **Migrations:** fix31, fix32 · **API:** `POST /api/worker`
- **Variables:** `WORKER_SECRET`, `AI_*`, `ANTHROPIC_*`, `OPENAI_*`, plus the existing Gmail and Supabase ones
- **New packages:** `imapflow`, `mailparser`
- **Tests:** `tests/requests` (rights, status moves, double booking, expiry, retries, hostile mail, whole way with fake mail server and fake AI)

## Phases 7 to 14 · not built
See IMPLEMENTATION_ROADMAP.md. Only the provider layer (10) and the event queue (12) exist, for the vendor replies.

## Test result
`npm test`: 58 passed, 0 failed. `npm ci` + `npm run build`: ok. `npm audit --omit=dev`: 0 findings.
No real mail was sent and no AI service was called.

## Not verified yet
- Nothing of this has run on the live site or the live database.
- Reading a real Gmail inbox, a real AI answer and the Supabase timer (stand-ins were used).
- Saving from the property page and creating a proposal from the Smart Finder with the live database.
- On 27 December the live site still showed commit `3835ee3`; the three later commits are on GitHub but not deployed.
