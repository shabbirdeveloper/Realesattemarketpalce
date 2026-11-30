/**
 * SpecGrid — the standard Rebook detail layout used everywhere:
 * bordered cells with a tiny uppercase label, gold icon and bold value.
 * rows = [[{ label, icon, value }, ...], ...]
 */
export default function SpecGrid({ rows, className = "" }) {
  const filtered = rows
    .map((cells) => cells.filter(Boolean))
    .filter((cells) => cells.length > 0);
  if (!filtered.length) return null;

  return (
    <div className={`overflow-hidden rounded-xl border border-charcoal/[0.08] bg-white ${className}`}>
      {filtered.map((cells, ri) => (
        <div
          key={ri}
          className={`grid ${ri > 0 ? "border-t border-charcoal/[0.07]" : ""}`}
          style={{ gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }}
        >
          {cells.map((c, ci) => {
            const Icon = c.icon;
            return (
              <div key={ci} className={`min-w-0 px-3 py-3 sm:px-4 ${ci > 0 ? "border-l border-charcoal/[0.07]" : ""}`}>
                <p className="truncate text-[9px] font-bold uppercase tracking-[0.22em] text-charcoal/45">
                  {c.label}
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-charcoal">
                  {Icon && <Icon className="h-3.5 w-3.5 shrink-0 text-gold" />}
                  <span className="truncate">{c.value ?? "—"}</span>
                </p>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** Shared helper: congress / promenade distance from a property's nearby places. */
export const nearbyDistance = (places, word) => {
  const hit = (places || []).find((n) =>
    `${n.type || ""} ${n.name || ""}`.toLowerCase().includes(word));
  return hit?.distance || null;
};

/** Approx. travel times to the Congress Center from a distance string ("1.5 km"). */
export const congressTravel = (dist) => {
  const km = parseFloat(String(dist || "").replace(",", "."));
  if (!km || Number.isNaN(km)) return null;
  return {
    drive: `\u2248${Math.max(1, Math.round(km * 2))} min`,
    walk: `\u2248${Math.max(1, Math.round(km * 12))} min`,
  };
};
