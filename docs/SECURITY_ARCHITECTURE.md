# Security

```mermaid
flowchart LR
  B[Browser: public key + user login] -->|row-level security| DB[(Supabase)]
  B -->|user token| API[Vercel functions]
  API -->|user token or worker secret, never service_role| DB
  API -->|app password| G[Gmail]
  API -->|API key| AI[AI service]
```

| Risk | Protection |
|---|---|
| Somebody changes a status or price in the browser | no write rights on the new tables; only functions with checks |
| Agent sees another agent's request | row-level security, tested |
| Worker address is called by a stranger | 64-character secret, compared in constant time; only its hash is in the database |
| Leaked worker secret | can only use the `worker_*` functions; run `set_worker_secret` with a new one |
| Instructions hidden in a vendor mail | AI has no tools; database checks sender, price, dates, conditions |
| Forged reply | wrong sender always goes to the admin. A forged sender address is not detected by us (Gmail filters most); high-value offers can be set to "manual" |
| Two people accept at once | lock + `no_overlap` rule in the database |
| Late acceptance | database clock |
| Secrets in logs or answers | only setting names and SMTP codes are logged, tested |
| Too many requests | 40 per agent and hour, no duplicates |
| Mail to any address | the recipient comes from the server only |

| Agent approves an own proposal through the API | was possible before fix33; now the trigger `guard_proposal` refuses it, tested |
| AI does something by itself | actions are stored, shown and confirmed once by the same person within 30 minutes; the browser cannot change the stored values |
| Reading data of others through the chat | tools use the login of the person; the model has no other way |
| AI costs run away | limits per hour, day, month, module and person, checked in the database before the call |
| Harmful text in an answer | the answer is built from plain text, no HTML; links only to own pages |
| Harmful file | type and first bytes are checked, 3 MB, not stored |

## Rules for everybody
- `service_role` / `sb_secret_` keys: only typed into a local command window. Never in the site, Git or a chat.
- Keys live in Vercel (server variables, never with `VITE_`) or in the Supabase Vault.
- A Resend key was once pasted in a chat: it must be deleted and replaced.

## Open
- Access for the user "Python": not changed, the account must be identified first.
- Digital signature: no solution chosen, nothing built.
- Retention time for vendor mails: not decided.
