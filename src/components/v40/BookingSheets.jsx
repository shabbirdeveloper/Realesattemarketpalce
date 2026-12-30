import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import Sheet from "../v35/Sheet.jsx";
import Ic from "../v35/Ic.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { answerOffer, cancelRequest, closeRequest, makeOffer, submitRequest, wakeWorker } from "../../services/bookingRequests.js";
import { setPeople, signContract } from "../../services/bookings.js";
import { refreshPropertyStages } from "../../hooks/useProperties.js";
import { requestError } from "../../utils/requests.js";
import { plural } from "../../utils/homes.js";
import { bookingAmounts, chf2, guestsText, stateOf, stayOf } from "../../utils/bookings.js";
import { signaturePicture } from "../../utils/signaturePicture.js";

const title = (r) => r.contract?.facts?.title || r.property_title;

export const InkName = ({ name }) => <em className="sigt" style={{ "--k": Math.min(1, 15 / Math.max(1, name.length)).toFixed(2) }}>{name}</em>;

/** Digital: the typed name. Physical: a photo of the signature on paper, with the paper taken out. */
function SignSheet({ r, onClose, run }) {
  const { profile, agent } = useAuth();
  const [mode, setMode] = useState("d"), [name, setName] = useState(agent?.name || profile?.fullName || ""), [img, setImg] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const field = useRef(null), clean = name.trim().replace(/\s+/g, " ");
  const file = async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { setImg(await signaturePicture(f)); setErr(""); } catch { setImg(""); setErr("This picture could not be opened. Please choose a JPG or PNG."); } };
  const submit = async (e) => {
    e.preventDefault();
    if (clean.length < 3) { setErr("Please type your full name."); field.current?.focus(); return; }
    if (mode === "p" && !img) { setErr("Please upload a picture of your signature."); return; }
    setBusy(true); const bad = await run(() => signContract(r.id, clean, mode === "p" ? img : null), r.contract?.state === "client_signed" ? (bookingAmounts(r)?.dep ? "Signed by both. Two invoices are issued." : "Signed by both. The invoice is issued.") : "Signed. The contract is back with the landlord.");
    setBusy(false); if (bad) setErr(bad);
  };
  return (
    <Sheet title="Sign the contract" onClose={onClose}>
      <p className="vcount">{title(r)} · {stayOf(r)} · {chf2(bookingAmounts(r)?.inv)}</p>
      <form className="vform sgn" noValidate onSubmit={submit}>
        <div className="vseg sgt" role="group" aria-label="Kind of signature">
          {[["d", "Digital signature"], ["p", "Physical signature"]].map(([k, t]) => <button key={k} type="button" aria-pressed={mode === k} onClick={() => { setMode(k); setErr(""); }}>{t}</button>)}
        </div>
        <label htmlFor="sgName">Full name</label>
        <input id="sgName" ref={field} maxLength={60} autoComplete="name" value={name} onChange={(e) => { setName(e.target.value.replace(/[<>]/g, "")); setErr(""); }} />
        <div className="sgpad" aria-live="polite">{mode === "p" ? (img ? <img src={img} alt="Your signature" /> : <span>Your signature appears here</span>) : clean ? <InkName name={clean} /> : <span>Type your name to see the signature</span>}</div>
        {mode === "p" && <div id="sgUp"><label className="vpill sgfile" htmlFor="sgFile"><Ic n="down" /><span>Upload a picture of the signature</span></label><input className="sr-only" id="sgFile" type="file" accept="image/*" onChange={file} /><p className="vcount vsmall">Sign on white paper, take a photo and upload it here.</p></div>}
        {err && <p className="ferr" role="alert">{err}</p>}
        <p className="vcount vsmall">After your signature the contract can no longer be withdrawn. Your name, your account and the time are saved with it.</p>
        <button className="vbtn gold wide" disabled={busy}>{busy ? "Signing…" : mode === "d" ? "Accept with digital signature" : "Accept with physical signature"}</button>
      </form>
    </Sheet>
  );
}

/** The landlord side accepts: rent, deposit and conditions of the offer. */
function OfferSheet({ r, onClose, run }) {
  const a = bookingAmounts(r), n = a?.n || Math.round((new Date(r.check_out) - new Date(r.check_in)) / 864e5);
  const [rent, setRent] = useState(a ? String(Math.round(a.rent)) : ""), [dep, setDep] = useState(r.deposit_minor != null ? String(r.deposit_minor / 100) : ""), [cond, setCond] = useState(r.conditions || ""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const num = (s) => Number(String(s).replace(/[’'.,\s]/g, ""));
  const submit = async (e) => {
    e.preventDefault(); const v = num(rent), d = dep === "" ? null : num(dep);
    if (!(v >= 100 && v <= 9999999)) return setErr("Please enter the rent as a whole number.");
    if (d != null && !(d >= 0 && d <= v)) return setErr("Please check the deposit.");
    setBusy(true); const bad = await run(() => makeOffer(r.id, { price: v, deposit: d, conditions: cond.trim() }), "Accepted. The client can accept the contract now."); setBusy(false); if (bad) setErr(bad);
    return undefined;
  };
  return (
    <Sheet title="Accept request" onClose={onClose}>
      <p className="vcount">{title(r)} · {stayOf(r)} · {guestsText(r)}</p>
      <form className="vform acs" noValidate onSubmit={submit}>
        <label htmlFor="acR">Rent for {plural(n, "night")}, CHF</label>
        <input id="acR" inputMode="numeric" maxLength={9} autoComplete="off" placeholder="For example 24000" value={rent} onChange={(e) => { setRent(e.target.value); setErr(""); }} />
        <p className="vcount vsmall">{a ? "Worked out from the list price. Change it if needed." : "This property has no list price yet."} Cleaning, VAT and guest tax are added by themselves.</p>
        <label htmlFor="acD">Refundable deposit, CHF <span className="font-normal">(empty = 10%, 0 = none)</span></label>
        <input id="acD" inputMode="numeric" maxLength={9} autoComplete="off" placeholder={num(rent) > 0 ? String(Math.round(num(rent) / 10)) : ""} value={dep} onChange={(e) => { setDep(e.target.value); setErr(""); }} />
        <label htmlFor="acC">Conditions the client will see <span className="font-normal">(optional)</span></label>
        <textarea id="acC" rows={2} maxLength={2000} value={cond} onChange={(e) => setCond(e.target.value)} />
        {err && <p className="ferr" role="alert">{err}</p>}
        <button className="vbtn gold wide" disabled={busy}>{busy ? "Sending…" : "Accept request"}</button>
      </form>
    </Sheet>
  );
}

function GuestsSheet({ r, onClose, run }) {
  const n = Math.min(200, Math.max(1, r.guests || 1, (r.contract?.guest_names || []).length)), [names, setNames] = useState(() => Array.from({ length: n }, (_, i) => r.contract?.guest_names?.[i] || "")), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const submit = async (e) => { e.preventDefault(); setBusy(true); const bad = await run(() => setPeople(r.id, { names: names.map((t) => t.replace(/[<>]/g, "").replace(/\s+/g, " ").trim()) }), "Guest names saved"); setBusy(false); if (bad) setErr(bad); };
  return (
    <Sheet title="Guest names" onClose={onClose}>
      <p className="vcount">{title(r)} · {stayOf(r)}. You can leave names open and add them later.</p>
      <form className="vform gform" noValidate onSubmit={submit}>
        {names.map((t, i) => [<label key={`l${i}`} htmlFor={`gn${i}`}>Guest {i + 1}</label>, <input key={i} id={`gn${i}`} maxLength={60} autoComplete="off" value={t} onChange={(e) => setNames(names.map((x, j) => (j === i ? e.target.value : x)))} />])}
        {err && <p className="ferr" role="alert">{err}</p>}
        <button className="vbtn gold wide" disabled={busy}>Save names</button>
      </form>
    </Sheet>
  );
}

function ClientSheet({ r, onClose, run }) {
  const c = r.contract || {}, fixed = !["draft", "issued"].includes(c.state), [name, setName] = useState(c.client_name || ""), [mail, setMail] = useState(c.client_email || ""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!fixed && !name.trim()) return setErr("Please enter the name of the client.");
    if (mail.trim() && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(mail.trim())) return setErr("Please check the email address.");
    setBusy(true); const bad = await run(() => setPeople(r.id, { client: fixed ? null : name.trim(), email: mail.trim() }), "Saved"); setBusy(false); if (bad) setErr(bad);
    return undefined;
  };
  return (
    <Sheet title="Client on the contract" onClose={onClose}>
      <form className="vform mform" noValidate onSubmit={submit}>
        <label htmlFor="cName">Client</label>
        <input id="cName" maxLength={120} autoComplete="organization" disabled={fixed} value={name} onChange={(e) => { setName(e.target.value.replace(/[<>]/g, "")); setErr(""); }} />
        {fixed && <p className="vcount vsmall">The contract is signed, so the name stays as it is.</p>}
        <label htmlFor="cMail">Email address</label>
        <input id="cMail" type="email" inputMode="email" autoComplete="email" maxLength={160} value={mail} onChange={(e) => { setMail(e.target.value); setErr(""); }} />
        <p className="vcount vsmall">Shown with the contract. Nothing is sent by email yet: please download the contract to send it.</p>
        {err && <p className="ferr" role="alert">{err}</p>}
        <button className="vbtn gold wide" disabled={busy}>Save</button>
      </form>
    </Sheet>
  );
}

/* title, text, button, call, message when it is done */
const SURE = {
  decline: () => ["Reject the contract?", "The dates go back to other clients. The landlord is told.", "Reject contract", (r) => answerOffer(r.id, false), "Contract rejected"],
  accept: (r) => ["Accept the contract?", `${title(r)}, ${stayOf(r)}. The property is then reserved for you. You sign the contract next; until then you can still withdraw.`, "Accept contract", (x) => answerOffer(x.id, true), "Contract accepted. Please sign it next."],
  reject: () => ["Reject this request?", "The client is told that the dates are not available.", "Reject request", (r, note) => closeRequest(r.id, note), "Rejected. The client is told."],
};
const withdraw = (side) => (side === "l"
  ? ["Withdraw as the landlord?", "The client is told straight away. This is possible until the contract is signed.", "Withdraw", (r, note) => cancelRequest(r.id, note), "Withdrawn. The client is told."]
  : ["Withdraw this request?", "The landlord is told and the dates are free for others.", "Withdraw", (r) => cancelRequest(r.id), "Request withdrawn"]);

function SureSheet({ r, kind, side, onClose, run }) {
  const [h, p, yes, call, done] = kind === "withdraw" ? withdraw(side) : SURE[kind](r), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [note, setNote] = useState("");
  const withNote = side === "l";
  return (
    <Sheet title={h} onClose={onClose}>
      <p>{p}</p>
      {withNote && <div className="vform"><label htmlFor="suN">Note for the client <span className="font-normal">(optional)</span></label><input id="suN" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></div>}
      {err && <p className="ferr mt-3" role="alert">{err}</p>}
      <button className={`vbtn wide mt-5 ${kind === "accept" ? "gold" : ""}`} type="button" disabled={busy} onClick={async () => { setBusy(true); const bad = await run(() => call(r, note.trim()), done); setBusy(false); if (bad) setErr(bad); }}>{busy ? "One moment…" : yes}</button>
      <button className="vbtn soft wide mt-2.5" type="button" onClick={onClose}>{kind === "accept" ? "Back" : "Keep it"}</button>
    </Sheet>
  );
}

/**
 * All sheets of a booking in one place: const { act, ui, busy } = useBookingActs({ side, reload }).
 * act("sign", booking) opens the sheet; every call goes to a database function that checks the rights again.
 */
export function useBookingActs({ side, reload }) {
  const [open, setOpen] = useState(null), [busy, setBusy] = useState(false), toast = useToast(), nav = useNavigate(), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const close = useCallback(() => setOpen(null), []);
  const run = async (fn, done) => {
    try {
      const x = await fn();
      if (x === "expired") { toast.error("The time to accept is over."); } else toast.success(done);
      refreshPropertyStages(); if (alive.current) setOpen(null);
      await reload?.(); return "";
    } catch (e) { const t = requestError(e); reload?.(); return t; }
  };
  const act = async (kind, r) => {
    if (kind !== "again") return setOpen({ kind, r, was: stateOf(r) });
    setBusy(true);
    const bad = await run(async () => { const x = await submitRequest({ propertyId: r.property_id, checkIn: r.check_in, checkOut: r.check_out, guests: r.guests, delegationId: r.delegation_id }); wakeWorker(); if (x?.id) nav(`/booking/${x.id}`); }, "Request sent again");
    if (bad) toast.error(bad);
    setBusy(false); return undefined;
  };
  const P = open && ({ sign: SignSheet, offer: OfferSheet, guests: GuestsSheet, client: ClientSheet }[open.kind] || SureSheet);
  return { act, busy, run, ui: open ? <P r={open.r} kind={open.kind} side={side} onClose={close} run={run} /> : null };
}
