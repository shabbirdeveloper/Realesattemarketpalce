import { statusLabel } from "../data/sampleProperties.js";
import { Link } from "react-router-dom";
import { Heart, MapPin, Car, ArrowRight, CalendarDays, BedDouble, Bath } from "lucide-react";
import { useSaved } from "../context/SavedContext.jsx";
import { imgUrl } from "../utils/media.js";
import AddToDelegationButton from "./AddToDelegationButton.jsx";
import { useFullAccess } from "./AgentLock.jsx";
import { Lock } from "lucide-react";

export default function PropertyCard({ property }) {
  const { isSaved, toggleSaved } = useSaved();
  const { full } = useFullAccess();
  const saved = isSaved(property.id);

  return (
    <article className="card-luxe group overflow-hidden hover:-translate-y-1 hover:shadow-lift">
      <div className="relative aspect-[4/3] overflow-hidden">
        <Link to={`/property/${property.slug}`}>
          <img
            src={imgUrl(property.gallery[0])}
            alt={property.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-charcoal/40 via-transparent to-transparent opacity-60" />
        </Link>

        {/* Badges */}
        <div className="absolute left-4 top-4 flex flex-wrap gap-2">
          {property.featured && (
            <span className="rounded-full bg-gold px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-white shadow-soft">
              Featured
            </span>
          )}
          <span className="rounded-full bg-white/95 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-charcoal shadow-soft">
            {statusLabel(property.status)}
          </span>
        </div>

        {/* Save */}
        <button
          onClick={() => toggleSaved(property.id)}
          aria-label="Save property"
          className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-charcoal shadow-soft transition hover:scale-110 hover:text-gold"
        >
          <Heart
            className={`h-5 w-5 transition ${
              saved ? "fill-gold text-gold" : ""
            }`}
          />
        </button>

        {/* Add to delegation (agents) */}
        <AddToDelegationButton
          property={property}
          className="absolute right-4 top-16"
        />

        <div className="absolute bottom-4 left-4">
          {full ? (
            <span className="rounded-lg bg-charcoal/85 px-3 py-1.5 text-sm font-semibold text-white backdrop-blur">
              {property.price}
            </span>
          ) : (
            <span className="flex items-center gap-1.5 rounded-lg bg-charcoal/85 px-3 py-1.5 text-sm font-semibold text-white backdrop-blur">
              <Lock className="h-3.5 w-3.5 text-gold" /> Price for agents
            </span>
          )}
        </div>
      </div>

      <div className="p-5">
        <div className="mb-1 flex items-center gap-1.5 text-xs text-charcoal/50">
          <MapPin className="h-3.5 w-3.5 text-gold" />
          {property.location} · {property.propertyType}
        </div>
        <h3 className="mb-3 font-serif text-lg font-semibold uppercase leading-snug text-charcoal">
          <Link
            to={`/property/${property.slug}`}
            className="transition hover:text-gold"
          >
            {property.title}
          </Link>
        </h3>

        {/* Beds · Baths · Congress · Check-in · Check-out */}
        <div className="grid grid-cols-3 gap-x-2 gap-y-3 border-y border-charcoal/[0.06] py-3 text-xs text-charcoal/70 sm:text-sm">
          <span className="flex flex-col gap-0.5">
            <span className="text-[9px] font-bold uppercase tracking-wide text-charcoal/40">Bedrooms</span>
            <span className="flex items-center gap-1 font-semibold text-charcoal">
              <BedDouble className="h-3.5 w-3.5 shrink-0 text-gold" /> {property.bedrooms ?? "—"}
            </span>
          </span>
          <span className="flex flex-col gap-0.5">
            <span className="text-[9px] font-bold uppercase tracking-wide text-charcoal/40">Bathrooms</span>
            <span className="flex items-center gap-1 font-semibold text-charcoal">
              <Bath className="h-3.5 w-3.5 shrink-0 text-gold" /> {property.bathrooms ?? "—"}
            </span>
          </span>
          <span className="flex flex-col gap-0.5">
            <span className="text-[9px] font-bold uppercase tracking-wide text-charcoal/40">Congress</span>
            <span className="flex items-center gap-1 font-semibold text-charcoal">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-gold" />
              {(() => {
                const c = (property.nearbyPlaces || []).find((n) =>
                  `${n.type || ""} ${n.name || ""}`.toLowerCase().includes("congress"));
                return c?.distance || "—";
              })()}
            </span>
          </span>
          <span className="flex flex-col gap-0.5">
            <span className="text-[9px] font-bold uppercase tracking-wide text-charcoal/40">Check-in</span>
            <span className="flex items-center gap-1 font-semibold text-charcoal">
              <CalendarDays className="h-3.5 w-3.5 shrink-0 text-gold" /> 16 Jan 2027
            </span>
          </span>
          <span className="flex flex-col gap-0.5">
            <span className="text-[9px] font-bold uppercase tracking-wide text-charcoal/40">Check-out</span>
            <span className="flex items-center gap-1 font-semibold text-charcoal">
              <CalendarDays className="h-3.5 w-3.5 shrink-0 text-gold" /> 23 Jan 2027
            </span>
          </span>
        </div>

        <Link
          to={`/property/${property.slug}`}
          className="mt-5 flex items-center justify-between rounded-xl bg-cloud px-4 py-3 text-sm font-medium text-charcoal transition hover:bg-charcoal hover:text-white"
        >
          View Details
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </article>
  );
}
