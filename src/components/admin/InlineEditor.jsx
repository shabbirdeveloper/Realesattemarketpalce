import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Loader2, Check, Images } from "lucide-react";
import { Link } from "react-router-dom";
import { draftOf, diffOf, applyPlaces } from "./inlineEdit.js";
import { savePropertyFields } from "../../services/properties.js";
import { patchProperty } from "../../hooks/useProperties.js";
import { useToast } from "../../context/ToastContext.jsx";

/* Editing a property on its own page (admin): the layout stays, the values turn into fields.
   Nothing is saved until "Save changes"; Cancel brings the old values back. */

const Ctx = createContext(null);
export const useInline = () => useContext(Ctx);

export function InlineProvider({ property, allowed, start = false, onSaved, children }) {
  const toast = useToast();
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const on = !!draft && allowed;
  const diff = useMemo(() => (draft ? diffOf(property, draft) : { count: 0, errors: {} }), [draft, property]);
  const open = useCallback(() => { setErr(""); setDraft(draftOf(property)); }, [property]);

  useEffect(() => { setDraft(null); }, [property.id]);
  useEffect(() => { if (start && allowed) open(); }, [start, allowed, property.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // do not lose changes by closing the tab
  useEffect(() => {
    if (!diff.count) return;
    const f = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", f);
    return () => window.removeEventListener("beforeunload", f);
  }, [diff.count]);

  const cancel = () => {
    if (diff.count && !window.confirm(`Discard ${diff.count} ${diff.count === 1 ? "change" : "changes"}?`)) return;
    setDraft(null); setErr("");
  };
  const save = async () => {
    const bad = Object.entries(diff.errors);
    if (bad.length) { setErr(bad[0][1]); document.getElementById(`ie-${bad[0][0]}`)?.focus(); return; }
    if (!diff.count) { setDraft(null); return; }
    setBusy(true); setErr("");
    try {
      await savePropertyFields(property.id, diff.changes, diff.places);
      const patch = { ...diff.changes, ...(Object.keys(diff.places).length ? { nearbyPlaces: applyPlaces(property, diff.places) } : {}) };
      patchProperty(property.id, patch);
      onSaved?.(patch);
      setDraft(null);
      toast.success("Changes saved");
    } catch (e) {
      console.error("[inline edit]", e.message || e);
      setErr(e.message || "Could not save. Please try again.");
      toast.error("The changes could not be saved.");
    }
    setBusy(false);
  };
  const value = { on, allowed, open, draft, errors: diff.errors, set: (k, v) => { setErr(""); setDraft((d) => ({ ...d, [k]: v })); } };

  return (
    <Ctx.Provider value={value}>
      {children}
      {on && (
        <div role="region" aria-label="Editing this property" className="fixed inset-x-0 bottom-0 z-[70] border-t border-[#e0dbd0] bg-[#1a1a1a] px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 text-white shadow-[0_-10px_30px_#0004] md:inset-x-auto md:bottom-5 md:left-1/2 md:w-[min(820px,calc(100vw-32px))] md:-translate-x-1/2 md:rounded-[22px] md:border-0 md:py-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
            <p className="min-w-0 flex-1 basis-[200px] text-sm font-semibold leading-snug" role="status">
              {err ? <span className="text-[#f3b9a8]">{err}</span> : diff.count ? `${diff.count} ${diff.count === 1 ? "change" : "changes"} not saved yet` : "Editing: click any value to change it"}
              <Link to={`/admin/edit/${property.slug}`} onClick={(e) => { if (diff.count && !window.confirm("Leave without saving your changes?")) e.preventDefault(); }}
                className="mt-0.5 flex w-max items-center gap-1.5 text-[13px] font-semibold text-[#e9cf98] underline underline-offset-4"><Images className="h-3.5 w-3.5" />Photos, visibility, source and owner</Link>
            </p>
            <button type="button" onClick={cancel} disabled={busy} className="min-h-[46px] rounded-full border border-white/40 px-5 text-[15px] font-semibold transition hover:bg-white hover:text-charcoal disabled:opacity-50">Cancel</button>
            <button type="button" onClick={save} disabled={busy} aria-busy={busy} className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-gold px-6 text-[15px] font-bold text-charcoal transition hover:bg-[#c7a25c] disabled:opacity-60">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{busy ? "Saving…" : "Save changes"}
            </button>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

const box = "min-w-0 rounded-lg border-[1.5px] border-dashed border-gold bg-white/95 px-2 py-0.5 text-charcoal shadow-none outline-none transition [font:inherit] [letter-spacing:inherit] focus:border-solid focus:border-[#765920]";
/**
 * Shows children normally; while editing, a field for the value k in the same place.
 * as: "text" | "number" | "area" | "select" (options) · className: width / size of the field
 */
export function Ed({ k, as = "text", options = [], rows = 4, className = "", placeholder = "", label, empty = "", children }) {
  const c = useInline();
  if (!c?.on) return children ?? null;
  const bad = c.errors[k];
  const p = {
    id: `ie-${k}`, value: c.draft[k] ?? "", placeholder, "aria-label": label || k, "aria-invalid": !!bad, title: bad || undefined,
    onChange: (e) => c.set(k, e.target.value), onClick: (e) => e.stopPropagation(),
    className: `${box} ${bad ? "!border-solid !border-[#c0392b]" : ""} ${className}`,
  };
  // options: words, or [value, words]; empty: text of the "nothing" choice
  if (as === "select" && (empty || Array.isArray(options[0]))) return <select {...p}>{empty && <option value="">{empty}</option>}{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>;
  if (as === "select") return <select {...p}>{[...new Set([c.draft[k], ...options])].filter(Boolean).map((o) => <option key={o}>{o}</option>)}</select>;
  if (as === "area") return <textarea {...p} rows={rows} className={`${p.className} block w-full resize-y py-2 leading-relaxed`} />;
  return <input {...p} type="text" inputMode={as === "number" ? "numeric" : undefined} />;
}
