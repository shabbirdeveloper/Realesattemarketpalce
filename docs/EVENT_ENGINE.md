# Event engine

```mermaid
flowchart LR
  C[Change in the database] -- same transaction --> Q[(system_events)]
  T[pg_cron, every 2 min] --> W[/api/worker/]
  U[Agent sends a request] --> W
  Q --> W
  W -- ok --> D[done]
  W -- error --> R[again after 2, 4, 8, 16 min]
  R -- 5th error --> F[failed: bell + "Try again" for the admin]
```

| Event | Handled by | Does |
|---|---|---|
| `booking.request.created` | worker | mail to the vendor |
| `vendor.email.received` | worker | read the reply, `worker_apply_reply` |
| `proposal.submitted` | worker | fixed checks, short text, `ai_reviews` (fix33) |
| `contract.issued` | worker | documents compared with the delegation, `ai_reviews` (fix33) |
| `booking.offer.created` / `.accepted` / `.expired`, `proposal.approved` / `.rejected`, `booking.created`, `payment.verified`, `property.created` | recorded only | visible in the AI Center |

- **No event is lost:** it is written together with the change.
- **Nothing happens twice:** unique `dedupe_key`; `for update skip locked`; a vendor mail is skipped if one is recorded; a reply is saved once by its message id.
- **Crash:** an event in work for more than 5 minutes is taken again.
- **Without the worker** offers still expire (`expire_offers()` runs in the database every minute).
- Admin sees waiting and failed steps on `/admin/booking-requests`.

Add an event: `emit_event(type, entity, id, dedupe_key, payload)` in the function that makes the change, add the type to the list in `worker_claim`, add a step in `server/requests/worker.js`.

## Monitoring (fix33, `ai_monitor()`, every 15 minutes, no AI)
Owner silent, reply not checked, proposal waiting, failed step, timer not running, payment due, two offers for the same dates, properties with missing details, AI budget; for agents: offer ends soon, approved but nothing requested, proposal not submitted, payment due.
One reminder per case. It closes by itself when the case is solved. Not possible yet: missing signatures, buyback answers.
