import { Bank, Page, Paper, Terms } from "./ContractPaper.jsx";
import { FEES, VENDOR, chf2, dayOf, roomsText } from "../../utils/bookings.js";
import { longDay, nightsOf, plural, span } from "../../utils/homes.js";

const sum = (list, k) => { const ok = list.filter((x) => Number(x[k]) > 0); return [ok.reduce((n, x) => n + Number(x[k]), 0), list.length - ok.length]; };
const Tot = ({ n, open, one }) => (n || open) && one ? <div><b>{n || "–"}{open > 0 && <small>+ {open} to confirm</small>}</b><span>{n === 1 ? one : one === "Property" ? "Properties" : `${one}s`}</span></div> : null;

/** Last two pages of a quotation (design 40): totals, client, vendor with the bank account, price terms, then the general terms. */
export default function QuotationPages({ q, pmap }) {
  const d = q.delegations || {}, items = q.quotation_items || [], homes = items.map((i) => pmap[i.property_id] || {}), n = d.arrival && d.departure ? nightsOf(d.arrival, d.departure) : 0;
  const [beds, bedsOpen] = sum(homes, "bedrooms"), [baths, bathsOpen] = sum(homes, "bathrooms"), who = d.name || "Client", y = (d.arrival || q.created_at || "").slice(0, 4), tight = items.length > 5;
  const pending = items.some((i) => i.line_total_minor == null || !i.show_price), many = items.length > 10, shown = many ? items.slice(0, 9) : items, issued = dayOf(q.created_at);
  const pages = [
    <Page key="q" o="por" cls={`quo ${tight ? "tight" : ""} ${items.length > 9 ? "slim" : ""}`} n={1} N={2}>
      <p className="ptag">{who} · WEF {y}</p><h2>Quotation details</h2><i className="rule" />
      <div className="qtot"><Tot n={items.length} one="Property" /><Tot n={beds} open={bedsOpen} one="Bedroom" /><Tot n={baths} open={bathsOpen} one="Bathroom" /><Tot n={d.total_guests} one="Guest" /><Tot n={n} one="Night" /></div>
      <div className="qcols">
        <div className="qwho"><div><p className="eye">Prepared for · client</p><h3>{who}</h3><p>{d.client_name && <>{d.client_name}<br /></>}Davos{n > 0 && <><br />{span(d.arrival, d.departure)}</>}{d.total_guests ? ` · ${plural(d.total_guests, "guest")}` : ""}</p></div></div>
        <div className="qven"><div><p className="eye">Vendor</p><h3>{VENDOR.name}</h3><p>{VENDOR.also}<br />{VENDOR.street}<br />{VENDOR.town}, {VENDOR.land}</p></div>{q.agents?.name && <div><p className="eye">Your advisor</p><h3>{q.agents.name}</h3>{q.agents.email && <p>{q.agents.email}</p>}</div>}</div>
        <div className="bank"><p className="eye">Bank details</p><dl>{[["Beneficiary", VENDOR.name], ["Bank", VENDOR.bank], ["IBAN", VENDOR.iban], ["SWIFT / BIC", VENDOR.bic], ["VAT no.", VENDOR.vat], ["Payment reference", q.number]].map(([t, v]) => <div key={t}><dt>{t}</dt><dd className="nw">{v}</dd></div>)}</dl></div>
        <div className="sum"><p className="eye">Summary</p>
          {shown.map((i) => { const p = pmap[i.property_id] || {}, ok = i.line_total_minor != null && i.show_price; return <div className="ln" key={i.id}><span>{i.property_title}<small>{roomsText(p.bedrooms, p.bathrooms)}</small></span><b className={ok ? "" : "req"}>{ok ? chf2(i.line_total_minor / 100) : "Pending"}</b></div>; })}
          {many && <div className="ln"><span>{items.length - 9} more properties, listed on the first pages</span></div>}
          {q.surcharge_minor > 0 && <div className="ln"><span>Clustered accommodation surcharge<small>{Number(q.surcharge_pct)}%</small></span><b>{chf2(q.surcharge_minor / 100)}</b></div>}
          <div className="tot"><span>{q.provisional ? "Provisional total" : "Total"}</span><strong>{q.total_minor ? chf2(q.total_minor / 100) : "To be confirmed"}</strong></div>
          <div className="snts"><div><p className="mut">Quotation {q.number} · dated {issued}{q.valid_until ? ` · valid until ${longDay(q.valid_until)}` : ""}.{pending ? " Pending items are excluded from the total." : ""}</p></div>
            <div><p className="eye">Price terms</p><p className="mut">The amounts are the rent for the nights shown. Not included: cleaning CHF {FEES.cleaning} per home and stay, VAT {FEES.vat}% on the rent, guest tax CHF {FEES.tax.toFixed(2)} per guest and night, and the refundable deposit.</p></div></div>
        </div>
      </div>
    </Page>,
    <Page key="t" o="por" cls="gtc" n={2} N={2}>
      <p className="ptag">{who} · WEF {y}</p><p className="eye">Quotation · WEF {y} · GTC 2026 · {issued}</p><h2>General Terms and Conditions</h2>
      <Bank no={q.number} /><Terms y={y} />
      <div className="sign">{[VENDOR.name, `Client’s signature · ${who}`].map((t, i) => <div key={t}><span className="sgi" /><i /><span>{t}</span><small>{i ? "Name, place, date" : "Signature"}</small></div>)}</div>
      <p className="gref">GTC 2026 · {issued} · Quotation {q.number}</p>
    </Page>,
  ];
  return <><div className="v35 qpaper print:hidden"><Paper>{pages}</Paper></div><div className="qprint" aria-hidden="true">{pages}</div></>;
}
