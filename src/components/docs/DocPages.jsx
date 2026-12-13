import {
  money, pct, num, word, Word, plural, longDate, dotDate, stayRange,
  serviceList, letterText, FOOT, TERMS,
} from "../../utils/delegationDocs.js";

/**
 * The printable pages of the three delegation documents (A4 portrait),
 * in the design of the reference files (red header, pink panels, serif titles).
 * Pure presentation: everything comes from `doc` + `c` (= compute(doc)).
 */

/* ---------------- CSS (scoped to .updoc) ---------------- */
export const DOC_CSS = `
@font-face{font-family:'RB Cormorant';src:url('/fonts/CormorantGaramond-Regular.ttf') format('truetype');font-weight:400;font-display:block}
@font-face{font-family:'RB Cormorant';src:url('/fonts/CormorantGaramond-SemiBold.ttf') format('truetype');font-weight:600;font-display:block}
@font-face{font-family:'RB Cormorant';src:url('/fonts/CormorantGaramond-Bold.ttf') format('truetype');font-weight:700;font-display:block}
@font-face{font-family:'RB Rubik';src:url('/fonts/Rubik-Regular.ttf') format('truetype');font-weight:400;font-display:block}
@font-face{font-family:'RB Rubik';src:url('/fonts/Rubik-Medium.ttf') format('truetype');font-weight:500 700;font-display:block}
.updoc{--red:#B64455;--pink:#FBF0F1;--pink-line:#E8D3D6;--ink:#222;--muted:#555;--yellow:#FFF4C2;--head-dark:#45444A;
  --serif:'RB Cormorant',Georgia,serif;--sans:'RB Rubik','Segoe UI',Arial,sans-serif;
  font-family:var(--sans);color:var(--ink);text-align:left;letter-spacing:0}
.updoc *{box-sizing:border-box;margin:0;padding:0}
.updoc .pg{position:relative;overflow:hidden;background:#fff;width:210mm;height:297mm;margin:0 auto 18px;box-shadow:0 2px 12px rgba(0,0,0,.2)}
.updoc .top{height:17mm;background:var(--red);color:#fff;display:flex;align-items:center;padding:0 14mm;position:relative;font-family:var(--serif);font-size:21pt;font-weight:700;overflow:hidden}
.updoc .top .dark{position:absolute;right:0;top:0;height:100%;width:40mm;background:var(--head-dark)}
.updoc .top .tri{position:absolute;right:40mm;top:0;width:0;height:0;border-bottom:17mm solid var(--head-dark);border-left:22mm solid transparent}
.updoc .top .ref{position:absolute;right:14mm;top:0;height:100%;display:flex;align-items:center;z-index:2;color:#fff;font:400 8pt var(--sans)}
.updoc .body{padding:7mm 14mm 0;position:relative;z-index:1}
.updoc h1{font-family:var(--serif);font-weight:700;font-size:28pt;line-height:1.05;letter-spacing:0}
.updoc h2{font-family:var(--serif);font-weight:700;font-size:21pt;line-height:1.1;letter-spacing:0}
.updoc .sub{font-family:var(--serif);font-weight:400;color:var(--red);font-size:13pt;margin:1.5mm 0 4mm;line-height:1.25}
.updoc .lab{font:500 6.5pt var(--sans);letter-spacing:.22em;text-transform:uppercase;color:var(--red);margin-bottom:1.2mm}
.updoc .val{font-size:10pt;font-weight:500;line-height:1.4}
.updoc .row2{display:flex;justify-content:space-between;gap:10mm;margin-bottom:4mm}
.updoc .r{text-align:right}
.updoc p{font-size:9pt;line-height:1.5;margin-bottom:2.4mm}
.updoc .small{font-size:7.6pt;color:#444;line-height:1.4}
.updoc .panel{background:var(--pink);border-left:1.2mm solid var(--red);padding:3mm 6mm;display:flex;gap:10mm;margin-bottom:4mm}
.updoc .panel .v2{font-family:var(--serif);font-size:12pt;font-weight:600;margin-top:.5mm}
.updoc .adv{background:var(--yellow);border-left:1.2mm solid var(--red);padding:2.5mm 6mm;margin:3mm 0;font-size:9pt;line-height:1.45}
.updoc .adv b{font-family:var(--serif);font-size:15pt;color:var(--red)}
.updoc table{width:100%;border-collapse:collapse;margin:1mm 0 3mm}
.updoc th{background:var(--pink);font:500 6.5pt var(--sans);letter-spacing:.2em;text-transform:uppercase;color:var(--red);text-align:left;padding:2.2mm 3mm}
.updoc td{font-size:8.8pt;padding:1.7mm 3mm;border-bottom:1px solid var(--pink-line);vertical-align:top;line-height:1.35}
.updoc td.k{font-weight:500;width:34mm}
.updoc td.n,.updoc th.n{text-align:right;white-space:nowrap}
.updoc tr.grp td{background:var(--pink);font-weight:500}
.updoc tr.tot td{font-weight:500;border-top:1.5px solid var(--red)}
.updoc .banner{background:var(--red);color:#fff;display:flex;justify-content:space-between;padding:2.6mm 4mm;font-family:var(--serif);font-size:15pt;font-weight:700}
.updoc .ft{position:absolute;left:14mm;right:14mm;bottom:8mm;border-top:1.2px solid var(--red);padding-top:2.5mm;display:flex;justify-content:space-between;align-items:flex-end;gap:6mm;z-index:1}
.updoc .ft .t{font-size:5.6pt;line-height:1.45;color:#444}
.updoc .ft .n{font:500 8pt var(--sans);color:var(--red);text-align:right;white-space:nowrap}
.updoc .qr{width:15mm;height:15mm;margin-left:auto;margin-bottom:1mm;display:block}
.updoc .tc ol{list-style:lower-alpha;margin:0 0 0 6mm}
.updoc .tc li{font-size:7.25pt;line-height:1.36;margin-bottom:.6mm}
.updoc .tc h3{font:500 6.6pt var(--sans);letter-spacing:.2em;text-transform:uppercase;color:var(--red);margin:2.1mm 0 .8mm}
.updoc .sign{background:var(--yellow);border:1px solid var(--red);margin-top:3mm}
.updoc .sign .lab{border-bottom:1px solid var(--red);padding:1.6mm 5mm;margin:0}
.updoc .sign .small{padding:2.4mm 5mm 2.6mm}
.updoc .wm{position:absolute;left:50%;top:52%;transform:translate(-50%,-50%) rotate(-33deg);font-family:var(--serif);font-weight:700;font-size:118pt;letter-spacing:.08em;color:rgba(182,68,85,.07);white-space:nowrap;pointer-events:none;z-index:0}
.updoc .cols3{display:flex;justify-content:space-between;gap:8mm;margin-bottom:5mm}
.updoc .cols3 .val{font-weight:400;font-size:9.5pt}
.updoc .pays{display:flex;gap:4mm;margin:2mm 0}
.updoc .pay{flex:1;background:var(--pink);border-left:1.2mm solid var(--red);padding:3mm 6mm}
.updoc .pay .big{font-family:var(--serif);font-weight:700;font-size:28pt;line-height:1;color:var(--red);margin:.5mm 0 2mm}
.updoc .pay .amt{font-family:var(--serif);font-weight:700;font-size:17pt;margin-bottom:2.5mm}
.updoc .pay .dl{font-family:var(--serif);font-weight:700;font-size:15pt}
.updoc .pay .tm{font-weight:500;font-size:9pt;color:var(--red);margin-bottom:2mm}
.updoc .pay p{font-size:7.8pt;line-height:1.4;margin:0}
.updoc .slip{position:absolute;left:0;right:0;top:150mm;border-top:1px dashed #999;display:flex}
.updoc .slip .rc{width:58mm;padding:6mm 5mm 0 14mm;border-right:1px dashed #999;min-height:95mm}
.updoc .slip .pp{flex:1;padding:6mm 14mm 0 8mm;display:flex;gap:8mm}
.updoc .slip h4{font:500 9.5pt var(--sans);margin-bottom:4mm}
.updoc .slip .lab{margin:3mm 0 .6mm;font-size:5.6pt}
.updoc .slip .v{font-size:8pt;line-height:1.4}
.updoc .slip .hl{background:var(--yellow);padding:0 1mm}
.updoc .slip .bigqr{width:46mm;height:46mm;flex:none}
`;

/* ---------------- shared bits ---------------- */
function Top({ title, right }) {
  return (
    <div className="top">
      {title}
      <span className="dark" /><span className="tri" />
      <span className="ref">{right}</span>
    </div>
  );
}
function Foot({ n, N, qr, extra }) {
  return (
    <div className="ft">
      <div className="t"><b style={{ letterSpacing: ".06em" }}>CONFIDENTIAL · NDA / NCA</b><br />{FOOT}</div>
      <div>
        {qr && <img className="qr" src={qr} alt="" />}
        <div className="n">{n} / {N}</div>
        {extra && <div className="n" style={{ fontWeight: 400, color: "#444", fontSize: "6.5pt" }}>{extra}</div>}
      </div>
    </div>
  );
}
const Lab = ({ children, style }) => <div className="lab" style={style}>{children}</div>;

function Terms({ doc, signLabel }) {
  return (
    <>
      <h2>General Terms and Conditions</h2>
      <div className="sub" style={{ marginBottom: "1mm" }}>
        Dated {dotDate(doc.issueDate)} · “Service Provider” means the party issuing this proposal
      </div>
      {TERMS.map(([title, items], i) => (
        <div key={title}>
          <h3>{i + 1}. {title}</h3>
          <ol>
            {items.map((t, k) => (
              <li key={k}>{t.replace("{VALID}", doc.validDays).replace("{ADV}", pct(doc.advancePct))}</li>
            ))}
          </ol>
        </div>
      ))}
      <div className="sign">
        <Lab>{signLabel}</Lab>
        <div className="small">Name · date, place and signature</div>
      </div>
    </>
  );
}

/* ================= 1 · COVERING LETTER ================= */
export function LetterPages({ doc, c, qr }) {
  const lt = letterText(doc, c);
  const rows = [
    ["Accommodation", lt.accommodation],
    doc.venue.on && ["Event location", lt.venue],
    doc.catering.on && ["Catering", lt.catering],
    doc.chauffeur.on && ["Chauffeur service", lt.chauffeur],
    doc.flights.on && ["Flights", lt.flights],
  ].filter(Boolean);
  const nProps = doc.accommodation.rows.length;
  return (
    <section className="pg" data-doc-page>
      <Top title={doc.brand} right={`Ref. ${doc.ref}`} />
      <div className="body">
        <h1>Covering Letter</h1>
        <div className="sub">{doc.brand} · Delegation: {serviceList(doc)}</div>
        <div className="row2">
          <div><Lab>To</Lab><div className="val">{doc.to}</div></div>
          <div className="r"><Lab>Date of issue</Lab><div className="val">{longDate(doc.issueDate)} · valid {doc.validDays} days</div></div>
        </div>
        <div className="panel">
          <div><Lab>Event</Lab><div className="v2">{doc.event}</div></div>
          {doc.venue.on && doc.venue.name && <div><Lab>Location</Lab><div className="v2">{doc.venue.name}</div></div>}
          <div><Lab>Stay</Lab><div className="v2">{stayRange(doc.stayFrom, doc.stayTo)}</div></div>
          <div><Lab>Delegates</Lab><div className="v2">{doc.delegates}{doc.roomsNote ? ` · ${doc.roomsNote}` : ""}</div></div>
        </div>
        <p>Dear Sir or Madam,</p>
        <p>Thank you for your interest in the World Economic Forum Annual Meeting 2027 in Davos. We are pleased to present our proposal for your delegation. We coordinate delegations at Davos and take care of the details, so that your delegates can concentrate on their meetings.</p>
        <table>
          <tbody>
            <tr><th>Service</th><th>What is included</th></tr>
            {rows.map(([k, v]) => <tr key={k}><td className="k">{k}</td><td>{v}</td></tr>)}
          </tbody>
        </table>
        <p>
          The total for the Davos services is <b>CHF {money(c.total)}</b> including all VAT.
          {doc.flights.on ? " Airfare is additional." : ""} The full breakdown and the general terms and conditions are in the enclosed proposal.
          We also enclose a presentation of the {word(nProps)} {plural(nProps, "property", "properties")}
          {doc.venue.on && doc.venue.name ? ` and a presentation of the ${doc.venue.name} venue` : ""}, so that you can see the rooms, the spaces and the distances to the Congress Centre.
        </p>
        <div className="adv">
          <Lab>Advance to reserve the accommodation</Lab>
          <b>CHF {money(c.advance)}</b> &nbsp;{pct(doc.advancePct)} % of the accommodation price, to be received within {doc.validDays} days of issue. The advance is part of the total price.
        </div>
        <p>Rooms are limited in Davos during the Annual Meeting, so we would be grateful for your early reply. We are happy to adjust the arrangement to the size and wishes of your delegation and to answer any question you may have.</p>
        <p>Thank you in advance for your consideration.</p>
        <p>Cordial greetings,</p>
      </div>
      <Foot n={1} N={1} qr={qr} />
    </section>
  );
}

/* ================= 2 · PROPOSAL ================= */
/** "Delegate 3" or, when the admin typed them, "Delegate 3 · Name, Designation". */
function delegateLine(n, d) {
  const name = String(d?.name || "").trim();
  const title = String(d?.title || "").trim();
  if (!name && !title) return `Delegate ${n}`;
  return (
    <>
      Delegate {n} · <b style={{ fontWeight: 500 }}>{name || title}</b>
      {name && title ? <span style={{ color: "#555" }}>, {title}</span> : null}
    </>
  );
}

/** Schedule A rows split over pages (a property and its bedrooms stay together). */
function chunkAccommodation(rows, first = 30, rest = 34) {
  const pages = [[]];
  let room = first;
  for (const r of rows) {
    const need = 1.5 + (Number(r.beds) || 0);
    if (need > room && pages[pages.length - 1].length) { pages.push([]); room = rest; }
    pages[pages.length - 1].push(r);
    room -= need;
  }
  return { pages, roomLeft: room };
}

export function ProposalPages({ doc, c, qr }) {
  const stay = stayRange(doc.stayFrom, doc.stayTo);
  const nProps = doc.accommodation.rows.length;
  const kind = doc.accommodation.kind || "properties";
  const names = doc.accommodation.rows.map((r) => r.name);
  const nameList = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0] || "";
  const sub = `${doc.brand} · Delegation: ${serviceList(doc)}`;
  const top = <Top title={doc.brand} right={`Ref. ${doc.ref}`} />;
  const sched = { a: "A", b: doc.catering.on ? "B" : null };
  sched.c = doc.chauffeur.on ? (doc.catering.on ? "C" : "B") : null;

  // ---- POS rows ----
  let pos = 0;
  const posRows = [
    <tr key="acc">
      <td>{++pos}</td>
      <td>
        <b>Accommodation · {word(nProps)} {nProps === 1 ? kind.replace(/ies$/, "y").replace(/s$/, "") : kind}</b>
        <div className="small">
          {nameList} · {c.beds} {plural(c.beds, "bedroom")}{c.baths ? `, ${c.baths} ${plural(c.baths, "bathroom")}` : ""} · {stay} ({c.nights} {plural(c.nights, "night")})<br />
          Each bedroom is allocated to a delegate. If a property is not available, an alternative will be provided. Itemized in Schedule A
        </div>
      </td>
      <td className="n"><b>CHF {money(c.accTotal)} incl. VAT</b></td>
    </tr>,
    doc.venue.on && (
      <tr key="venue">
        <td>{++pos}</td>
        <td><b>Event location {doc.venue.name}</b><div className="small">{doc.venue.headline}{doc.venue.note ? <><br />{doc.venue.note}</> : null}</div></td>
        <td className="n"><b>CHF {money(c.venue)} incl. VAT</b></td>
      </tr>
    ),
    doc.catering.on && (
      <tr key="cat">
        <td>{++pos}</td>
        <td><b>{doc.catering.title}</b><div className="small">{doc.catering.headline}<br />Itemized in Schedule {sched.b}</div></td>
        <td className="n"><b>CHF {money(c.catEx)} excl. VAT</b></td>
      </tr>
    ),
    doc.chauffeur.on && (
      <tr key="ch">
        <td>{++pos}</td>
        <td>
          <b>Chauffeur service</b>
          <div className="small">
            {Word(c.days)} {plural(c.days, "day")}{doc.chauffeur.summary ? ` · ${doc.chauffeur.summary}` : ""} · {doc.chauffeur.hours} hours per vehicle per day<br />
            Chauffeur rate includes driver rooms and meals. Itemized in Schedule {sched.c}
          </div>
        </td>
        <td className="n"><b>CHF {money(c.chIncl)} incl. VAT</b></td>
      </tr>
    ),
  ].filter(Boolean);

  const pages = [];

  // ---- page 1: summary ----
  pages.push(
    <>
      <h1>Proposal</h1>
      <div className="sub">{sub}</div>
      <div className="row2">
        <div><Lab>To</Lab><div className="val">{doc.to}</div></div>
        <div className="r">
          <Lab>Reference</Lab><div className="val">{doc.ref}</div>
          <Lab style={{ marginTop: "2mm" }}>Date of issue</Lab>
          <div className="val">{longDate(doc.issueDate)} · valid {doc.validDays} days</div>
        </div>
      </div>
      <div className="panel">
        <div><Lab>Event</Lab><div className="v2">{doc.event}</div></div>
        {doc.venue.on && doc.venue.name && <div><Lab>Location</Lab><div className="v2">{doc.venue.name}</div></div>}
        <div><Lab>Delegates</Lab><div className="v2">{doc.delegates}{doc.roomsNote ? ` · ${doc.roomsNote}` : ""}</div></div>
        {(doc.catering.on || doc.flights.on) && (
          <div>
            <Lab>{[doc.catering.on && "Catering", doc.flights.on && "Flights"].filter(Boolean).join(" · ")}</Lab>
            <div className="v2">
              {[doc.catering.on && `${doc.catering.guests} guests`, doc.flights.on && `${doc.flights.pax} passengers`].filter(Boolean).join(" · ")}
            </div>
          </div>
        )}
      </div>
      <table>
        <tbody>
          <tr><th style={{ width: "12mm" }}>POS</th><th>Product and services</th><th className="n">Quoted amount (CHF)</th></tr>
          {posRows}
        </tbody>
      </table>
      <div className="banner"><span>Davos services subtotal</span><span>CHF {money(c.subtotal)}</span></div>
      {doc.catering.on ? (
        <>
          <p className="small" style={{ margin: "2mm 0" }}>Subtotal includes quoted VAT where stated. Catering VAT{doc.flights.on ? " and airfare are" : " is"} additional.</p>
          <table style={{ width: "60%", marginLeft: "40%" }}>
            <tbody>
              <tr><td>Catering VAT at {pct(doc.catering.vatPct)}% (additional)</td><td className="n">CHF {money(c.catVat)}</td></tr>
              <tr className="tot"><td>Total Davos services incl. all VAT</td><td className="n">CHF {money(c.total)}</td></tr>
            </tbody>
          </table>
        </>
      ) : (
        <p className="small" style={{ margin: "2mm 0" }}>The subtotal includes all VAT.</p>
      )}
      <div className="adv">
        <Lab>Advance to reserve the accommodation</Lab>
        <b>CHF {money(c.advance)}</b> &nbsp;{pct(doc.advancePct)} % of the accommodation price (CHF {money(c.accTotal)}), to be received within {doc.validDays} days of issue. The advance is part of the total price.
      </div>
      <p className="small">{doc.flights.on ? "Airfare is quoted separately (indicative fares) and is not in the total. " : ""}Amounts in CHF unless stated.</p>
    </>
  );

  // ---- Schedule A (one or more pages) ----
  const { pages: accPages } = chunkAccommodation(doc.accommodation.rows);
  let delegate = 0;
  accPages.forEach((chunk, i) => {
    const last = i === accPages.length - 1;
    pages.push(
      <>
        <h2>Schedule A · Accommodation{accPages.length > 1 ? ` (${i + 1}/${accPages.length})` : ""}</h2>
        <div className="sub">
          {doc.delegates} {plural(doc.delegates, "delegate")} · one bedroom per delegate · {word(nProps)} {nProps === 1 ? kind.replace(/ies$/, "y").replace(/s$/, "") : kind}, Davos · {stay} ({c.nights} {plural(c.nights, "night")})
        </div>
        <table>
          <tbody>
            <tr><th>Property / room</th><th>Details · Delegate</th><th className="n">CHF</th></tr>
            {chunk.map((r, k) => (
              [
                <tr className="grp" key={`g${i}-${k}`}><td>{r.name}</td><td style={{ fontWeight: 400 }}>{r.det}</td><td className="n">{money(num(r.chf))}</td></tr>,
                ...Array.from({ length: Number(r.beds) || 0 }, (_, b) => (
                  <tr key={`b${i}-${k}-${b}`}>
                    <td style={{ paddingLeft: "9mm" }}>Bedroom {b + 1}</td>
                    <td>{delegateLine(++delegate, r.delegates?.[b])}</td>
                    <td />
                  </tr>
                )),
              ]
            ))}
            {last && (
              <>
                <tr><td style={{ fontWeight: 500 }}>Subtotal properties</td><td /><td className="n" style={{ fontWeight: 500 }}>{money(c.accSub)}</td></tr>
                <tr><td>Management fee {pct(doc.accommodation.feePct)}%</td><td /><td className="n">{money(c.accFee)}</td></tr>
                <tr><td>Subtotal excl. VAT</td><td /><td className="n">{money(c.accEx)}</td></tr>
                <tr><td>VAT {pct(doc.accommodation.vatPct)}%</td><td /><td className="n">{money(c.accVat)}</td></tr>
              </>
            )}
          </tbody>
        </table>
        {last && (
          <>
            <div className="banner" style={{ fontSize: "13pt" }}><span>Total accommodation incl. VAT</span><span>CHF {money(c.accTotal)}</span></div>
            <p className="small" style={{ marginTop: "3mm" }}>If a property is not available, an alternative will be provided, subject to availability. It need not be of the same category.</p>
            <p className="small"><b>Reservation:</b> the accommodation is reserved on receipt of an advance of {pct(doc.advancePct)} % (CHF {money(c.advance)}) within {doc.validDays} days of issue. Proposal validity: {doc.validDays} days.</p>
          </>
        )}
      </>
    );
  });

  // ---- Schedule B (catering) + C (chauffeur) ----
  const catBlock = doc.catering.on && (
    <div key="B">
      <h2>Schedule {sched.b} · {doc.catering.title}</h2>
      <div className="sub">{[doc.catering.guests && `${doc.catering.guests} guests`, doc.catering.days && `${doc.catering.days} days`].filter(Boolean).join(" · ")}</div>
      <table>
        <tbody>
          <tr><th>Item</th><th>Basis</th><th className="n">CHF excl. VAT</th></tr>
          {doc.catering.items.map((r, i) => (
            <tr key={i}><td>{r.item}</td><td>{r.basis}</td><td className="n">{num(r.chf) ? money(num(r.chf)) : (r.chf || "Included")}</td></tr>
          ))}
          <tr className="tot"><td colSpan={2}>Total catering package excl. VAT</td><td className="n">CHF {money(c.catEx)}</td></tr>
        </tbody>
      </table>
      {doc.catering.note && <p className="small">{doc.catering.note}</p>}
    </div>
  );
  const chBlock = doc.chauffeur.on && (
    <div key="C" style={{ marginTop: doc.catering.on ? "6mm" : 0 }}>
      <h2>Schedule {sched.c} · Chauffeur service</h2>
      <div className="sub">{c.days} {plural(c.days, "day")} · {c.drivers} {plural(c.drivers, "vehicle")} with {plural(c.drivers, "chauffeur")} · {doc.chauffeur.hours} hours per vehicle per day</div>
      <table>
        <tbody>
          <tr><th>Vehicle</th><th className="n">Per day excl. VAT</th><th className="n">{c.days} days excl. VAT</th></tr>
          {doc.chauffeur.vehicles.map((v, i) => (
            <tr key={i}><td>{v.name}</td><td className="n">CHF {money(num(v.perDay))}</td><td className="n">CHF {money(num(v.perDay) * c.days)}</td></tr>
          ))}
        </tbody>
      </table>
      <Lab>Package breakdown</Lab>
      <table>
        <tbody>
          <tr><td>Chauffeur service for {c.days} {plural(c.days, "day")}</td><td className="n">CHF {money(c.chService)}</td></tr>
          <tr><td>Driver accommodation ({c.drivers} drivers × {c.days} nights × CHF {pct(doc.chauffeur.driverRate)})</td><td className="n">CHF {money(c.chRooms)}</td></tr>
          <tr><td>Driver meals ({c.drivers} drivers × {c.days} days × CHF {pct(doc.chauffeur.mealRate)})</td><td className="n">CHF {money(c.chMeals)}</td></tr>
          <tr><td>Subtotal excl. VAT</td><td className="n">CHF {money(c.chEx)}</td></tr>
          <tr><td>VAT at {pct(doc.chauffeur.vatPct)}%</td><td className="n">CHF {money(c.chVat)}</td></tr>
          <tr className="tot"><td>Total chauffeur service incl. VAT</td><td className="n">CHF {money(c.chIncl)}</td></tr>
        </tbody>
      </table>
      <p className="small">Vehicle availability and driver accommodation are subject to written booking confirmation.</p>
    </div>
  );
  if (catBlock && chBlock) {
    const fits = doc.catering.items.length + doc.chauffeur.vehicles.length <= 15;
    if (fits) pages.push(<>{catBlock}{chBlock}</>);
    else { pages.push(catBlock); pages.push(<div>{chBlock.props.children}</div>); }
  } else if (catBlock || chBlock) pages.push(catBlock || chBlock);

  // ---- flights ----
  if (doc.flights.on) {
    const cur = doc.flights.currency || "INR";
    pages.push(
      <>
        <h2>Flight options</h2>
        <div className="sub">{[doc.flights.route, doc.flights.pax && `${doc.flights.pax} passengers`, "Indicative fares"].filter(Boolean).join(" · ")}</div>
        <table>
          <tbody>
            <tr><th>Airline</th><th>Travel class</th><th className="n">Per person ({cur})</th><th className="n">Total for {doc.flights.pax || "all"} ({cur})</th></tr>
            {doc.flights.rows.map((r, i) => (
              <tr key={i}><td className="k">{r.airline}</td><td>{r.cls}</td><td className="n">{r.pp}</td><td className="n">{r.total}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="small" style={{ whiteSpace: "pre-line" }}>
          {doc.flights.notes ? doc.flights.notes + "\n" : ""}Fares are subject to availability, ticketing and applicable exchange rates. Airfare is additional to the Davos services total.
        </p>
      </>
    );
  }

  // ---- terms ----
  pages.push({ tc: true, node: <Terms doc={doc} signLabel="✕ Please sign here to accept" /> });

  const N = pages.length;
  return pages.map((p, i) => {
    const tc = p && p.tc;
    return (
      <section className={`pg${tc ? " tc" : ""}`} data-doc-page key={i}>
        {top}
        <div className="wm">PROPOSAL</div>
        <div className="body" style={tc ? { paddingTop: "5mm" } : undefined}>{tc ? p.node : p}</div>
        <Foot n={i + 1} N={N} qr={qr} />
      </section>
    );
  });
}

/* ================= 3 · INVOICE AND CONTRACT ================= */
export function InvoicePages({ doc, c, qr, payQr }) {
  const inv = doc.invoice;
  const invNo = `INV-${doc.ref}`;
  const stay = stayRange(doc.stayFrom, doc.stayTo, true);
  const pay2Pct = 100 - num(inv.pay1Pct);
  const issuerLines = String(inv.issuerLines || "").split("\n").filter(Boolean);
  const toLines = String(doc.to || "").split(/,\s*(?=or\b)|\n/).filter(Boolean);
  const top = (t) => <Top title={t} right={`Invoice ${invNo}`} />;
  const N = 3;
  let pos = 0;
  const rows = [
    ["Accommodation · " + `${word(doc.accommodation.rows.length)} ${doc.accommodation.kind || "properties"}`,
      `${stayRange(doc.stayFrom, doc.stayTo)} · ${c.beds} ${plural(c.beds, "bedroom")} · itemized in Schedule A of the proposal`, c.accTotal],
    doc.venue.on && [`Event location ${doc.venue.name}`, doc.venue.headline, c.venue],
    doc.catering.on && [doc.catering.title,
      `${[doc.catering.days && `${doc.catering.days} days`, doc.catering.guests && `${doc.catering.guests} guests`].filter(Boolean).join(" · ")} · plus catering VAT ${pct(doc.catering.vatPct)}% (CHF ${money(c.catVat)})`, c.catIncl],
    doc.chauffeur.on && ["Chauffeur service", `${Word(c.days)} ${plural(c.days, "day")}${doc.chauffeur.summary ? ` · ${doc.chauffeur.summary}` : ""}`, c.chIncl],
  ].filter(Boolean);
  const Pay = ({ k, p, amount, deadline }) => (
    <div className="pay">
      <Lab>Payment schedule {k}</Lab>
      <div className="big">{pct(p)} %</div>
      <div className="amt">CHF {money(amount)}</div>
      <Lab>Deadline</Lab>
      <div className="dl">{longDate(deadline)}</div>
      <div className="tm">by {inv.time}</div>
      <p>The payment must be received in our account by this deadline date and time, within banking hours. Otherwise the offer expires and cancellation charges apply.</p>
    </div>
  );
  const hl = (v, ph) => (v ? v : <span className="hl">[{ph}]</span>);

  return [
    <section className="pg" data-doc-page key="1">
      {top(inv.issuer)}
      <div className="body">
        <h1>Invoice and Contract</h1>
        <div className="sub">{doc.brand} · Delegation: {serviceList(doc, false)}</div>
        <div className="cols3">
          <div><Lab>Issued by</Lab><div className="val">{inv.issuer}{issuerLines.map((l, i) => <div key={i}>{l}</div>)}</div></div>
          <div><Lab>To</Lab><div className="val">{toLines.map((l, i) => <div key={i}>{l}</div>)}</div></div>
          <div className="r"><Lab>Invoice no.</Lab><div className="val">{invNo}</div><Lab style={{ marginTop: "2mm" }}>Reference</Lab><div className="val">{doc.ref}</div></div>
        </div>
        <div className="panel">
          <div><Lab>Date of issue</Lab><div className="v2" style={{ fontWeight: 700 }}>{longDate(inv.date)}</div></div>
          <div><Lab>Payment</Lab><div className="v2" style={{ fontWeight: 700 }}>{pct(inv.pay1Pct)} % + {pct(pay2Pct)} %</div></div>
          <div><Lab>Currency</Lab><div className="v2" style={{ fontWeight: 700 }}>CHF</div></div>
          <div><Lab>Stay</Lab><div className="v2" style={{ fontWeight: 700 }}>{stay}</div></div>
        </div>
        <table>
          <tbody>
            <tr><th style={{ width: "12mm" }}>POS</th><th>Products and services</th><th className="n">Amount (CHF)</th></tr>
            {rows.map(([t, d, a]) => (
              <tr key={t}><td>{++pos}</td><td><b>{t}</b><div className="small">{d}</div></td><td className="n"><b>{money(a)}</b><div className="small">incl. VAT</div></td></tr>
            ))}
          </tbody>
        </table>
        <div className="banner"><span>Total, all VAT included</span><span>CHF {money(c.total)}</span></div>
        <p className="small" style={{ margin: "2.5mm 0 0" }}>{doc.flights.on ? "Airfare is not included. " : ""}The total is payable in two payments, as scheduled below.</p>
        <div className="pays">
          <Pay k={1} p={inv.pay1Pct} amount={c.pay1} deadline={inv.deadline1} />
          <Pay k={2} p={pay2Pct} amount={c.pay2} deadline={inv.deadline2} />
        </div>
        <p className="small">Payment schedule 1 reserves the accommodation. The two payments add up to the total of CHF {money(c.total)}.</p>
        <p className="small">Payment of this invoice equals a fully signed contract; a signature is then not required. Otherwise the client signs below. This invoice and contract is issued without signature.</p>
        <div className="sign"><Lab>Client: please sign here</Lab><div className="small">Name · date, place and signature</div></div>
      </div>
      <Foot n={1} N={N} qr={qr} extra={`Invoice ${invNo}`} />
    </section>,

    <section className="pg tc" data-doc-page key="2">
      {top(doc.brand)}
      <div className="body" style={{ paddingTop: "5mm" }}><Terms doc={doc} signLabel="Client: please sign here" /></div>
      <Foot n={2} N={N} qr={qr} extra={`Invoice ${invNo}`} />
    </section>,

    <section className="pg" data-doc-page key="3">
      {top(inv.issuer)}
      <div className="body">
        <h1 style={{ fontSize: "22pt" }}>Payment slip</h1>
        <div className="sub">Payment part · {invNo} · payment schedule 1 · CHF {money(c.pay1)}</div>
        {(!inv.iban || !inv.holder) && <p className="small">Account details are placeholders (highlighted) and must be completed before the invoice is issued.</p>}
      </div>
      <div className="slip">
        <div className="rc">
          <h4>Receipt</h4>
          <Lab>Account / payable to</Lab>
          <div className="v">{hl(inv.iban, "IBAN to be inserted")}<br />{hl(inv.holder, "Account holder and address to be inserted")}</div>
          <Lab>Reference</Lab><div className="v">{doc.ref}</div>
          <Lab>Payable by</Lab><div className="v">{toLines.map((l, i) => <div key={i}>{l}</div>)}</div>
          <Lab>Currency · amount</Lab><div className="v">CHF {money(c.pay1)}</div>
        </div>
        <div className="pp">
          {payQr ? <img className="bigqr" src={payQr} alt="" /> : <div className="bigqr" />}
          <div>
            <h4>Payment part</h4>
            <Lab>Account / payable to</Lab>
            <div className="v">{hl(inv.iban, "IBAN to be inserted")}<br />{hl(inv.holder, "Account holder and address to be inserted")}</div>
            <Lab>Reference</Lab><div className="v">{doc.ref}</div>
            <Lab>Additional information</Lab><div className="v">{invNo} · {doc.brand}</div>
            <Lab>Payable by</Lab><div className="v">{toLines.map((l, i) => <div key={i}>{l}</div>)}</div>
            <Lab>Payment schedule 1 · amount</Lab><div className="v"><b>CHF {money(c.pay1)}</b> · due {longDate(inv.deadline1)}</div>
            <Lab>Payment schedule 2 (same account and reference)</Lab><div className="v">CHF {money(c.pay2)} · due {longDate(inv.deadline2)}</div>
          </div>
        </div>
      </div>
      <Foot n={3} N={N} qr={qr} extra={`Invoice ${invNo}`} />
    </section>,
  ];
}
