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
| `booking.offer.created` / `.accepted` / `.expired` | recorded only | ready for contracts and mails (phase 7) |

- **No event is lost:** it is written together with the change.
- **Nothing happens twice:** unique `dedupe_key`; `for update skip locked`; a vendor mail is skipped if one is recorded; a reply is saved once by its message id.
- **Crash:** an event in work for more than 5 minutes is taken again.
- **Without the worker** offers still expire (`expire_offers()` runs in the database every minute).
- Admin sees waiting and failed steps on `/admin/booking-requests`.

Add an event: `emit_event(type, entity, id, dedupe_key, payload)` in the function that makes the change, add the type to the list in `worker_claim`, add a step in `server/requests/worker.js`.
