import { useEffect, useRef, useState } from "react";
import "../../styles/docs40.css";
import { CONTRACT_TERMS } from "../../data/contractTerms.js";
import { VENDOR, amountRows, bookingAmounts, chf2, chfN, dayOf, moment, numberOf, stateOf } from "../../utils/bookings.js";
import { displayAddress } from "../../utils/address.js";
import { longDay, plural } from "../../utils/homes.js";
import { InkName } from "./BookingSheets.jsx";

/*
 * The printed pages of a booking (design 40): contract with the terms, booking invoice and
 * deposit invoice with their payment page. A4, portrait or landscape, drawn at 794 x 1123 px.
 */
export const facts = (r) => {
  const f = r.contract?.facts || {}, p = r.properties || {}, held = ["accepted"].includes(r.status);
  const addr = f.address || p.address || "", place = f.location || p.location || "";
  // the house number is only shown once the property is reserved for this client
  const shown = displayAddress(addr, held) || place;
  return { title: f.title || r.property_title, address: shown, place, type: f.type || p.property_type || "Property", beds: f.bedrooms ?? p.bedrooms, baths: f.bathrooms ?? p.bathrooms, max: f.max_guests ?? p.max_guests };
};
/** Bedrooms, arrival and departure. Hours nobody has given are to be confirmed, never made up. */
export const stayTerms = (r) => {
  const f = facts(r);
  return [["Bedrooms", f.beds > 0 ? String(f.beds) : "To be confirmed"], ["Guests", `${r.guests ? plural(r.guests, "guest") : "To be confirmed"}${f.max > 0 ? `, maximum ${f.max}` : ""}`],
    ["Check-in", `${longDay(r.check_in)}, time to be confirmed`], ["Check-out", `${longDay(r.check_out)}, time to be confirmed`], ["Keys", "Handed over at check-in"]];
};
const client = (r) => r.contract?.client_name || r.delegations?.client_name || r.delegations?.name || "Client";
const year = (r) => r.check_in.slice(0, 4);

const Brand = () => <div className="pbrand dkb"><span className="pmark"><svg viewBox="0 0 24 24"><path d="M4 11.5L12 5l8 6.5V20h-5.5v-5h-5v5H4z" /></svg></span><span>Re<span>book</span></span></div>;
const Head = ({ r, title, sub, no }) => <><Brand /><p className="ptag">{client(r)} · WEF {year(r)}{no ? ` · ${no}` : ""}</p><h2>{title}</h2><p className="pnote">{sub}</p></>;
const Facts = ({ rows }) => <dl className="dfx">{rows.map(([t, v]) => <div key={t}><dt>{t}</dt><dd>{v || <em>To add</em>}</dd></div>)}</dl>;
export const Page = ({ o, cls, n, N, children }) => (
  <section className={`pd ${o} ${cls}`} data-page>
    {children}
    <footer className="pf"><span>Confidential · Subject to NDA and NCA · Not to be shared without the author’s consent.<br />Circumvention: CHF 1,000 per day from detection, and from the time it reached a third party. If you received this without authority, inform the sender immediately.</span><b className="pn">{n} / {N}</b></footer>
  </section>
);
const Table = ({ rows }) => (
  <div className="ivt ivn"><div className="ivh"><span>Pos</span><span>Service</span><span>Amount (CHF)</span></div>
    {rows.map(([t, s, v], i) => <div key={t}><span className="no">{i + 1}</span><span><b>{t}</b>{s && <small>{s}</small>}</span><span className="amn">{chfN(v)}</span></div>)}
  </div>
);
export const Bank = ({ no, cls = "" }) => (
  <dl className={`bank brow ${cls}`}>
    <div><dt>Beneficiary</dt><dd>{VENDOR.name}<small>{VENDOR.street}, {VENDOR.town}</small></dd></div><div><dt>Bank</dt><dd>{VENDOR.bank}</dd></div>
    <div><dt>IBAN</dt><dd><b className="nw">{VENDOR.iban}</b></dd></div><div><dt>SWIFT / BIC</dt><dd>{VENDOR.bic}</dd></div><div><dt>VAT no.</dt><dd>{VENDOR.vat}</dd></div><div><dt>Payment reference</dt><dd><b>{no}</b></dd></div>
  </dl>
);
const Sign = ({ r }) => (
  <div className="sign">
    {[["client_sign", "Client"], ["landlord_sign", "Landlord"]].map(([k, t]) => {
      const s = r.contract?.[k];
      return <div key={k}><span className="sgi">{s ? (s.image ? <img src={s.image} alt="" /> : <InkName name={s.name} />) : ""}</span><i /><span>{t}{s ? ` · ${s.name}` : ""}</span><small>{s ? `${s.image ? "Physical" : "Digital"} signature, ${moment(s.at)}` : "Name, place, date"}</small></div>;
    })}
  </div>
);
/* the words of the client's terms carry only <b>1.1</b> marks */
const Term = ({ t, y }) => { const m = /^<b>(.*?)<\/b>\s*(.*)$/s.exec(t), body = (m ? m[2] : t).replace("{YEAR}", y); return <p>{m && <b>{m[1]} </b>}{body}</p>; };
export const Terms = ({ y }) => <div className="terms">{CONTRACT_TERMS.map(([h, ps]) => <section key={h}><h4>{h}</h4>{ps.map((t) => <Term key={t} t={t} y={y} />)}</section>)}</div>;

export function ContractPages({ r, o = "por", blank = false }) {
  const x = blank ? { ...r, contract: { ...r.contract, client_sign: null, landlord_sign: null } } : r;
  const a = bookingAmounts(r), f = facts(r), no = numberOf(r, "C"), s = blank ? "conf" : stateOf(r), y = year(r), issued = dayOf(r.contract?.issued_at || r.offered_at || Date.now());
  return [
    <Page key={1} o={o} cls="inv bct" n={1} N={2}>
      <Head r={r} title="Rental Contract" no={no} sub={s === "booked" ? "Signed by both sides. This contract is final." : s === "signed" ? "Signed by the client. The landlord signs next." : "For the property and the dates below."} />
      <Facts rows={[["Property", f.title], ["Address", f.address], ["Stay", `${longDay(r.check_in)} to ${longDay(r.check_out)} (${plural(a.n, "night")})`], ...stayTerms(r), ["Client", client(r)], ["Landlord", `Through ${VENDOR.name}`], ["Contract no.", no], ["Issued", issued], ...(r.conditions ? [["Conditions", r.conditions.slice(0, 260)]] : [])]} />
      <Table rows={amountRows(a)} />
      <div className="ivtot"><div><b>Booking total</b><small>{a.dep ? `Security deposit: CHF ${chfN(a.dep)}, on a separate invoice and refunded after the stay` : "No deposit is needed for this property"}</small></div><strong>{chf2(a.inv)}</strong></div>
      <Sign r={x} />
    </Page>,
    <Page key={2} o={o} cls="gtc" n={2} N={2}>
      <p className="ptag">{client(r)} · WEF {y}</p><p className="eye">Contract · WEF {y} · GTC 2026 · {issued}</p><h2>General Terms and Conditions</h2>
      <Bank no={no} />
      <Terms y={y} />
      <Sign r={x} />
      <p className="gref">GTC 2026 · {issued} · Contract {no}</p>
    </Page>,
  ];
}

/* Text of a Swiss QR bill (SPC 2.0) with an unstructured message: name and address of the beneficiary, amount, message. */
export const qrBill = (v, r) => ["SPC", "0200", "1", VENDOR.iban.replace(/\s/g, ""), "S", VENDOR.name, ...streetParts(VENDOR.street), VENDOR.town.slice(0, 4), VENDOR.town.slice(5), "CH",
  "", "", "", "", "", "", "", v.v.toFixed(2), "CHF", "", "", "", "", "", "", "", "NON", "", `${v.number} ${r.property_title}`.slice(0, 140), "EPD"].join("\n");
const streetParts = (s) => { const m = /^(.*?)\s+(\d\S*)$/.exec(s); return m ? [m[1], m[2]] : [s, ""]; };

export function InvoicePages({ r, v, o = "por", qr = "" }) {
  const a = bookingAmounts(r), f = facts(r), dep = v.kind === "DEP", who = client(r), due = longDay(v.due_on);
  const to = <><b className="nw">{VENDOR.iban}</b><br />{VENDOR.name}<br />{VENDOR.street}<br />{VENDOR.town}</>, amt = <div className="qra"><span><small>Currency</small><b>CHF</b></span><span><small>Amount</small><b>{chfN(v.v)}</b></span></div>, F = ({ t, children }) => <div><dt>{t}</dt><dd>{children}</dd></div>;
  return [
    <Page key={1} o={o} cls="inv bct" n={1} N={2}>
      <Head r={r} title={dep ? "Security Deposit Invoice" : "Booking Invoice"} sub={dep ? "Refunded after the stay if nothing is damaged." : "For your stay in Davos."} no={v.number} />
      <Facts rows={[["Bill to", who], ["Invoice no.", v.number], ["Contract no.", numberOf(r, "C")], ["Issued", longDay(v.issued_on)], ["Due", due], ["Currency", "CHF"], ["Property", f.title], ["Stay", `${longDay(r.check_in)} to ${longDay(r.check_out)} (${plural(a.n, "night")})`]]} />
      <Table rows={dep ? [["Security deposit", `For the rent of CHF ${chfN(a.rent)}`, v.v]] : amountRows(a)} />
      <div className="ivtot"><div><b>Total to pay</b><small>{v.paid ? `Paid on ${dayOf(v.paid_at)}` : `Due ${due}, within 2 working days`}</small></div><strong>{chf2(v.v)}</strong></div>
      <Bank no={v.number} cls="bctb" />
    </Page>,
    <Page key={2} o={o} cls="slip" n={2} N={2}>
      <Head r={r} title="Payment" sub={`${v.t} ${v.number} · bank transfer`} />
      <p className="ltxt">Please pay {chf2(v.v)} by {due} and quote the reference below.</p>
      <div className="qrb"><span className="cut">✂</span>
        <div className="qrr"><h3>Receipt</h3><dl><F t="Account / Payable to">{to}</F><F t="Reference">{v.number}</F><F t="Payable by">{who}</F></dl>{amt}</div>
        <div className="qrp"><h3>Payment part</h3><div className="qrc">{qr ? <div className="qrbox" style={{ background: "#fff", border: 0 }}><img src={qr} alt="Swiss QR code for the payment" style={{ width: "100%", height: "100%" }} /></div> : <div className="qrbox"><i /></div>}{amt}</div>
          <dl><F t="Account / Payable to">{to}</F><F t="Reference">{v.number}</F><F t="Additional information">{f.title}</F><F t="Payable by">{who}</F></dl></div>
      </div>
    </Page>,
  ];
}

/** The contract on the screen: every page scaled to the width of its box. */
export function Paper({ children }) {
  const box = useRef(null), [k, setK] = useState(0);
  useEffect(() => {
    const el = box.current; if (!el) return undefined;
    const fit = () => { const w = el.querySelector(".pgw")?.clientWidth; if (w) setK(w / 794); };
    fit(); const o = new ResizeObserver(fit); o.observe(el);
    return () => o.disconnect();
  }, []);
  return <div ref={box} className="paper" tabIndex={0} role="region" aria-label="The contract, page by page" style={{ "--fit": k || 1 }}>{children.map((p, i) => <div key={i} className="pgw">{p}</div>)}</div>;
}
