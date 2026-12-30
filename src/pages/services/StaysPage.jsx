import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ServicePage, Top } from "../../components/v35/ServiceParts.jsx";
import Ic from "../../components/v35/Ic.jsx";
import { useEnquire } from "../../components/v35/Enquire.jsx";
import { RecBox, askHomes } from "../../components/v40/StaysParts.jsx";
import PropertyCard from "../../components/PropertyCard.jsx";
import AgentLock, { useFullAccess } from "../../components/AgentLock.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useProperties } from "../../hooks/useProperties.js";
import { plural, townOf } from "../../utils/homes.js";
import { SORTS, freeNow, fromText, groupsOf, kindsIn, sizeName, sizeOf, slugOf, sortHomes, stayHomes, townsIn } from "../../utils/stays.js";

/** One town and one size, with sorting, kinds and the other sizes of the town. */
export default function StaysPage() {
  const { town: slug, size } = useParams(), { user } = useAuth(), { full } = useFullAccess(), { properties, loading } = useProperties(), { enquire, ui } = useEnquire();
  const [sort, setSort] = useState("best"), [kind, setKind] = useState(""), [free, setFree] = useState(false);
  useEffect(() => { setKind(""); setFree(false); }, [slug, size]);
  const all = useMemo(() => stayHomes(properties), [properties]), t = townsIn(all).find((x) => slugOf(x) === slug), town = all.filter((p) => townOf(p) === t), base = town.filter((p) => sizeOf(p) === size);
  const back = <Link className="crumb" to="/accommodations"><Ic n="back" />All accommodations</Link>;
  if (!user) return <ServicePage title="Accommodations"><AgentLock /></ServicePage>;
  if (!base.length) return <ServicePage title="Accommodations" className="acpage gpage">{back}<div className="vempty mt-6"><p>{loading ? "Loading…" : "There are no homes in this group at the moment."}</p>{!loading && <Link className="vbtn gold" to="/accommodations">All accommodations</Link>}</div></ServicePage>;
  const type = (p) => p.propertyType || "Home", kinds = [...new Set(base.map(type))], title = `${sizeName(size)} in ${t}`, nFree = base.filter(freeNow).length;
  const list = sortHomes(base.filter((p) => (!kind || type(p) === kind) && (!free || freeNow(p))), sort);
  return (
    <ServicePage title={title} className="acpage gpage">
      {ui}{back}
      <Top eye={t} h={title} p={`${[plural(base.length, "home"), kindsIn(base), fromText(base, full)].filter(Boolean).join(" · ")}.`} />
      <nav className="gnav" aria-label={`Other sizes in ${t}`}>{groupsOf(town).map(([g, x]) => <Link key={g} className="vpill" to={`/accommodations/${slug}/${g}`} aria-current={g === size ? "page" : undefined}>{sizeName(g)} <i>{x.length}</i></Link>)}</nav>
      <div className="gbar">
        <label htmlFor="gpSort">Sort by</label>
        <select id="gpSort" value={sort} onChange={(e) => setSort(e.target.value)}>{SORTS.filter(([k]) => (full || !/low|high/.test(k)) && (k !== "beds" || size === "5")).map(([k, x]) => <option key={k} value={k}>{x}</option>)}</select>
        {nFree > 0 && nFree < base.length && <button type="button" className="vpill" aria-pressed={free} onClick={() => setFree(!free)}>Available now <i>{nFree}</i></button>}
        {kinds.length > 1 && kinds.map((k) => <button key={k} type="button" className="vpill" aria-pressed={kind === k} onClick={() => setKind(kind === k ? "" : k)}>{k} <i>{base.filter((p) => type(p) === k).length}</i></button>)}
      </div>
      <p className="vcount gcount" role="status">{list.length === base.length ? plural(list.length, "home") : `${list.length} of ${plural(base.length, "home")}`}</p>
      {list.length ? <div className="grid grid-cols-1 gap-x-8 gap-y-10 md:grid-cols-2 xl:grid-cols-3">{list.map((p) => <PropertyCard key={p.id} property={p} />)}</div>
        : <div className="vempty"><p>No home matches these choices.</p><button className="vbtn soft" type="button" onClick={() => { setKind(""); setFree(false); }}>Show all</button></div>}
      <RecBox onAsk={() => askHomes(enquire, t, size)} />
    </ServicePage>
  );
}
