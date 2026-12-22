import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";

/**
 * Dropdown with a checkbox in each option, so several values can be picked.
 * `value` / `onChange` use a comma-separated string ("Davos Dorf,Klosters"),
 * the same shape the filters keep in the URL.
 *
 * options: [{ value, label?, count? }]
 */
export default function MultiSelectCombo({
  label,
  value,
  onChange,
  options,
  allLabel = "All",
  searchPlaceholder = "Search…",
  searchable = true, // false → plain list, no search box (e.g. Vendor)
  buttonClassName = "",
  className = "",
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const rootRef = useRef(null);
  const searchRef = useRef(null);
  // where the list opens: below or above the field, shifted so it stays on screen (phones)
  const [place, setPlace] = useState({ up: false, x: 0, maxH: 300, w: 300 });

  const selected = useMemo(
    () => String(value || "").split(",").map((x) => x.trim()).filter(Boolean),
    [value]
  );
  const labelOf = (v) => options.find((o) => o.value === v)?.label || v;

  useEffect(() => {
    if (!open) return;
    const off = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", off);
    document.addEventListener("touchstart", off);
    document.addEventListener("keydown", esc);
    // on phones the keyboard would cover the list → only focus the search box with a mouse
    if (!window.matchMedia?.("(pointer: coarse)").matches) setTimeout(() => searchRef.current?.focus(), 20);
    return () => {
      document.removeEventListener("mousedown", off);
      document.removeEventListener("touchstart", off);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  useEffect(() => { if (!open) setQ(""); }, [open]);

  const openList = () => {
    const r = rootRef.current?.getBoundingClientRect();
    if (r) {
      const vw = window.innerWidth, vh = window.visualViewport?.height || window.innerHeight;
      const w = Math.min(300, vw - 24);
      const below = vh - r.bottom - 12, above = r.top - 12;
      const up = below < 380 && above > below;
      const room = (up ? above : below) - 140; // search box + buttons
      const left = Math.min(Math.max(12, r.left), vw - 12 - w);
      setPlace({ up, x: left - r.left, maxH: Math.max(150, Math.min(300, room)), w });
    }
    setOpen(true);
  };

  const toggle = (v) => {
    const next = selected.includes(v) ? selected.filter((x) => x !== v) : [...selected, v];
    onChange(next.join(","));
  };

  const shown = q.trim()
    ? options.filter((o) => (o.label || o.value).toLowerCase().includes(q.trim().toLowerCase()))
    : options;

  const summary =
    selected.length === 0
      ? allLabel
      : selected.length <= 2
        ? selected.map(labelOf).join(", ")
        : `${selected.length} selected`;

  return (
    <div ref={rootRef} className={`relative min-w-0 ${className}`}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        onClick={() => (open ? setOpen(false) : openList())}
        className={`flex w-full min-w-0 items-center justify-between gap-2 text-left ${buttonClassName}`}
      >
        <span className="min-w-0 truncate">{summary}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-charcoal/50 transition ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div style={{ left: place.x, width: place.w }}
          className={`absolute z-40 ${place.up ? "bottom-full mb-2" : "top-full mt-2"} overflow-hidden rounded-[18px] border border-[#e0dbd0] bg-[#fcfbf7] text-left shadow-[0_18px_50px_#1a1a1a33]`}>
          {searchable && options.length > 6 && (
            <div className="relative border-b border-[#e0dbd0] p-2">
              <Search className="pointer-events-none absolute left-5 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/40" />
              <input
                ref={searchRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full rounded-xl border-0 bg-mist py-2 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-gold"
              />
            </div>
          )}
          <ul role="listbox" aria-multiselectable="true" style={{ maxHeight: place.maxH }} className="overflow-y-auto py-1.5">
            {shown.length === 0 && <li className="px-4 py-3 text-sm text-charcoal/50">No matches</li>}
            {shown.map((o) => {
              const on = selected.includes(o.value);
              return (
                <li key={o.value} role="option" aria-selected={on}>
                  <button
                    type="button"
                    onClick={() => toggle(o.value)}
                    className="flex min-h-[42px] w-full items-center gap-3 px-4 py-1.5 text-left text-[15px] text-charcoal hover:bg-mist"
                  >
                    <span
                      className={`grid h-5 w-5 shrink-0 place-items-center rounded border ${
                        on ? "border-charcoal bg-charcoal text-white" : "border-charcoal/30 bg-white"
                      }`}
                    >
                      {on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{o.label || o.value}</span>
                    {o.count != null && <small className="text-[13px] text-charcoal/50">{o.count}</small>}
                  </button>
                </li>
              );
            })}
          </ul>
          {selected.length > 0 && (
            <div className="flex items-center justify-between border-t border-[#e0dbd0] px-4 py-2">
              <button
                type="button"
                onClick={() => onChange("")}
                className="min-h-[36px] text-sm font-semibold underline underline-offset-4"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="min-h-[36px] rounded-full bg-charcoal px-4 text-sm font-bold text-white hover:bg-gold"
              >
                Done
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
