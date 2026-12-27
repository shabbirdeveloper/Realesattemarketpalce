import { FloorIcon } from "../components/FloorFields.jsx";
import { ensuiteText, floorFact, roomsOfRow } from "../utils/rooms.js";
import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { MapPin, BedDouble, Bath, Users, Maximize, Check, X, ChevronLeft, ChevronRight, Footprints } from "lucide-react";
import Logo from "../components/Logo.jsx";
import { supabase } from "../lib/supabase.js";
import { maskAddress } from "../utils/address.js";

/** A few properties shared with one link (/s/<token>) — no login needed. */
const congressOf = (p) => (p.nearby || []).find((n) => /congress/i.test(`${n.type} ${n.name}`))?.distance || "";

function Facts({ p, className = "" }) {
  return (
    <div className={`flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-charcoal/70 ${className}`}>
      {Number(p.bedrooms) > 0 && <span className="flex items-center gap-1.5"><BedDouble className="h-4 w-4 text-gold" />{p.bedrooms} bed</span>}
      {Number(p.bathrooms) > 0 && <span className="flex items-center gap-1.5"><Bath className="h-4 w-4 text-gold" />{p.bathrooms} bath{ensuiteText(roomsOfRow(p)) && ` (${ensuiteText(roomsOfRow(p))})`}</span>}
      {floorFact(roomsOfRow(p)) && <span className="flex items-center gap-1.5"><FloorIcon className="h-4 w-4 text-gold" strokeWidth={2} />{floorFact(roomsOfRow(p)).value}</span>}
      {Number(p.max_guests) > 0 && <span className="flex items-center gap-1.5"><Users className="h-4 w-4 text-gold" />{p.max_guests} guests</span>}
      {p.size && <span className="flex items-center gap-1.5"><Maximize className="h-4 w-4 text-gold" />{p.size}</span>}
      {congressOf(p) && <span className="flex items-center gap-1.5"><Footprints className="h-4 w-4 text-gold" />{congressOf(p)} to Congress</span>}
    </div>
  );
}

function Detail({ p, onBack, n, total, onPrev, onNext }) {
  const images = p.images || [];
  const [big, setBig] = useState(0);
  const [full, setFull] = useState(false);
  useEffect(() => { setBig(0); window.scrollTo({ top: 0 }); }, [p]);
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1 font-semibold text-charcoal">
          <ChevronLeft className="h-5 w-5" /> All properties
        </button>
        <div className="flex items-center gap-2 text-sm font-semibold text-charcoal/60">
          <button type="button" onClick={onPrev} disabled={n === 0} aria-label="Previous property" className="grid h-9 w-9 place-items-center rounded-full border border-[#b5ad9d] disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button>
          {n + 1} / {total}
          <button type="button" onClick={onNext} disabled={n === total - 1} aria-label="Next property" className="grid h-9 w-9 place-items-center rounded-full border border-[#b5ad9d] disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>
      {images.length > 0 && (
        <div className="overflow-hidden rounded-[20px] border border-[#e0dbd0] bg-[#fcfbf7]">
          <img src={images[big]?.url} alt={images[big]?.label || p.title} onClick={() => setFull(true)}
            className="h-[300px] w-full cursor-zoom-in object-cover sm:h-[460px]" />
          {images.length > 1 && (
            <div className="flex gap-2 overflow-x-auto p-3">
              {images.map((im, i) => (
                <button key={i} type="button" onClick={() => setBig(i)}
                  className={`h-16 w-24 shrink-0 overflow-hidden rounded-lg border-2 ${i === big ? "border-gold" : "border-transparent"}`}>
                  <img src={im.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="mt-5 rounded-[20px] border border-[#e0dbd0] bg-[#fcfbf7] p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-heading text-2xl font-bold tracking-[-.02em] sm:text-3xl">{p.title}</h1>
            <p className="mt-1.5 flex items-center gap-1.5 text-charcoal/60"><MapPin className="h-4 w-4 text-gold" />{maskAddress(p.address) || p.location}</p>
          </div>
          {p.price && <p className="font-heading text-xl font-bold">{p.price}</p>}
        </div>
        <Facts p={p} className="mt-4" />
        {(p.full_description || p.short_description) && (
          <p className="mt-5 whitespace-pre-line leading-relaxed text-charcoal/70">{p.full_description || p.short_description}</p>
        )}
        {(p.amenities || []).length > 0 && (
          <div className="mt-6">
            <h2 className="font-heading text-lg font-bold">Amenities</h2>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {p.amenities.map((a, i) => <span key={i} className="flex items-center gap-1.5 text-sm text-charcoal/70"><Check className="h-4 w-4 text-gold" />{a}</span>)}
            </div>
          </div>
        )}
      </div>
      {full && images.length > 0 && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95" onClick={() => setFull(false)}>
          <button type="button" className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white" onClick={() => setFull(false)} aria-label="Close"><X className="h-6 w-6" /></button>
          {images.length > 1 && (
            <>
              <button type="button" aria-label="Previous photo" className="absolute left-3 rounded-full bg-white/10 p-2.5 text-white"
                onClick={(e) => { e.stopPropagation(); setBig((big - 1 + images.length) % images.length); }}><ChevronLeft className="h-7 w-7" /></button>
              <button type="button" aria-label="Next photo" className="absolute right-3 rounded-full bg-white/10 p-2.5 text-white"
                onClick={(e) => { e.stopPropagation(); setBig((big + 1) % images.length); }}><ChevronRight className="h-7 w-7" /></button>
            </>
          )}
          <img src={images[big]?.url} alt="" onClick={(e) => e.stopPropagation()} className="max-h-[92vh] max-w-[94vw] object-contain" />
          <p className="absolute bottom-4 left-1/2 -translate-x-1/2 text-sm text-white/70">{big + 1} / {images.length}{images[big]?.label ? ` · ${images[big].label}` : ""}</p>
        </div>
      )}
    </>
  );
}

export default function SharedSelectionPage() {
  const { token } = useParams();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(undefined);

  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots"; meta.content = "noindex,nofollow";
    document.head.appendChild(meta);
    supabase.rpc("get_selection", { p_token: token })
      .then(({ data: d }) => setData(d ?? null))
      .catch(() => setData(null));
    return () => meta.remove();
  }, [token]);

  if (data === undefined)
    return <div className="flex min-h-screen items-center justify-center bg-charcoal text-white/60">Opening properties…</div>;
  if (!data || !(data.properties || []).length)
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-charcoal px-6 text-center">
        <p className="text-xs uppercase tracking-[0.3em] text-gold">Rebook</p>
        <h1 className="mt-3 font-heading text-2xl font-bold text-white">This link is invalid or has expired</h1>
        <p className="mt-2 text-sm text-white/60">Please ask for a fresh link.</p>
      </div>
    );

  const list = data.properties;
  const i = Number(params.get("i"));
  const open = Number.isInteger(i) && i >= 0 && i < list.length && params.has("i") ? i : -1;
  const go = (k) => setParams(k < 0 ? {} : { i: String(k) });

  return (
    <div className="min-h-screen bg-[#efece5] text-charcoal">
      <header className="bg-charcoal px-6 py-5">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <Logo light />
          <span className="text-xs uppercase tracking-[0.3em] text-gold">Private selection</span>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">
        {open >= 0 ? (
          <Detail p={list[open]} n={open} total={list.length} onBack={() => go(-1)} onPrev={() => go(open - 1)} onNext={() => go(open + 1)} />
        ) : (
          <>
            <h1 className="font-heading text-[32px] font-bold leading-tight tracking-[-.025em] sm:text-[40px]">{data.title || "Properties for you"}</h1>
            <p className="mt-1 text-[15px] text-[#625d54]">{list.length} {list.length === 1 ? "property" : "properties"} in Davos · WEF 16–23 January 2027</p>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((p, k) => (
                <button key={k} type="button" onClick={() => go(k)}
                  className="overflow-hidden rounded-[20px] border border-[#e0dbd0] bg-[#fcfbf7] text-left transition hover:shadow-[0_12px_32px_#0000001f]">
                  <div className="aspect-[4/3] bg-[#e7e2d7]">
                    {p.images?.[0]?.url && <img src={p.images[0].url} alt="" loading="lazy" className="h-full w-full object-cover" />}
                  </div>
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <b className="text-[17px] font-bold leading-snug">{p.title}</b>
                      {p.price && <span className="whitespace-nowrap font-heading text-sm font-extrabold">{p.price}</span>}
                    </div>
                    <p className="mt-0.5 text-sm text-charcoal/60">{[p.location, p.property_type].filter(Boolean).join(" · ")}</p>
                    <Facts p={p} className="mt-2.5" />
                  </div>
                </button>
              ))}
            </div>
          </>
        )}
        <p className="mt-8 text-center text-[11px] text-charcoal/40">Shared privately by Rebook</p>
      </main>
    </div>
  );
}
