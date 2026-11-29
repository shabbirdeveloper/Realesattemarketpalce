# Implementation Checklist

| # | Requirement | Page/Component | Priority | Status | Notes |
|---|---|---|---|---|---|
| 1 | Primary btn gold→black hover | index.css .btn-gold | P1 | DONE | already compliant |
| 2 | Secondary btn white→black hover | index.css .btn-outline | P1 | DONE | |
| 3 | Focus-visible gold outline | .btn | P1 | DONE | |
| 4 | One PropertyCard, grid+list variants | PropertyCard.jsx, ListingsPage | P1 | DONE | list markup removed |
| 5 | Card hierarchy incl. address | PropertyCard | P1 | DONE | address = authorised users only (conflict #1) |
| 6 | See Details gold button | PropertyCard | P1 | DONE | |
| 7 | Remove card badges (WEF-Rental/Featured/Available) | PropertyCard | P1 | DONE | featured flag kept in DB/admin |
| 8 | Remove "Price for agents" label | PropertyCard | P1 | DONE | price hidden for public |
| 9 | Filter labels Bedrooms/Bathrooms/Maximum Guests | ListingsPage, SearchBar, FilterFields | P1 | DONE | |
| 10 | Select Location default All | SearchBar, FilterFields | P1 | DONE | |
| 11 | Property type checkboxes multi-select | FilterFields + filterProperties | P1 | DONE | home quick-select stays single (compact) |
| 12 | Bedrooms/Bath/Guests 1–25 numeric | all filter UIs | P1 | DONE | |
| 13 | Counts from DB | home/listings | P1 | DONE (verified) | |
| 14 | Search persistence home→listings | SearchBar → URL params | P1 | DONE (existing) | grid/list switch keeps state |
| 15 | Description below essential info | PropertyDetailPage | P1 | DONE | |
| 16 | Request Booking single property | PropertyDetailPage Request Book | P1 | DONE (agent flow) | public path = conflict #3 |
| 17 | Agent nav in main header | Navbar | P1 | DONE (existing) | |
| 18 | Desktop filters left rail | ListingsPage | P2 | PENDING | layout rework |
| 19 | Favorites (star) separate from Wishlist | new table + UI | P2 | PENDING | needs approval |
| 20 | Waitlist on reserved | booking schema | P2 | PENDING | business rules |
| 21 | High Demand status | rule/engine | P3 | PENDING | needs data rule |
| 22 | Request Price action | cards/detail | P2 | PENDING | price_requests exists server-side |
| 23 | Tooltips on all action icons | global | P2 | PARTIAL | wishlist done |
| 24 | Centralized UI labels | content layer | P3 | PENDING | no CMS without approval |
