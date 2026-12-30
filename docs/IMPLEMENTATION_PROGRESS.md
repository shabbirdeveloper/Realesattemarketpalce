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

## AI module (AI-00 to AI-22) · built, not switched on
| Step | State |
|---|---|
| 00 audit, 01 foundation, 02 services, 03 gateway | done |
| 04 chat button, 05 interactive, 06 memory and page, 07 tools | done |
| 08 events, 09 queue, 10 autonomous, 11 owner mails | done |
| 12 planner, 13 search in words | done (chat; the Smart Finder stays without AI) |
| 14 proposals and documents | done: check and summary, drafts in the chat |
| 15 property documents | done: PDF, photo, text, CSV |
| 16 buyback | locked: there is no buyback function |
| 17 monitoring, 18 admin questions, 19 AI Center | done |
| 20 languages | done in the chat; price ideas locked |
| 21 security and tests | done with stand-ins |
| 22 production | open: key, SQL, first real test |

Files, API and variables: AI_ARCHITECTURE.md. Migration: fix33.

## Still not built
Contract and signature (7), My Bookings with contract and invoice tabs (8), buyback (9).

## Test result (27 December 2026)
`npm test`: 111 passed, 0 failed. `npm ci` + `npm run build`: ok.
No real mail was sent and no real AI service was called: the answers of Anthropic and OpenAI were imitated after their documentation.

## Not verified yet
- fix30 to fix33 on the live database, the two timers, a real Gmail inbox.
- A real answer of an AI model: quality, speed and cost. "Test the connection" in the AI Center is the first step.
- Streaming through Vercel.

## Property page map
`PropertyLocationMap.jsx` shows the swisstopo light map (MapLibre, no key, "© swisstopo" must stay visible; fair use up to about 20,000 users a day) in the site's colours, or the aerial photo. When it opens it shows the ways to Davos and to Klosters with distance and time. Distances: `src/utils/mapRoute.js`, worked out in the browser along a stored main road (OpenStreetMap), so no position is sent to a routing service. A distance saved on the property wins. Without an exact point the middle of the town is shown as a circle; an admin sets the point with "Set the exact point" (table `property_geo`). If the map cannot load, the Google map is shown. House numbers are found in the Swiss address register (`src/utils/locate.js`); a town name alone is never used as a point. `property_geo.query` says how a point was found: "swiss: " exact house, "street: " street only, "none: " not found, "set by hand" is never overwritten by the check. Admins run the check for all properties once with "Check all pins" under the listings map.

## Design 40 (31 December 2026) · built, database file fix35 to be run once
Bookings with four parts and five steps, booking page, contract with both signatures, invoices as PDF with Swiss QR code, inbox, delegation planner, swap, accommodations by town and size, photo viewer, quotation details with terms, three card layouts.
Not taken over: the "Preview" buttons of the design, premium offers, VIP unlock, buyback and the owner portal (open questions, see PENDING_CLIENT_CONFIRMATIONS).
