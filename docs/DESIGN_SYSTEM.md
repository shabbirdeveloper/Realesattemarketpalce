# Rebook Design System (v1)

## Colors (only three)
- Charcoal/Black `#1A1A1A` (tailwind: charcoal)
- Gold `#B8924A` (tailwind: gold)
- White / Cloud `#EFECE5` surface (cloud) + `#FBF9F4` card
No other hues. Emerald/red/amber are reserved for system status only (success/error/warning chips in portals).

## Typography
- Headings: Poppins (font-serif token). Body: Mulish.
- Scale: h1 2xl–5xl responsive · section h2 2xl–3xl · card title lg · body sm · labels 9–12px uppercase tracked.
- Labels pattern: `text-[9px] font-bold uppercase tracking-[0.22em] text-charcoal/45` (SpecGrid standard).

## Buttons (tokens in src/index.css)
- `.btn` base: rounded-full, px-5/7, py-3/3.5, text-sm bold, focus-visible gold outline.
- `.btn-gold` PRIMARY: gold → hover black. Use for See Details, Search, main CTAs.
- `.btn-outline` SECONDARY: white/black border → hover black bg white text.
- `.btn-primary` (charcoal) legacy — avoid in new work.

## Fields
- `.field-luxe`: white, rounded-xl, gold focus ring. Numeric filters: type=number 1–25.

## Cards
- `.card-luxe` + `SpecGrid` for all spec rows (label caps / gold icon / bold value).
- PropertyCard = single source of truth; `variant="grid" | "list"`.

## Icons
- lucide-react only, h-4/5 w-4/5, gold accent. Delegation uses /delegation-icon2.png (brand exception).

## Interaction
- Hover: black/white inversion. Focus: 2px gold outline. Active nav: charcoal text + gold underline.
