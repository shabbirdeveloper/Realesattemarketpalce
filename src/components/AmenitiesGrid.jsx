import { iconForWord } from "./PropertyIcons.jsx";
import {
  ShieldCheck,
  Sun,
  Thermometer,
  Trees,
  Building,
  ChefHat,
  Check,
} from "lucide-react";

const iconFor = (name) => {
  const map = {
    Security: ShieldCheck,
    Balcony: Sun,
    Heating: Thermometer,
    Garden: Trees,
    "City View": Building,
    "Modern Kitchen": ChefHat,
  };
  return iconForWord(name) || map[name] || Check;
};

export default function AmenitiesGrid({ amenities = [] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {amenities.map((a) => {
        const Icon = iconFor(a);
        return (
          <div
            key={a}
            className="flex items-center gap-3 rounded-xl border border-charcoal/[0.06] bg-white p-3.5 shadow-soft transition hover:border-gold/40"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gold/10 text-gold">
              <Icon className="h-4 w-4" />
            </span>
            <span className="text-sm font-medium text-charcoal">{a}</span>
          </div>
        );
      })}
    </div>
  );
}
