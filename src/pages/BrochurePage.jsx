import { useParams, Link } from "react-router-dom";
import { ArrowLeft, Printer } from "lucide-react";
import { useProperty } from "../hooks/useProperties.js";
import { useAuth } from "../context/AuthContext.jsx";
import AgentLock, { useFullAccess } from "../components/AgentLock.jsx";
import { displayAddress } from "../utils/address.js";

/**
 * Print-ready property brochure — landscape magazine style.
 * Full-bleed photo pages, charcoal "At a glance" panel, serif display type.
 * Use the browser's "Save as PDF" (landscape is set via @page).
 */

const FOOT =
  "Confidential · Subject to NDA · Not to be shared without the author's consent.";

function Foot({ n }) {
  return (
    <div className="br-foot flex items-center justify-between">
      <span>{FOOT}</span>
      {n && <span className="tracking-[0.3em] text-gold/80">{String(n).padStart(2, "0")}</span>}
    </div>
  );
}

export default function BrochurePage() {
  const { role, loading: authLoading } = useAuth();
  const { slug } = useParams();
  const { property, loading } = useProperty(slug);
  const full = useFullAccess(); // admin or approved agent

  if (loading || authLoading)
    return <div className="p-10 text-center text-charcoal/50">Preparing brochure…</div>;

  if (!property)
    return (
      <div className="p-10 text-center">
        <p className="text-charcoal/60">Property not found.</p>
        <Link to="/listings" className="btn-gold mt-6">Back to Listings</Link>
      </div>
    );

  if (!full)
    return (
      <div className="mx-auto max-w-xl p-8">
        <AgentLock title="Brochures are available to registered agents" />
      </div>
    );

  const imgs = property.gallery || [];
  const cover = imgs[0];
  const glanceImg = imgs[1] || cover;
  const rest = imgs.slice(2, 12); // up to 10 photo-page images
  const pairs = [];
  for (let i = 0; i < rest.length; i += 2) pairs.push(rest.slice(i, i + 2));

  const addr = displayAddress(property.address, role === "admin");
  const congress = (property.nearbyPlaces || []).find((n) =>
    `${n.name}`.toLowerCase().includes("congress"));
  const promenade = (property.nearbyPlaces || []).find((n) =>
    `${n.name}`.toLowerCase().includes("promenade"));

  const glanceRows = [
    property.furnished && { k: property.furnished, v: "READY" },
    property.size && { k: `Living space ${property.size}`, v: "MEASURED" },
    property.maxGuests && { k: `Sleeps up to ${property.maxGuests} guests`, v: "CAPACITY" },
    { k: `Parking ${property.parking === "No" ? "on request" : property.parking || "—"}`, v: "ACCESS" },
    congress && { k: "Congress Centre", v: congress.distance?.toUpperCase?.() || congress.distance },
    promenade && { k: "Promenade", v: promenade.distance },
    ...(property.amenities || []).slice(0, 4).map((a) => ({ k: a, v: "INCLUDED" })),
  ].filter(Boolean).slice(0, 8);

  const label = (im, fb) => (im?.label && im.label.trim()) || fb;

  return (
    <div className="br-wrap min-h-screen bg-charcoal/95 py-8 print:bg-white print:py-0">
      <style>{`
        .br-pg { width: 297mm; height: 210mm; position: relative; overflow: hidden;
                 margin: 0 auto 24px; background: #1A1A1A; }
        .br-pg::before { content: ""; position: absolute; top: 0; left: 0; right: 0;
                 height: 1.2mm; background: linear-gradient(90deg,#B8924A,#E8DCC4,#B8924A);
                 z-index: 30; }
        .br-line { display:inline-block; width: 34px; height: 1px;
                 background:#B8924A; vertical-align: middle; margin-right: 10px; }
        .br-foot { position: absolute; left: 0; right: 0; bottom: 0; z-index: 20;
                   background: #141414; color: rgba(255,255,255,.45);
                   font-size: 6.5pt; letter-spacing: .08em; padding: 2mm 8mm; }
        .br-eyebrow { font-size: 8pt; letter-spacing: .4em; text-transform: uppercase;
                      color: rgba(255,255,255,.75); font-weight: 700; }
        .br-serif { font-family: "Playfair Display", Georgia, serif; }
        @media screen { .br-pg { box-shadow: 0 20px 60px rgba(0,0,0,.45); } }
        @media print {
          @page { size: A4 landscape; margin: 0; }
          html, body { background: #fff !important; }
          * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          .br-pg { margin: 0; page-break-after: always; }
          .br-pg:last-child { page-break-after: auto; }
        }
      `}</style>

      {/* Toolbar (screen only) */}
      <div className="mx-auto mb-5 flex max-w-[297mm] items-center justify-between px-2 print:hidden">
        <Link to={`/property/${property.slug}`}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-white/70 hover:text-gold">
          <ArrowLeft className="h-4 w-4" /> Back to property
        </Link>
        <button onClick={() => window.print()} className="btn-gold">
          <Printer className="h-4 w-4" /> Print / Save as PDF
        </button>
      </div>

      {/* ---------- PAGE 1 — HERO ---------- */}
      <div className="br-pg">
        {cover && (
          <img src={cover.url} alt="" className="absolute inset-0 h-full w-full object-cover" />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-charcoal/90 via-charcoal/45 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-[40mm] bg-gradient-to-t from-charcoal/70 to-transparent" />
        <div className="absolute inset-0 flex flex-col justify-center p-[14mm] pr-[40%]">
          <p className="br-eyebrow"><span className="br-line" />{property.location}</p>
          <h1 className="br-serif mt-4 text-[40pt] font-bold leading-[1.0] text-white">
            {property.title}
          </h1>
          <div className="mt-4 h-px w-16 bg-gold" />
          <p className="br-serif mt-4 max-w-md text-[12pt] italic leading-snug text-white/85">
            {property.shortDescription}
          </p>
          {addr && <p className="mt-3 text-[9pt] text-white/60">{addr}</p>}

          <div className="mt-8 flex gap-3">
            <div className="border-t-2 border-gold bg-black/30 px-6 py-3.5 backdrop-blur">
              <p className="br-serif text-[20pt] leading-none text-white">{property.bedrooms}</p>
              <p className="mt-1 text-[6.5pt] uppercase tracking-[.3em] text-white/70">Bedrooms</p>
            </div>
            <div className="border-t-2 border-gold bg-black/30 px-6 py-3.5 backdrop-blur">
              <p className="br-serif text-[20pt] leading-none text-white">{property.bathrooms}</p>
              <p className="mt-1 text-[6.5pt] uppercase tracking-[.3em] text-white/70">
                Bathroom{property.bathrooms > 1 ? "s" : ""}
              </p>
            </div>
            {property.furnished && (
              <div className="border-t-2 border-gold bg-black/30 px-6 py-3.5 backdrop-blur">
                <p className="br-serif text-[20pt] leading-none text-white">{property.furnished}</p>
                <p className="mt-1 text-[6.5pt] uppercase tracking-[.3em] text-white/70">Ready to move in</p>
              </div>
            )}
          </div>
        </div>
        <Foot n={2} />
      </div>

      {/* ---------- PAGE 2 — AT A GLANCE ---------- */}
      <div className="br-pg flex">
        <div className="relative h-full w-[52%]">
          {glanceImg && (
            <img src={glanceImg.url} alt="" className="absolute inset-0 h-full w-full object-cover" />
          )}
        </div>
        <div className="flex h-full w-[48%] flex-col bg-charcoal p-[12mm] pb-[16mm]">
          <p className="br-eyebrow !text-gold">The Property</p>
          <h2 className="br-serif mt-2 text-[26pt] font-semibold text-white">At a glance</h2>

          <div className="mt-6 flex gap-12">
            <div>
              <p className="br-serif text-[30pt] leading-none text-white">{property.bedrooms}</p>
              <div className="mt-2 h-px w-20 bg-gold" />
              <p className="mt-2 text-[7pt] uppercase tracking-[.3em] text-white/60">Bedrooms</p>
            </div>
            <div>
              <p className="br-serif text-[30pt] leading-none text-white">{property.bathrooms}</p>
              <div className="mt-2 h-px w-20 bg-gold" />
              <p className="mt-2 text-[7pt] uppercase tracking-[.3em] text-white/60">
                Bathroom{property.bathrooms > 1 ? "s" : ""}
              </p>
            </div>
          </div>

          <div className="mt-7 flex-1">
            {glanceRows.map((r, i) => (
              <div key={i}
                className="flex items-center justify-between border-b border-white/10 py-[2.6mm]">
                <span className="text-[9.5pt] font-semibold text-white/90">{r.k}</span>
                <span className="text-[6.5pt] font-bold uppercase tracking-[.25em] text-gold">{r.v}</span>
              </div>
            ))}
          </div>
        </div>
        <Foot n={2} />
      </div>

      {/* ---------- PHOTO PAGES ---------- */}
      {pairs.map((pair, pi) =>
        pair.length === 2 ? (
          <div key={pi} className="br-pg flex">
            {pair.map((im, i) => (
              <div key={i} className="relative h-full w-1/2">
                <img src={im.url} alt="" className="absolute inset-0 h-full w-full object-cover" />
                <div className="absolute inset-x-0 bottom-0 h-[45mm] bg-gradient-to-t from-charcoal/85 to-transparent" />
                <div className="absolute bottom-[10mm] left-[10mm]">
                  <div className="mb-2 h-[2px] w-10 bg-gold" />
                  <p className="br-eyebrow">{label(im, "Interior")}</p>
                  <p className="br-serif mt-1 text-[20pt] font-semibold text-white">
                    {label(im, "Living space")}
                  </p>
                </div>
              </div>
            ))}
            <Foot n={pi + 3} />
          </div>
        ) : (
          <div key={pi} className="br-pg">
            <img src={pair[0].url} alt="" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-x-0 bottom-0 h-[55mm] bg-gradient-to-t from-charcoal/85 to-transparent" />
            <div className="absolute bottom-[12mm] left-[14mm] max-w-[60%]">
              <div className="mb-2 h-[2px] w-10 bg-gold" />
              <p className="br-eyebrow">{label(pair[0], "Interior")}</p>
              <p className="br-serif mt-1 text-[24pt] font-semibold text-white">
                {label(pair[0], "Living space")}
              </p>
            </div>
            <Foot n={pi + 3} />
          </div>
        )
      )}

      {/* ---------- LAST PAGE — LOCATION / DISTANCES ---------- */}
      {(property.nearbyPlaces || []).length > 0 && (
        <div className="br-pg bg-charcoal">
          <div className="flex h-full">
            <div className="w-[38%] border-r border-white/10 p-[12mm]">
              <p className="br-eyebrow !text-gold">Getting Around</p>
              <h2 className="br-serif mt-2 text-[24pt] font-semibold leading-tight text-white">
                {property.location}:<br />distances that matter
              </h2>
              <div className="mt-8 space-y-6">
                {(property.nearbyPlaces || []).slice(0, 5).map((n, i) => (
                  <div key={i} className="border-b border-white/10 pb-4">
                    <p className="br-serif text-[20pt] leading-none text-white">{n.distance}</p>
                    <p className="mt-1.5 text-[7.5pt] uppercase tracking-[.25em] text-white/60">{n.name}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="relative flex w-[62%] items-center justify-center p-[12mm]">
              {imgs[imgs.length - 1] && (
                <img src={imgs[imgs.length - 1].url} alt=""
                  className="absolute inset-0 h-full w-full object-cover opacity-30" />
              )}
              <div className="relative bg-charcoal/80 px-10 py-8 text-center backdrop-blur">
                <p className="br-eyebrow">Door to door</p>
                <p className="br-serif mt-2 text-[30pt] font-semibold text-gold">
                  {congress ? congress.distance : property.location}
                </p>
                <p className="mt-1 text-[8pt] uppercase tracking-[.3em] text-white/70">
                  {congress ? "to the Congress Centre" : "Switzerland"}
                </p>
              </div>
            </div>
          </div>
          <Foot />
        </div>
      )}
    </div>
  );
}
