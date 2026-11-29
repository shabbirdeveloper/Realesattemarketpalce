# Client Feedback — Meeting 29 Nov 2026

Source: client review meeting. Grouped by theme; status tracked in IMPLEMENTATION_CHECKLIST.md.

## Brand & design system
- Only three brand colors: Black, Gold (#B8924A), White. No extra decorative colors/gradients.
- Primary button: gold bg / white text → hover black bg / white text.
- Secondary button: white bg / black text → hover black bg / white text.
- Every clickable element needs a clear hover/selected state; keyboard focus visible.

## Typography
- Biggest weakness per client. Reduce oversized fonts; standardize headings, body, line-heights, weights.
- Consistent spacing heading↔description, name↔address. Pixel-level consistency.

## Homepage / categories
- Category hierarchy: "Apartments / 301 Listings / View All Listings" — no "Properties Available", no repeated labels.
- All counts must come from the database (they do — see QA_REPORT).

## Search & filters
- One reusable search; selected location must persist to results page; filters persist across grid/list switch and refresh (URL params).
- Desktop: filters left, results right (future enhancement — currently top panel). Mobile: compact drawer.
- Property types = checkboxes, multi-select.
- Labels: "Bedrooms", "Bathrooms" (not Washrooms), "Maximum Guests", "Select Location" (default All).
- Bedrooms up to 25, compact numeric inputs.

## Cards & views
- ONE PropertyCard component, grid + list variants, identical content. (DONE)
- Hierarchy: image → town → name → street+postcode (authorised users only) → specs → See Details.
- See Details: gold bg, white text, black on hover. (DONE)
- Remove Available/WEF-RENTAL/Featured badges from cards. (DONE)

## Property detail
- Name, address beneath heading, gallery, specs with icons, description BELOW essential info. (description moved — DONE)

## Actions & icons
- Grouped actions with tooltips: Favorites (star) separate from Wishlist (heart), Delegation, Request Booking, Download, Request Price. (Favorites-as-separate-feature: PENDING client data model confirmation)

## Pricing
- Remove "Price for Agents" label (DONE — price chip simply hidden for public).
- Hide rent/rent-change info temporarily; enforce server-side authorization (RLS already hides agent pricing fields; see QA_REPORT).

## Availability / bookings
- No "Available" badges; statuses only when meaningful (Reserved/Booked/Sold Out/High Demand).
- Waitlist for reserved-but-unpaid properties. (PENDING — needs business rules sign-off)
- Individual "Request Book" without forcing delegation knowledge on customer. (Request Book button added; public users get agent-register prompt per current authorization model — flagged as CONFLICT below)

## Navigation
- Agent functions in main header after login (already the case), informational links in footer, one site identity.

## Conflicts needing client confirmation
1. Card shows street address, but standing rule = street numbers admin-only. Current compromise: address only for authorised (agent/admin) users.
2. "Listings" wording: keep on category counts, removed elsewhere — confirm final terminology.
3. Public "Request Booking" without agent signup contradicts current auth model (agents-only booking). Needs decision on a public enquiry path.
4. Favorites vs Wishlist as two separate lists — needs DB table + UX approval.
