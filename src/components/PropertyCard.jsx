import { Link } from "react-router-dom";
import { Heart, MapPin, ArrowRight, CalendarDays, BedDouble, Bath, Users, Footprints, Car, Maximize, Navigation, Pencil } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { nearbyDistance, congressTravel } from "./SpecGrid.jsx";
import { useSaved } from "../context/SavedContext.jsx";
import { imgUrl } from "../utils/media.js";
import { addressExtra } from "../utils/address.js";
import AddToDelegationButton from "./AddToDelegationButton.jsx";
import StageBadge, { Gem } from "./StageBadge.jsx";
import ReportPropertyButton from "./ReportPropertyButton.jsx";
import { useFullAccess } from "./AgentLock.jsx";

/**
 * The single reusable property card (design-system reference).
 * variant="grid" — image on top (default)
 * variant="list" — image on the left, identical content hierarchy
 *
 * Hierarchy: image → town → name → address → specs → See Details.
 */
/** Process stages shown instead of "See Details" inside delegations. */
const STAGES = ["Selected", "Offered", "Reserved", "Booked"];

export default function PropertyCard({ property, variant = "grid", stage = null }) {
  const { isSaved, toggleSaved } = useSaved();
  const { full } = useFullAccess();
  const { role } = useAuth();
  const isAdminUser = role === "admin";
  const saved = isSaved(property.id);
  const list = variant === "list";

  // Compact facts box — all info, ~half the height of the old grid
  const COMMERCIAL = ["Commercial", "Office", "Event Space", "Restaurant", "Shop", "Spa"];
  const isCommercial = COMMERCIAL.includes(property.propertyType);
  const num = (v) => (Number(v) > 0 ? v : "\u2014");
  const congressKm =
    nearbyDistance(property.nearbyPlaces, "congress") || property.distanceFromCityCenter;
  const travel = congressTravel(congressKm);
  const Fact = ({ icon: Icon, children }) => (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <Icon className="h-3.5 w-3.5 shrink-0 text-gold" />
      {children}
    </span>
  );
  const Row = ({ children, oneLine }) => (
    <div
      className={
        oneLine
          ? "flex flex-nowrap items-center justify-between gap-x-2 overflow-hidden px-3 py-2 lg:text-[12.5px]"
          : "flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2"
      }
    >
      {children}
    </div>
  );
  const specs = (
    <div className="divide-y divide-charcoal/[0.06] rounded-xl border border-charcoal/[0.08] text-[13px] font-medium text-charcoal/80">
      {/* Check-in / Check-out — two columns (original design) */}
      <div className="grid grid-cols-2 divide-x divide-charcoal/[0.06]">
        {[["Check-in", "16 Jan 2027"], ["Check-out", "23 Jan 2027"]].map(([label, date]) => (
          <div key={label} className="min-w-0 px-3 py-2.5 lg:px-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-charcoal/45">{label}</p>
            <p className="mt-1 flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-charcoal lg:gap-1 lg:text-[13px]">
              <CalendarDays className="h-4 w-4 shrink-0 text-gold lg:h-3.5 lg:w-3.5" />
              {date}
            </p>
          </div>
        ))}
      </div>
      <Row oneLine>
        {isCommercial ? (
          <>
            <Fact icon={Users}>Capacity {num(property.maxGuests)}</Fact>
            <Fact icon={Maximize}>{property.size || "\u2014"}</Fact>
          </>
        ) : (
          <>
            <Fact icon={BedDouble}>{num(property.bedrooms)} Beds</Fact>
            <Fact icon={Bath}>{num(property.bathrooms)} Baths</Fact>
            <Fact icon={Users}>{num(property.maxGuests ?? property.bedrooms)} Guests</Fact>
          </>
        )}
      </Row>
      <Row>
        <Fact icon={MapPin}>Congress {congressKm || "\u2014"}</Fact>
        <Fact icon={Car}>{travel?.drive || "\u2014"}</Fact>
        <Fact icon={Footprints}>{travel?.walk || "\u2014"}</Fact>
      </Row>
      <Row>
        <Fact icon={Navigation}>
          Promenade {nearbyDistance(property.nearbyPlaces, "promenade") || "\u2014"}
        </Fact>
      </Row>
    </div>
  );

  const info = (
    <div className="flex min-w-0 flex-1 flex-col p-5">
      {/* Town / type */}
      <div className="mb-1 flex items-center gap-1.5 text-xs text-charcoal/50">
        <MapPin className="h-3.5 w-3.5 text-gold" />
        {property.location}
        {property.propertyType ? ` · ${property.propertyType}` : ""}
      </div>

      {/* Name + vendor code (revealed on hover, always visible on touch) */}
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-serif text-lg font-semibold leading-snug text-charcoal">
          <Link to={`/property/${property.slug}`} className="transition hover:text-gold">
            {property.title}
          </Link>
        </h3>
        {property.vendorCode && (
          <span
            title={`Vendor code: ${property.vendorCode}`}
            className="mt-0.5 shrink-0 rounded-md bg-charcoal px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white transition"
          >
            {property.vendorCode}
          </span>
        )}
      </div>

      {/* Address — only the part not already shown (no name / town repeat) */}
      {full && addressExtra(property.address, property.title, property.location) && (
        <p className="mt-0.5 truncate text-xs text-charcoal/55">
          {addressExtra(property.address, property.title, property.location)}
        </p>
      )}

      <div className="mt-3">{specs}</div>

      <div className="mt-auto" />

      {stage ? (
        /* Delegation process status — moves forward as the deal progresses */
        <div className="mt-4" aria-label={`Status: ${STAGES[stage - 1]}`}>
          <div
            className={`flex w-full items-center justify-center rounded-full py-2.5 text-sm font-bold ${
              stage === 4
                ? "bg-emerald-600 text-white"
                : stage === 3
                ? "bg-charcoal text-white"
                : stage === 2
                ? "bg-gold text-white"
                : "border border-charcoal/15 bg-white text-charcoal"
            }`}
          >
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
        <Link
          to={`/property/${property.slug}`}
          className="btn-gold mt-4 w-full justify-center py-2.5 text-sm"
        >
          See Details
          <ArrowRight className="h-4 w-4" />
        </Link>
      )}
    </div>
  );

  const image = (
    <div className={`relative overflow-hidden ${list ? "sm:w-64 sm:shrink-0 aspect-[4/3] sm:aspect-auto" : "aspect-[4/3]"}`}>
      <Link to={`/property/${property.slug}`} className="block h-full">
        <img
          src={imgUrl(property.gallery[0], 800)}
          alt={property.title}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
        />
      </Link>

      {/* Live status — photo top-left corner */}
      <div className="absolute left-3 top-3 flex flex-col items-start gap-1.5">
        {property.stage && <StageBadge stage={property.stage} />}
        {property.rareFind && (
          <span title="Rare find! This place is usually booked"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#fcfbf7]/95 px-2.5 py-1 text-[12px] font-bold text-[#5f4717] shadow-soft">
            <Gem className="h-[15px] w-[15px]" /> Rare find
          </span>
        )}
      </div>

      {/* Top-right stack: Save → Add to delegation */}
      <div className="absolute right-3 top-3 flex flex-col items-end gap-2">
        <button
          onClick={() => toggleSaved(property.id)}
          aria-label={saved ? "Remove from wishlist" : "Add to wishlist"}
          title={saved ? "Remove from Wishlist" : "Add to Wishlist"}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-charcoal shadow-soft transition hover:scale-110 hover:text-gold"
        >
          <Heart className={`h-5 w-5 transition ${saved ? "fill-[#c8283c] text-[#c8283c]" : ""}`} />
        </button>
        <AddToDelegationButton property={property} />
        <ReportPropertyButton property={property} variant="icon" />
      </div>

      {/* In a delegation: 1 person per bedroom → "3 persons" on the photo */}
      {stage && Number(property.bedrooms) > 0 && (
        <span className="absolute bottom-3 right-3 flex items-center gap-1 rounded-lg bg-charcoal/85 px-2 py-1 text-xs font-bold text-white backdrop-blur">
          <Users className="h-3.5 w-3.5 text-gold" /> {property.bedrooms} {Number(property.bedrooms) === 1 ? "person" : "persons"}
        </span>
      )}

      {/* Admin: edit this property straight from the website */}
      {isAdminUser && (
        <Link
          to={`/admin/edit/${property.slug}`}
          onClick={(e) => e.stopPropagation()}
          title="Edit property (admin)"
          className="absolute left-3 top-12 flex items-center gap-1 rounded-full bg-charcoal/85 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur transition hover:bg-gold"
        >
          <Pencil className="h-3 w-3" /> Edit
        </Link>
      )}

      {/* Price — authorised users only; no public price labels */}
      {full && property.price && (
        <span className="absolute bottom-3 left-3 rounded-md bg-charcoal/80 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur">
          {property.price}
        </span>
      )}
    </div>
  );

  return (
    <article
      className={`card-luxe group flex h-full overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lift ${
        list ? "flex-col sm:flex-row" : "flex-col"
      }`}
    >
      {image}
      {info}
    </article>
  );
}
