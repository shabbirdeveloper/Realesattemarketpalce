# Roadmap

```mermaid
flowchart LR
  P1[1 Property management] --> P2[2 Smart Finder] --> P3[3 Proposal ≠ booking] --> P4[4 Vendor mail and replies] --> P5[5 Timed offers] --> P6[6 Status and double booking]
  P6 --> P7[7 Contract and signature] --> P8[8 My Bookings, invoice, deposit] --> P9[9 Buyback]
  P4 --> P10[10-12 AI chat and events] --> P13[13-14 AI Centre, extra modules]
  style P7 stroke-dasharray: 5 5
  style P9 stroke-dasharray: 5 5
```
Dashed = waits for an answer from the client.

| Phase | State | Needs before it can start |
|---|---|---|
| 1 Property management | built | meaning of the "add control" |
| 2 Smart Finder | built | |
| 3 Proposal and booking apart | built | |
| 4 Vendor mail, replies | built | timer, Vercel variables, AI key |
| 5 Timed offers | built | |
| 6 Status, no double booking | built | Signed / Paid / Booked rule |
| 7 Contract, digital signature | not built | approved template, signature method |
| 8 My Bookings, invoice, deposit | partly built | can go on now, final layout after phase 7 |
| 9 Buyback | not built | rules. Request + admin review can be built first; a transfer stays off |
| 10 Provider layer | built for vendor replies | |
| 10-11 AI chat with tools | not built | AI key |
| 12 Event engine | built for bookings | more event types as phases are added |
| 13 AI Centre | not built | only usage line and failed steps on Booking requests |
| 14 Extra modules | not built | not approved by the client |
| 15 Security, 16 tests, 17 docs | done for phases 1 to 6 | repeated with every phase |
