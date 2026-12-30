import { FourParts } from "../components/v40/BookingFlow.jsx";
import { usePhotos } from "../components/v40/PhotoViewer.jsx";
import { InfoTable, PriceIncludes, weekAmounts } from "../components/v40/PropertyFacts.jsx";
import { holdFor, useMyBookings } from "../hooks/useMyBookings.js";
import { STATES, chf2, stateOf, stayOf } from "../utils/bookings.js";
import { chf } from "../utils/homes.js";
import Ic from "../components/v35/Ic.jsx";
import DelegationIcon from "../components/DelegationIcon.jsx";
import { cloneElement, useState, useEffect, useRef } from "react";
import { useParams, Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Wallet as WalletIcon,
  CalendarDays,
  Users,
  Share2,
  Pencil,
  Heart,
  Download,
  Navigation,
  Check,
  LayoutGrid,
  Lock,
  UserRound,
  Phone,
  Mail,
  ShieldCheck,
  FileDown,
} from "lucide-react";
import { InlineProvider, useInline, Ed } from "../components/admin/InlineEditor.jsx";
import { BathIcon, BedIcon, CarIcon, FloorIcon, LiftIcon, ParkingIcon, WalkIcon, iconForWord } from "../components/PropertyIcons.jsx";
import { EnsuiteLine, FloorPlace } from "../components/FloorFields.jsx";
import { floorFact } from "../utils/rooms.js";
import { propertyTypes } from "../data/sampleProperties.js";
import { ACTIVE_LOCATIONS } from "../config/locations.js";
import { useAuth } from "../context/AuthContext.jsx";
import PropertyCard from "../components/PropertyCard.jsx";
import { useProperty, useProperties } from "../hooks/useProperties.js";
import { useSaved } from "../context/SavedContext.jsx";
import AddToDelegationButton from "../components/AddToDelegationButton.jsx";
import ReportPropertyButton from "../components/ReportPropertyButton.jsx";
import CheckAvailabilityButton from "../components/CheckAvailabilityButton.jsx";
import PropertyLocationMap from "../components/PropertyLocationMap.jsx";
import { usePdfFormat } from "../components/PdfFormatPicker.jsx";
import AgentLock, { useFullAccess } from "../components/AgentLock.jsx";
import StageBadge, { STAGE, Gem, RARE_TEXT } from "../components/StageBadge.jsx";
import { NEXT_WEF } from "../services/propertyFlags.js";
import { nearbyDistance, congressTravel } from "../components/SpecGrid.jsx";
import { displayAddress, addressExtra } from "../utils/address.js";
import { imgUrl, imgLabel } from "../utils/media.js";

/* ============================================================
   Property page — "Version C" layout:
   full-bleed cover · facts band · photo grid · status steps ·
   content + sticky booking card · room by room · map · agent ·
   more in Davos. Phones: swipeable cover, title sheet, bottom bar.
   ============================================================ */

const CHECK_IN = "16 Jan 2027";
const CHECK_OUT = "23 Jan 2027";
const NIGHTS = 7;
// v30 sequence: 1 Available → 2 Offered → 3 Reserved → 4 Sold out
const STEPS = ["available", "offered", "reserved", "sold"];
const STEP_OF = { high_demand: "available", booked: "sold" }; // live statuses → their step
const STEP_TEXT = {
  available: "Free. No offer sent yet.",
  high_demand: "In demand — at least one agent has added it to a delegation.",
  offered: "Offered to a client, not yet Reserved.",
  reserved: "A client has committed. Payment pending.",
  sold: "Fully sold. Payment received.",
  booked: "Booked — payment received. This property is taken.",
  next: `Open for booking for the ${NEXT_WEF} WEF.`,
};
const isPOR = (price) => !price || /on request/i.test(price);

/* ---------- small pieces ---------- */
const Tool = ({ children, ...p }) => (
  <button
    type="button"
    {...p}
    className="grid h-[46px] w-[46px] place-items-center rounded-full bg-[#fcfbf7] text-charcoal shadow-[0_2px_10px_#0003] transition hover:scale-105"
  >
    {children}
  </button>
);

const Dash = () => <span className="font-medium text-charcoal/40">—</span>;
function Rows({ rows }) {
  return (
    <dl>
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-5 border-b border-[#e0dbd0] py-[15px] last:border-0">
          <dt className="text-charcoal/60">{k}</dt>
          <dd className="text-right font-semibold">{v?.props?.k ? cloneElement(v, {}, v.props.children || <Dash />) : v || <Dash />}</dd>
        </div>
      ))}
    </dl>
  );
}

const Block = ({ title, children, id }) => (
  <div id={id} className="border-t border-[#e0dbd0] pt-12 first:border-0 first:pt-0">
    {title && <h2 className="mb-[22px] text-[clamp(24px,2.6vw,34px)] font-bold tracking-[-0.025em]">{title}</h2>}
    {children}
  </div>
);

/** Admin: turn the values on this page into fields (no other page opens). */
function EditButton({ ready }) {
  const c = useInline();
  if (c?.on) return <span className="flex h-[46px] items-center rounded-full bg-gold px-4 text-sm font-bold text-charcoal">Editing</span>;
  return (
    <button type="button" onClick={c?.open} disabled={!ready} title="Edit on this page (admin)"
      className="flex h-[46px] items-center gap-1.5 rounded-full bg-charcoal px-4 text-sm font-bold text-white shadow-[0_2px_10px_#0003] transition hover:bg-gold disabled:opacity-60">
      <Pencil className="h-4 w-4" /> Edit
    </button>
  );
}
/** Shown while editing, also when the value is still empty. */
/** One fact with an icon in the green band. */
const IconFact = ({ icon: Icon, v, t }) => (
  <div className="min-w-0">
    <Icon className="mb-1.5 h-7 w-7 text-[#f1dcae]" strokeWidth={1.5} />
    <b className="block text-[17px] font-bold leading-tight text-[#f1dcae]">{v || "–"}</b>
    <span className="text-[13px] text-[#dbe6e0] md:text-[15px]">{t}</span>
  </div>
);
/** The sign of a room, when the icon set has one for its name. */
const RoomIcon = ({ name }) => { const Icon = iconForWord(name); return Icon ? <Icon className="mb-3 h-9 w-9 text-[#765920]" /> : null; };
const WhenEditing = ({ children, or = null }) => (useInline()?.on ? children : or);
const WhenEditingNot = ({ children }) => (useInline()?.on ? null : children);
const TOWN_OPTIONS = ACTIVE_LOCATIONS.slice(1);

/* ============================================================ */
/** Check the availability, or open the booking when this home is already reserved for the agent. */
function MainButton({ hold, ...x }) {
  return hold ? <Link to={`/booking/${hold.id}`} className={`${x.buttonClassName} ${x.className || ""}`}>Open booking</Link> : <CheckAvailabilityButton {...x} />;
}

export default function PropertyDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [pickFormat, pdfPicker] = usePdfFormat(); // Landscape / Portrait (mobile) choice
  const { property, loading, error, complete, patch } = useProperty(slug);
  const [query] = useSearchParams();
  const { properties: allProperties } = useProperties();
  const { isSaved, toggleSaved } = useSaved();
  const { user, role } = useAuth();
  const { full } = useFullAccess();
  const [shot, setShot] = useState(0);
  const trackRef = useRef(null);
  const coverRef = useRef(null);
  const mine = useMyBookings();
  const { view: viewPhotos, ui: photoUi } = usePhotos();
  const [compact, setCompact] = useState(false); // v28: slim title bar once the cover scrolls away

  useEffect(() => { setShot(0); }, [slug]);
  useEffect(() => {
    const on = () => {
      const el = coverRef.current;
      setCompact(!!el && el.getBoundingClientRect().bottom < 120);
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [slug, loading]);

  if (loading) {
    return <div className="container-luxe py-32 text-center text-charcoal/50">Loading property…</div>;
  }
  if (!property && error) {
    // the server did not answer (not the same as "this property does not exist")
    return (
      <div className="container-luxe py-32 text-center">
        <h1 className="text-3xl font-semibold text-charcoal">Couldn’t load this property</h1>
        <p className="mt-3 text-charcoal/60">The server did not respond. Please check your connection and try again.</p>
        <p className="mt-2 text-xs text-charcoal/40">Details: {String(error?.message || error?.code || error)}</p>
        <button type="button" onClick={() => window.location.reload()} className="btn-primary mt-8">Try again</button>
      </div>
    );
  }
  if (!property) {
    return (
      <div className="container-luxe py-32 text-center">
        <h1 className="text-3xl font-semibold text-charcoal">Property not found</h1>
        <p className="mt-3 text-charcoal/60">This listing may have been removed or the link is incorrect.</p>
        <Link to="/listings" className="btn-primary mt-8">Back to Listings</Link>
      </div>
    );
  }
  // Guests see no property content at all — sign in first.
  if (!user) {
    return <div className="container-luxe py-16"><AgentLock /></div>;
  }

  const saved = isSaved(property.id);
  const listed = allProperties.find((p) => p.id === property.id);
  const stage = listed?.stage || "available";
  const rare = !!listed?.rareFind;
  const photos = full ? property.gallery : property.gallery.slice(0, 1);
  const cover = photos[0];
  const addr = displayAddress(property.address, role === "admin");
  const subAddr = addressExtra(addr, property.title) || property.location;
  const hold = holdFor(mine, property.id); // reserved or booked for this agent
  const week = full ? weekAmounts(property) : null; // the WEF week with cleaning, taxes and deposit
  const setLightbox = (start) => viewPhotos({ property: { ...property, gallery: photos, stage }, start });
  const priceText = full ? (isPOR(property.price) ? "Price on request" : property.price) : "Agents only";

  const congress = nearbyDistance(property.nearbyPlaces, "congress") || property.distanceFromCityCenter;
  const promenade = nearbyDistance(property.nearbyPlaces, "promenade");
  const travel = congressTravel(congress);
  // Lift and parking: from the parking field and the ticked amenities.
  // "No" only when amenities were filled in and the item is not among them.
  const amen = (property.amenities || []).map((x) => String(x).toLowerCase());
  const hasAmen = amen.length > 0;
  const floor = floorFact(property); // floor of an apartment or number of floors of a house; null = not entered
  const liftText = amen.some((x) => /elevator|^lift$|passenger lift/.test(x)) ? "Yes" : hasAmen ? "No" : null;
  const parkingText = property.parking || (amen.includes("parking") ? "Yes" : hasAmen ? "No" : null);

  const related = allProperties
    .filter((p) => p.id !== property.id && p.location === property.location)
    .concat(allProperties.filter((p) => p.id !== property.id))
    .filter((p, i, arr) => arr.findIndex((x) => x.id === p.id) === i)
    .slice(0, 3);

  // Room by room: first photo of each labelled room
  const rooms = [];
  for (const g of photos) {
    const l = imgLabel(g);
    if (l && !rooms.some((r) => r.label.toLowerCase() === l.toLowerCase())) rooms.push({ label: l, photo: g });
  }

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try { await navigator.share({ title: property.title, url }); } catch { /* cancelled */ }
    } else {
      navigator.clipboard?.writeText(url);
      alert("Link copied to clipboard");
    }
  };
  const downloadPdf = async () => {
    const fmt = await pickFormat(property.title);
    if (fmt) navigate(`/brochure/${property.slug}?download=1&format=${fmt}`);
  };

  const spec = [
    property.maxGuests ? `${property.maxGuests} guests` : null,
    property.bedrooms ? `${property.bedrooms} bedroom${property.bedrooms === 1 ? "" : "s"}` : null,
    property.bathrooms ? `${property.bathrooms} bath${property.bathrooms === 1 ? "" : "s"}` : null,
  ].filter(Boolean).join(" · ");

  const mapQuery = addr || `${property.location}, Switzerland`;

  return (
    <InlineProvider property={property} allowed={role === "admin" && complete} start={query.get("edit") === "1"} onSaved={patch}>
    <div className="-mt-[66px] pb-[150px] md:-mt-[92px] lg:pb-0">
      {pdfPicker}{photoUi}
      {/* ================= COMPACT TITLE BAR (after scrolling, v28) ================= */}
      <div
        className={`fixed inset-x-0 top-[58px] z-30 border-b border-[#e0dbd0] bg-[#fcfbf7]/95 backdrop-blur transition duration-200 md:top-[84px] ${
          compact ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-2 opacity-0"}`}
        aria-hidden={!compact}
      >
        <div className="mx-auto flex max-w-[1288px] items-center gap-3 px-4 py-2 md:px-6">
          {cover && <img src={imgUrl(cover, 200)} alt="" className="hidden h-10 w-10 shrink-0 rounded-lg object-cover sm:block" />}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-bold leading-tight text-charcoal md:text-base">{property.title}</p>
            <p className="truncate text-xs font-medium text-charcoal/60">{subAddr}</p>
          </div>
          <AddToDelegationButton property={property} variant="icon"
            className="!h-[42px] !w-[42px] !bg-[#1d5c4a] !text-white !shadow-none [&_img]:brightness-0 [&_img]:invert" />
          {full && (
            <button type="button" onClick={downloadPdf} aria-label="Download PDF" title="Download PDF"
              className="grid h-[42px] w-[42px] place-items-center rounded-full border border-[#e0dbd0] bg-white text-[#765920] transition hover:border-gold">
              <FileDown className="h-5 w-5" />
            </button>
          )}
          <button type="button" onClick={() => toggleSaved(property.id)} aria-pressed={saved}
            aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
            className="grid h-[42px] w-[42px] place-items-center rounded-full border border-[#e0dbd0] bg-white text-[#c8283c] transition hover:border-[#c8283c]">
            <Heart className={`h-5 w-5 ${saved ? "fill-[#c8283c]" : ""}`} />
          </button>
        </div>
      </div>

      {/* ================= COVER ================= */}
      <section ref={coverRef} className="relative h-[56svh] min-h-[320px] overflow-hidden bg-charcoal text-white md:h-[min(62vh,600px)] md:min-h-[430px]">
        {/* desktop: one big photo · phone: swipeable photos */}
        {cover && (
          <img src={imgUrl(cover, 2000)} alt={property.title} className="absolute inset-0 hidden h-full w-full cursor-zoom-in object-cover md:block" onClick={() => setLightbox(0)} />
        )}
        <div
          ref={trackRef}
          onScroll={(e) => setShot(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
          className="absolute inset-0 flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] md:hidden [&::-webkit-scrollbar]:hidden"
        >
          {photos.map((g, i) => (
            <button key={i} type="button" onClick={() => setLightbox(i)} className="h-full w-full flex-none snap-start">
              <img src={imgUrl(g, 1000)} alt={`${property.title}, photo ${i + 1}`} loading={i ? "lazy" : "eager"} className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(#0003,#0000_30%)] md:bg-[linear-gradient(rgba(20,19,17,.15)_30%,rgba(20,19,17,.88))]" />
        {photos.length > 1 && (
          <span className="absolute bottom-11 right-[18px] rounded-md bg-[#141311cc] px-2.5 py-1 text-[13px] font-semibold md:hidden">
            {shot + 1} / {photos.length}
          </span>
        )}

        {/* floating tools */}
        <div className="absolute inset-x-0 top-[76px] z-10 flex items-center gap-3 px-[18px] md:top-[108px] md:px-[max(24px,calc((100vw-1240px)/2))]">
          <Link to="/listings" aria-label="Back to all stays" className="grid h-[46px] w-[46px] place-items-center rounded-full bg-[#fcfbf7] text-charcoal shadow-[0_2px_10px_#0003] transition hover:scale-105">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <span className="flex-1" />
          {role === "admin" && <EditButton ready={complete} />}
          <ReportPropertyButton property={property} variant="icon" className="!h-[46px] !w-[46px] !bg-[#fcfbf7] shadow-[0_2px_10px_#0003]" />
          <Tool onClick={handleShare} aria-label="Share"><Share2 className="h-5 w-5" /></Tool>
          <Tool onClick={() => toggleSaved(property.id)} aria-pressed={saved} aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}>
            <Heart className={`h-5 w-5 ${saved ? "fill-[#c8283c] text-[#c8283c]" : ""}`} />
          </Tool>
        </div>

        {/* title on the photo (desktop) */}
        <div className="absolute inset-x-0 bottom-0 z-[2] hidden px-[max(24px,calc((100vw-1240px)/2))] pb-[60px] md:block">
          <p className="mb-3 flex flex-wrap items-center gap-2 text-[15px] font-bold">
            <StageBadge id={property.id} stage={stage} />
            WEF rental
            <Ed k="propertyType" as="select" options={propertyTypes} label="Type">{property.propertyType ? ` · ${property.propertyType}` : ""}</Ed>
            <Ed k="vendorCode" label="Vendor code" placeholder="Vendor code" className="w-28">{property.vendorCode ? ` · ${property.vendorCode}` : ""}</Ed>
          </p>
          <h1 className="max-w-[18ch] text-[clamp(44px,6.4vw,92px)] font-extrabold leading-[0.98] tracking-[-0.042em]">
            <Ed k="title" label="Name" className="w-[min(820px,80vw)] !text-[clamp(28px,3.6vw,52px)]">{property.title}</Ed>
          </h1>
          <p className="mt-3.5 text-[clamp(16px,1.5vw,20px)] font-medium"><Ed k="address" label="Address" placeholder="Street 1, 7270 Davos Platz" className="w-[min(560px,80vw)]">{subAddr}</Ed></p>
          <div className="mt-5 inline-block">
            <MainButton hold={hold} property={property} className="max-w-[420px]" buttonClassName="inline-flex items-center justify-center gap-2 rounded-full bg-gold font-bold text-charcoal transition hover:bg-[#c7a25c] px-11 py-4 text-base" />
          </div>
          {full && photos.length > 1 && <button type="button" onClick={() => setLightbox(0)} className="ml-2.5 inline-flex min-h-[48px] items-center gap-2 rounded-full border border-[#b5ad9d] bg-[#fcfbf7] px-5 text-sm font-semibold text-charcoal hover:border-charcoal"><LayoutGrid className="h-[17px] w-[17px]" />See all {photos.length} photos</button>}
        </div>
      </section>

      {/* ================= PHONE TITLE SHEET ================= */}
      <section className="relative z-[3] -mt-7 rounded-t-[28px] border-b border-[#e0dbd0] bg-cloud px-5 pb-6 pt-[26px] text-center md:hidden">
        <StageBadge id={property.id} stage={stage} className="mb-3.5" />
        <h1 className="mb-3 text-[32px] font-extrabold leading-tight tracking-[-0.03em]"><Ed k="title" label="Name" className="w-full text-center !text-[24px]">{property.title}</Ed></h1>
        <WhenEditing>
          <div className="mb-2 grid gap-2"><Ed k="address" label="Address" placeholder="Address" className="w-full" /><div className="flex gap-2"><Ed k="propertyType" as="select" options={propertyTypes} label="Type" className="flex-1" /><Ed k="vendorCode" label="Vendor code" placeholder="Vendor code" className="w-32" /></div></div>
        </WhenEditing>
        <p className="font-medium text-charcoal/60">
          {property.propertyType ? `Entire ${property.propertyType.toLowerCase()} · ` : ""}{subAddr}
        </p>
        {spec && <p className="font-medium text-charcoal/60">{spec}</p>}
      </section>

      {/* ================= FACTS BAND (v28: deep green, 6 facts) ================= */}
      <section className="bg-[#17392f] text-white">
        <div className="mx-auto grid max-w-[1288px] grid-cols-3 gap-x-4 gap-y-5 px-5 py-[22px] md:grid-cols-[repeat(auto-fit,minmax(118px,1fr))] md:gap-6 md:px-6 md:py-[26px]">
          {[
            [<Ed key="b" k="bedrooms" as="number" label="Bedrooms" className="w-20 !text-2xl">{property.bedrooms ?? "–"}</Ed>, property.bedrooms === 1 ? "Bedroom" : "Bedrooms", null, BedIcon],
            [<Ed key="c" k="bathrooms" as="number" label="Bathrooms" className="w-20 !text-2xl">{property.bathrooms ?? "–"}</Ed>, property.bathrooms === 1 ? "Bathroom" : "Bathrooms", <EnsuiteLine key="e" property={property} className="text-[12.5px] text-[#b9cbc2] md:text-[13.5px]" />, BathIcon],
            week && [<span key="p" className="whitespace-nowrap text-[clamp(18px,1.9vw,25px)] leading-[1.65] tracking-[-0.02em]">{chf(week.rent)}</span>, "Price, excl. taxes", null, WalletIcon],
            [<Ed key="g" k="maxGuests" as="number" label="Guests" className="w-20 !text-2xl">{property.maxGuests ?? "–"}</Ed>, "Guests", null, Users],
            [NIGHTS, `Nights, ${CHECK_IN.replace(" 2027", "")} – ${CHECK_OUT}`, null, CalendarDays],
          ].filter(Boolean).map(([v, t, sub, Icon]) => (
            <div key={t} className="min-w-0">
              <Icon className="mb-1.5 h-7 w-7 text-[#f1dcae]" strokeWidth={1.5} aria-hidden="true" />
              <b className="block text-[clamp(24px,3.2vw,40px)] font-extrabold leading-[1.1] tracking-[-0.04em] text-[#f1dcae]">{v}</b>
              <span className="text-[13px] leading-snug text-[#dbe6e0] md:text-[15px]">{t}</span>
              {sub}
            </div>
          ))}
          <IconFact icon={LiftIcon} v={liftText} t="Lift" />
          <FloorPlace property={property} className="w-full max-w-[150px] !text-[15px]" render={(t, v) => <IconFact icon={FloorIcon} v={v} t={t} />} />
          <IconFact icon={ParkingIcon} v={parkingText} t="Parking" />
        </div>
      </section>

      {/* this property is reserved or booked for the signed-in agent */}
      {hold && (
        <div className="v35 mx-auto max-w-[1288px] px-5 md:px-6">
          <Link className="mybk" to={`/booking/${hold.id}`}><Ic n="check" /><span><b>{stateOf(hold) === "booked" ? "Booked for you" : "Reserved for you"}: {stayOf(hold)}</b><small>{STATES[stateOf(hold)].t}. The contract{stateOf(hold) === "booked" ? " and the invoices are" : " is"} in this booking.</small></span><Ic n="right" /></Link>
          <FourParts r={hold} side="a" />
        </div>
      )}

      {/* ================= ACTION BAR (v30) ================= */}
      <div className="mx-auto max-w-[1288px] px-5 pt-6 md:px-6 md:pt-7">
        <div className="flex gap-2.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <MainButton hold={hold} property={property} className="flex-none" buttonClassName="inline-flex items-center justify-center gap-2 rounded-full bg-gold font-bold text-charcoal transition hover:bg-[#c7a25c] min-h-[48px] px-[26px] text-[15px]" />
          <AddToDelegationButton property={property} variant="custom" label="Add to delegation"
            className="inline-flex min-h-[48px] flex-none items-center gap-2 rounded-full border border-[#bfdccd] bg-[#e6f2ec] px-5 text-[15px] font-semibold text-charcoal transition hover:border-[#1d5c4a]">
            <DelegationIcon className="h-5 w-5 text-[#1d5c4a]" /> Add to delegation
          </AddToDelegationButton>
          {full && (
            <button type="button" onClick={downloadPdf}
              className="inline-flex min-h-[48px] flex-none items-center gap-2 rounded-full border border-[#e0dbd0] bg-[#fcfbf7] px-5 text-[15px] font-semibold text-charcoal transition hover:border-charcoal">
              <Download className="h-[18px] w-[18px] text-[#765920]" /> Download PDF
            </button>
          )}
          <button type="button" onClick={() => toggleSaved(property.id)} aria-pressed={saved}
            className="inline-flex min-h-[48px] flex-none items-center gap-2 rounded-full border border-[#e0dbd0] bg-[#fcfbf7] px-5 text-[15px] font-semibold text-charcoal transition hover:border-charcoal">
            <Heart className={`h-[18px] w-[18px] ${saved ? "fill-[#c8283c] text-[#c8283c]" : "text-[#c8283c]"}`} /> {saved ? "Saved" : "Wishlist"}
          </button>
          <button type="button" onClick={handleShare}
            className="inline-flex min-h-[48px] flex-none items-center gap-2 rounded-full border border-[#e0dbd0] bg-[#fcfbf7] px-5 text-[15px] font-semibold text-charcoal transition hover:border-charcoal">
            <Share2 className="h-[18px] w-[18px]" /> Share
          </button>
        </div>
      </div>

      {/* ================= PHOTO GRID (desktop) ================= */}
      {photos.length > 1 && (
        <div className="mx-auto hidden max-w-[1288px] px-6 md:block">
          <div className={`relative grid grid-rows-[250px_250px] gap-2.5 pt-10 ${photos.length < 5 ? "grid-cols-[2fr_1fr]" : "grid-cols-[2fr_1fr_1fr]"}`}>
            {photos.slice(0, photos.length < 5 ? 3 : 5).map((g, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setLightbox(i)}
                aria-label={`Open photo ${i + 1}`}
                className={`min-w-0 cursor-zoom-in overflow-hidden rounded-[20px] bg-mist ${i === 0 ? "row-span-2" : ""}`}
              >
                <img src={imgUrl(g, i === 0 ? 1400 : 700)} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 hover:scale-[1.03]" />
              </button>
            ))}
            <button
              type="button"
              onClick={() => setLightbox(0)}
              className="absolute bottom-4 right-4 inline-flex min-h-[42px] items-center gap-2 rounded-full border border-[#b5ad9d] bg-[#fcfbf7] px-[17px] text-sm font-semibold hover:border-charcoal"
            >
              <LayoutGrid className="h-[18px] w-[18px]" /> Show all {photos.length} photos
            </button>
          </div>
        </div>
      )}

      {/* ================= STATUS STEPS ================= */}
      <section className="mx-auto max-w-[1288px] px-5 pt-[26px] md:px-6 md:pt-12">
        {rare && (
          <p className="mb-3.5 rounded-[10px] bg-[#f3ead7] px-3 py-[9px] text-center text-sm font-semibold leading-snug">
            <Gem className="mr-2 inline h-[17px] w-[17px] align-[-3px]" />{RARE_TEXT}
          </p>
        )}
        <p className="mb-3.5 font-medium md:mb-[18px]">{STEP_TEXT[stage] || STEP_TEXT.available}</p>
        <ol className="grid grid-cols-4 overflow-hidden rounded-[20px] border border-[#e0dbd0]" aria-label="Status sequence">
          {STEPS.map((k, i) => (
            <li
              key={k}
              aria-current={k === (STEP_OF[stage] || stage) ? "step" : undefined}
              className={`px-1 py-2.5 text-center text-[12.5px] font-semibold leading-tight md:px-2 md:py-[13px] md:text-[13.5px] ${
                i ? "border-l border-[#e0dbd0]" : ""
              } ${k === (STEP_OF[stage] || stage) ? "bg-charcoal text-white" : "bg-mist text-charcoal/60"} ${stage === "next" ? "opacity-50" : ""}`}
            >
              <b className="block text-[17px]">{i + 1}</b>
              {STAGE[k].label}
            </li>
          ))}
        </ol>
      </section>

      {/* ================= CONTENT + BOOKING CARD ================= */}
      <section className="mx-auto grid max-w-[1288px] grid-cols-1 items-start gap-9 px-5 py-8 md:px-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-[88px] lg:py-[72px]">
        <div className="min-w-0 space-y-12">
          {!full ? (
            <AgentLock />
          ) : (
            <>
              {/* v30: walking and driving time first */}
              <WhenEditing>
                <Block title="Distances">
                  <div className="grid max-w-[560px] gap-3">
                    {[["km_congress", "Congress Centre"], ["km_promenade", "Promenade"]].map(([k, t]) => (
                      <label key={k} className="flex items-center justify-between gap-4 font-semibold">{t}<Ed k={k} label={t} placeholder="1.2 km" className="w-40 text-right" /></label>
                    ))}
                    <p className="text-[13px] text-[#8a8478]">Walking and driving times are worked out from the distance.</p>
                  </div>
                </Block>
              </WhenEditing>
              {(congress || promenade) && (
                <WhenEditingNot>
                <Block title="Distances">
                  <div className="grid max-w-[560px] gap-4">
                    {[["Congress Centre", congress], ["Promenade", promenade]].filter(([, km]) => km).map(([name, km]) => {
                      const t = congressTravel(km);
                      return (
                        <div key={name} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-6">
                          <span><b className="block text-[15px] font-semibold">{name}</b><small className="text-sm text-[#4b4740]">{String(km).replace(/≈\s*/g, "")}</small></span>
                          {t ? (
                            <>
                              <span className="flex items-center gap-2"><WalkIcon className="h-5 w-5 text-[#765920]" /><span className="leading-tight"><b className="block text-[15px]">{t.walk.replace("≈", "")}</b><small className="text-[13px] text-[#4b4740]">Walking</small></span></span>
                              <span className="flex items-center gap-2"><CarIcon className="h-5 w-5 text-[#765920]" /><span className="leading-tight"><b className="block text-[15px]">{t.drive.replace("≈", "")}</b><small className="text-[13px] text-[#4b4740]">By car</small></span></span>
                            </>
                          ) : <span className="col-span-2" />}
                        </div>
                      );
                    })}
                    <p className="text-[13px] text-[#8a8478]">Approximate times.</p>
                  </div>
                </Block>
                </WhenEditingNot>
              )}
              <WhenEditingNot><Block title="Property details"><div className="v35 max-w-[640px]"><InfoTable p={property} /></div></Block></WhenEditingNot>
              <Block title={`About this ${(property.propertyType || "property").toLowerCase()}`}>
                <WhenEditing>
                  <div className="grid gap-3">
                    <span className="text-sm font-bold">Short text</span><Ed k="shortDescription" as="area" rows={3} label="Short text" />
                    <span className="text-sm font-bold">Description</span><Ed k="fullDescription" as="area" rows={9} label="Description" />
                    <span className="text-sm font-bold">Highlights <small className="font-medium text-charcoal/60">(one per line)</small></span><Ed k="highlights" as="area" rows={4} label="Highlights" />
                  </div>
                </WhenEditing>
                <WhenEditingNot>
                {property.shortDescription && (
                  <p className="max-w-[62ch] text-[clamp(18px,1.7vw,21px)]">{property.shortDescription}</p>
                )}
                {property.fullDescription && property.fullDescription !== property.shortDescription && (
                  <p className="mt-4 max-w-[62ch] whitespace-pre-line leading-relaxed text-charcoal/70">{property.fullDescription}</p>
                )}
                {property.highlights?.length > 0 && (
                  <ul className="mt-[26px] grid grid-cols-1 gap-x-6 gap-y-3.5 font-semibold sm:grid-cols-2">
                    {property.highlights.map((h) => {
                      const Icon = iconForWord(h) || Check;
                      return <li key={h} className="flex items-center gap-3"><Icon className="h-[22px] w-[22px] flex-none text-[#765920]" strokeWidth={1.7} /><span className="min-w-0">{h}</span></li>;
                    })}
                  </ul>
                )}
                </WhenEditingNot>
              </Block>

              <WhenEditing><Block title="What this place offers"><p className="mb-2 text-sm text-charcoal/60">One per line. “Elevator” and “Parking” also set the Lift and Parking facts above.</p><Ed k="amenities" as="area" rows={8} label="Amenities" /></Block></WhenEditing>
              {property.amenities?.length > 0 && (
                <WhenEditingNot>
                <Block title="What this place offers">
                  <ul className="grid grid-cols-1 gap-x-6 gap-y-5 font-medium sm:grid-cols-2">
                    {property.amenities.map((a) => {
                      const Icon = iconForWord(a) || Check;
                      return (
                        <li key={a} className="flex items-center gap-3.5">
                          <Icon className="h-6 w-6 shrink-0 text-[#765920]" strokeWidth={1.6} />
                          {a}
                        </li>
                      );
                    })}
                  </ul>
                </Block>
                </WhenEditingNot>
              )}

              <WhenEditingNot><Block title="What the price includes"><div className="v35 max-w-[560px]"><PriceIncludes p={property} /></div></Block></WhenEditingNot>

              <Block>
                <div className="grid grid-cols-1 gap-11 sm:grid-cols-2 sm:gap-14">
                  <div>
                    <h2 className="mb-[22px] text-[clamp(24px,2.6vw,34px)] font-bold tracking-[-0.025em]">Location</h2>
                    <Rows rows={[
                      ["Congress Center", congress],
                      ["Drive to Congress", travel?.drive],
                      ["Walk to Congress", travel?.walk],
                      ["Promenade", promenade],
                      ["Area", <Ed key="l" k="location" as="select" options={TOWN_OPTIONS} label="Area" className="max-w-[190px]">{property.location}</Ed>],
                    ]} />
                  </div>
                  <WhenEditing>
                  <div>
                    <h2 className="mb-[22px] text-[clamp(24px,2.6vw,34px)] font-bold tracking-[-0.025em]">Features</h2>
                    <Rows rows={[
                      ["Type", property.propertyType],
                      ["Size", <Ed key="size" k="size" label="Size" className="w-36 text-right" placeholder="120 m²">{property.size}</Ed>],
                      ["Furnishing", <Ed key="furnished" k="furnished" label="Furnishing" className="w-36 text-right">{property.furnished}</Ed>],
                      ["Parking", <Ed key="p" k="parking" label="Parking" className="w-36 text-right">{parkingText}</Ed>],
                      ["Lift", liftText],
                      ...(floor ? [[floor.label, floor.value]] : []),
                      ["Heating", <Ed key="heating" k="heating" label="Heating" className="w-36 text-right">{property.heating}</Ed>],
                      ["Year built", <Ed key="yearBuilt" k="yearBuilt" label="Year built" as="number" className="w-24 text-right">{property.yearBuilt}</Ed>],
                    ]} />
                  </div>
                  </WhenEditing>
                </div>
              </Block>
            </>
          )}
        </div>

        {/* Booking card */}
        <aside className="lg:sticky lg:top-[112px] lg:rounded-[18px] lg:border lg:border-[#e0dbd0] lg:bg-[#fcfbf7] lg:p-[26px] lg:shadow-[0_10px_34px_#1a1a1a1c] row-start-1 lg:row-start-auto">
          {/* Property name stays in view while scrolling (the card is sticky) */}
          <p className="mb-3 hidden border-b border-[#e0dbd0] pb-3 lg:block">
            <b className="block truncate text-base font-extrabold tracking-[-0.01em]" title={property.title}>{property.title}</b>
            <span className="block truncate text-[13px] text-charcoal/60">
              {[property.vendorCode, property.location].filter(Boolean).join(" · ")}
            </span>
          </p>
          <small className="hidden text-sm text-charcoal/60 lg:block">WEF rental price</small>
          <p className="hidden text-[29px] font-extrabold leading-tight tracking-[-0.03em] lg:block">
            {full ? <Ed k="price" label="Price" placeholder="CHF 25'000 or Price on request" className="w-full !text-[22px]">{week ? <span className="underline decoration-2 underline-offset-[5px]">{chf2(week.all)}</span> : priceText}</Ed> : <span className="flex items-center gap-2"><Lock className="h-5 w-5 text-gold" /> Agents only</span>}
          </p>
          <small className="mb-1 hidden text-sm text-charcoal/60 lg:block">
            {full ? (week ? `${week.n} nights, cleaning, taxes and deposit included` : "WEF week, per stay") : "Register to see prices, photos and full details."}
          </small>

          <WhenEditing><label className="mt-3 block text-sm font-bold lg:hidden">WEF rental price<Ed k="price" label="Price" className="mt-1 block w-full py-2" /></label></WhenEditing>
          <div className="my-[18px] grid grid-cols-2 overflow-hidden rounded-[14px] border border-[#b5ad9d] bg-[#fcfbf7] lg:mb-3.5">
            <div className="border-r border-[#b5ad9d] px-3.5 py-[11px]">
              <b className="block text-xs">Check-in</b><span className="text-[15px]">{CHECK_IN}</span>
            </div>
            <div className="px-3.5 py-[11px]">
              <b className="block text-xs">Check-out</b><span className="text-[15px]">{CHECK_OUT}</span>
            </div>
            <div className="col-span-2 border-t border-[#b5ad9d] px-3.5 py-[11px]">
              <b className="block text-xs">Guests</b><span className="text-[15px]">{property.maxGuests ? `Up to ${property.maxGuests}` : "—"}</span>
            </div>
          </div>

          {/* e-mails the vendor from our Gmail (server side) — in place of "Request Book" */}
          <MainButton hold={hold} property={property} buttonClassName="inline-flex items-center justify-center gap-2 rounded-full bg-gold font-bold text-charcoal transition hover:bg-[#c7a25c] w-full py-[15px] text-[15px]" />

          <div className="mt-3.5 grid grid-cols-2 gap-2">
            <AddToDelegationButton property={property} variant="button" className="w-full justify-center whitespace-nowrap px-3 py-3 text-sm" />
            {full && (
              <button type="button" onClick={downloadPdf} className="btn-outline w-full justify-center whitespace-nowrap px-3 py-3 text-sm">
                <Download className="h-4 w-4" /> PDF
              </button>
            )}
            <button type="button" onClick={() => toggleSaved(property.id)} aria-pressed={saved} className="btn-outline w-full justify-center px-3 py-3 text-sm">
              <Heart className={`h-4 w-4 ${saved ? "fill-[#c8283c] text-[#c8283c]" : ""}`} /> {saved ? "Saved" : "Save"}
            </button>
            <button type="button" onClick={handleShare} className="btn-outline w-full justify-center px-3 py-3 text-sm">
              <Share2 className="h-4 w-4" /> Share
            </button>
            <ReportPropertyButton property={property} className="col-span-2 w-full justify-center px-3 py-3 text-sm" />
          </div>

          {property.agent?.name && (
            <div className="mt-3 flex justify-between gap-3 border-t border-[#e0dbd0] pt-4 text-sm">
              <span className="text-charcoal/60">Assigned agent</span>
              <span className="font-semibold">{property.agent.name}</span>
            </div>
          )}
        </aside>
      </section>

      {/* ================= ROOM BY ROOM ================= */}
      {full && rooms.length >= 2 && (
        <section className="bg-mist py-14 md:py-[88px]">
          <div className="mx-auto max-w-[1288px] px-5 md:px-6">
            <h2 className="mb-[52px] text-[clamp(28px,4vw,52px)] font-extrabold tracking-[-0.025em]">Room by room</h2>
            {rooms.slice(0, 6).map((r, i) => (
              <div key={r.label} className={`grid grid-cols-1 items-center gap-5 md:gap-16 ${i % 2 ? "md:grid-cols-[1fr_1.5fr]" : "md:grid-cols-[1.5fr_1fr]"} ${i ? "mt-14" : ""}`}>
                <button
                  type="button"
                  onClick={() => setLightbox(photos.indexOf(r.photo))}
                  className={`h-[260px] overflow-hidden rounded-[20px] bg-[#e0dbd0] md:h-[400px] ${i % 2 ? "md:order-2" : ""}`}
                >
                  <img src={imgUrl(r.photo, 1200)} alt={r.label} loading="lazy" className="h-full w-full object-cover" />
                </button>
                <div>
                  <RoomIcon name={r.label} />
                  <h3 className="mb-2 text-[clamp(24px,2.8vw,38px)] font-bold tracking-[-0.025em]">{r.label}</h3>
                  <p className="text-lg text-charcoal/60">{property.title}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ================= WHERE YOU'LL BE ================= */}
      {full && (
        <section className="mx-auto max-w-[1288px] px-5 py-10 md:px-6 md:py-[52px]">
          <h2 className="mb-3.5 text-[clamp(24px,2.6vw,34px)] font-bold tracking-[-0.025em]">Where you’ll be</h2>
          <p className="font-medium text-charcoal/60">{mapQuery}</p>
          {/* Swiss map: the property, the way to Davos and to Klosters, distances to any place */}
          <PropertyLocationMap property={property} mapQuery={mapQuery} />
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-2 py-3 text-[15px] font-semibold text-[#765920] hover:underline"
          >
            <Navigation className="h-[18px] w-[18px]" /> Open in Google Maps
          </a>
        </section>
      )}

      {/* ================= MEET YOUR AGENT ================= */}
      {full && property.agent?.name && (
        <section className="relative mx-auto max-w-[1288px] px-5 py-10 before:absolute before:inset-x-5 before:top-0 before:border-t before:border-[#e0dbd0] md:px-6 md:py-[52px] md:before:inset-x-6">
          <h2 className="mb-3.5 text-[clamp(24px,2.6vw,34px)] font-bold tracking-[-0.025em]">Meet your agent</h2>
          <div className="mt-[22px] grid grid-cols-1 items-start gap-7 lg:grid-cols-[400px_minmax(0,1fr)] lg:gap-16">
            <div className="flex items-center gap-4 rounded-[24px] border border-[#e0dbd0] bg-[#fcfbf7] p-[22px]">
              {property.agent.avatar ? (
                <img src={property.agent.avatar} alt="" className="h-[60px] w-[60px] rounded-full object-cover" />
              ) : (
                <i className="grid h-[60px] w-[60px] place-items-center rounded-full bg-charcoal text-white"><UserRound className="h-7 w-7" /></i>
              )}
              <div className="min-w-0">
                <b className="block text-lg leading-tight">{property.agent.name}</b>
                <span className="text-sm text-charcoal/60">Assigned agent</span>
              </div>
            </div>
            <div>
              <h3 className="mb-3 text-[17px] font-bold">Your contact for this stay</h3>
              <p className="text-charcoal/60">Your agent answers questions, confirms the dates and arranges the stay.</p>
              <div className="mt-[18px] flex flex-wrap gap-2">
                {property.agent.phone && (
                  <a href={`tel:${property.agent.phone}`} className="btn-outline px-5 py-3 text-sm"><Phone className="h-4 w-4" /> Call</a>
                )}
                {property.agent.email && (
                  <a href={`mailto:${property.agent.email}`} className="btn-outline px-5 py-3 text-sm"><Mail className="h-4 w-4" /> Email</a>
                )}
              </div>
              <p className="mt-[22px] flex items-center gap-3 border-t border-[#e0dbd0] pt-[18px] text-sm text-charcoal/60">
                <ShieldCheck className="h-6 w-6 text-[#765920]" /> Keep your messages and bookings on Rebook.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* ================= MORE IN DAVOS ================= */}
      {related.length > 0 && (
        <section className="mx-auto max-w-[1288px] px-5 pb-16 pt-10 md:px-6 md:pb-24">
          <h2 className="mb-7 text-[clamp(26px,3vw,38px)] font-bold tracking-[-0.025em]">More in Davos</h2>
          <div className="grid grid-cols-1 gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((p) => <PropertyCard key={p.id} property={p} />)}
          </div>
        </section>
      )}

      {/* ================= PHONE BOTTOM BAR ================= */}
      <div
        className="fixed inset-x-0 z-[55] flex items-center justify-between gap-3.5 border-t border-[#e0dbd0] bg-[#fcfbf7] px-5 py-2.5 shadow-[0_-6px_22px_#1a1a1a12] lg:hidden"
        style={{ bottom: "calc(56px + env(safe-area-inset-bottom))" }}
      >
        <div className="grid min-w-0 justify-items-start gap-0.5">
          <span className="max-w-full truncate text-[13px] font-bold text-charcoal">{property.title}</span>
          <span className="truncate text-lg font-extrabold leading-tight tracking-[-0.02em] underline underline-offset-[3px]">
            {full ? (week ? chf2(week.all) : isPOR(property.price) ? "On request" : property.price) : "Agents only"}
          </span>
          <span className="text-[13px] text-charcoal/60">{CHECK_IN.replace(" 2027", "")} – {CHECK_OUT}</span>
        </div>
        <div className="flex-[0_1_190px]">
          <MainButton hold={hold} property={property} floatMessage label="Availability" buttonClassName="inline-flex items-center justify-center gap-2 rounded-full bg-gold font-bold text-charcoal transition hover:bg-[#c7a25c] w-full py-3.5 text-[15px]" />
        </div>
      </div>

    </div>
    </InlineProvider>
  );
}
