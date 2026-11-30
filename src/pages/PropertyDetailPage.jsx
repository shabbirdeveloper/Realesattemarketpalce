import { statusLabel } from "../data/sampleProperties.js";
import { displayAddress, addressExtra } from "../utils/address.js";
import { useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import {
  ChevronRight,
  MapPin,
  BadgeCheck,
  Phone,
  MessageCircle,
  Download,
  Heart,
  Share2,
  ShoppingBag,
} from "lucide-react";
import { MessageSquare } from "lucide-react";
import RequestModal from "../components/RequestModal.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import PropertyGallery from "../components/PropertyGallery.jsx";
import PropertyFeatureCards from "../components/PropertyFeatureCards.jsx";
import PropertyCard from "../components/PropertyCard.jsx";
import { useProperty, useProperties } from "../hooks/useProperties.js";
import { useSaved } from "../context/SavedContext.jsx";
import AddToDelegationButton from "../components/AddToDelegationButton.jsx";
import { EVENT_DATES } from "../config/event.js";
import AgentLock, { useFullAccess } from "../components/AgentLock.jsx";
import { Lock, Flame } from "lucide-react";

export default function PropertyDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { property, loading } = useProperty(slug);
  const { properties: allProperties } = useProperties();
  const { isSaved, toggleSaved } = useSaved();
  const { user, role } = useAuth();
  const { full } = useFullAccess();
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestType, setRequestType] = useState("Buy");

  const openRequest = (type) => {
    setRequestType(type);
    setRequestOpen(true);
  };

  const messageAgent = () => {
    if (!property?.agentUserId) return;
    if (role === "customer") {
      navigate(
        `/account/messages?to=${property.agentUserId}&name=${encodeURIComponent(
          property.agent.name
        )}`
      );
    } else {
      navigate("/customer/login");
    }
  };

  if (loading) {
    return (
      <div className="container-luxe py-32 text-center text-charcoal/50">
        Loading property…
      </div>
    );
  }

  if (!property) {
    return (
      <div className="container-luxe py-32 text-center">
        <h1 className="font-serif text-3xl font-semibold text-charcoal">
          Property not found
        </h1>
        <p className="mt-3 text-charcoal/60">
          This listing may have been removed or the link is incorrect.
        </p>
        <Link to="/listings" className="btn-primary mt-8">
          Back to Listings
        </Link>
      </div>
    );
  }

  const saved = isSaved(property.id);

  // Opens the print-ready A4 brochure; user exports via Save as PDF.
  const handleDownloadBrochure = () => {
    navigate(`/brochure/${property.slug}?download=1`);
  };

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: property.title, url });
      } catch {
        /* user cancelled */
      }
    } else {
      navigator.clipboard?.writeText(url);
      alert("Link copied to clipboard");
    }
  };

  const related = allProperties
    .filter((p) => p.id !== property.id && p.location === property.location)
    .concat(allProperties.filter((p) => p.id !== property.id))
    .filter((p, i, arr) => arr.findIndex((x) => x.id === p.id) === i)
    .slice(0, 3);

  // Guests see no property content at all — sign in first.
  if (!user) {
    return (
      <div className="container-luxe py-16">
        <AgentLock />
      </div>
    );
  }

  return (
    <>
      {/* Breadcrumb */}
      <div className="border-b border-charcoal/[0.06] bg-cloud">
        <div className="container-luxe flex items-center gap-1.5 py-4 text-sm text-charcoal/50">
          <Link to="/" className="transition hover:text-gold">
            Home
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <Link to="/listings" className="transition hover:text-gold">
            Listings
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="truncate font-medium text-charcoal">
            {property.title}
          </span>
        </div>
      </div>

      <div className="container-luxe py-6 sm:py-8">
        {/* ---- Property header: name + address left, price right ---- */}
        <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1">
            {/* Category badge + mobile price, one quiet line */}
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <span className="inline-flex items-center rounded-full border border-gold/30 bg-gold/[0.07] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-gold">
                  {statusLabel(property.status)}
                </span>
                {allProperties.some((p) => p.id === property.id && p.highDemand) && (
                  <span title="Reserved by more than one agent"
                    className="inline-flex items-center gap-1 rounded-full bg-gold px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-white">
                    <Flame className="h-3 w-3" /> High Demand
                  </span>
                )}
              </span>
              <span className="lg:hidden">
                {full ? (
                  property.price && property.price !== "Price on request" && !/on request/i.test(property.price) ? (
                    <span className="max-w-[44vw] truncate text-sm font-semibold text-charcoal">{property.price}</span>
                  ) : (
                    <span className="rounded-full border border-gold/30 bg-gold/[0.07] px-2.5 py-0.5 text-[11px] font-semibold text-gold" title="Price on request">POR</span>
                  )
                ) : (
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-charcoal/50">
                    <Lock className="h-3.5 w-3.5 text-gold" /> Agents only
                  </span>
                )}
              </span>
            </div>

            {/* Name — refined weight, natural wrapping, no caps */}
            <div className="mt-2 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h1 className="font-serif text-[26px] font-medium leading-snug tracking-tight text-charcoal sm:text-[30px] lg:text-[32px]">
                  {property.title}
                </h1>
                <p className="mt-1 flex items-center gap-1.5 text-sm leading-relaxed text-charcoal/55">
                  <MapPin className="h-4 w-4 shrink-0 text-gold" />
                  <span className="min-w-0 break-words">
                    {addressExtra(displayAddress(property.address, role === "admin"), property.title) || property.location}
                  </span>
                </p>
              </div>
              <button onClick={handleShare} aria-label="Share"
                className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-charcoal/15 bg-white text-charcoal transition hover:border-charcoal hover:bg-charcoal hover:text-white sm:hidden">
                <Share2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Price — desktop, quiet and precise */}
          <div className="hidden shrink-0 pt-1 text-right lg:block">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-charcoal/40">
              Price
            </p>
            {full ? (
              property.price && property.price !== "Price on request" && !/on request/i.test(property.price) ? (
                <p className="mt-1 font-serif text-2xl font-medium text-charcoal">
                  {property.price}
                </p>
              ) : (
                <p className="mt-1 font-serif text-xl font-medium text-gold">
                  On Request
                </p>
              )
            ) : (
              <p className="mt-1 flex items-center justify-end gap-2 font-serif text-xl font-medium text-charcoal/50">
                <Lock className="h-4 w-4 text-gold" /> Agents only
              </p>
            )}
          </div>
        </header>

        {/* Gallery — guests see only the first photo */}
        <div className="relative mt-6">
          <PropertyGallery
            images={full ? property.gallery : property.gallery.slice(0, 1)}
            title={property.title}
          />
          {/* Mobile: wishlist as a heart icon on the photo */}
          <button
            onClick={() => toggleSaved(property.id)}
            aria-label={saved ? "Remove from wishlist" : "Add to wishlist"}
            className="absolute left-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-charcoal shadow-soft transition active:scale-95 sm:hidden"
          >
            <Heart className={`h-5 w-5 ${saved ? "fill-red-500 text-red-500" : ""}`} />
          </button>
          {!full && property.gallery.length > 1 && (
            <div className="pointer-events-none absolute bottom-4 right-4 flex items-center gap-2 rounded-xl bg-charcoal/85 px-4 py-2 text-sm font-semibold text-white backdrop-blur">
              <Lock className="h-4 w-4 text-gold" />
              +{property.gallery.length - 1} photos — register as agent to view
            </div>
          )}
        </div>

        {/* Action buttons — right after the photos: Delegation · Download · Wishlist */}
        <div className="mt-5 flex gap-2 sm:flex-wrap sm:gap-3">
          <AddToDelegationButton
            property={property}
            variant="button"
            className="flex-1 justify-center whitespace-nowrap px-2 py-3 text-xs sm:flex-none sm:px-6 sm:py-3.5 sm:text-sm"
          />
          {full && (
            <button
              onClick={handleDownloadBrochure}
              className="btn flex-1 justify-center whitespace-nowrap bg-red-500 px-2 py-3 text-xs text-white shadow-soft transition hover:bg-red-600 sm:flex-none sm:px-8 sm:py-3.5 sm:text-base"
            >
              <Download className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />
              <span className="sm:hidden">PDF</span>
              <span className="hidden sm:inline">Download PDF</span>
            </button>
          )}
          <button onClick={() => toggleSaved(property.id)}
            className="btn-outline hidden flex-1 justify-center whitespace-nowrap px-2 py-3 text-xs sm:flex sm:flex-none sm:px-6 sm:py-3.5 sm:text-sm">
            <Heart className={`h-4 w-4 sm:h-5 sm:w-5 ${isSaved(property.id) ? "fill-red-500 text-red-500" : ""}`} />
            {isSaved(property.id) ? "Saved" : "Wishlist"}
          </button>
          <AddToDelegationButton
            property={property}
            variant="button"
            requestBook
            className={`flex-1 justify-center whitespace-nowrap px-2 py-3 text-xs sm:flex-none sm:px-6 sm:py-3.5 sm:text-sm`}
          />
          <button onClick={handleShare} className="btn-outline hidden px-6 py-3.5 sm:flex">
            <Share2 className="h-5 w-5" />
            Share
          </button>
        </div>

        {/* Feature cards */}
        <div className="mt-6">
          <PropertyFeatureCards property={property} />
        </div>

        {property.shortDescription && (
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-charcoal/60 sm:text-base">
            {property.shortDescription}
          </p>
        )}

        {/* Locked content for guests */}
        {!full && (
          <div className="mt-10">
            <AgentLock />
          </div>
        )}

        {/* Two-column content — agents/admin only */}
        {full && (
        <div className="mt-10 grid grid-cols-1 gap-8">
          <div className="space-y-8">

            {/* Exact-address location map */}
            <div className="card-luxe overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-charcoal/[0.06] px-6 py-4">
                <h2 className="font-serif text-lg font-semibold text-charcoal">
                  Location
                </h2>
                <span className="flex items-center gap-1.5 text-sm text-charcoal/55">
                  <MapPin className="h-4 w-4 text-gold" />
                  {displayAddress(property.address, role === "admin")}
                </span>
              </div>
              <iframe
                title={`Map of ${displayAddress(property.address, role === "admin")}`}
                className="h-[420px] w-full"
                loading="lazy"
                src={`https://maps.google.com/maps?q=${encodeURIComponent(
                  displayAddress(property.address, role === "admin") || `${property.location}, Switzerland`
                )}&z=16&output=embed`}
              />
            </div>
          </div>
        </div>
        )}

        {/* Related */}
        <div className="mt-16">
          <h2 className="mb-7 font-serif text-2xl font-semibold text-charcoal">
            Similar Properties
          </h2>
          <div className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((p) => (
              <PropertyCard key={p.id} property={p} />
            ))}
          </div>
        </div>
      </div>

      <RequestModal
        property={property}
        open={requestOpen}
        onClose={() => setRequestOpen(false)}
        defaultType={requestType}
      />
    </>
  );
}
