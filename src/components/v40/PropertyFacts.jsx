import { Tip } from "./bits.jsx";
import { ensuiteText, floorFact } from "../../utils/rooms.js";
import { WEEK, chf, hasAmenity, hasLift, n0, nightsOf, plural, rentOf } from "../../utils/homes.js";
import { FEES, chf2, stayAmounts } from "../../utils/bookings.js";

const Ask = () => <em>On request</em>;
/** Every fact about a property in one table. What is not recorded is "On request", never a guess. */
export function infoRows(p) {
  const am = (p.amenities || []).map(String), has = (re) => hasAmenity(p, re) === true, lift = hasLift(p), floor = p.propertyType ? floorFact(p) : null, en = ensuiteText(p);
  const used = /bed ?linen|housekeeping|balcon|terrace|mountain view|elevator|^lift$|parking|garage/i, rest = am.filter((x) => !used.test(x));
  const park = p.parking ? (/^(no|none|keine?|nein|-|–|—)\b/i.test(String(p.parking).trim()) ? "No" : /^yes$/i.test(p.parking) ? "Yes" : p.parking) : has(/parking|garage/i) ? "Yes" : null;
  return [
    ["Bedrooms", n0(p.bedrooms) || null], ["Bathrooms", n0(p.bathrooms) ? `${p.bathrooms}${en ? ` (${en})` : ""}` : null], ["Maximum guests", n0(p.maxGuests) || null],
    ["Surface area", p.size && /\d/.test(p.size) && !/^0\b/.test(p.size) ? p.size : null], [floor?.label || "Floor", floor?.value || null],
    ["Hotel-style bed linen", has(/bed ?linen/i) ? "Included" : null], ["Daily housekeeping", has(/housekeeping/i) ? "Included" : null],
    ["Balcony or terrace", has(/balcon|terrace/i) ? "Yes" : null], ["Mountain view", has(/mountain view/i) ? "Yes" : null],
    ["Parking", park], ["Lift", lift == null ? null : lift ? "Yes" : "No"],
    p.furnished && ["Furnishing", p.furnished], p.heating && ["Heating", p.heating], p.yearBuilt && ["Year built", p.yearBuilt], rest.length > 0 && ["Also here", rest.join(", ")],
  ].filter(Boolean);
}
export const InfoTable = ({ p }) => <dl className="ftab">{infoRows(p).map(([t, v]) => <div key={t}><dt>{t}</dt><dd>{v ?? <Ask />}</dd></div>)}</dl>;

/** The price of the WEF week with everything in it, for 2 guests. */
export function weekAmounts(p, guests = 2) { const rent = rentOf(p); return rent ? stayAmounts({ rent, nights: nightsOf(WEEK.from, WEEK.to), guests }) : null; }

export function PriceIncludes({ p }) {
  const a = weekAmounts(p);
  if (!a) return <p className="vcount">The price is given on request. Cleaning, VAT {FEES.vat}%, visitor’s tax and a refundable deposit are added to it.</p>;
  const row = (t, tip, v) => <div><dt>{t}<Tip text={tip} /></dt><dd>{v}</dd></div>;
  return (
    <>
      <dl className="prows">
        <div className="ptot"><dt>Total for the rental period<small>{plural(a.n, "night")} · {plural(a.ppl, "guest")}</small></dt><dd>{chf2(a.all)}</dd></div>
        {row("Accommodation rental", "The rent for the WEF week, before taxes.", chf2(a.rent))}
        {row("Cleaning fee", "Final cleaning, once per stay.", chf2(a.clean))}
        {row(`VAT ${FEES.vat}% (accommodation)`, "Swiss VAT for accommodation, on the rent.", chf2(a.vat))}
        {row(`Deposit ${FEES.deposit}%, refundable`, "Refunded after the stay if nothing is damaged.", chf2(a.dep))}
        {row("Visitor’s tax", `The Davos visitor’s tax: ${chf(FEES.tax).replace(/\d+$/, "")}${FEES.tax.toFixed(2)} per guest per night, paid to the town.`, chf2(a.tax))}
      </dl>
      <p className="vcount vsmall">For other dates or more guests the amounts change. The exact amounts are in your contract; the deposit is refunded after the stay.</p>
    </>
  );
}
