import { holdFor, useMyBookings } from "../hooks/useMyBookings.js";
import { stateOf } from "../utils/bookings.js";
import { NEXT_WEF } from "../services/propertyFlags.js";

/**
 * Property status — the same look everywhere (v30 "tag": dot + label).
 * Set by the admin:  Available → Offered → Reserved → Sold out, or Book for next year.
 * Live (from delegations / bookings) while the admin status is Available:
 *   High Demand (in a delegation) · Offered (client accepted) · Booked (paid).
 */
export const STAGE = {
  available: { label: "Available", cls: "border-[#bfdccd] bg-[#e6f2ec] text-[#14573a]" },
  high_demand: { label: "High Demand", cls: "border-[#e3d1a8] bg-[#f3ead7] text-[#5f4717]" },
  offered: { label: "Offered", cls: "border-[#e3d1a8] bg-[#f3ead7] text-[#5f4717]" },
  reserved: { label: "Reserved", cls: "border-[#57524a] bg-[#57524a] text-white" },
  sold: { label: "Sold out", cls: "border-[#1a1a1a] bg-[#1a1a1a] text-white" },
  booked: { label: "Booked", cls: "border-[#1a1a1a] bg-[#1a1a1a] text-white" },
  next: { label: `Book for ${NEXT_WEF}`, cls: "border-[#1a1a1a] bg-[#fcfbf7] text-[#1a1a1a]", hollow: true },
};

/** id: the property. A home that is reserved or booked for the signed-in agent says so. */
export default function StageBadge({ stage = "available", className = "", id = "" }) {
  const mine = useMyBookings(), hold = id ? holdFor(mine, id) : null;
  const s = hold ? { label: stateOf(hold) === "booked" ? "Booked for you" : "Reserved for you", cls: "border-[#bfdccd] bg-[#e6f2ec] text-[#14573a]" } : STAGE[stage] || STAGE.available;
  return (
    <span
      title={`Status: ${s.label}`}
      className={`inline-flex items-center gap-[7px] whitespace-nowrap rounded-full border px-[13px] py-1.5 text-[12.5px] font-bold leading-[1.2] ${s.cls} ${className}`}
    >
      <span className={`h-2 w-2 flex-none rounded-full ${s.hollow ? "border-2 border-current" : "bg-current"}`} />
      {s.label}
    </span>
  );
}

/** Small gem used by "Rare find". */
export function Gem({ className = "h-[17px] w-[17px]" }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M8 5h16l6 8-14 15L2 13z" fill="#8f6f33" />
      <path d="M8 5l3 8H2zM24 5l-3 8h9zM11 13h10l-5 15z" fill="#b8924a" />
      <path d="M11 13l5-8 5 8z" fill="#ecd9ac" />
    </svg>
  );
}

export const RARE_TEXT = "Rare find! This place is usually booked";
