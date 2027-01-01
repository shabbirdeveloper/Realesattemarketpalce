# Database changes for this work

All files add things only: no table, column or row is removed. All can be run twice. Order matters.

| File | What | Undo |
|---|---|---|
| `schema_inline_fix30.sql` | trigger `audit_property_change`: old and new value of every property edit in `audit_logs` | `drop trigger` |
| `schema_requests_fix31.sql` | booking requests, mails, queue, offers, settings, worker functions; `property_stages()` extended | see below |
| `schema_worker_fix32.sql` | worker secret (Vault) and timer | `select cron.unschedule('rebook-worker');` |
| `schema_ai_fix33.sql` | AI tables (`ai_settings`, `ai_modules`, `ai_prices`, `ai_user_limits`, `ai_conversations`, `ai_messages`, `ai_approvals`, `ai_tool_runs`, `ai_reviews`, `ai_alerts`), 3 columns in `ai_usage`, event triggers, monitor, `worker_claim` for proposals and documents, trigger `guard_proposal` | main switch off in the AI Center; `select cron.unschedule('rebook-ai-monitor');` |

```mermaid
erDiagram
  agents ||--o{ booking_requests : asks
  properties ||--o{ booking_requests : for
  delegations |o--o{ booking_requests : from
  booking_requests ||--o{ booking_request_log : history
  booking_requests ||--o{ vendor_messages : mails
  booking_requests ||--o{ system_events : queue
  booking_requests |o--o| unit_reservations : reserves
  agents ||--o| agent_offer_settings : "own offer time"
```

| Table | Who can read | Who can write |
|---|---|---|
| `booking_requests`, `booking_request_log` | own agent, admin | functions only |
| `vendor_messages`, `system_events`, `ai_usage` | admin | functions only |
| `agent_offer_settings` | admin | admin |
| `worker_secret` | nobody | `set_worker_secret` (SQL Editor) |

`app_settings` gets three keys: `offer_hours` 48, `offer_mode` auto, `request_needs_approval` on. Existing values are kept.

**Undo fix31:** stop the timer, run fix18 again (old `property_stages`), then the new tables can stay unused. Dropping them deletes the request history, so do that only on purpose.

Older files whose run on the live database was not confirmed: fix24 to fix29.

`ai_monitor()` deletes AI conversations after the time set in the AI Center (180 days). It deletes nothing else.

## fix34: floor, number of floors, en-suite (`schema_rooms_fix34.sql`)
| Column of `properties` | Type | Rule | Old properties |
|---|---|---|---|
| `floor_number` | int | empty, or -5 to 150 (0 = ground floor, -1 = basement) | empty |
| `number_of_floors` | int | empty, or 1 to 60 | empty |
| `ensuite_bathrooms` | int | empty, or 0 up to `bathrooms` | empty |

The old columns `floor` and `total_floors` are kept as they are but no longer shown or edited: their values were never checked by the client. The functions of the private links (`get_shared_property`, `get_proposal_property`, `get_selection`) get the three fields added; nothing else in them changes. Rights and audit log are the existing ones.
Undo: `alter table public.properties drop column floor_number, drop column number_of_floors, drop column ensuite_bathrooms;` after running fix3, fix2 and fix25 again.
Rules and texts for all pages: `src/utils/rooms.js`.

## fix35: contracts, signatures, invoices (`schema_contracts_fix35.sql`)
Run once in the SQL Editor after fix31 (and fix32 to fix34). Nothing is deleted; running it twice is safe.

| New | What for | Read | Write |
|---|---|---|---|
| `booking_contracts` | one contract per request: number, amounts (in Rappen), facts of the property, client, guest names, both signatures | own agent, admin | functions only |
| `booking_invoices` | booking invoice (`INV`) and security deposit (`DEP`), due 2 working days after the last signature | own agent, admin | functions only |
| `booking_requests.late_at`, `closed_by` | "no answer for 2 days" and who withdrew | as before | functions only |
| `app_settings`: `cleaning_fee` 250, `guest_tax` 5.90, `vat_lodging` 3.8 | amounts of new contracts; issued contracts keep theirs | | admin |

Functions: `sign_contract` (client first, then admin; the second signature freezes the contract and issues the invoices), `set_booking_people`, `mark_booking_invoice` (admin). Replaced: `cancel_booking_request` (only until the first signature), `move_request`, `expire_offers`, `property_stages`.
Undo: run fix31 again for the replaced functions, then `drop trigger contract_follow on public.booking_requests;`. The two tables can stay.

## fix36: where a property comes from (`schema_source_fix36.sql`)
Table `property_sources` (one row per property): `reference_link`, `company_name`, `owner_name`. Only the admin can read or write it (row-level security); visitors have no right to it at all. It is a table of its own because `properties` is read by agents and visitors. Changes are in `audit_logs` as `property.source`.
Form: Admin, Edit, "Source and owner". List and search: Admin, Properties.
Undo: `drop table public.property_sources;` (deletes the three values).
