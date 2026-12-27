# AI module

One engine for everything. React + Vite, Vercel functions, Supabase (the project is not Next.js).

```mermaid
flowchart TB
  U[Chat button, bottom right, every page] -->|login of the person| A[/api/ai/chat/]
  D[Add Property, paper clip] -->|admin| X[/api/ai/extract/]
  E[(system_events)] --> W[/api/worker, every 2 min/]
  M[ai_monitor, every 15 min, plain SQL] --> N[Reminders]
  A --> B{ai_begin: role, switch, limit, budget}
  B --> L[model] <--> T[fixed tools]
  T -->|row-level security of the person| DB[(Supabase)]
  T -->|actions| C[Card: Confirm / Cancel] --> DB
  W --> K[fixed checks] --> S[short text by the model] --> R[ai_reviews: a person decides]
  X --> F[form is filled in, the admin saves]
  L & S & X --> P[server/ai/provider.js: Anthropic, OpenAI]
```

## Where is what

| Function | File |
|---|---|
| Services, streaming, second service, time limit, retry, error codes | `server/ai/provider.js` |
| Conversation, system prompt, ready-made questions | `server/ai/chat.js`, `api/ai/chat.js` |
| Tools with roles, schemas, confirmation | `server/ai/tools.js`, `tools-site.js` (website data), `tools-do.js` (open pages, actions), `toolkit.js` |
| Properties the person may see, facts for the model | `server/ai/catalog.js` |
| Checks of proposals and documents | `server/ai/checks.js`, run by `server/requests/worker.js` |
| Replies of owners | `server/ai/vendorReply.js` |
| Reading property documents | `server/ai/extract.js`, `api/ai/extract.js`, `src/components/ai/FillFromDocument.jsx` |
| Button, panel, history, cards | `src/components/ai/*`, `src/styles/ai.css` |
| AI Center | `src/pages/admin/AdminAI.jsx`, `src/services/ai.js` |
| Tables, rights, limits, monitor | `supabase/schema_ai_fix33.sql` |

## Tools
Read: `search_properties`, `list_properties` (counts, prices, groups over all properties), `get_property` (with photos), `get_calendar`, `get_records` (sent offers, quotations, price requests, notifications, reports; admin: agents, owners, enquiries), `website_info` (texts of the pages, events, guides, how-to), `check_availability`, `plan_accommodation` (Smart Finder rules), `get_proposals`, `get_booking_requests`, `get_bookings`, `get_documents`, `admin_overview`, `admin_report`.
`make_file` prepares a PDF brochure or catalogue (same design as the site) or an Excel list (CSV); the browser of the person creates and downloads it.
`open_page` opens a page of the own role on the screen, `/listings` also with filters. It does not leave a page with unsaved edits.
With confirmation, agent: `draft_proposal`, `add_to_proposal`, `send_proposal`, `submit_booking_requests`, `answer_offer`, `cancel_request`.
With confirmation, admin: `decide_proposal`, `make_offer` (or "not available"), `update_property`, `set_property_status`, `set_payment_deadline`.
Not possible on purpose: recording payments, contracts, deleting, users and rights, settings.
Add one: entry in `TOOLS` with `module`, `roles`, `schema` and `run`, or `prepare` + `execute` for an action.

## Memory (`server/ai/memory.js`)
The chat opens where the person stopped, also on another device (7 days); "New conversation" starts fresh, closing keeps it. A conversation sends its last 24 messages. From other conversations of the same person: messages with "remember" and the last 8 questions, and the tool `search_my_chats`. Deleting a conversation deletes its memory; all chats are deleted after the time in the AI Center.

## Voice (`src/components/ai/voice.js`)
Microphone button: the browser turns speech into text and the question is sent; the answer is then read aloud. "Read aloud" under every answer. Browser functions only, so no key and no cost. Listening works in Chrome, Edge and Safari; the browser may send the sound to its maker's speech service (Google, Microsoft, Apple). We store no sound. Actions still need a tap on Confirm.

## API
`POST /api/ai/chat`, JSON, `Authorization: Bearer <Supabase token>`. Body `{action:"ask",text,conversation?,page?}`, `{action:"quick",key}`, `{action:"confirm",approval}`, `{action:"test"}` (admin).
Answer: `text/event-stream`, events `start`, `text`, `tool`, `cards`, `confirm`, `done`, `error`.
`POST /api/ai/extract`, `{name,type,data}` (base64, 3 MB) → `{ok,properties}`.
Conversations, settings, usage, events, approvals and reviews are read straight from Supabase (row-level security) and changed with the `ai_*` functions, like everywhere in this project. So there are no extra addresses for them.

## Without an API key
Ready-made questions, Smart Finder, checks, reminders and the AI Center work. Free questions, reading mails and reading documents do not.

## Settings
Vercel: `WORKER_SECRET` (from fix32), `ANTHROPIC_API_KEY` and / or `OPENAI_API_KEY`, `AI_ENABLED`. Everything else: AI Center.

## Data sent to the AI service
Questions and the last 24 messages of the conversation, short parts of earlier own conversations; property facts; own proposals, requests and bookings if the question needs them, including the name of a delegation; text of owner mails without addresses, phone numbers, links and IBAN; documents the admin uploads. For the admin also owner codes and names of agents. Not sent: street address of a property (the admin sees it on the screen, added in the browser), client name and contact, names of delegates.
Before real use the client should check the data processing terms of the AI service (Swiss data protection act, NDA).

## Limits of this version
- Not built, because the business function is missing: buyback, signatures, price suggestions. The switches exist and are locked.
- No Excel files (save as CSV or PDF).
- "Stop" ends the answer on the screen. The server may finish it in the background.
- A visitor without a login gets links to pages, no AI: the platform is private.
- Conversations are private; the admin sees only counts.
