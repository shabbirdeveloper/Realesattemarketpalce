import { useEffect, useMemo, useRef, useState } from "react";
import Sheet from "./v35/Sheet.jsx";
import Ic from "./v35/Ic.jsx";
import { useProperties } from "../hooks/useProperties.js";
import { useCatalogue } from "../hooks/useCatalogue.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { useFullAccess } from "./AgentLock.jsx";
import { supabase, isSupabaseConfigured } from "../lib/supabase.js";
import { listDelegations } from "../services/booking.js";
import { useSentOffers, sentBefore } from "../services/sentOffers.js";
import { offerText, isEmail, waNumber, waLink, gmailLink, copyText } from "../utils/offerText.js";
import { chf, rentOf, plural, n0, isStudio, span, WEEK, dayMon, townOf } from "../utils/homes.js";
import { imgUrl } from "../utils/media.js";
import { useSelected, removeSelected, clearSelected, createSelectionLink } from "../utils/selection.js";

/* "Send offer" (v35): the ticked properties, who they are for, a ready message and one share link.
   Sent by WhatsApp or from the agent's own Gmail; nothing leaves by itself. */

const RECENT = "rb_offer_to_v1", VIA = "rb_offer_via_v1";
const readRecent = () => { try { return JSON.parse(localStorage.getItem(RECENT) || "[]").filter((x) => typeof x === "string").slice(0, 5); } catch { return []; } };
const keep = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } };

/** The delegations this user may pick: an agent's own, or (admin) everyone's. */
async function loadDelegations(role, agent) {
  if (!isSupabaseConfigured) return [];
  if (role === "admin") {
    const { data } = await supabase
      .from("delegations")
      .select("id,name,client_name,client_contact,country,arrival,departure,total_guests,status")
      .neq("status", "Cancelled")
      .order("created_at", { ascending: false })
      .limit(300);
    return data || [];
  }
  if (agent?.id) return (await listDelegations(agent.id)).filter((d) => d.status !== "Cancelled");
  return [];
}

/** request: { who, mail, tel, via, guests, country, from, to } from a client request or an earlier offer */
export default function SelectedPanel({ onClose, request = null, onSent }) {
  const ids = useSelected();
  const { properties } = useProperties();
  const list = useMemo(() => { const m = new Map(properties.map((p) => [p.id, p])); return ids.map((id) => m.get(id)).filter(Boolean); }, [ids, properties]);
  const { role, agent } = useAuth();
  const { full } = useFullAccess(); // prices only for those who already see them
  const toast = useToast();
  const cat = useCatalogue();
  const { offers, add, update } = useSentOffers();
  const r = request || {};

  const [via, setVia] = useState(() => r.via || (r.tel && !r.mail ? "wa" : r.mail ? "mail" : (() => { try { return localStorage.getItem(VIA) === "wa" ? "wa" : "mail"; } catch { return "mail"; } })()));
  const wa = via === "wa";
  const [mail, setMail] = useState(r.mail || "");
  const [tel, setTel] = useState(r.tel || "");
  const [mode, setMode] = useState("client"); // client | delegation
  const [client, setClient] = useState((r.who || "").slice(0, 80));
  const [dels, setDels] = useState(null);
  const [delId, setDelId] = useState("");
  const del = (dels || []).find((d) => d.id === delId);
  const who = (mode === "delegation" ? del?.client_name || del?.name || "" : client).trim();
  const title = (mode === "delegation" ? (del ? [del.name, del.client_name].filter(Boolean).join(" · ") : "") : client).trim().slice(0, 80);
  const from = (mode === "delegation" && del?.arrival) || r.from || null;
  const until = (mode === "delegation" && del?.departure) || r.to || null;
  const [prices, setPrices] = useState(full);
  const [withLink, setWithLink] = useState(true);
  const [edited, setEdited] = useState(null); // the agent's own words, or null = automatic text
  const auto = useMemo(() => offerText(list, { who, from, to: until, showPrices: full && prices }), [list, who, from, until, full, prices]);
  const text = edited ?? auto;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [link, setLink] = useState("");
  const [recent] = useState(readRecent);
  const logId = useRef(null); // one entry in Sent offers per sheet, also when it is copied and then sent
  const dest = wa ? tel : mail;
  const before = useMemo(() => sentBefore(offers, dest, who), [offers, dest, who]);

  useEffect(() => { setLink(""); }, [ids, title]); // list or name changed → the old link no longer matches
  useEffect(() => { setEdited(null); logId.current = null; }, [ids]); // never offer a home that is no longer in the list
  useEffect(() => { setErr(""); }, [dest, via, withLink, title]);
  useEffect(() => {
    if (mode !== "delegation" || dels) return;
    loadDelegations(role, agent).then(setDels).catch(() => setDels([]));
  }, [mode, dels, role, agent]);
  // picking a delegation fills in its client contact
  useEffect(() => {
    const c = del?.client_contact?.trim();
    if (!c) return;
    if (isEmail(c)) setMail(c); else setTel(c);
  }, [delId]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickVia = (v) => { setVia(v); keep(VIA, v); };

  /** Make the link (once). Returns the URL, or "" on error. */
  const make = async () => {
    if (link) return link;
    if (!list.length || busy) return "";
    setBusy(true); setErr("");
    try {
      const url = await createSelectionLink(list.map((p) => p.id), title);
      setLink(url);
      return url;
    } catch (e) {
      setErr(e.message || "Could not make the link.");
      return "";
    } finally { setBusy(false); }
  };
  const words = (url) => (url ? `${text.trimEnd()}\n\nPhotos and details: ${url}` : text);
  const log = async (to) => {
    const o = { via, to: to.trim().slice(0, 120), who: who.slice(0, 80), ids: list.map((p) => p.id), from, until, guests: del?.total_guests || r.guests || 0, country: (del?.country || r.country || "").slice(0, 60) };
    try {
      if (logId.current) await update(logId.current, o);
      else logId.current = (await add(o))?.id || null;
    } catch (e) { console.error("[offers]", e.message || e); toast.error("The offer could not be saved in Sent offers."); }
  };
  /** false when the address is not usable */
  const check = () => {
    if (!text.trim()) { setErr("The message is empty."); return false; }
    if (wa && waNumber(tel) === null) { setErr("Please start with the country code, for example +41."); return false; }
    if (!wa && mail.trim() && !isEmail(mail)) { setErr("Please check the email address."); return false; }
    return true;
  };
  const send = async () => {
    if (!check() || busy) return;
    const w = withLink && !link ? window.open("about:blank", "_blank") : null; // opened now, so the browser does not block it
    const url = withLink ? await make() : "";
    if (withLink && !url) { w?.close(); return; }
    const target = wa ? waLink(waNumber(tel), words(url)) : gmailLink(mail, title ? `Your stay in Davos · ${title}` : "Your stay in Davos", words(url));
    if (w) { w.opener = null; w.location.href = target; } else window.open(target, "_blank", "noopener,noreferrer");
    if (!wa && isEmail(mail)) keep(RECENT, JSON.stringify([mail.trim(), ...recent.filter((x) => x.toLowerCase() !== mail.trim().toLowerCase())].slice(0, 5)));
    await log(dest);
    toast.success("Saved in Sent offers");
    onSent?.();
  };
  const copyAll = async () => {
    if (!check() || busy) return;
    const url = withLink ? await make() : "";
    if (withLink && !url) return;
    if (await copyText(words(url))) { await log(dest); toast.success("Copied. Saved in Sent offers"); } else setErr("Copying is blocked here. Please select the text and copy it.");
  };
  const onlyLink = async () => {
    const url = await make();
    if (url && await copyText(url)) toast.success("Link copied");
  };

  const rents = full ? list.map(rentOf).filter(Boolean) : [];
  const total = rents.reduce((a, b) => a + b, 0);
  return (
    <Sheet title="Send offer" onClose={onClose} className="sendsheet">
      {cat.ui}
      {!list.length ? (
        <p className="vempty !py-10">Nothing is ticked yet. Tick properties in the search list, or use “Select” above the properties.</p>
      ) : (
        <>
          <p className="vcount">
            {plural(list.length, "property")} · {from && until ? span(from, until) : `WEF week, ${span(WEEK.from, WEEK.to)}`}
            {total > 0 && <><br /><b className="font-semibold text-charcoal">{chf(total)}</b> rent in total{rents.length < list.length ? `, ${list.length - rents.length} on request` : ""}</>}
          </p>
          <div className="seg2" role="group" aria-label="Send by">
            <button type="button" aria-pressed={!wa} onClick={() => pickVia("mail")}><Ic n="mail" />Email</button>
            <button type="button" aria-pressed={wa} onClick={() => pickVia("wa")}><Ic n="whatsapp" />WhatsApp</button>
          </div>
          <ul className="sendls">
            {list.map((p) => (
              <li key={p.id}>
                {p.gallery?.[0] ? <img src={imgUrl(p.gallery[0], 200)} alt="" /> : <i className="sugnoimg !h-[42px] !w-[52px]" />}
                <span>
                  <b>{p.title}</b>
                  <small>{[isStudio(p) ? "Studio" : n0(p.bedrooms) ? plural(n0(p.bedrooms), "bedroom") : "", townOf(p), p.vendorCode, full && (rentOf(p) ? chf(rentOf(p)) : "Price on request")].filter(Boolean).join(" · ")}</small>
                  {before.has(p.id) && <small className="sentb block">Already sent on {dayMon(before.get(p.id))}</small>}
                </span>
                <button type="button" className="vx" onClick={() => removeSelected(p.id)} aria-label={`Take ${p.title} out`}><Ic n="close" /></button>
              </li>
            ))}
          </ul>

          <form className="vform sendf !mt-0" noValidate onSubmit={(e) => { e.preventDefault(); send(); }}>
            {wa ? (
              <>
                <label htmlFor="sendTel">WhatsApp number <small>(optional)</small></label>
                <input id="sendTel" type="tel" inputMode="tel" autoComplete="off" maxLength={24} placeholder="+41 79 000 00 00" value={tel} onChange={(e) => setTel(e.target.value)} />
              </>
            ) : (
              <>
                <label htmlFor="sendTo">Email address <small>(optional)</small></label>
                <input id="sendTo" type="email" inputMode="email" autoComplete="off" maxLength={120} placeholder="client@example.com" value={mail} onChange={(e) => setMail(e.target.value)} />
                {recent.length > 0 && !mail && (
                  <div className="sendrec" aria-label="Recent addresses">{recent.map((x) => <button key={x} type="button" className="sendchip" onClick={() => setMail(x)}>{x}</button>)}</div>
                )}
              </>
            )}
            <div className="sendrow !mt-1">
              <label className="vlab" htmlFor={mode === "client" ? "sendFor" : "sendDel"}>Prepared for <small>(optional)</small></label>
              <div className="sendpick" role="group" aria-label="Prepared for">
                {[["client", "Client"], ["delegation", "Delegation"]].map(([k, t]) => <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)}>{t}</button>)}
              </div>
            </div>
            {mode === "client" ? (
              <input id="sendFor" maxLength={80} autoComplete="off" placeholder="Client or company name" value={client} onChange={(e) => setClient(e.target.value.replace(/[<>]/g, ""))} />
            ) : (
              <select id="sendDel" value={delId} onChange={(e) => setDelId(e.target.value)}>
                <option value="">{dels === null ? "Loading delegations…" : dels.length ? "Choose a delegation" : "No delegations yet"}</option>
                {(dels || []).map((d) => <option key={d.id} value={d.id}>{d.name}{d.client_name ? ` · ${d.client_name}` : ""}</option>)}
              </select>
            )}
            <div className="sendrow !mt-1">
              <label className="vlab" htmlFor="sendText">Message <small>(change anything you like)</small></label>
              {edited != null && <button type="button" className="vtext !min-h-0 !p-0 !text-sm" onClick={() => setEdited(null)}>Start again</button>}
            </div>
            <textarea id="sendText" rows={9} maxLength={12000} value={text} onChange={(e) => setEdited(e.target.value)} />
            <div className="sendchecks">
              <label><input type="checkbox" checked={withLink} onChange={(e) => setWithLink(e.target.checked)} />Add a link with photos and details</label>
              {full && <label><input type="checkbox" checked={prices} onChange={(e) => { setPrices(e.target.checked); setEdited(null); }} />Write the prices</label>}
            </div>
            {err && <p className="err" role="alert">{err}</p>}
            <div className="wacts">
              <button type="button" className="vpill" disabled={busy} onClick={copyAll}><Ic n="paste" />Copy text</button>
              <button type="submit" className="vbtn gold" disabled={busy}><Ic n={wa ? "whatsapp" : "mail"} />{busy ? "Preparing…" : wa ? "Open WhatsApp" : "Open Gmail"}</button>
            </div>
            <div className="sendmore">
              <button type="button" className="vtext wapdf" disabled={!!cat.busy} onClick={() => cat.make(list, title || `${list.length} selected`, title || "offer")}><Ic n="pdf" />{cat.busy ? `PDF… ${cat.busy}` : "Download the PDF to attach"}</button>
              <button type="button" className="vtext wapdf" disabled={busy} onClick={onlyLink}><Ic n="link" />Only the link</button>
            </div>
            {link && (
              <div className="sendlink"><input readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Share link" /><button type="button" onClick={onlyLink}>Copy</button></div>
            )}
            <p className="pksm !mt-0">Anyone with the link can see these properties for 90 days, without logging in. They show the property name and town, not the full address.</p>
            <button type="button" className="vtext !min-h-0 justify-self-start !text-sm" onClick={() => { if (window.confirm("Take all properties out?")) { clearSelected(); onClose(); } }}>Clear the list</button>
          </form>
        </>
      )}
    </Sheet>
  );
}
