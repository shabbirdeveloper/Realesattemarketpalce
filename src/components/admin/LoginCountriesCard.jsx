import { useEffect, useMemo, useState } from "react";
import { Globe2, X, Plus, Loader2, Check } from "lucide-react";
import { getAgentCountries, saveAgentCountries, countryName } from "../../utils/geoGate.js";

/* Common countries for quick picking — any 2-letter ISO code can also be typed. */
const COMMON = [
  "CH", "TZ", "DZ", "DE", "FR", "IT", "AT", "GB", "US", "AE", "SA", "QA", "KW", "BH", "OM",
  "EG", "MA", "TN", "KE", "UG", "RW", "ZA", "NG", "GH", "ET", "PK", "IN", "BD", "LK", "TR",
  "NL", "BE", "LU", "ES", "PT", "IE", "SE", "NO", "DK", "FI", "PL", "CZ", "HU", "GR", "RO",
  "CA", "BR", "MX", "AR", "CN", "JP", "KR", "SG", "MY", "ID", "TH", "AU", "NZ", "RU", "UA",
];

/**
 * Admin → Agents → "Login countries".
 * Agents can only sign in from the countries listed here.
 * Add a country when you want to give access, remove it to take access away.
 */
export default function LoginCountriesCard() {
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [list, setList] = useState([]);
  const [saved, setSaved] = useState(null); // last saved state (to know if something changed)
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    getAgentCountries().then((s) => {
      setEnabled(s.enabled);
      setList(s.countries);
      setSaved(JSON.stringify([s.enabled, s.countries]));
      setMissing(!!s.missing);
    });
  }, []);

  const options = useMemo(
    () => COMMON.filter((c) => !list.includes(c))
      .map((c) => ({ c, n: countryName(c) }))
      .sort((a, b) => a.n.localeCompare(b.n)),
    [list]
  );

  const add = (raw) => {
    const v = String(raw || "").trim();
    if (!v) return;
    // accept a code ("FR") or a name from the list ("France")
    let code = v.toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) {
      const hit = COMMON.find((c) => countryName(c).toLowerCase() === v.toLowerCase());
      if (!hit) { setMsg("Type a 2-letter country code (e.g. FR) or pick from the list."); return; }
      code = hit;
    }
    if (!list.includes(code)) setList((l) => [...l, code]);
    setPick("");
    setMsg("");
  };

  const dirty = saved !== JSON.stringify([enabled, [...list]]);

  const save = async () => {
    if (enabled && list.length === 0 &&
        !window.confirm("No country is allowed — NO agent will be able to sign in. Save anyway?")) return;
    setBusy(true);
    setMsg("");
    try {
      await saveAgentCountries(list, enabled);
      setSaved(JSON.stringify([enabled, [...list]]));
      setMsg("saved");
    } catch (e) {
      setMsg(/agent_login_countries|function/i.test(e.message || "")
        ? "Run supabase/schema_countries_fix21.sql in Supabase first."
        : e.message || "Could not save.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card-luxe mb-6 p-5">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between gap-3 text-left">
        <span className="flex items-center gap-3">
          <Globe2 className="h-5 w-5 shrink-0 text-gold" />
          <span>
            <span className="block font-serif text-lg font-bold text-charcoal">Login countries</span>
            <span className="block text-xs text-charcoal/55">
              {!enabled
                ? "Country check is OFF — agents can sign in from anywhere."
                : list.length
                ? `Agents can sign in from: ${list.map(countryName).join(", ")}`
                : "No country allowed — agents cannot sign in."}
            </span>
          </span>
        </span>
        <span className="shrink-0 text-sm font-semibold text-gold">{open ? "Close" : "Manage"}</span>
      </button>

      {open && (
        <div className="mt-5 border-t border-charcoal/[0.06] pt-5">
          {missing && (
            <p className="mb-4 rounded-lg bg-gold/10 px-3 py-2 text-sm text-gold">
              Run <b>supabase/schema_countries_fix21.sql</b> in Supabase so changes here are saved.
            </p>
          )}

          <label className="flex cursor-pointer items-center gap-3 text-sm font-medium text-charcoal">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="h-4 w-4 accent-[#b8924a]" />
            Only allow agent sign-in from the countries below
          </label>

          <div className={`mt-4 flex flex-wrap gap-2 ${enabled ? "" : "opacity-50"}`}>
            {list.length === 0 && <span className="text-sm text-charcoal/50">No countries yet.</span>}
            {list.map((c) => (
              <span key={c} className="inline-flex items-center gap-1.5 rounded-full bg-charcoal px-3 py-1.5 text-sm font-semibold text-white">
                {countryName(c)} <span className="text-white/50">{c}</span>
                <button type="button" onClick={() => setList((l) => l.filter((x) => x !== c))} aria-label={`Remove ${countryName(c)}`}
                  className="ml-0.5 grid h-5 w-5 place-items-center rounded-full bg-white/15 hover:bg-red-500">
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <input
              list="rb-country-list"
              value={pick}
              onChange={(e) => setPick(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(pick); } }}
              placeholder="Country name or code (e.g. France or FR)"
              className="h-10 min-w-0 flex-1 rounded-xl border border-charcoal/15 bg-white px-3 text-sm sm:max-w-xs"
            />
            <datalist id="rb-country-list">
              {options.map(({ c, n }) => <option key={c} value={n}>{c}</option>)}
            </datalist>
            <button type="button" onClick={() => add(pick)} className="btn-outline h-10 px-4 text-sm">
              <Plus className="h-4 w-4" /> Add
            </button>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button type="button" disabled={busy || !dirty} onClick={save}
              className="btn h-10 bg-charcoal px-5 text-sm text-white hover:bg-gold disabled:opacity-40">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Save
            </button>
            {msg === "saved" ? (
              <span className="text-sm font-medium text-emerald-600">Saved — applies to the next sign-in.</span>
            ) : msg ? (
              <span className="text-sm text-red-600">{msg}</span>
            ) : null}
          </div>
          <p className="mt-3 text-xs text-charcoal/45">
            Admin and vendor logins are not affected. Already signed-in agents stay signed in until they log out.
          </p>
        </div>
      )}
    </div>
  );
}
