import { useMemo } from "react";
import { ExternalLink, Lock } from "lucide-react";
import { cleanLink, siteOf } from "../../utils/propertySource.js";

/** Where the property comes from: three text fields in the listing form, for the admin only. */
export default function SourceFields({ value, onChange, known, error }) {
  const off = known === null, set = (k) => (e) => onChange({ ...value, [k]: e.target.value });
  const names = useMemo(() => { const all = known ? [...known.values()] : [], of = (k) => [...new Set(all.map((s) => s[k]).filter(Boolean))].sort(); return { companyName: of("companyName"), ownerName: of("ownerName") }; }, [known]);
  const site = siteOf(value.referenceLink);
  const label = "flex flex-col gap-1.5", cap = "text-xs font-medium uppercase tracking-wide text-charcoal/50";
  const name = (k, t, hint) => (
    <label className={label}>
      <span className={cap}>{t}</span>
      <input value={value[k]} onChange={set(k)} maxLength={200} disabled={off} autoComplete="off" list={`known-${k}`} placeholder={hint} className="field-luxe disabled:opacity-50" />
      <datalist id={`known-${k}`}>{names[k].map((n) => <option key={n} value={n} />)}</datalist>
    </label>
  );
  return (
    <section id="source" className="card-luxe scroll-mt-28 space-y-4 p-6">
      <div>
        <h2 className="flex items-center gap-2 text-base font-semibold text-charcoal"><Lock className="h-4 w-4 text-gold" />Source and owner</h2>
        <p className="mt-1 text-sm text-charcoal/60">Only admins see this. It is not on the site, not in PDFs and not in shared links.</p>
      </div>
      {off && <p role="status" className="rounded-xl bg-[#fdf3dc] px-4 py-3 text-sm text-[#6b4e12]">Not switched on yet: run <b>supabase/schema_source_fix36.sql</b> once in the Supabase SQL Editor, then reload this page.</p>}
      <label className={label}>
        <span className={cap}>Reference Link</span>
        <input value={value.referenceLink} onChange={set("referenceLink")} onBlur={() => { const c = cleanLink(value.referenceLink); if (!c.error && c.value !== value.referenceLink) onChange({ ...value, referenceLink: c.value }); }}
          disabled={off} inputMode="url" autoComplete="off" maxLength={2000} placeholder="https://www.airbnb.com/rooms/…" aria-invalid={!!error} className="field-luxe disabled:opacity-50" />
        {error && <span role="alert" className="text-[13px] font-semibold text-red-600">{error}</span>}
      </label>
      {site && <a href={cleanLink(value.referenceLink).value} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="!mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-[#765920] hover:underline"><ExternalLink className="h-4 w-4" />Open {site}</a>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{name("companyName", "Company Name", "e.g. Davos Rentals AG")}{name("ownerName", "Owner Name", "e.g. Anna Meier")}</div>
    </section>
  );
}
