# Implementation Plan

Phase 1 Audit — DONE (this docs set).
Phase 2 Global design system — DONE: button tokens (primary gold→black, secondary white→black), focus-visible, SpecGrid as spec standard, one-line buttons, Poppins/Mulish.
Phase 3 Master listing screen — DONE: unified PropertyCard (grid/list variants), hierarchy town→name→address→specs→See Details(gold), filter labels (Bedrooms/Bathrooms/Maximum Guests/Select Location=All), property-type checkboxes (multi), 1–25 numeric inputs, badges removed, count row deduped, view toggle inline on mobile. **Awaiting client approval before Phase 4 rollout.**
Phase 4 Global application — apply approved card/typography to home category pages, admin tables, agent pages (partially done via SpecGrid adoption).
Phase 5 Functional — PENDING ITEMS: desktop left-rail filters, favorites separate from wishlist (new table + UI), waitlist on reserved properties, public request-booking path (needs auth decision), High Demand rule, URL-param persistence hardening, Request Price button on cards.
Phase 6 Testing — build green on every commit; manual role tests; see QA_REPORT.md.
