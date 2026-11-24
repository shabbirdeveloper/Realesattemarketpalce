/**
 * Price range — manual Min / Max inputs (CHF).
 * Same props as the old slider ({ min, max, value, onChange, label })
 * so existing filters keep working; the user now types the amounts.
 */
export default function PriceRangeSlider({
  min = 0,
  max = 100000,
  value,
  onChange,
  label = "Price Range (CHF)",
}) {
  const lo = value?.min ?? min;
  const hi = value?.max ?? max;

  const setMin = (e) => {
    const v = e.target.value === "" ? min : Math.max(0, Number(e.target.value) || 0);
    onChange?.({ min: v, max: hi });
  };
  const setMax = (e) => {
    const v = e.target.value === "" ? max : Math.max(0, Number(e.target.value) || 0);
    onChange?.({ min: lo, max: v });
  };

  return (
    <div className="w-full">
      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-charcoal/60">
        {label}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex items-center gap-2 rounded-xl border border-charcoal/10 bg-white px-3 py-2.5">
          <span className="text-[10px] font-bold uppercase tracking-wide text-charcoal/40">Min</span>
          <span className="text-xs font-bold text-gold">CHF</span>
          <input
            type="number"
            min="0"
            inputMode="numeric"
            placeholder="0"
            value={lo === min ? "" : lo}
            onChange={setMin}
            className="w-full bg-transparent text-sm font-semibold text-charcoal outline-none placeholder:text-charcoal/30"
          />
        </label>
        <label className="flex items-center gap-2 rounded-xl border border-charcoal/10 bg-white px-3 py-2.5">
          <span className="text-[10px] font-bold uppercase tracking-wide text-charcoal/40">Max</span>
          <span className="text-xs font-bold text-gold">CHF</span>
          <input
            type="number"
            min="0"
            inputMode="numeric"
            placeholder="Any"
            value={hi === max ? "" : hi}
            onChange={setMax}
            className="w-full bg-transparent text-sm font-semibold text-charcoal outline-none placeholder:text-charcoal/30"
          />
        </label>
      </div>
    </div>
  );
}
