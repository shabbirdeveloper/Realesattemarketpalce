import { holdFor, useMyBookings } from "../hooks/useMyBookings.js";
import { WEEK_NIGHTS, chf, rentOf } from "../utils/homes.js";
import { SHAPES } from "./PropertyIcons.jsx";
import { ensuiteText, floorFact } from "../utils/rooms.js";
import DelegationIcon from "./DelegationIcon.jsx";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Heart, Pencil, MoreHorizontal, ExternalLink, Share2, Users } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { nearbyDistance } from "./SpecGrid.jsx";
import { useSaved } from "../context/SavedContext.jsx";
import { imgUrl } from "../utils/media.js";
import { displayAddress } from "../utils/address.js";
import AddToDelegationButton from "./AddToDelegationButton.jsx";
import StageBadge, { Gem } from "./StageBadge.jsx";
import ReportPropertyButton from "./ReportPropertyButton.jsx";
import { useFullAccess } from "./AgentLock.jsx";
import { usePdfFormat } from "./PdfFormatPicker.jsx";

/**
 * Property card — "Rebook preview 30" design.
 * Photo (status tag, heart, Book · Delegation · PDF · More on the photo) →
 * name + stay dates → address · type → bedrooms / bathrooms / guests →
 * lift / parking → walking and driving time to the Congress Centre and Promenade.
 * variant="grid" (default) or "list" (photo on the left on wider screens).
 * stage (1–4) shows the delegation process instead of the travel times footer.
 */
const STAGES = ["Selected", "Offered", "Reserved", "Booked"];
const COMMERCIAL = ["Commercial", "Office", "Event Space", "Restaurant", "Shop", "Spa"];
const DATES = "16 – 23 Jan 2027";

/* small line icons, same weight as the v30 design */
const I = ({ d, className = "h-[21px] w-[21px]" }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);
const ICON = {
  bed: SHAPES.bed,
  bath: SHAPES.bath,
  guests: <><circle cx="9" cy="8" r="3.2" /><path d="M3 20c.5-3.6 2.8-5.5 6-5.5s5.5 1.9 6 5.5M16 4.8a3.2 3.2 0 0 1 0 6.3M18 14.6c1.8.6 2.8 2.4 3 5.4" /></>,
  size: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  walk: SHAPES.walk,
  car: SHAPES.car,
  floor: SHAPES.floor,
  lift: SHAPES.lift,
  parking: SHAPES.park,
  pdf: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M12 11v6M9.5 14.5 12 17l2.5-2.5" /></>,
};

/** "≈26 min" style times from a km value. */
const minutes = (km) => {
  const v = parseFloat(String(km || "").replace(",", "."));
  if (!v || Number.isNaN(v)) return null;
  return { walk: `${Math.max(1, Math.round(v * 12))} min`, drive: `${Math.max(1, Math.round(v * 2))} min` };
};

function DistRow({ name, km }) {
  const t = minutes(km);
  return (
    <span className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2.5">
      <span className="min-w-0">
        <b className="block truncate text-[15px] font-semibold leading-[1.3] text-charcoal">{name}</b>
        <small className="block text-sm leading-[1.35] text-[#4b4740]">{km ? String(km).replace(/≈\s*/g, "") : "—"}</small>
      </span>
      {t ? (
        <>
          <span className="flex items-center gap-1.5 text-[15px] text-charcoal" role="img" aria-label={`Walking: about ${t.walk}`}>
            <I d={ICON.walk} className="h-[21px] w-[21px] text-[#765920]" /><em className="font-semibold not-italic">{t.walk}</em>
          </span>
          <span className="flex items-center gap-1.5 text-[15px] text-charcoal" role="img" aria-label={`By car: about ${t.drive}`}>
            <I d={ICON.car} className="h-[21px] w-[21px] text-[#765920]" /><em className="font-semibold not-italic">{t.drive}</em>
          </span>
        </>
      ) : <span className="col-span-2" />}
    </span>
  );
}

/** "…" menu on the photo: open, share, report, edit (admin). */
function MoreMenu({ property, isAdmin }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const share = async () => {
    const url = `${window.location.origin}/property/${property.slug}`;
    try {
      if (navigator.share) await navigator.share({ title: property.title, url });
      else await navigator.clipboard.writeText(url);
    } catch { /* cancelled */ }
    setOpen(false);
  };
  const item = "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-charcoal hover:bg-[#f3ead7]";
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-label={`All actions: ${property.title}`} aria-expanded={open}
        className="grid h-11 w-11 place-items-center rounded-full bg-[#fcfbf7] text-charcoal shadow-[0_3px_14px_#0003] transition hover:scale-105">
        <MoreHorizontal className="h-5 w-5" />
      </button>
      {open && (
        <div className="absolute bottom-[52px] right-0 z-20 w-52 rounded-2xl border border-[#e0dbd0] bg-[#fcfbf7] p-1.5 shadow-[0_18px_50px_#1a1a1a26]">
          <Link to={`/property/${property.slug}`} className={item}><ExternalLink className="h-4 w-4 text-[#765920]" /> Open property</Link>
          <button type="button" onClick={share} className={item}><Share2 className="h-4 w-4 text-[#765920]" /> Share</button>
          {isAdmin && <Link to={`/property/${property.slug}?edit=1`} className={item}><Pencil className="h-4 w-4 text-[#765920]" /> Edit (admin)</Link>}
          <div className="px-3 py-2.5"><ReportPropertyButton property={property} variant="link" className="!text-sm !text-charcoal" /></div>
        </div>
      )}
    </div>
  );
}

/** plain: without its own frame (inside a booking). stay: the booked dates instead of price and week. */
export default function PropertyCard({ property, variant = "grid", stage = null, plain = false, stay = "" }) {
  const { isSaved, toggleSaved } = useSaved();
  const { full } = useFullAccess();
  const { role } = useAuth();
  const navigate = useNavigate();
  const [pickFormat, pdfPicker] = usePdfFormat();
  const isAdmin = role === "admin";
  const saved = isSaved(property.id);
  const list = variant === "list";
  const p = property;
  const floor = floorFact(p), rent = rentOf(p), free = !["reserved", "sold", "booked"].includes(p.stage);
  // "Hotel Europe, Executive Suite with 1 Bedroom" shows the hotel first and the suite below it
  const cut = (p.title || "").length > 24 ? p.title.indexOf(", ") : -1, name = cut > 3 ? p.title.slice(0, cut) : p.title || "", unit = cut > 3 ? p.title.slice(cut + 2) : "";
  const commercial = COMMERCIAL.includes(p.propertyType);
  const n = (v) => (Number(v) > 0 ? Number(v) : 0);
  const congress = nearbyDistance(p.nearbyPlaces, "congress") || p.distanceFromCityCenter;
  const promenade = nearbyDistance(p.nearbyPlaces, "promenade");

  // lift / parking: known yes, known no, or still to be added
  const amen = (p.amenities || []).map((x) => String(x).toLowerCase());
  const hasAmen = amen.length > 0;
  const lift = amen.some((x) => /elevator|^lift$|passenger lift/.test(x)) ? true : hasAmen ? false : null;
  const park = p.parking
    ? !/^(no|none|keine?|nein|-|–|—)\b/i.test(String(p.parking).trim())
    : amen.includes("parking") ? true : hasAmen ? false : null;

  const address = full ? displayAddress(p.address || "", isAdmin) || p.location : p.location;
  const sub = [address, p.propertyType].filter(Boolean).join(" · ");
  const facts = commercial
    ? [[ICON.guests, n(p.maxGuests) || "—", "Capacity"], [ICON.size, p.size || "—", "Size"]]
    : [[ICON.bed, n(p.bedrooms), n(p.bedrooms) === 1 ? "Bedroom" : "Bedrooms"],
       [ICON.bath, n(p.bathrooms), n(p.bathrooms) === 1 ? "Bathroom" : "Bathrooms", ensuiteText(p)],
       [ICON.guests, n(p.maxGuests ?? p.bedrooms), n(p.maxGuests ?? p.bedrooms) === 1 ? "Guest" : "Guests"]];
  const noFacts = !commercial && !n(p.bedrooms) && !n(p.bathrooms);
  const hold = holdFor(useMyBookings(), p.id), canBook = !hold && !["reserved", "sold", "booked"].includes(p.stage) && role !== "vendor";

  const pdf = async (e) => {
    e.preventDefault();
    const fmt = await pickFormat(p.title);
    if (fmt) navigate(`/brochure/${p.slug}?download=1&format=${fmt}`);
  };

  const chip = (known, icon, yes, no, todo) => (
    <span className={`inline-flex items-center gap-1.5 rounded-full py-[5px] pl-2 pr-[11px] text-sm font-semibold ${
      known === null ? "border border-dashed border-[#cfc6b5] text-[#6b665c]"
        : known ? "border border-[#cfe3d7] bg-[#e6f2ec] text-[#14573a]" : "border border-[#e0dbd0] bg-[#f1ece2] text-[#6b665c]"}`}>
      <I d={icon} className="h-4 w-4" />{known === null ? todo : known ? yes : no}
    </span>
  );

  const photo = (
    <div className={`relative rounded-[20px] bg-[#e7e2d7] ${list ? `aspect-[4/3] sm:shrink-0 ${plain ? "sm:w-[280px] sm:self-start" : "sm:aspect-auto sm:w-[340px]"}` : "aspect-[429/408]"}`}>
      <Link to={`/property/${p.slug}`} className="block h-full overflow-hidden rounded-[20px]" tabIndex={-1} aria-hidden="true">
        {p.gallery?.[0] && (
          <img src={imgUrl(p.gallery[0], 800)} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]" />
        )}
      </Link>

      {/* status (+ Rare find, admin Edit) */}
      <div data-tags className="absolute left-3 top-3 flex flex-col items-start gap-1.5">
        {p.stage && <StageBadge stage={p.stage} id={p.id} />}
        {p.rareFind && (
          <span title="Rare find! This place is usually booked"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#fcfbf7] px-2.5 py-1 text-[12px] font-bold text-[#5f4717] shadow-soft">
            <Gem className="h-[15px] w-[15px]" /> Rare find
          </span>
        )}
        {isAdmin && (
          <Link to={`/property/${p.slug}?edit=1`} title="Edit property (admin)"
            className="flex items-center gap-1 rounded-full bg-charcoal/85 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur transition hover:bg-gold">
            <Pencil className="h-3 w-3" /> Edit
          </Link>
        )}
      </div>

      {/* heart */}
      <button type="button" onClick={() => toggleSaved(p.id)} aria-pressed={saved}
        aria-label={saved ? `Remove ${p.title} from the wishlist` : `Save ${p.title} to the wishlist`}
        className="absolute right-2.5 top-2.5 grid h-11 w-11 place-items-center rounded-full bg-[#fcfbf7] text-charcoal shadow-[0_3px_14px_#0003] transition hover:scale-105">
        <Heart className={`h-5 w-5 ${saved ? "fill-[#c8283c] text-[#c8283c]" : ""}`} />
      </button>

      {/* delegation: 1 person per bedroom */}
      {stage && n(p.bedrooms) > 0 && (
        <span className="absolute bottom-3.5 left-3.5 flex items-center gap-1 rounded-full bg-charcoal/85 px-2.5 py-1 text-xs font-bold text-white backdrop-blur">
          <Users className="h-3.5 w-3.5 text-gold" /> {p.bedrooms} {n(p.bedrooms) === 1 ? "person" : "persons"}
        </span>
      )}

      {/* Book · Delegation · PDF · More */}
      {!plain && <div className="absolute bottom-2.5 right-2.5 flex items-center gap-2">
        {canBook && (
          <AddToDelegationButton property={p} variant="custom" requestBook label={`Request booking: ${p.title}`}
            className="h-11 rounded-full bg-gold px-[18px] text-[15px] font-bold text-charcoal shadow-[0_3px_14px_#0003] transition hover:bg-[#c7a25c]">
            Book
          </AddToDelegationButton>
        )}
        <AddToDelegationButton property={p} variant="custom" label={`Add to a delegation: ${p.title}`}
          className="grid h-11 w-11 place-items-center rounded-full bg-[#fcfbf7] text-[#1d5c4a] shadow-[0_3px_14px_#0003] transition hover:bg-[#1d5c4a] hover:text-white">
          <DelegationIcon className="h-[22px] w-[22px]" />
        </AddToDelegationButton>
        {full && (
          <button type="button" onClick={pdf} aria-label={`Download PDF: ${p.title}`}
            className="grid h-11 w-11 place-items-center rounded-full bg-[#fcfbf7] text-[#765920] shadow-[0_3px_14px_#0003] transition hover:scale-105">
            <I d={ICON.pdf} className="h-5 w-5" />
          </button>
        )}
        <MoreMenu property={p} isAdmin={isAdmin} />
      </div>}
    </div>
  );

  const body = (
    <div className={`flex min-w-0 flex-1 flex-col px-2 ${list ? "pt-5 sm:pl-6 sm:pt-2" : "pt-5"}`}>
      {/* design 40: the name has the first row for itself, then the address beside price, dates and nights */}
      <div className="v35"><div className="cbig !pt-0"><div className="chead">
        <strong title={p.title} style={{ "--n": name.length }}><Link to={`/property/${p.slug}`} className="hover:underline">{name}</Link></strong>
        <span className="crow2">
          <span className="caddr">{unit && <b className="cunit">{unit}</b>}{p.vendorCode && <span title={`Vendor code: ${p.vendorCode}`} className="mr-2 inline-block rounded-md bg-charcoal px-1.5 py-0.5 align-[2px] text-[10px] font-bold uppercase tracking-wide text-white">{p.vendorCode}</span>}{sub}</span>
          <span className="cside">
            {!stay && full && free && (rent ? <span className="cpr"><b>{chf(rent)}</b></span> : <span className="cpr none">Price on request</span>)}
            {(free || stay) && <span className="dates">{stay || DATES}</span>}
            {!stay && full && free && rent && <span className="cnt">{WEEK_NIGHTS} nights + VAT</span>}
          </span>
        </span>
      </div></div></div>
      {p.notice && <p className="mt-1.5 text-[14.5px] font-semibold text-[#8f5a0a]">{p.notice}</p>}

      {noFacts ? (
        <p className="mt-[18px] border-t border-[#e0dbd0] pt-[18px] text-[16.5px] text-[#4b4740]">Bedrooms, bathrooms and dates to come</p>
      ) : (
        <>
          <div className={`mt-[18px] grid border-t border-[#e0dbd0] pt-[18px] ${facts.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
            {facts.map(([icon, value, label, sub], k) => (
              <span key={label} className={`min-w-0 text-[15px] font-medium leading-[1.3] text-[#4b4740] ${k ? "border-l border-[#e0dbd0] pl-3.5" : ""}`}>
                <span className="mb-[5px] flex items-center gap-[9px] text-charcoal">
                  <I d={icon} className="h-[23px] w-[23px] shrink-0 text-[#765920]" />
                  <b className="truncate text-xl font-bold leading-6">{value}</b>
                </span>
                {label}
                {sub && <span className="block text-[13px] font-normal text-[#6b665c]">{sub}</span>}
              </span>
            ))}
          </div>
          {!commercial && (
            <div className="mt-3 flex flex-wrap gap-2">
              {chip(lift, ICON.lift, "Lift", "No lift", "Lift to add")}
              {floor && chip(true, ICON.floor, floor.key === "floorNumber" ? floor.report : floor.value)}
              {chip(park, ICON.parking, "Parking", "No parking", "Parking to add")}
            </div>
          )}
        </>
      )}

      {stage ? (
        <div className="mt-[18px] border-t border-[#e0dbd0] pt-[18px]" aria-label={`Status: ${STAGES[stage - 1]}`}>
          <div className={`flex w-full items-center justify-center rounded-full py-2.5 text-sm font-bold ${
            stage === 4 ? "bg-emerald-600 text-white" : stage === 3 ? "bg-charcoal text-white" : stage === 2 ? "bg-gold text-white" : "border border-charcoal/15 bg-white text-charcoal"}`}>
            {STAGES[stage - 1]}
          </div>
          <div className="mt-2 grid grid-cols-4 gap-1.5">
            {STAGES.map((t, i) => (
              <div key={t} className="text-center">
                <div className={`h-1 rounded-full ${i < stage ? (stage === 4 ? "bg-emerald-600" : "bg-gold") : "bg-charcoal/10"}`} />
                <span className={`mt-1 block text-[10px] font-semibold ${i + 1 === stage ? "text-charcoal" : "text-charcoal/40"}`}>{t}</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="mt-[18px] grid gap-3.5 border-t border-[#e0dbd0] pt-[18px]">
          <DistRow name="Congress Centre" km={congress} />
          <DistRow name="Promenade" km={promenade} />
        </div>
      )}
    </div>
  );

  return (
    <article
      className={`group relative flex ${plain ? "" : "h-full"} ${plain ? "" : "rounded-[26px] border border-[#e0dbd0] bg-[#fcfbf7] p-3 pb-5 shadow-[0_1px_2px_#281e0a0a,0_8px_24px_-14px_#281e0a2e] transition hover:shadow-[0_1px_2px_#281e0a0a,0_18px_40px_-16px_#281e0a40]"} ${
        list ? "flex-col sm:flex-row" : "flex-col"}`}
    >
      {pdfPicker}
      {photo}
      {body}
    </article>
  );
}
