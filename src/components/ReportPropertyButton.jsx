import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Flag, X, Loader2 } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { displayLogin } from "../utils/username.js";
import { displayAddress } from "../utils/address.js";
import { imgUrl } from "../utils/media.js";
import { nearbyDistance } from "./SpecGrid.jsx";
import { sendPropertyReport, getPropertyPhotos, getMyOpenReports, deletePropertyPhotos, replacePropertyPhoto } from "../services/propertyReports.js";
import { refreshProperties } from "../hooks/useProperties.js";
import { REASONS, ReasonIcon, plural, buildReportMessage, parseReport } from "../utils/reports.jsx";

/* Report sheet — copied from "Rebook preview 30": pick what is wrong, answer the one
   question that matters for that reason, optional note, send. Then a "Report sent" sheet. */

const CSS = `
.rps{--line:#e0dbd0;--edge:#b5ad9d;--gold:#b8924a;--gdeep:#765920;--gsoft:#f3ead7;--muted:#625d54;color:#1a1a1a}
.rps .rphead{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:16px}
.rps .rphead h2{display:flex;align-items:center;gap:10px;font:700 26px/1.12 Montserrat,"Segoe UI",sans-serif;letter-spacing:-.025em;margin:0}
.rps .rphead p{margin:2px 0 0 36px;color:#6b665c;font-size:14.5px;font-weight:500}
.rps .rpflag{width:26px;height:26px;display:grid;place-items:center;color:#c2410c}
.rps .rpx{flex:none;border:0;background:#e7e2d7;width:44px;height:44px;border-radius:50%;display:grid;place-items:center;cursor:pointer}
.rps .rpold{display:flex;gap:10px;align-items:center;margin:0 0 12px;padding:10px 14px;border-radius:12px;background:#e3efe6;color:#24563a;font-size:14px;font-weight:600}
.rps .rpwhy{display:grid;gap:8px}
.rps .rpleg{font-weight:700;font-size:15px;margin:0 0 8px}
.rps .rpr{display:grid;grid-template-columns:40px minmax(0,1fr) 22px;align-items:center;gap:12px;padding:11px 14px;border:1px solid var(--line);border-radius:14px;background:#fcfbf7;cursor:pointer;transition:border-color .15s,background .15s;text-align:left;width:100%}
.rps .rpr:hover{border-color:var(--edge)}
.rps .rpr.on{border-color:var(--gold);background:var(--gsoft)}
.rps .rpr.open{border-radius:14px 14px 0 0}
.rps .rpi{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:#f1ece2;color:var(--gdeep)}
.rps .rpr.on .rpi{background:#1a1a1a;color:var(--gold)}
.rps .rpr b{display:block;font-size:15px;font-weight:700}
.rps .rpr small{display:block;font-size:13px;color:#6b665c;line-height:1.35}
.rps .rpdot{width:20px;height:20px;border-radius:50%;border:1.5px solid #555;display:grid;place-items:center;background:#fff}
.rps .rpr.on .rpdot{border-color:var(--gdeep)}
.rps .rpr.on .rpdot::after{content:"";width:10px;height:10px;border-radius:50%;background:var(--gdeep)}
.rps .rpmore{margin:-10px 0 0;padding:14px;border:1px solid var(--gold);border-top:0;border-radius:0 0 14px 14px;background:#fff;display:grid;gap:8px}
.rps .rpl{margin:0;font-size:13.5px;font-weight:700;color:#3d3a34}
.rps .rpnow{margin:0;font-size:13.5px;color:#6b665c}
.rps .rpnow b{color:#1a1a1a}
.rps .rpfield{width:100%;height:44px;border:1px solid var(--edge);border-radius:12px;background:#fff;font:inherit;font-size:15px;padding:0 12px;min-width:0;outline:none}
.rps .rpfield:focus,.rps .rpcur:focus-within{outline:2px solid var(--gold);outline-offset:1px}
.rps .rpcur{display:flex;align-items:center;gap:8px;width:100%;height:44px;border:1px solid var(--edge);border-radius:12px;background:#fff;padding:0 12px}
.rps .rpcur span{font-weight:700;color:#6b665c}
.rps .rpcur input{border:0;height:100%;flex:1;min-width:0;font:inherit;font-size:15px;outline:none;padding:0;background:transparent}
.rps .rpph{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
@media (min-width:640px){.rps .rpph{grid-template-columns:repeat(4,minmax(0,1fr))}}
.rps .rpph button{position:relative;padding:0;border:2px solid transparent;border-radius:10px;overflow:hidden;aspect-ratio:4/3;background:#eee;cursor:pointer}
.rps .rpph button:focus-visible{border-color:var(--gold);outline:none}
.rps .rpph img{width:100%;height:100%;object-fit:cover;display:block}
.rps .rpph i{position:absolute;right:5px;top:5px;width:22px;height:22px;border-radius:50%;background:#fff;border:1.5px solid #fff;box-shadow:0 1px 3px #0005;display:grid;place-items:center;color:transparent}
.rps .rpph [aria-pressed=true]{border-color:#c2410c}
.rps .rpph [aria-pressed=true] i{background:#c2410c;border-color:#c2410c;color:#fff}
.rps .rpph [aria-pressed=true] img{opacity:.75}
.rps .rpsts{display:grid;gap:8px}
.rps .rpst{display:flex;align-items:center;justify-content:space-between;gap:12px;font-weight:600;font-size:14.5px}
.rps .rpst>div{display:flex;align-items:center;gap:4px}
.rps .rpst button{width:38px;height:38px;border-radius:50%;border:1px solid var(--edge);background:#fff;font-size:20px;line-height:1;cursor:pointer;display:grid;place-items:center}
.rps .rpst output{min-width:44px;height:38px;display:grid;place-items:center;border-radius:10px;font:800 17px Montserrat,sans-serif}
.rps .rpst output.chg{color:#c2410c;background:#ece7dc}
.rps .rpnote{display:block;margin:16px 0 6px;font-weight:700;font-size:14.5px}
.rps .rpnote small{font-weight:500;color:#8a8478}
.rps textarea{width:100%;border:1px solid var(--edge);border-radius:12px;background:#fff;font:inherit;font-size:15px;padding:10px 12px;resize:vertical;outline:none}
.rps textarea:focus{outline:2px solid var(--gold);outline-offset:1px}
.rps .rperr{min-height:0;margin:8px 0 0;color:#b42318;font-size:14px;font-weight:600}
.rps .rpfoot{display:flex;gap:10px;margin-top:18px}
.rps .rpbtn{flex:1;display:inline-flex;align-items:center;justify-content:center;gap:8px;border-radius:99px;padding:14px 22px;font-weight:700;font-size:15px;cursor:pointer;transition:background .2s}
.rps .rpbtn.line{border:1px solid var(--edge);background:#fcfbf7;color:#1a1a1a}
.rps .rpbtn.gold{border:0;background:var(--gold);color:#1a1a1a}
.rps .rpbtn.gold:hover{background:#c7a25c}
.rps .rpbtn:disabled{opacity:.6;cursor:default}
.rps .rpdone{display:grid;justify-items:center;text-align:center;gap:8px;padding:6px 0 4px}
.rps .rpdone>span{width:56px;height:56px;border-radius:50%;display:grid;place-items:center;background:#e3efe6;color:#24563a}
.rps .rpdone h3{margin:4px 0 0;font:700 22px Montserrat,sans-serif}
.rps .rpdone>p{margin:0;color:#4b4740;max-width:420px}
.rps .rows{width:100%;text-align:left;margin-top:8px}
.rps .rows>div{display:flex;justify-content:space-between;gap:20px;padding:17px 0;border-bottom:1px solid var(--line)}
.rps .rows>div:last-child{border:0}
.rps .rows dt{color:var(--muted)}
.rps .rows dd{margin:0;font-weight:600;text-align:right}
`;

const OkIcon = ({ size = 14, width = 3 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);
const FlagIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
  </svg>
);

const num = (v) => (Number(v) > 0 ? Number(v) : 0);

/**
 * "Report" — on every property (cards, detail page, search preview).
 *  variant="icon"   → round icon (card photo corner)
 *  variant="button" → outline button with text
 *  variant="link"   → small text link
 */
export default function ReportPropertyButton({ property, variant = "button", className = "" }) {
  const { user, role, agent, profile, isAdmin } = useAuth();
  const [open, setOpen] = useState(false);

  if (!user || !property?.id) return null; // private site: signed-in users only

  const openBox = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setOpen(true);
  };

  const trigger =
    variant === "icon" ? (
      <button type="button" onClick={openBox} aria-label="Report this property" title="Report"
        className={`flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-charcoal shadow-soft transition hover:scale-110 hover:text-red-600 ${className}`}>
        <Flag className="h-[18px] w-[18px]" />
      </button>
    ) : variant === "link" ? (
      <button type="button" onClick={openBox}
        className={`inline-flex items-center gap-1.5 text-xs font-semibold text-charcoal/55 transition hover:text-red-600 ${className}`}>
        <Flag className="h-3.5 w-3.5" /> Report
      </button>
    ) : (
      <button type="button" onClick={openBox} className={`btn-outline ${className}`}>
        <Flag className="h-4 w-4" /> Report
      </button>
    );

  return (
    <>
      {trigger}
      {open && createPortal(
        <ReportSheet
          property={property}
          isAdmin={isAdmin}
          reporter={{ name: agent?.name || profile?.fullName || displayLogin(user.email), email: user.email, role }}
          onClose={() => setOpen(false)}
        />,
        document.body
      )}
    </>
  );
}

function ReportSheet({ property: p, isAdmin, reporter, onClose }) {
  const [why, setWhy] = useState("");
  const [note, setNote] = useState("");
  const [room, setRoom] = useState("Bedroom 1");
  const [photos, setPhotos] = useState(null); // [{url,label}] once loaded
  const [picked, setPicked] = useState([]); // photo indexes
  const [price, setPrice] = useState("");
  const [place, setPlace] = useState("");
  const [gone, setGone] = useState("Booked by someone else");
  const shown = [num(p.bedrooms), num(p.bathrooms), num(p.maxGuests)];
  const [facts, setFacts] = useState(shown);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null); // { reason, summary }
  const [mine, setMine] = useState([]);
  // admin: fix the photos right here
  const [fixBusy, setFixBusy] = useState("");
  const [fixMsg, setFixMsg] = useState("");
  const fileRef = useRef(null);
  const removePicked = async () => {
    const list = picked.map((i) => photos[i]).filter((ph) => ph?.id);
    if (!list.length || fixBusy) return;
    if (!window.confirm(`Delete ${list.length} photo${list.length === 1 ? "" : "s"} from ${p.title || "this property"}? This cannot be undone.`)) return;
    setFixBusy("delete");
    setFixMsg("");
    try {
      await deletePropertyPhotos(p.id, list.map((ph) => ph.id));
      const gone = new Set(list.map((ph) => ph.id));
      setPhotos((all) => all.filter((ph) => !gone.has(ph.id)));
      setPicked([]);
      refreshProperties();
      setFixMsg(`${list.length} photo${list.length === 1 ? "" : "s"} deleted.`);
    } catch (e) {
      setFixMsg(e.message || "Could not delete.");
    } finally {
      setFixBusy("");
    }
  };
  const replacePicked = async (file) => {
    const i = picked[0];
    const ph = photos?.[i];
    if (!file || !ph?.id || fixBusy) return;
    if (!/^image\//.test(file.type)) { setFixMsg("Please choose a photo."); return; }
    setFixBusy("replace");
    setFixMsg("");
    try {
      const url = await replacePropertyPhoto(p.id, ph.id, file);
      setPhotos((all) => all.map((x) => (x.id === ph.id ? { ...x, url } : x)));
      setPicked([]);
      refreshProperties();
      setFixMsg(`Photo ${i + 1} replaced.`);
    } catch (e) {
      setFixMsg(e.message || "Could not replace the photo.");
    } finally {
      setFixBusy("");
    }
  };

  // close on Esc, lock page scroll
  useEffect(() => {
    const k = (e) => { if (e.key === "Escape" && !busy) onClose(); };
    document.addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = prev; };
  }, [busy, onClose]);

  // reports this user already sent about this property (still open)
  useEffect(() => { getMyOpenReports(p.id).then(setMine).catch(() => {}); }, [p.id]);

  // every photo of the property, for "Wrong photos"
  useEffect(() => {
    if (why !== "photos" || photos) return;
    getPropertyPhotos(p.id)
      .then((list) => setPhotos(list.length ? list : (p.gallery || []).map((g) => ({ url: imgUrl(g), label: "" }))))
      .catch(() => setPhotos((p.gallery || []).map((g) => ({ url: imgUrl(g), label: "" }))));
  }, [why, photos, p.id, p.gallery]);

  const rooms = [
    ...Array.from({ length: Math.max(1, num(p.bedrooms) || 1) }, (_, i) => `Bedroom ${i + 1}`),
    ...Array.from({ length: Math.max(1, num(p.bathrooms) || 1) }, (_, i) => `Bathroom ${i + 1}`),
    "Living room", "Kitchen", "Other room",
  ];
  const km = nearbyDistance(p.nearbyPlaces, "congress") || p.distanceFromCityCenter;
  const addr = displayAddress(p.address || "", isAdmin) || p.location || "";
  const priceShown = p.price && /\d/.test(String(p.price)) ? p.price : "the listed price";

  const choose = (k) => {
    setWhy(k);
    setErr("");
    setTimeout(() => document.getElementById(`rpmore-${k}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 30);
  };
  const step = (i, d) => setFacts((f) => f.map((v, j) => (j === i ? Math.max(0, Math.min(40, v + d)) : v)));

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const n = note.trim();
    const fail = (t) => setErr(t);
    if (!why) return fail("Please choose what is wrong.");
    const x = {
      room: { room },
      photos: { photos: picked.slice().sort((a, b) => a - b) },
      price: { price },
      place: { place: place.trim() },
      facts: { facts },
      gone: { gone },
      other: {},
    }[why];
    if (why === "photos" && !x.photos.length) return fail("Tap the photos that are wrong.");
    if (why === "facts" && x.facts.join() === shown.join()) return fail("Change the numbers that are wrong.");
    if (why === "place" && !x.place && !n) return fail("Tell us the correct address, km or time.");
    if (why === "room" && !n) return fail("Tell us what is different in this room.");
    if (why === "other" && n.length < 5) return fail("Tell us what is wrong.");
    const photoUrls = why === "photos" ? x.photos.map((i) => photos?.[i]?.url).filter(Boolean) : [];
    const { message, reason, summary } = buildReportMessage({ k: why, x, note: n, shown, photoUrls, photoCount: photos?.length || 0 });
    setBusy(true);
    setErr("");
    try {
      await sendPropertyReport({
        propertyId: p.id,
        message,
        reporterName: reporter.name,
        reporterEmail: reporter.email,
        reporterRole: reporter.role,
      });
      setDone({ reason, summary });
    } catch (e2) {
      setErr(e2.message || "Could not send the report. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const name = p.title || "this property";
  const close = () => { if (!busy) onClose(); };
  const head = (title, withFlag) => (
    <div className="rphead">
      <div className="min-w-0">
        <h2 id="rpTitle">{withFlag && <span className="rpflag"><FlagIcon /></span>}{title}</h2>
        {withFlag && <p className="truncate">{name}</p>}
      </div>
      <button type="button" className="rpx" onClick={close} aria-label="Close"><X className="h-5 w-5" /></button>
    </div>
  );

  return (
    <div
      data-keep-search
      className="fixed inset-0 z-[80] flex items-end justify-center bg-[#0b171c99] sm:items-center sm:p-4"
      onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) close(); }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <style>{CSS}</style>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rpTitle"
        className="rps max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-[28px] bg-[#fcfbf7] px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-6 text-left shadow-lift sm:max-h-[90dvh] sm:w-[min(560px,calc(100vw-32px))] sm:rounded-[20px] sm:p-7"
      >
        {done ? (
          <>
            {head("Report sent", false)}
            <div className="rpdone">
              <span><OkIcon size={28} width={2.4} /></span>
              <h3>Thank you</h3>
              <p>Your report about <b>{name}</b> went to the vendor admin, who checks it and corrects the listing. Most reports are handled within 24 hours.</p>
              <dl className="rows">
                <div><dt>Reason</dt><dd>{done.reason}</dd></div>
                {done.summary && <div><dt>Details</dt><dd>{done.summary}</dd></div>}
              </dl>
            </div>
            <div className="rpfoot justify-end">
              <span className="hidden flex-1 sm:block" />
              <button type="button" className="rpbtn gold max-w-[210px]" onClick={onClose}>Done</button>
            </div>
          </>
        ) : (
          <form onSubmit={submit} noValidate>
            {head("Report", true)}
            {mine.length > 0 && (
              <p className="rpold">
                <OkIcon size={20} width={2.2} />
                <span>You already reported {mine.map((m) => parseReport(m.message).reason.toLowerCase()).join(" and ")} here. The vendor admin is checking it.</span>
              </p>
            )}
            <div className="rpwhy" role="radiogroup" aria-label="What is wrong?">
              <p className="rpleg">What is wrong?</p>
              {REASONS.map(([k, t, s]) => {
                const on = why === k;
                const more = on && k !== "other";
                return (
                  <div key={k} className="contents">
                    <button type="button" role="radio" aria-checked={on} onClick={() => choose(k)} className={`rpr${on ? " on" : ""}${more ? " open" : ""}`}>
                      <span className="rpi"><ReasonIcon k={k} /></span>
                      <span><b>{t}</b><small>{s}</small></span>
                      <span className="rpdot" />
                    </button>
                    {more && (
                      <div className="rpmore" id={`rpmore-${k}`}>
                        {k === "room" && (
                          <>
                            <label className="rpl" htmlFor="rpRoom">Which room?</label>
                            <select id="rpRoom" className="rpfield" value={room} onChange={(e) => setRoom(e.target.value)}>
                              {rooms.map((r) => <option key={r}>{r}</option>)}
                            </select>
                          </>
                        )}
                        {k === "photos" && (
                          <>
                            <p className="rpl">Tap the photos that are wrong</p>
                            {!photos ? (
                              <p className="rpnow flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Loading photos…</p>
                            ) : photos.length === 0 ? (
                              <p className="rpnow">This property has no photos.</p>
                            ) : (
                              <div className="rpph">
                                {photos.map((ph, i) => {
                                  const sel = picked.includes(i);
                                  return (
                                    <button key={ph.url + i} type="button" aria-pressed={sel} aria-label={`Photo ${i + 1}`}
                                      onClick={() => setPicked((a) => (sel ? a.filter((v) => v !== i) : [...a, i]))}>
                                      <img src={imgUrl(ph.url, 300)} alt="" loading="lazy" />
                                      <i><OkIcon /></i>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                            {isAdmin && photos && photos.length > 0 && (
                              <div className="mt-1 rounded-xl bg-[#f3ead7] p-2.5">
                                <p className="mb-2 text-[13px] font-semibold text-[#5f4717]">
                                  Admin: tap photos, then fix them here{picked.length ? ` · ${picked.length} picked` : ""}
                                </p>
                                <div className="flex flex-wrap gap-2">
                                  <input ref={fileRef} type="file" accept="image/*" className="hidden"
                                    onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; replacePicked(f); }} />
                                  <button type="button" disabled={picked.length !== 1 || !!fixBusy}
                                    title={picked.length === 1 ? "" : "Pick one photo to replace"}
                                    onClick={() => fileRef.current?.click()}
                                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-charcoal px-4 text-[13.5px] font-semibold text-white disabled:opacity-40">
                                    {fixBusy === "replace" && <Loader2 className="h-4 w-4 animate-spin" />}Replace photo
                                  </button>
                                  <button type="button" disabled={!picked.length || !!fixBusy} onClick={removePicked}
                                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#c2410c] bg-white px-4 text-[13.5px] font-semibold text-[#c2410c] disabled:opacity-40">
                                    {fixBusy === "delete" && <Loader2 className="h-4 w-4 animate-spin" />}Delete{picked.length > 1 ? ` ${picked.length} photos` : " photo"}
                                  </button>
                                </div>
                                {fixMsg && <p className="mt-2 text-[13px] font-semibold text-[#24563a]" role="status">{fixMsg}</p>}
                              </div>
                            )}
                          </>
                        )}
                        {k === "price" && (
                          <>
                            <p className="rpnow">Shown now: <b>{priceShown}</b></p>
                            <label className="rpl" htmlFor="rpPrice">Correct price, if you know it</label>
                            <div className="rpcur">
                              <span>CHF</span>
                              <input id="rpPrice" inputMode="numeric" maxLength={9} autoComplete="off" placeholder="For example 12000"
                                value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, "").slice(0, 9))} />
                            </div>
                          </>
                        )}
                        {k === "place" && (
                          <>
                            <p className="rpnow">Shown now: <b>{addr}</b>{km ? ` · ${km} to the Congress Centre` : ""}</p>
                            <label className="rpl" htmlFor="rpPlace">What is right?</label>
                            <input id="rpPlace" className="rpfield" maxLength={120} autoComplete="off" placeholder="Correct address, km or walking time"
                              value={place} onChange={(e) => setPlace(e.target.value)} />
                          </>
                        )}
                        {k === "facts" && (
                          <>
                            <p className="rpl">Set the right numbers</p>
                            <div className="rpsts">
                              {["Bedrooms", "Bathrooms", "Guests"].map((t, i) => (
                                <div key={t} className="rpst">
                                  <span>{t}</span>
                                  <div>
                                    <button type="button" onClick={() => step(i, -1)} aria-label={`${t}: one less`}>−</button>
                                    <output className={facts[i] !== shown[i] ? "chg" : ""}>{facts[i]}</output>
                                    <button type="button" onClick={() => step(i, 1)} aria-label={`${t}: one more`}>+</button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </>
                        )}
                        {k === "gone" && (
                          <>
                            <label className="rpl" htmlFor="rpGone">What happened?</label>
                            <select id="rpGone" className="rpfield" value={gone} onChange={(e) => setGone(e.target.value)}>
                              <option>Booked by someone else</option>
                              <option>The owner no longer rents it</option>
                              <option>Not free on the dates shown</option>
                              <option>Other</option>
                            </select>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <label className="rpnote" htmlFor="rpNote">
              {why === "other" ? "Tell us what is wrong" : <>Anything else we should know? <small>(optional)</small></>}
            </label>
            <textarea id="rpNote" rows={3} maxLength={600} value={note} onChange={(e) => setNote(e.target.value)}
              placeholder="A few words help the owner fix it faster" />

            {err && <p className="rperr" role="alert">{err}</p>}
            <div className="rpfoot">
              <button type="button" className="rpbtn line" onClick={close}>Cancel</button>
              <button type="submit" className="rpbtn gold" disabled={busy}>
                {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <FlagIcon />} Send report
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
