import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";
import Ic from "../v35/Ic.jsx";
import StageBadge from "../StageBadge.jsx";
import AddToDelegationButton from "../AddToDelegationButton.jsx";
import DelegationIcon from "../DelegationIcon.jsx";
import { useFullAccess } from "../AgentLock.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useSaved } from "../../context/SavedContext.jsx";
import { holdFor, useMyBookings } from "../../hooks/useMyBookings.js";
import { getPropertyBySlug } from "../../services/properties.js";
import { imgLabel, imgUrl } from "../../utils/media.js";
import { WEEK, chf, congressKm, isFree, n0, plural, rentOf, span, walkMin } from "../../utils/homes.js";
import { roomsText } from "../../utils/bookings.js";

/** Full-screen photos with everything about the property under them (design 40). */
function Viewer({ property, start = 0, onClose }) {
  // the lists only carry the first photo: the others are read when the viewer opens
  const [more, setMore] = useState(null), p = more ? { ...property, gallery: more } : property;
  useEffect(() => { let on = true; if (property.slug && (property.gallery || []).length < 2) getPropertyBySlug(property.slug).then((d) => { if (on && d?.gallery?.length > 1) setMore(d.gallery); }).catch(() => {}); return () => { on = false; }; }, [property]);
  const photos = p.gallery || [], n = photos.length, track = useRef(null), box = useRef(null), [i, setI] = useState(start), drag = useRef(null), wheel = useRef(0);
  const { isSaved, toggleSaved } = useSaved(), { full } = useFullAccess(), { role } = useAuth(), { pathname } = useLocation(), hold = holdFor(useMyBookings(), p.id);
  const first = useRef(pathname);
  const go = useCallback((d) => { const t = track.current; if (!t) return; const k = Math.max(0, Math.min(n - 1, Math.round(t.scrollLeft / t.clientWidth) + d)); t.scrollTo({ left: k * t.clientWidth, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, [n]);
  useEffect(() => { if (pathname !== first.current) onClose(); }, [pathname, onClose]);
  useEffect(() => {
    const t = track.current, before = document.activeElement; t.scrollTo({ left: start * t.clientWidth, behavior: "instant" }); box.current?.querySelector(".vx")?.focus();
    const key = (e) => {
      if (document.querySelector("[data-keep-search]")) return; // a sheet is open on top
      if (e.key === "Escape") onClose(); if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); go(e.key === "ArrowLeft" ? -1 : 1); }
    };
    // the mouse wheel goes to the next photo, it never scrolls the page behind
    const roll = (e) => { e.preventDefault(); const v = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (Math.abs(v) < 8 || Date.now() - wheel.current < 450) return; wheel.current = Date.now(); go(v > 0 ? 1 : -1); };
    document.addEventListener("keydown", key); t.addEventListener("wheel", roll, { passive: false }); const y = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", key); t.removeEventListener("wheel", roll); document.body.style.overflow = y; before?.focus?.({ preventScroll: true }); };
  }, [go, onClose, start]);

  const km = p.id ? congressKm(p) : null, rent = full && p.id ? rentOf(p) : null, saved = isSaved(p.id), here = pathname === `/property/${p.slug}`, canBook = p.id && !hold && isFree(p) && role !== "vendor";
  const words = [n0(p.bedrooms) || n0(p.bathrooms) ? roomsText(n0(p.bedrooms), n0(p.bathrooms)) : "", n0(p.maxGuests) ? plural(p.maxGuests, "guest") : "", km != null ? `${walkMin(km)} min walk to Congress` : ""].filter(Boolean).join(" · ");
  return createPortal(
    <div ref={box} className="v35 lbx" role="dialog" aria-modal="true" aria-label={`Photos of ${p.title}`}>
      <div className="lb-top"><span aria-live="polite">{[imgLabel(photos[i]), `${i + 1} / ${n}`].filter(Boolean).join(" · ")}</span><button type="button" className="vx" onClick={onClose} aria-label="Close"><Ic n="close" /></button></div>
      <div className="lbtrack" ref={track} onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        onPointerDown={(e) => { if (e.pointerType === "mouse" && e.button === 0) drag.current = e.clientX; }} onPointerUp={(e) => { if (drag.current == null) return; const d = e.clientX - drag.current; drag.current = null; if (Math.abs(d) > 40) go(d < 0 ? 1 : -1); }} onPointerLeave={() => { drag.current = null; }}>
        {photos.map((g, k) => <div key={k}>{Math.abs(k - i) < 3 || k === start ? <img src={imgUrl(g, 2000)} alt={`${p.title}, ${imgLabel(g) || "photo"} ${k + 1}`} draggable={false} /> : null}</div>)}
      </div>
      {n > 1 && <><button type="button" className="lbar prev" onClick={() => go(-1)} disabled={i === 0} aria-label="Previous photo"><Ic n="left" /></button><button type="button" className="lbar next" onClick={() => go(1)} disabled={i === n - 1} aria-label="Next photo"><Ic n="right" /></button></>}
      <div className="lb-info">
        <div className="lbt"><b>{p.title}</b>{p.id && <StageBadge stage={p.stage} id={p.id} />}<small>{words}</small></div>
        <div className="lbp">{p.id && full && isFree(p) && <><span className={`cpr ${rent ? "" : "none"}`}>{rent ? <b>{chf(rent)}</b> : "Price on request"}</span><span className="dates">{span(WEEK.from, WEEK.to)}</span></>}</div>
        {p.id && <div className="lba">
          <button type="button" className="vpill" aria-pressed={saved} onClick={() => toggleSaved(p.id)} aria-label={saved ? "Saved" : "Save"}><Ic n="heart" /><span>{saved ? "Saved" : "Save"}</span></button>
          <AddToDelegationButton property={p} variant="custom" className="vpill"><DelegationIcon className="h-5 w-5" /><span>Delegation</span></AddToDelegationButton>
          {!here && p.slug && <Link className="vpill" to={`/property/${p.slug}`}>Open property</Link>}
          {hold ? <Link className="vbtn gold" to={`/booking/${hold.id}`}>Open booking</Link> : canBook ? <AddToDelegationButton property={p} variant="custom" requestBook className="vbtn gold">Request booking</AddToDelegationButton> : null}
        </div>}
      </div>
    </div>, document.body);
}

/** const { view, ui } = usePhotos(); view({ property, start: 2 }) */
export function usePhotos() {
  const [q, setQ] = useState(null), close = useCallback(() => setQ(null), []);
  return { view: setQ, ui: q?.property?.gallery?.length ? <Viewer property={q.property} start={Math.min(q.start || 0, q.property.gallery.length - 1)} onClose={close} /> : null };
}
