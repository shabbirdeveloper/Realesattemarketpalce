import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ServicePage, Top } from "../../components/v35/ServiceParts.jsx";
import Ic from "../../components/v35/Ic.jsx";
import { useEnquire } from "../../components/v35/Enquire.jsx";
import { GroupCard, RecBox, askHomes } from "../../components/v40/StaysParts.jsx";
import PropertyCardSkeleton from "../../components/PropertyCardSkeleton.jsx";
import AgentLock, { useFullAccess } from "../../components/AgentLock.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useProperties } from "../../hooks/useProperties.js";
import { WEEK, plural, span, townOf } from "../../utils/homes.js";
import { KINDS, fromText, groupsOf, kindOf, stayHomes, townsIn } from "../../utils/stays.js";

const idOf = (t) => `at-${t.replace(/\W/g, "")}`;

/** Accommodations (design 40): every town shows its homes in groups by bedrooms, a group opens its own page. */
export default function AccommodationsPage() {
  const { user } = useAuth(), { full } = useFullAccess(), { properties, loading } = useProperties(), [kind, setKind] = useState(""), { enquire, ui } = useEnquire();
  const all = useMemo(() => stayHomes(properties), [properties]);
  const towns = useMemo(() => townsIn(all).map((t) => [t, all.filter((p) => townOf(p) === t && (!kind || kindOf(p) === kind))]).filter((x) => x[1].length), [all, kind]);
  const jump = (t) => { const e = document.getElementById(idOf(t)); e?.focus({ preventScroll: true }); e?.scrollIntoView({ block: "start", behavior: "smooth" }); };

  if (!user) return <ServicePage title="Accommodations"><AgentLock /></ServicePage>;
  return (
    <ServicePage title="Accommodations" className="acpage">
      {ui}
      <Top eye="Davos and Klosters" h="Accommodations" p={loading && !all.length ? "Loading…" : `${all.length} homes and hotel rooms for the WEF week, ${span(WEEK.from, WEEK.to)}. Choose a town and a size.`}>
        <Link className="vbtn soft" to="/listings"><Ic n="filter" />Search and filter all</Link>
      </Top>
      <div className="gnav" role="group" aria-label="Kind of home">
        {KINDS.map(([k, t]) => <button key={k} type="button" className="vpill" aria-pressed={kind === k} onClick={() => setKind(k)}>{t} <i>{all.filter((p) => !k || kindOf(p) === k).length}</i></button>)}
      </div>
      <nav className="actowns" aria-label="Towns">{towns.map(([t, l]) => <button key={t} type="button" onClick={() => jump(t)}><b>{t}</b><span>{l.length}</span></button>)}</nav>
      <RecBox onAsk={() => askHomes(enquire)} />
      {loading && !all.length && <div className="mt-10 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">{[1, 2, 3].map((i) => <PropertyCardSkeleton key={i} />)}</div>}
      {!loading && !towns.length && <div className="vempty mt-10"><p>No homes of this kind at the moment.</p><button type="button" className="vbtn soft" onClick={() => setKind("")}>Show all</button></div>}
      {towns.map(([t, l]) => (
        <section key={t} className="actown" id={idOf(t)} tabIndex={-1}>
          <div className="vsec-head"><div><h2>{t}</h2><span className="vcount">{[plural(l.length, "home"), fromText(l, full)].filter(Boolean).join(" · ")}</span></div></div>
          <div className="ggrid">{groupsOf(l).map(([k, g]) => <GroupCard key={k} town={t} size={k} list={g} full={full} />)}</div>
        </section>
      ))}
    </ServicePage>
  );
}
