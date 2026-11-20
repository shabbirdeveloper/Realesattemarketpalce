/**
 * Dual-thumb price range bar (min + max).
 * value = { min, max }; onChange receives the updated { min, max }.
 * Selected values display live under the bar (Min left / Max right).
 */
export default function PriceRangeSlider({
  min = 0,
  max = 100000,
  step = 1000,
  value,
  onChange,
  label = "Price Range (CHF)",
}) {
  const lo = Math.min(value?.min ?? min, max);
  const hi = Math.min(value?.max ?? max, max);
  const pct = (v) => ((v - min) / (max - min || 1)) * 100;
  const fmt = (v) => `CHF ${Number(v).toLocaleString("en-CH")}`;

  return (
    <div className="w-full">
      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-charcoal/60">
        {label}
      </div>
      <div className="relative h-5">
        <div className="absolute top-1/2 h-1 w-full -translate-y-1/2 rounded-full bg-charcoal/15" />
        <div
          className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-gold"
          style={{ left: `${pct(lo)}%`, right: `${100 - pct(hi)}%` }}
        />
        <input
          type="range"
          className="dual-range"
          min={min}
          max={max}
          step={step}
          value={lo}
          onChange={(e) =>
            onChange({
              min: Math.min(Number(e.target.value), hi - step),
              max: hi,
            })
          }
          aria-label="Minimum price"
        />
        <input
          type="range"
          className="dual-range"
          min={min}
          max={max}
          step={step}
          value={hi}
          onChange={(e) =>
            onChange({
              min: lo,
              max: Math.max(Number(e.target.value), lo + step),
            })
          }
          aria-label="Maximum price"
        />
      </div>
      <div className="mt-2 flex items-center justify-between text-sm">
        <span className="text-charcoal/70">
          Min: <strong className="text-charcoal">{fmt(lo)}</strong>
        </span>
        <span className="text-charcoal/70">
          Max:{" "}
          <strong className="text-charcoal">
            {fmt(hi)}
            {hi >= max ? "+" : ""}
          </strong>
        </span>
      </div>
    </div>
  );
}
