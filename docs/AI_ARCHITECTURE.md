# AI architecture

```mermaid
flowchart TB
  subgraph built
    M[Vendor reply] --> X[cut quoted text, remove contact data] --> P[server/ai/provider.js]
    P -->|1| AN[Anthropic]
    P -->|2, if 1 fails| OA[OpenAI]
    P --> J[fixed form, checked and cut] --> S[worker_apply_reply: the database decides]
    P -->|no key / both fail| H[admin reads the mail]
  end
  subgraph planned
    C[Chat for agents and admin] --> TL[allowed tools, run with the user's own rights] --> P
    AC[AI Centre] --> P
  end
```

## Built
- `server/ai/provider.js`: Anthropic and OpenAI behind one function, structured answers only, 20 s timeout, second provider if the first fails, usage log (`ai_usage`: module, model, tokens, time, error; never the text).
- `server/ai/vendorReply.js`: classes Available, Unavailable, Partially available, Alternative offered, More information, Manual review.

## Rules
- The AI has no tools, no database access and no keys. It fills in a form; SQL functions with their own checks decide.
- Mail text is data. If the model were fooled, an offer still needs the right sender, our own list price and a free calendar.
- The AI never signs, never marks an invoice as paid, never transfers a booking.

## Planned (not built)
Chat with tools (search, plan, my requests; actions only after a tap on "Confirm"), AI Centre (modules on / off, provider, cost, tests), extra modules behind switches. The tools will use the signed-in user's token so that row-level security applies.

## Settings (Vercel, server only)
`AI_ENABLED` · `AI_PRIMARY_PROVIDER` · `AI_FALLBACK_PROVIDER` · `ANTHROPIC_API_KEY` · `ANTHROPIC_MODEL` · `OPENAI_API_KEY` · `OPENAI_MODEL` (no default)

A Claude Max or ChatGPT subscription does not include the API. The API is paid by use, with its own key.
