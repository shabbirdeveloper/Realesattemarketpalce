import { FloorIcon } from "../components/FloorFields.jsx";
import { bathText, floorFact, roomsOfRow } from "../utils/rooms.js";
import { maskAddress } from "../utils/address.js";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { MapPin, BedDouble, Bath, Users, Maximize, Check, X, ChevronLeft, ChevronRight } from "lucide-react";
import Logo from "../components/Logo.jsx";
import { supabase } from "../lib/supabase.js";

/** Single property opened via a direct share link — no login required. */
export default function SharedPropertyPage() {
  const { token } = useParams();
  const [p, setP] = useState(undefined);
  const [big, setBig] = useState(0);
  const [full, setFull] = useState(false);   // fullscreen lightbox

  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots"; meta.content = "noindex,nofollow";
    document.head.appendChild(meta);
    supabase.rpc("get_shared_property", { p_token: token })
      .then(({ data }) => setP(data ?? null))
      .catch(() => setP(null));
    return () => meta.remove();
  }, [token]);

  if (p === undefined)
    return <div className="flex min-h-screen items-center justify-center bg-charcoal text-white/60">Opening property…</div>;
  if (!p)
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-charcoal px-6 text-center">
        <p className="text-xs uppercase tracking-[0.3em] text-gold">Rebook</p>
        <h1 className="mt-3 font-serif text-2xl font-bold text-white">This link is invalid or has expired</h1>
        <p className="mt-2 text-sm text-white/60">Please ask for a fresh link.</p>
      </div>
    );

  const images = p.images || [];

  return (
    <div className="min-h-screen bg-cloud">
      <header className="bg-charcoal px-6 py-6">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <Logo light />
          <span className="text-xs uppercase tracking-[0.3em] text-gold">Private View</span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8">
        {images.length > 0 && (
          <div className="overflow-hidden rounded-2xl bg-white shadow-soft">
            <img src={images[big]?.url} alt={images[big]?.label || p.title}
              onClick={() => setFull(true)}
              className="h-[320px] w-full cursor-zoom-in object-cover sm:h-[460px]" />
            {images.length > 1 && (
              <div className="flex gap-2 overflow-x-auto p-3">
                {images.map((im, i) => (
                  <button key={i} onClick={() => setBig(i)}
                    className={`relative h-16 w-24 shrink-0 overflow-hidden rounded-lg border-2 ${i === big ? "border-gold" : "border-transparent"}`}>
                    <img src={im.url} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="mt-6 rounded-2xl bg-white p-6 shadow-soft sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="font-serif text-2xl font-bold uppercase text-charcoal sm:text-3xl">{p.title}</h1>
              <p className="mt-2 flex items-center gap-1.5 text-charcoal/55">
                <MapPin className="h-4 w-4 text-gold" /> {maskAddress(p.address) || p.location}
              </p>
            </div>
            {p.price && (
              <p className="font-serif text-2xl font-bold text-charcoal">{p.price}</p>
            )}
          </div>

          <div className="mt-5 flex flex-wrap gap-5 text-sm font-semibold text-charcoal/70">
            <span className="flex items-center gap-1.5"><BedDouble className="h-4 w-4 text-gold" />{p.bedrooms} Beds</span>
            <span className="flex items-center gap-1.5"><Bath className="h-4 w-4 text-gold" />{bathText(roomsOfRow(p)) || `${p.bathrooms ?? "–"} Baths`}</span>
            {floorFact(roomsOfRow(p)) && <span className="flex items-center gap-1.5"><FloorIcon className="h-4 w-4 text-gold" strokeWidth={2} />{floorFact(roomsOfRow(p)).value}</span>}
            {p.max_guests && <span className="flex items-center gap-1.5"><Users className="h-4 w-4 text-gold" />{p.max_guests} Guests</span>}
            {p.size && <span className="flex items-center gap-1.5"><Maximize className="h-4 w-4 text-gold" />{p.size}</span>}
          </div>

          {(p.full_description || p.short_description) && (
            <p className="mt-5 leading-relaxed text-charcoal/65">
              {p.full_description || p.short_description}
            </p>
          )}

          {(p.amenities || []).length > 0 && (
            <div className="mt-6">
              <h2 className="font-serif text-lg font-bold text-charcoal">Amenities</h2>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {p.amenities.map((a, i) => (
                  <span key={i} className="flex items-center gap-1.5 text-sm text-charcoal/65">
                    <Check className="h-4 w-4 text-gold" /> {a}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <p className="mt-6 text-center text-[11px] text-charcoal/40">
          Shared privately by Rebook · swisproperty.vercel.app
        </p>
      </main>

      {/* Fullscreen lightbox */}
      {full && images.length > 0 && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95"
          onClick={() => setFull(false)}>
          <button className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
            onClick={() => setFull(false)}>
            <X className="h-6 w-6" />
          </button>
          {images.length > 1 && (
            <>
              <button className="absolute left-3 rounded-full bg-white/10 p-2.5 text-white hover:bg-white/20"
                onClick={(e) => { e.stopPropagation(); setBig((big - 1 + images.length) % images.length); }}>
                <ChevronLeft className="h-7 w-7" />
              </button>
              <button className="absolute right-3 rounded-full bg-white/10 p-2.5 text-white hover:bg-white/20"
                onClick={(e) => { e.stopPropagation(); setBig((big + 1) % images.length); }}>
                <ChevronRight className="h-7 w-7" />
              </button>
            </>
          )}
          <img src={images[big]?.url} alt=""
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92vh] max-w-[94vw] object-contain" />
          <p className="absolute bottom-4 left-1/2 -translate-x-1/2 text-sm text-white/70">
            {big + 1} / {images.length}{images[big]?.label ? ` · ${images[big].label}` : ""}
          </p>
        </div>
      )}
    </div>
  );
}
