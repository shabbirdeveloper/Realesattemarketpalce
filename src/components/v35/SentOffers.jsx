import { useMemo, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import Sheet from "./Sheet.jsx";
import Ic from "./Ic.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useProperties } from "../../hooks/useProperties.js";
import { useOfferFlow } from "../../hooks/useOfferFlow.jsx";
import { useSentOffers, isDue, daysLeft, offerEnd, VALID_DAYS } from "../../services/sentOffers.js";
import { createDelegation, addItem, listGroups } from "../../services/booking.js";
import { followText, waNumber, waLink, gmailLink, copyText } from "../../utils/offerText.js";
import { dayMon, isFree, plural, span, today, WEEK } from "../../utils/homes.js";
import { imgUrl } from "../../utils/media.js";

/* Sent offers (v35): who still has to answer, which offer runs out, which property is no longer free. */

function tagOf(o) {
  if (o.s === "yes") return ["Accepted", "available"];
  if (o.s === "no") return ["Declined", "closed"];
  if (daysLeft(o) < 0) return ["Ran out", "closed"];
  return isDue(o) ? ["Follow up today", "offered"] : ["Waiting", "wait"];
}

function Follow({ o, list, onClose, onDone }) {
  const mail = o.via === "mail";
  const [text, setText] = useState(() => followText(o, list));
  const [tel, setTel] = useState(o.to);
  const [err, setErr] = useState("");
  const go = () => {
    if (mail) window.open(gmailLink(o.to, `Your stay in Davos${o.from && o.until ? `, ${span(o.from, o.until)}` : ""}`, text), "_blank", "noopener,noreferrer");
    else {
      const n = waNumber(tel);
      if (n === null) return setErr("Please start with the country code, for example +41.");
      window.open(waLink(n, text), "_blank", "noopener,noreferrer");
    }
    onDone(mail ? {} : { to: tel.trim() });
  };
  return (
    <Sheet title="Follow up" onClose={onClose} className="sendsheet">
      <p className="vcount">{o.who || o.to || "Client"} · sent {dayMon(o.at)}</p>
      <form className="vform" noValidate onSubmit={(e) => { e.preventDefault(); go(); }}>
        {!mail && (<><label htmlFor="fuTel">WhatsApp number <small>(optional)</small></label><input id="fuTel" type="tel" maxLength={24} autoComplete="off" placeholder="+41 79 000 00 00" value={tel} onChange={(e) => { setTel(e.target.value); setErr(""); }} /></>)}
        <label htmlFor="fuText">Message</label>
        <textarea id="fuText" rows={11} maxLength={6000} value={text} onChange={(e) => setText(e.target.value)} />
        {err && <p className="err" role="alert">{err}</p>}
        <div className="wacts">
          <button type="button" className="vpill" onClick={async () => { if (await copyText(text)) onDone({}); else setErr("Copying is blocked here. Please select the text and copy it."); }}><Ic n="paste" />Copy text</button>
          <button type="submit" className="vbtn gold"><Ic n={mail ? "mail" : "whatsapp"} />{mail ? "Open Gmail" : "Open WhatsApp"}</button>
        </div>
      </form>
    </Sheet>
  );
}

export default function SentOffers() {
  const { role, agent } = useAuth();
  const { properties } = useProperties();
  const { offers, update, remove } = useSentOffers();
  const flow = useOfferFlow();
  const toast = useToast();
  const navigate = useNavigate();
  const [follow, setFollow] = useState(null);
  const [drop, setDrop] = useState(null);
  const [busy, setBusy] = useState("");
  const byId = useMemo(() => new Map(properties.map((p) => [p.id, p])), [properties]);
  if (role !== "agent" && role !== "admin") return null;

  const home = (o) => o.ids.map((id) => byId.get(id)).filter(Boolean);
  const still = (o) => home(o).filter(isFree);
  const save = async (o, patch, msg) => {
    try { await update(o.id, patch); if (msg) toast.success(msg); } catch (e) { toast.error(e.message || "Could not save."); }
  };
  /** accepted: the delegation is filled in from the offer, with its properties */
  const toDelegation = async (o) => {
    if (!agent?.id) return;
    setBusy(o.id);
    try {
      const d = await createDelegation({
        agent_id: agent.id, name: o.who || (o.country ? `${o.country} delegation` : "New delegation"), client_name: o.who || null, client_contact: o.to || null,
        country: o.country || null, arrival: o.from || WEEK.from, departure: o.until || WEEK.to, total_guests: o.guests || null, accommodation_preference: "anywhere",
      });
      let failed = 0;
      for (const p of home(o)) {
        try {
          const g = await listGroups(p.id).catch(() => []);
          await addItem({ delegation_id: d.id, property_id: p.id, group_id: g?.[0]?.id || null, units: 1, check_in: d.arrival, check_out: d.departure, guests: null });
        } catch { failed++; }
      }
      await update(o.id, { del: d.id }).catch(() => {});
      window.dispatchEvent(new Event("basket-changed"));
      if (failed) toast.error(`${plural(failed, "property")} could not be added. Please add them by hand.`); else toast.success("Delegation created from the offer");
      navigate(`/agent/delegations/${d.id}`);
    } catch (e) { toast.error(e.message || "Could not create the delegation."); }
    setBusy("");
  };

  const rank = (o) => (isDue(o) ? 0 : o.s === "wait" && daysLeft(o) >= 0 ? 1 : o.s === "yes" ? 2 : 3);
  const list = [...(offers || [])].sort((a, b) => rank(a) - rank(b) || (rank(a) < 2 ? daysLeft(a) - daysLeft(b) : a.at < b.at ? 1 : -1));
  const due = list.filter(isDue).length;

  return (
    <div className="v35">
      <section className="sentbox" aria-label="Sent offers">
        <div className="sthd">
          <div>
            <h2 title={`Offers you sent by email or WhatsApp. Each one is valid for ${VALID_DAYS} days.`}>Sent offers</h2>
            <span className="vcount">{offers === null ? "Loading…" : due ? `${due} to follow up today` : list.length ? "Nothing to follow up today" : "Offers you send appear here"}</span>
          </div>
          <button type="button" className="vbtn gold" onClick={() => flow.ask()}><Ic n="ask" />Client request</button>
        </div>
        {list.length > 0 ? (
          <div className="stgrid">
            {list.map((o) => {
              const ls = home(o), left = daysLeft(o), open = o.s === "wait" && left >= 0, [t, c] = tagOf(o), name = o.who || o.to || "Client to add";
              const gone = open ? ls.filter((p) => !isFree(p)) : [];
              return (
                <article key={o.id} className="stc">
                  <div className="sthead">
                    <span className="stvia"><Ic n={o.via === "wa" ? "whatsapp" : "mail"} /></span>
                    <div><h3>{name}</h3><p>{o.who && o.to ? o.to : o.via === "wa" ? "WhatsApp" : "Email"}</p></div>
                    <span className={`vtag ${c}`}>{t}</span>
                  </div>
                  <div className="stmid">
                    <span className="stpics">{ls.filter((p) => p.gallery?.[0]).slice(0, 3).map((p) => <img key={p.id} src={imgUrl(p.gallery[0], 200)} alt="" />)}</span>
                    <div><b>{plural(o.ids.length, "property")}</b><span>{o.from && o.until ? span(o.from, o.until) : "WEF week"}{o.guests ? ` · ${plural(o.guests, "guest")}` : ""}</span></div>
                  </div>
                  <dl className="stdates">
                    <div><dt>Sent</dt><dd>{dayMon(o.at)}</dd></div>
                    <div><dt>{left < 0 ? "Was valid until" : "Valid until"}</dt><dd>{dayMon(offerEnd(o))}{open && <small className={left <= 1 ? "hot" : ""}>{left === 0 ? "last day today" : left === 1 ? "1 day left" : `${left} days left`}</small>}</dd></div>
                    <div><dt>Followed up</dt><dd>{o.fu ? (o.fu === today() ? "Today" : dayMon(o.fu)) : "Not yet"}</dd></div>
                  </dl>
                  {gone.length > 0 && <p className="stgone"><Ic n="bell" /><span><b>{gone.map((p) => p.title).join(", ")}</b> {gone.length === 1 ? "is" : "are"} no longer free.</span></p>}
                  <div className="stacts">
                    {open ? (
                      <><button type="button" className="vbtn gold" onClick={() => setFollow(o)}>Follow up</button><button type="button" className="vpill" onClick={() => save(o, { s: "yes" }, role === "agent" ? "Accepted. Create the delegation next" : "Marked as accepted")}><Ic n="check" />Accepted</button><button type="button" className="vpill" onClick={() => save(o, { s: "no" }, "Marked as declined")}><Ic n="close" />Declined</button></>
                    ) : o.s === "yes" ? (
                      <>{role === "agent" && (o.del ? <Link className="vbtn gold" to={`/agent/delegations/${o.del}`}>Open delegation</Link> : <button type="button" className="vbtn gold" disabled={busy === o.id} onClick={() => toDelegation(o)}>{busy === o.id ? "Creating…" : "Create delegation"}</button>)}<button type="button" className="vpill" onClick={() => save(o, { s: "wait" }, "Back to waiting")}>Undo</button></>
                    ) : (
                      <><button type="button" className="vbtn gold" onClick={() => { const f = still(o); if (!f.length) return toast.error("None of these properties is free any more"); flow.send(f.map((p) => p.id), { who: o.who, mail: o.via === "mail" ? o.to : "", tel: o.via === "wa" ? o.to : "", via: o.via, guests: o.guests, country: o.country, from: o.from, to: o.until }); }}>Send again</button>
                        {o.s === "no" ? <button type="button" className="vpill" onClick={() => save(o, { s: "wait" }, "Back to waiting")}>Undo</button> : <button type="button" className="vpill" onClick={() => save(o, { s: "yes" }, "Marked as accepted")}><Ic n="check" />Accepted</button>}</>
                    )}
                    <button type="button" className="stbin" onClick={() => setDrop(o)} aria-label={`Remove the offer to ${name}`}><Ic n="bin" /></button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : offers !== null && <div className="vempty"><p>Paste a client’s message, or select properties, and send your first offer.</p></div>}
      </section>
      {flow.ui}
      {follow && <Follow o={follow} list={still(follow)} onClose={() => setFollow(null)} onDone={(p) => { save(follow, { ...p, fu: today() }, "Marked as followed up"); setFollow(null); }} />}
      {drop && (
        <Sheet title="Remove this offer?" onClose={() => setDrop(null)}>
          <p className="vcount">The offer to {drop.who || drop.to || "this client"} is taken off your list. The client keeps what you sent.</p>
          <button type="button" className="vbtn gold wide mt-4" onClick={async () => { const o = drop; setDrop(null); try { await remove(o.id); toast.success("Removed"); } catch (e) { toast.error(e.message || "Could not remove."); } }}>Remove</button>
          <button type="button" className="vbtn soft wide" onClick={() => setDrop(null)}>Keep it</button>
        </Sheet>
      )}
    </div>
  );
}
