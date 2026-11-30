import { CheckCircle2, Flame, Handshake, BadgeCheck } from "lucide-react";

/**
 * Live property status — the same look everywhere.
 * available → high_demand (in a delegation) → offered (client accepted) → booked (paid)
 */
export const STAGE = {
  available: { label: "Available", icon: CheckCircle2, cls: "bg-white/95 text-emerald-700" },
  high_demand: { label: "High Demand", icon: Flame, cls: "bg-gold text-white" },
  offered: { label: "Offered", icon: Handshake, cls: "bg-charcoal text-white" },
  booked: { label: "Booked", icon: BadgeCheck, cls: "bg-emerald-600 text-white" },
};

export default function StageBadge({ stage = "available", className = "" }) {
  const s = STAGE[stage] || STAGE.available;
  const Icon = s.icon;
  return (
    <span
      title={`Status: ${s.label}`}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide shadow-soft ${s.cls} ${className}`}
    >
      <Icon className="h-3.5 w-3.5" />
      {s.label}
    </span>
  );
}
