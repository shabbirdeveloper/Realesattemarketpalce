# QA Report — 30 Nov 2026

- Production build: PASS (vite, after every change in this batch).
- Import check: all SpecGrid/PropertyCard usages verified (`grep` sweep) — no undefined-component regressions.
- Counts: live DB query → 468 properties; homepage chips + listings header use the same dataset (getAllProperties), no fabricated numbers.
- Pricing auth: public users — no price chip rendered, and agent pricing was already excluded for anon via Supabase RLS (verified earlier via anon REST probes). Not CSS-hiding only.
- Search persistence: home → /listings via URL params incl. location; grid/list toggle is client state (filters untouched).
- Mobile: zoom locked, overflow-x hidden ≤1023px, bottom tab bar portal-pinned; listing header compact; card text no-wrap.
- Known gaps (not regressions): left-rail filters, favorites split, waitlist, High Demand, Request Price UI — see checklist.
