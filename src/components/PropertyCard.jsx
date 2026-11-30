import { Link } from "react-router-dom";
import { Heart, MapPin, ArrowRight, CalendarDays, BedDouble, Bath, Users, Footprints, Car, Flame } from "lucide-react";
import SpecGrid, { nearbyDistance, congressTravel } from "./SpecGrid.jsx";
import { useSaved } from "../context/SavedContext.jsx";
import { imgUrl } from "../utils/media.js";
import AddToDelegationButton from "./AddToDelegationButton.jsx";
import { useFullAccess } from "./AgentLock.jsx";

/**
 * The single reusable property card (design-system reference).
 * variant="grid" — image on top (default)
 * variant="list" — image on the left, identical content hierarchy
 *
 * Hierarchy: image → town → name → address → specs → See Details.
 */
export default function PropertyCard({ property, variant = "grid" }) {
  const { isSaved, toggleSaved } = useSaved();
  const { full } = useFullAccess();
  const saved = isSaved(property.id);
  const list = variant === "list";

  const specs = (
    <SpecGrid
      className="rounded-xl"
      rows={[
        [
          { label: "Check-in", icon: CalendarDays, value: "16 Jan 2027" },
          { label: "Check-out", icon: CalendarDays, value: "23 Jan 2027" },
        ],
        [
          { label: "Bedrooms", icon: BedDouble, value: property.bedrooms },
          { label: "Bathrooms", icon: Bath, value: property.bathrooms },
          { label: "Max Guests", icon: Users, value: property.maxGuests ?? property.bedrooms },
        ],
        [
          { label: "Promenade", icon: Footprints, value: nearbyDistance(property.nearbyPlaces, "promenade") },
          { label: "Congress Center", icon: MapPin, value: nearbyDistance(property.nearbyPlaces, "congress") || property.distanceFromCityCenter },
        ],
        [
          { label: "Drive to Congress", icon: Car, value: congressTravel(nearbyDistance(property.nearbyPlaces, "congress") || property.distanceFromCityCenter)?.drive },
          { label: "Walk to Congress", icon: Footprints, value: congressTravel(nearbyDistance(property.nearbyPlaces, "congress") || property.distanceFromCityCenter)?.walk },
        ],
      ]}
    />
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

      {/* Address — full address only for authorised users */}
      {full && property.address &&
        property.address.trim().toLowerCase() !== (property.title || "").trim().toLowerCase() && (
        <p className="mt-0.5 truncate text-xs text-charcoal/55">{property.address}</p>
      )}

      <div className="mt-3">{specs}</div>

      <div className="mt-auto" />

      <Link
        to={`/property/${property.slug}`}
        className="btn-gold mt-4 w-full justify-center py-2.5 text-sm"
      >
        See Details
        <ArrowRight className="h-4 w-4" />
      </Link>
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

      {/* Top-right stack: High Demand → Save → Add to delegation */}
      <div className="absolute right-3 top-3 flex flex-col items-end gap-2">
        {property.highDemand && (
          <span
            title="Reserved by more than one agent"
            className="flex items-center gap-1 whitespace-nowrap rounded-full bg-gold px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white shadow-soft"
          >
            <Flame className="h-3.5 w-3.5" />
            High Demand
          </span>
        )}
        <button
          onClick={() => toggleSaved(property.id)}
          aria-label={saved ? "Remove from wishlist" : "Add to wishlist"}
          title={saved ? "Remove from Wishlist" : "Add to Wishlist"}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-charcoal shadow-soft transition hover:scale-110 hover:text-gold"
        >
          <Heart className={`h-5 w-5 transition ${saved ? "fill-gold text-gold" : ""}`} />
        </button>
        <AddToDelegationButton property={property} />
      </div>

      {/* Price — authorised users only; no public price labels */}
      {full && property.price && (
        <span className="absolute bottom-3 left-3 rounded-lg bg-charcoal/85 px-3 py-1.5 text-sm font-semibold text-white backdrop-blur">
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
