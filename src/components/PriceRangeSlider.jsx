/**
 * Price range — dual-handle slider (CHF), the original style.
 * Props: { min, max, step, value: {min,max}, onChange, label }
 */
export default function PriceRangeSlider({
  min = 0,
  max = 100000,
  step = 500,
  value,
  onChange,
  label = "Price Range (CHF)",
}) {
  const lo = Math.min(value?.min ?? min, value?.max ?? max);
  const hi = Math.max(value?.min ?? min, value?.max ?? max);
  const pct = (v) => ((v - min) / Math.max(1, max - min)) * 100;

  const setLo = (e) => {
    const v = Math.min(Number(e.target.value), hi - step);
    onChange?.({ min: Math.max(min, v), max: hi });
  };
  const setHi = (e) => {
    const v = Math.max(Number(e.target.value), lo + step);
    onChange?.({ min: lo, max: Math.min(max, v) });
  };

  const fmt = (v) => `CHF ${Number(v).toLocaleString("en-CH")}`;

  const thumbCls =
    "pointer-events-none absolute inset-x-0 top-1/2 h-0 w-full appearance-none bg-transparent outline-none " +
    "[&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 " +
    "[&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 " +
    "[&::-webkit-slider-thumb]:border-gold [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow " +
    "[&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:w-5 " +
    "[&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-gold " +
    "[&::-moz-range-thumb]:bg-white";

  return (
    <div className="w-full">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-charcoal/60">
          {label}
        </span>
        <span className="text-xs font-bold text-gold">
          {fmt(lo)} — {hi >= max ? "Any" : fmt(hi)}
        </span>
      </div>
      <div className="relative h-8">
        {/* track */}
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-charcoal/10" />
        {/* selected band */}
        <div
          className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-gold"
          style={{ left: `${pct(lo)}%`, right: `${100 - pct(hi)}%` }}
        />
        <input type="range" min={min} max={max} step={step} value={lo}
          onChange={setLo} aria-label="Minimum price" className={thumbCls} />
        <input type="range" min={min} max={max} step={step} value={hi}
          onChange={setHi} aria-label="Maximum price" className={thumbCls} />
      </div>
    </div>
  );
}
