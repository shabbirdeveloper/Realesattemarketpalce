import { FloorIcon } from "../components/FloorFields.jsx";
import { bathText, floorFact, roomsOfRow } from "../utils/rooms.js";
import { maskAddress } from "../utils/address.js";
import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, MapPin, BedDouble, Bath, Users, Maximize, Calendar, Check, X, ChevronLeft, ChevronRight } from "lucide-react";
import Logo from "../components/Logo.jsx";
import { supabase } from "../lib/supabase.js";
import { chf } from "../services/booking.js";

/** Single property inside a private shared proposal — no login required. */
export default function ProposalPropertyPage() {
  const { token, pid } = useParams();
  const [p, setP] = useState(undefined);
  const [big, setBig] = useState(0);
  const [full, setFull] = useState(false);

  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots"; meta.content = "noindex,nofollow";
    document.head.appendChild(meta);
    supabase.rpc("get_proposal_property", { p_token: token, p_property: pid })
      .then(({ data }) => setP(data ?? null))
      .catch(() => setP(null));
    return () => meta.remove();
  }, [token, pid]);

  if (p === undefined)
    return <div className="flex min-h-screen items-center justify-center bg-charcoal text-white/60">Loading property…</div>;
  if (!p)
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-charcoal px-6 text-center">
        <p className="text-xs uppercase tracking-[0.3em] text-gold">Rebook</p>
        <h1 className="mt-3 font-serif text-2xl font-bold text-white">This property is not available in this proposal</h1>
        <Link to={`/proposal/${token}`} className="btn-gold mt-6">Back to Proposal</Link>
      </div>
    );

  const images = p.images || [];

  return (
    <div className="min-h-screen bg-cloud">
      <header className="bg-charcoal px-6 py-6">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <Logo light />
          <Link to={`/proposal/${token}`}
            className="flex items-center gap-1.5 text-sm font-semibold text-white/70 hover:text-gold">
            <ArrowLeft className="h-4 w-4" /> Back to Proposal
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8">
        {/* Gallery */}
        {images.length > 0 && (
          <div className="overflow-hidden rounded-2xl bg-white shadow-soft">
            <img src={images[big]?.url} alt={images[big]?.label || p.title}
              onClick={() => setFull(true)}
              className="h-[320px] w-full cursor-zoom-in object-cover sm:h-[440px]" />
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
          <h1 className="font-serif text-2xl font-bold uppercase text-charcoal sm:text-3xl">{p.title}</h1>
          <p className="mt-2 flex items-center gap-1.5 text-charcoal/55">
            <MapPin className="h-4 w-4 text-gold" /> {maskAddress(p.address) || p.location}
          </p>

          <div className="mt-5 flex flex-wrap gap-5 text-sm font-semibold text-charcoal/70">
            <span className="flex items-center gap-1.5"><BedDouble className="h-4 w-4 text-gold" />{p.bedrooms} Beds</span>
            <span className="flex items-center gap-1.5"><Bath className="h-4 w-4 text-gold" />{bathText(roomsOfRow(p)) || `${p.bathrooms ?? "–"} Baths`}</span>
            {floorFact(roomsOfRow(p)) && <span className="flex items-center gap-1.5"><FloorIcon className="h-4 w-4 text-gold" strokeWidth={2} />{floorFact(roomsOfRow(p)).value}</span>}
            {p.max_guests && <span className="flex items-center gap-1.5"><Users className="h-4 w-4 text-gold" />{p.max_guests} Guests</span>}
            {p.size && <span className="flex items-center gap-1.5"><Maximize className="h-4 w-4 text-gold" />{p.size}</span>}
          </div>

          {(p.short_description || p.full_description) && (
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

          {/* Selection in this proposal */}
          {(p.items || []).map((it, i) => (
            <div key={i} className="mt-6 flex flex-wrap items-center gap-4 rounded-xl bg-cloud p-4">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-charcoal/70">
                <Calendar className="h-4 w-4 text-gold" />
                {it.check_in} → {it.check_out}
              </span>
              <span className="text-sm text-charcoal/60">
                {it.units} unit{it.units > 1 ? "s" : ""}{it.group ? ` · ${it.group}` : ""}
                {it.guests ? ` · ${it.guests} guests` : ""}
              </span>
              <span className="flex-1" />
              {it.line_total_minor != null ? (
                <span className="font-serif text-lg font-bold text-charcoal">{chf(it.line_total_minor)}</span>
              ) : (
                <span className="text-xs font-bold text-charcoal/45">PRICE ON REQUEST</span>
              )}
            </div>
          ))}
        </div>

        <p className="mt-6 text-center text-[11px] text-charcoal/40">
          Private proposal by Rebook — this page is only accessible through your personal link.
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
