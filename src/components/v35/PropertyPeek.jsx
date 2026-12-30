import { weekAmounts } from "../v40/PropertyFacts.jsx";
import { usePhotos } from "../v40/PhotoViewer.jsx";
import { ensuiteText, floorFact } from "../../utils/rooms.js";
import DelegationIcon from "../DelegationIcon.jsx";
import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import Ic from "./Ic.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useSaved } from "../../context/SavedContext.jsx";
import { useFullAccess } from "../AgentLock.jsx";
import { usePdfFormat } from "../PdfFormatPicker.jsx";
import { getPropertyBySlug } from "../../services/properties.js";
import AddToDelegationButton from "../AddToDelegationButton.jsx";
import CheckAvailabilityButton from "../CheckAvailabilityButton.jsx";
import ReportPropertyButton from "../ReportPropertyButton.jsx";
import StageBadge, { Gem, RARE_TEXT } from "../StageBadge.jsx";
import { SALE_STATUS } from "../../services/propertyFlags.js";
import { stageGroup } from "../../utils/filterProperties.js";
import { imgUrl, imgLabel } from "../../utils/media.js";
import { displayAddress, addressExtra } from "../../utils/address.js";
import { chf, priceParts, hasLift, hasParking, n0, sizeCode, isLuxury, isModern, kmFrom, walkMin, carMin, plural, span, WEEK, WEEK_NIGHTS, VAT, DEPOSIT, isFree } from "../../utils/homes.js";

/* Every detail of the property being looked at, beside the search list (v35).
   Missing facts say so; nothing is guessed. */

const full_ = new Map(); // slug → full record (all photos, description)

const Sec = ({ t, note, children }) => (
  <section className="pks"><h4>{t}{note && <small> {note}</small>}</h4>{children}</section>
);

function Distances({ p }) {
  const list = (p.nearbyPlaces || []).filter((x) => x.name || x.type);
  const rank = (x) => { const s = `${x.type || ""} ${x.name || ""}`.toLowerCase(); return s.includes("congress") ? 0 : s.includes("promenade") ? 1 : 2; };
  const rows = [...list].sort((a, b) => rank(a) - rank(b)).slice(0, 6).map((x) => ({ n: x.name || x.type, raw: String(x.distance || "").replace(/≈\s*/g, ""), km: kmFrom(x.distance) }));
  if (!rows.some((r) => /congress/i.test(r.n)) && !list.some((x) => rank(x) === 0) && p.distanceFromCityCenter)
    rows.unshift({ n: "Congress Centre", raw: String(p.distanceFromCityCenter).replace(/≈\s*/g, ""), km: kmFrom(p.distanceFromCityCenter) });
  if (!rows.length) return <p className="pkno">Distances to add</p>;
  return (
    <table className="pkdist">
      <thead className="vh"><tr><th>Place</th><th>Distance</th><th>Walking</th><th>By car</th></tr></thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            <th scope="row" className="!max-w-[132px] truncate" title={r.n}>{r.n}</th>
            <td>{r.raw || "–"}</td>
            <td>{r.km != null && <><Ic n="walk" />{walkMin(r.km)} min</>}</td>
            <td>{r.km != null && <><Ic n="car" />{carMin(r.km)} min</>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function PropertyPeek({ property, onOpen, tick = null }) {
  const navigate = useNavigate();
  const { role } = useAuth();
  const isAdmin = role === "admin";
  const { full } = useFullAccess();
  const { isSaved, toggleSaved } = useSaved();
  const [pickFormat, pdfPicker] = usePdfFormat();
  const [rec, setRec] = useState(() => full_.get(property.slug) || null);
  const [i, setI] = useState(0);
  const [copied, setCopied] = useState(false);
  const { view, ui: photoUi } = usePhotos();

  // the list only carries the first photo: load the rest once the row has been looked at for a moment
  useEffect(() => {
    setI(0); setCopied(false);
    const known = full_.get(property.slug);
    setRec(known || null);
    if (known) return;
    let on = true;
    const t = setTimeout(() => {
      getPropertyBySlug(property.slug)
        .then((d) => { if (d) { full_.set(property.slug, d); if (on) setRec(d); } })
        .catch(() => {});
    }, 180);
    return () => { on = false; clearTimeout(t); };
  }, [property.slug]);

  const r = rec && rec.id === property.id ? rec : null;
  const p = r ? { ...r, ...property, gallery: r.gallery?.length ? r.gallery : property.gallery, fullDescription: r.fullDescription } : property;
  const photos = p.gallery || [];
  const n = photos.length;
  const cur = photos[n ? i % n : 0];
  const go = (d) => setI((x) => (x + d + n) % n);
  const pr = full ? priceParts(p) : null, wk = full ? weekAmounts(p) : null;
  const stage = p.stage || "available";
  const lift = hasLift(p), park = hasParking(p);
  const extra = addressExtra(displayAddress(p.address || "", isAdmin), p.title, "") || p.location;
  const floor = floorFact(p);
  const facts = [
    ["bed", n0(p.bedrooms) || null, n0(p.bedrooms) === 1 ? "Bedroom" : "Bedrooms"],
    ["bath", n0(p.bathrooms) || null, n0(p.bathrooms) === 1 ? "Bathroom" : "Bathrooms", ensuiteText(p)],
    ["guests", n0(p.maxGuests) || null, n0(p.maxGuests) === 1 ? "Guest" : "Guests"],
    ["size", p.size && /\d/.test(p.size) && !/^0\b/.test(p.size) ? p.size : null, "Size"],
    ["lift", lift == null ? null : lift ? "Yes" : "No", "Lift"],
    ...(floor ? [["floor", floor.value, floor.label]] : []),
    ["park", park == null ? null : park ? "Yes" : "No", "Parking"],
  ];
  const more = [["Furnished", p.furnished], ["Year built", p.yearBuilt], ["Heating", p.heating], ["Parking", park && !/^yes$/i.test(p.parking || "") ? p.parking : ""]].filter((x) => x[1]);
  const about = p.shortDescription || p.fullDescription;
  const rooms = [...new Set(photos.map(imgLabel).filter((x) => x && !/^(photo|image|img)\b/i.test(x)))].slice(0, 12);
  const free = isFree(p);

  const pdf = async () => {
    const fmt = await pickFormat(p.title);
    if (!fmt) return;
    onOpen?.();
    navigate(`/brochure/${p.slug}?download=1&format=${fmt}`);
  };
  const share = async () => {
    const url = `${window.location.origin}/property/${p.slug}`;
    try {
      if (navigator.share) await navigator.share({ title: p.title, url });
      else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); }
    } catch { /* cancelled */ }
  };

  return (
    <div className="pkin">
      {pdfPicker}{photoUi}
      <div className="pkscroll" tabIndex={-1}>
        <div className="pktop">
          <div className="pkpic">
            {cur && <button type="button" className="pkopen" onClick={() => view({ property: { ...p, gallery: photos }, start: i % n })} aria-label={`Open the photos of ${p.title}`}><img src={imgUrl(cur, 800)} alt={`${p.title}, ${imgLabel(cur) || "photo"} ${(i % n) + 1} of ${n}`} /></button>}
            <StageBadge stage={stage} id={p.id} className="absolute left-2.5 top-2.5" />
            {n > 1 && (
              <>
                <button type="button" className="pkn prev" onClick={() => go(-1)} aria-label="Previous photo"><Ic n="left" /></button>
                <button type="button" className="pkn next" onClick={() => go(1)} aria-label="Next photo"><Ic n="right" /></button>
                <span className="pkc">{(i % n) + 1} / {n}</span>
              </>
            )}
          </div>
          <div className="pkhead">
            <p className="pkeb">{[p.propertyType, isLuxury(p) && "Luxury", isModern(p) && "Modern"].filter(Boolean).join(" · ") || "WEF rental"}</p>
            <h3>{p.title}</h3>
            <p className="pkaddr">{extra}</p>
            {(p.vendorCode || sizeCode(p)) && (
              <p className="pkcodes">{p.vendorCode && <i>{p.vendorCode}</i>}{sizeCode(p) && sizeCode(p) !== p.propertyType && <em>{sizeCode(p)}</em>}</p>
            )}
            <div className="pkmoney">
              {!full ? <small>Prices are for registered agents</small> : pr ? (
                <><b>{chf(pr.rent)}</b><small>{WEEK_NIGHTS} nights · {chf(pr.rent / WEEK_NIGHTS)} per night</small><small>{span(WEEK.from, WEEK.to)}</small></>
              ) : <><b className="none">Price on request</b><small>{span(WEEK.from, WEEK.to)}</small></>}
            </div>
          </div>
        </div>

        {p.notice && <p className="pknote">{p.notice}</p>}
        {p.rareFind && <p className="pknote"><Gem />{RARE_TEXT}</p>}

        <ul className={`pkfacts ${floor ? "seven" : ""}`}>
          {facts.map(([ic, v, t, sub]) => <li key={t}><Ic n={ic} /><b>{v ?? <span className="pkt">To add</span>}</b><span>{t}</span>{sub && <small>{sub}</small>}</li>)}
        </ul>

        <div className="pk2">
          <div>
            <Sec t="Price" note={pr ? span(WEEK.from, WEEK.to) : ""}>
              {!full ? <p className="pkno"><Ic n="lock" />Prices are shown to registered agents.</p> : pr ? (
                <dl className="pkprice">
                  <div><dt>Rent, {WEEK_NIGHTS} nights</dt><dd>{chf(pr.rent)}</dd></div>
                  <div><dt>Cleaning, once per stay</dt><dd>{chf(wk.clean)}</dd></div>
                  <div><dt>VAT {VAT}% on the rent</dt><dd>{chf(wk.vat)}</dd></div>
                  <div><dt>Visitor’s tax, {wk.ppl} guests</dt><dd>{chf(wk.tax)}</dd></div>
                  <div><dt>Deposit {DEPOSIT}%, refundable</dt><dd>{chf(wk.dep)}</dd></div>
                  <div className="pktot"><dt>Total</dt><dd>{chf(wk.all)}</dd></div>
                </dl>
              ) : <p className="pkno">Price on request. VAT {VAT}% and a refundable deposit of {DEPOSIT}% are added to it.</p>}
            </Sec>
            {(p.amenities || []).length > 0 && <Sec t="Amenities"><p>{p.amenities.join(", ")}</p></Sec>}
            {more.length > 0 && (
              <Sec t="More facts"><dl className="pkam">{more.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></Sec>
            )}
          </div>
          <div>
            <Sec t="Distances"><Distances p={p} /></Sec>
            <Sec t="Dates">
              <ul className="pkdates">
                <li className={free ? "ok" : "no"}><span>WEF week</span><b>{span(WEEK.from, WEEK.to)}</b><em>{stage === "next" ? "Next year" : free ? "Free" : "Taken"}</em></li>
              </ul>
              <p className="pksm">{stage === "high_demand" ? "In demand: at least one agent has added it to a delegation." : SALE_STATUS[stageGroup(stage)]?.text}</p>
            </Sec>
            {rooms.length > 1 && <Sec t="Photos of"><p>{rooms.join(", ")}</p></Sec>}
          </div>
        </div>
        {(about || (p.highlights || []).length > 0) && (
          <Sec t="About">
            {about && <p className="whitespace-pre-line">{about.length > 700 ? `${about.slice(0, 700).trimEnd()}…` : about}</p>}
            {(p.highlights || []).length > 0 && <ul className="pkhi">{p.highlights.map((h) => <li key={h}>{h}</li>)}</ul>}
          </Sec>
        )}
      </div>

      <div className="pkfoot">
        {tick}
        <AddToDelegationButton property={p} variant="custom" label={`Add to a delegation: ${p.title}`} className="vbtn soft"><DelegationIcon className="!h-[21px] !w-[21px]" />Add to delegation</AddToDelegationButton>
        {full && <button type="button" className="pkpdf" onClick={pdf} aria-label={`PDF of ${p.title}`}><Ic n="pdf" />PDF</button>}
        <button type="button" className="vbtn gold" onClick={() => { onOpen?.(); navigate(`/property/${p.slug}`); }}>View<Ic n="next" /></button>
        <p>
          {free && <CheckAvailabilityButton property={p} floatMessage label="Check availability" buttonClassName="inline-flex items-center gap-1.5" />}
          <button type="button" onClick={() => toggleSaved(p.id)} aria-pressed={isSaved(p.id)}>{isSaved(p.id) ? "Saved" : "Save"}</button>
          <button type="button" onClick={share}>{copied ? "Link copied" : "Share"}</button>
          {isAdmin && <Link to={`/property/${p.slug}?edit=1`} onClick={() => onOpen?.()} className="!text-[13.5px] font-semibold text-[#4b4740] hover:underline">Edit</Link>}
          <ReportPropertyButton property={p} variant="link" className="!text-[13.5px] !font-semibold !text-[#4b4740]" />
        </p>
      </div>
    </div>
  );
}
