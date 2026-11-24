import { statusLabel } from "../data/sampleProperties.js";
import { displayAddress } from "../utils/address.js";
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
  CalendarDays,
  ShoppingBag,
} from "lucide-react";
import { MessageSquare } from "lucide-react";
import RequestModal from "../components/RequestModal.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import PropertyGallery from "../components/PropertyGallery.jsx";
import PropertyFeatureCards from "../components/PropertyFeatureCards.jsx";
import ContactAgentCard from "../components/ContactAgentCard.jsx";
import PropertyCard from "../components/PropertyCard.jsx";
import { useProperty, useProperties } from "../hooks/useProperties.js";
import { useSaved } from "../context/SavedContext.jsx";
import AddToDelegationButton from "../components/AddToDelegationButton.jsx";
import { EVENT_DATES } from "../config/event.js";
import AgentLock, { useFullAccess } from "../components/AgentLock.jsx";
import { Lock } from "lucide-react";

export default function PropertyDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { property, loading } = useProperty(slug);
  const { properties: allProperties } = useProperties();
  const { isSaved, toggleSaved } = useSaved();
  const { role } = useAuth();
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
    navigate(`/brochure/${property.slug}`);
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

      <div className="container-luxe py-8">
        {/* Title row */}
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-gold px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-white">
                {statusLabel(property.status)}
              </span>
              
            </div>
            <h1 className="mt-3 font-serif text-3xl font-semibold uppercase text-charcoal sm:text-4xl">
              {property.title}
            </h1>
            <p className="mt-2 flex items-center gap-1.5 text-charcoal/55">
              <MapPin className="h-4 w-4 text-gold" />
              {displayAddress(property.address, role === "admin")}
            </p>
          </div>
          <div className="text-left lg:text-right">
            <p className="text-xs uppercase tracking-wide text-charcoal/45">
              {property.status === "For Rent" ? "WEF-Rental Price" : "Asking Price"}
            </p>
            {full ? (
              <p className="font-serif text-3xl font-semibold text-charcoal sm:text-4xl">
                {property.price}
              </p>
            ) : (
              <p className="flex items-center gap-2 font-serif text-2xl font-semibold text-charcoal/50 lg:justify-end">
                <Lock className="h-5 w-5 text-gold" /> Agents only
              </p>
            )}
          </div>
        </div>

        <p className="mt-4 max-w-3xl leading-relaxed text-charcoal/65">
          {property.shortDescription}
        </p>

        {/* Event check-in / check-out */}
        <div className="mt-6 flex flex-wrap gap-3">
          <span className="flex items-center gap-2 rounded-full border border-gold/30 bg-white px-4 py-2.5 text-sm font-bold text-charcoal shadow-soft">
            <CalendarDays className="h-4 w-4 text-gold" />
            <span className="text-[10px] font-bold uppercase tracking-wide text-charcoal/45">Check-in</span>
            16 Jan 2027
          </span>
          <span className="flex items-center gap-2 rounded-full border border-gold/30 bg-white px-4 py-2.5 text-sm font-bold text-charcoal shadow-soft">
            <CalendarDays className="h-4 w-4 text-gold" />
            <span className="text-[10px] font-bold uppercase tracking-wide text-charcoal/45">Check-out</span>
            23 Jan 2027
          </span>
        </div>

        {/* Gallery — guests see only the first photo */}
        <div className="relative mt-8">
          <PropertyGallery
            images={full ? property.gallery : property.gallery.slice(0, 1)}
            title={property.title}
          />
          {!full && property.gallery.length > 1 && (
            <div className="pointer-events-none absolute bottom-4 right-4 flex items-center gap-2 rounded-xl bg-charcoal/85 px-4 py-2 text-sm font-semibold text-white backdrop-blur">
              <Lock className="h-4 w-4 text-gold" />
              +{property.gallery.length - 1} photos — register as agent to view
            </div>
          )}
        </div>

        {/* Feature cards */}
        <div className="mt-8">
          <PropertyFeatureCards property={property} />
        </div>

        {/* Action buttons */}
        <div className="mt-6 flex flex-wrap gap-3">
          {full && (
            <button
              onClick={handleDownloadBrochure}
              className="btn bg-red-500 px-8 py-3.5 text-base text-white shadow-soft transition hover:bg-red-600"
            >
              <Download className="h-5 w-5" />
              Download Brochure
            </button>
          )}
          <button onClick={handleShare} className="btn-outline px-6 py-3.5">
            <Share2 className="h-5 w-5" />
            Share
          </button>
          <AddToDelegationButton
            property={property}
            variant="button"
            className="px-6 py-3.5"
          />
          <button onClick={() => toggleSaved(property.id)} className="btn-outline px-6 py-3.5">
            <Heart className={`h-5 w-5 ${isSaved(property.id) ? "fill-red-500 text-red-500" : ""}`} />
            {isSaved(property.id) ? "Saved" : "Wishlist"}
          </button>
        </div>

        {/* Locked content for guests */}
        {!full && (
          <div className="mt-10">
            <AgentLock />
          </div>
        )}

        {/* Two-column content — agents/admin only */}
        {full && (
        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-3">
          <div className="space-y-8 lg:col-span-2">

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
          <div>
            <ContactAgentCard
              property={property}
              onDownloadBrochure={handleDownloadBrochure}
              onRequestViewing={() => openRequest("Booking")}
            />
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
