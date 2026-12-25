import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ServicePage, Top } from "../../components/v35/ServiceParts.jsx";
import Ic from "../../components/v35/Ic.jsx";
import PropertyCard from "../../components/PropertyCard.jsx";
import PropertyCardSkeleton from "../../components/PropertyCardSkeleton.jsx";
import AgentLock, { useFullAccess } from "../../components/AgentLock.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useProperties } from "../../hooks/useProperties.js";
import { TOWNS, chf, isHidden, isHotel, isStudio, n0, plural, rentOf, span, townOf, WEEK } from "../../utils/homes.js";

/* Accommodations, town by town and then by kind (v35). */
const KINDS = [["", "All"], ["apartment", "Apartments"], ["chalet", "Chalets and houses"], ["studio", "Studios"], ["hotel", "Hotels and hotel rooms"]];
const OTHER = ["Commercial", "Office", "Event Space", "Restaurant", "Shop", "Spa", "Land"];
const kindOf = (p) => (isHotel(p) ? "hotel" : isStudio(p) ? "studio" : /chalet|house|villa|residence/i.test(p.propertyType || "") ? "chalet" : "apartment");
const idOf = (t) => `at-${t.replace(/\W/g, "")}`;

export default function AccommodationsPage() {
  const { user } = useAuth();
  const { full } = useFullAccess();
  const { properties, loading } = useProperties();
  const [kind, setKind] = useState("");
  const [open, setOpen] = useState([]); // towns shown in full
  const all = useMemo(() => properties.filter((p) => !isHidden(p) && !OTHER.includes(p.propertyType)).map((p) => ({ p, k: kindOf(p), t: townOf(p) })), [properties]);
  const towns = useMemo(() => {
    const names = [...TOWNS, ...new Set(all.map((x) => x.t).filter((t) => !TOWNS.includes(t)))];
    return names.map((t) => [t, all.filter((x) => x.t === t && (!kind || x.k === kind)).map((x) => x.p)]).filter((x) => x[1].length);
  }, [all, kind]);
  const jump = (t) => { const e = document.getElementById(idOf(t)); e?.focus({ preventScroll: true }); e?.scrollIntoView({ block: "start", behavior: "smooth" }); };

  if (!user) return <ServicePage title="Accommodations"><AgentLock /></ServicePage>;
  return (
    <ServicePage title="Accommodations" className="acpage">
      <Top eye="Davos and Klosters" h="Accommodations" p={loading && !all.length ? "Loading…" : `${all.length} homes and hotel rooms for the WEF week, ${span(WEEK.from, WEEK.to)}. Longer stays on request.`}>
        <Link className="vbtn soft" to="/listings"><Ic n="filter" />Search and filter all</Link>
      </Top>
      <div className="gnav" role="group" aria-label="Kind of home">
        {KINDS.map(([k, t]) => <button key={k} type="button" className="vpill" aria-pressed={kind === k} onClick={() => { setKind(k); setOpen([]); }}>{t} <i>{all.filter((x) => !k || x.k === k).length}</i></button>)}
      </div>
      <nav className="actowns" aria-label="Towns">{towns.map(([t, l]) => <button key={t} type="button" onClick={() => jump(t)}><b>{t}</b><span>{l.length}</span></button>)}</nav>
      {loading && !all.length && <div className="mt-10 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">{[1, 2, 3].map((i) => <PropertyCardSkeleton key={i} />)}</div>}
      {towns.map(([t, l]) => {
        const more = open.includes(t), beds = Math.max(...l.map((p) => n0(p.bedrooms))), rents = full ? l.map(rentOf).filter(Boolean) : [];
        return (
          <section key={t} className="actown" id={idOf(t)} tabIndex={-1}>
            <div className="vsec-head"><div><h2>{t}</h2><span className="vcount">{[plural(l.length, "property"), beds ? `up to ${plural(beds, "bedroom")}` : "", rents.length ? `from ${chf(Math.min(...rents))}` : ""].filter(Boolean).join(" · ")}</span></div></div>
            <div className="grid grid-cols-1 gap-x-8 gap-y-10 md:grid-cols-2 xl:grid-cols-3">{(more ? l : l.slice(0, 3)).map((p) => <PropertyCard key={p.id} property={p} />)}</div>
            {l.length > 3 && <div className="gmore"><button type="button" className="vpill" aria-expanded={more} onClick={() => { setOpen(more ? open.filter((x) => x !== t) : [...open, t]); if (more) jump(t); }}>{more ? "Show fewer" : `Show all ${l.length} in ${t}`}</button></div>}
          </section>
        );
      })}
    </ServicePage>
  );
}
