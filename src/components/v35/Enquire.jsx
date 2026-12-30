import { useCallback, useState } from "react";
import Sheet from "./Sheet.jsx";
import Ic from "./Ic.jsx";
import { submitContactMessage } from "../../services/contact.js";
import { ALL_SERVICES, TOPICS } from "../../data/services.js";
import { TOWNS, WEEK, span, today } from "../../utils/homes.js";

/* "Send a request": goes to Admin → Enquiries. */

const WHO = "rb_asker_v1";
const readWho = () => { try { return JSON.parse(localStorage.getItem(WHO) || "{}") || {}; } catch { return {}; } };
const okMob = (v) => /^\+?[\d ()/.-]{7,22}$/.test(v) && v.replace(/\D/g, "").length >= 8 && /^(\+|00)/.test(v.trim());
const KINDS = ["Any", "Apartment", "Chalet or house", "Studio", "Hotel room", "Whole hotel"];

export default function Enquire({ topic = "Accommodation", message = "", stay = "Any", town = "Any", onClose }) {
  const w = readWho();
  const [f, setF] = useState({ t: topic, from: WEEK.from, to: WEEK.to, n: "", budget: "", stay, town, msg: message, name: w.name || "", mob: w.mob || "", mail: w.mail || "" });
  const [err, setErr] = useState(null); // [field, text]
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setErr(null); };
  const acc = f.t === "Accommodation";
  const hint = ALL_SERVICES.find((s) => s[1] === f.t)?.[4];

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const fail = (id, t) => { setErr([id, t]); document.getElementById(id)?.focus(); };
    const n = f.n.trim(), p = f.budget.replace(/[’',.\s]/g, ""), mail = f.mail.trim();
    if ((f.from || f.to) && !(f.from && f.to && f.to >= f.from)) return fail("eqB", "The last day must be on or after the first day.");
    if (n && !/^[1-9]\d*$/.test(n)) return fail("eqN", "Please enter the number of people, for example 6.");
    if (p && !/^\d+$/.test(p)) return fail("eqP", "Please enter the budget as a number, for example 25000.");
    if (!f.name.trim()) return fail("eqName", "Please enter your name.");
    if (!okMob(f.mob)) return fail("eqMob", "Please enter your mobile number with the country code, for example +41 79 000 00 00.");
    if (mail && !/^\S+@\S+\.\S+$/.test(mail)) return fail("eqMail", "Please check the email address.");
    setBusy(true);
    try {
      await submitContactMessage({
        name: f.name.trim(), email: mail, phone: f.mob.trim(),
        message: [`Request: ${f.t}`, f.from ? `Dates: ${span(f.from, f.to)}` : "", n ? `People: ${n}` : "", acc && f.stay !== "Any" ? `Stay: ${f.stay}` : "", acc && f.town !== "Any" ? `Town: ${f.town}` : "", p ? `Budget: CHF ${Number(p).toLocaleString("de-CH")}` : "", f.msg.trim() ? `\n${f.msg.trim()}` : ""].filter(Boolean).join("\n"),
      });
      try { localStorage.setItem(WHO, JSON.stringify({ name: f.name.trim(), mob: f.mob.trim(), mail })); } catch { /* storage blocked */ }
      setSent(true);
    } catch (x) {
      console.error("[enquiry]", x.message || x);
      setErr(["", "Unable to send your request. Please try again."]);
    }
    setBusy(false);
  };

  if (sent) {
    return (
      <Sheet title="Request sent" onClose={onClose}>
        <div className="rpdone"><span><Ic n="check" /></span><h3>Thank you</h3><p>{f.t}{f.from ? `, ${span(f.from, f.to)}` : ""}. Our team has your request and answers on {f.mob.trim()}.</p></div>
        <button type="button" className="vbtn gold wide mt-5" onClick={onClose}>Done</button>
      </Sheet>
    );
  }
  return (
    <Sheet title="Send a request" onClose={onClose} className="svcsheet">
      <form className="enq" noValidate onSubmit={submit}>
        <label htmlFor="eqT">What do you need?</label>
        <select id="eqT" value={f.t} onChange={set("t")}>{TOPICS.map((t) => <option key={t}>{t}</option>)}</select>
        {hint && <p className="vcount mt-1.5">{hint}</p>}
        <div className="rgrid">
          <div><label htmlFor="eqA">From</label><input id="eqA" type="date" min={today()} value={f.from} onChange={set("from")} /></div>
          <div><label htmlFor="eqB">To</label><input id="eqB" type="date" min={today()} value={f.to} onChange={set("to")} /></div>
          <div><label htmlFor="eqN">People</label><input id="eqN" inputMode="numeric" maxLength={4} placeholder="For example 6" value={f.n} onChange={set("n")} /></div>
          <div><label htmlFor="eqP">Budget in CHF <i>optional</i></label><input id="eqP" inputMode="numeric" maxLength={12} value={f.budget} onChange={set("budget")} /></div>
          {acc && (<>
            <div><label htmlFor="eqS">Kind of home</label><select id="eqS" value={f.stay} onChange={set("stay")}>{KINDS.map((t) => <option key={t}>{t}</option>)}</select></div>
            <div><label htmlFor="eqW">Town</label><select id="eqW" value={f.town} onChange={set("town")}><option>Any</option>{[...TOWNS, ...(town !== "Any" && !TOWNS.includes(town) ? [town] : [])].map((t) => <option key={t}>{t}</option>)}</select></div>
          </>)}
        </div>
        <label htmlFor="eqM">Your message</label>
        <textarea id="eqM" rows={3} maxLength={1200} value={f.msg} onChange={set("msg")} />
        <div className="rgrid">
          <div><label htmlFor="eqName">Your name</label><input id="eqName" autoComplete="name" maxLength={80} value={f.name} onChange={set("name")} /></div>
          <div><label htmlFor="eqMob">Mobile with country code</label><input id="eqMob" type="tel" autoComplete="tel" maxLength={24} placeholder="+41 79 000 00 00" value={f.mob} onChange={set("mob")} /></div>
          <div className="full"><label htmlFor="eqMail">Email <i>optional</i></label><input id="eqMail" type="email" autoComplete="email" maxLength={120} value={f.mail} onChange={set("mail")} /></div>
        </div>
        {err && <p className="ferr" role="alert">{err[1]}</p>}
        <button type="submit" className="vbtn gold wide" disabled={busy}>{busy ? "Sending…" : "Send request"}</button>
        <p className="vcount vsmall vmid">Only authentic requests receive an answer. A mobile number is mandatory.</p>
      </form>
    </Sheet>
  );
}

/** const { enquire, ui } = useEnquire(); enquire("Private chefs and dining") */
export function useEnquire() {
  const [req, setReq] = useState(null);
  const close = useCallback(() => setReq(null), []);
  const enquire = useCallback((topic, message = "", more = {}) => setReq({ topic, message, more }), []);
  return { enquire, ui: req ? <Enquire topic={req.topic} message={req.message} {...req.more} onClose={close} /> : null };
}
