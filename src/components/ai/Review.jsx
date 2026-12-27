import { Check, CircleAlert, X } from "lucide-react";

/** Result of an automatic check: what fits, what does not, what a person has to look at. */
export default function Review({ r, onDone, busy }) {
  const order = { false: 0, null: 1, true: 2 }, list = [...r.checks].sort((a, b) => order[a.ok] - order[b.ok]);
  return (
    <div className="text-sm">
      {r.summary && <p className="text-[15px] font-medium">{r.summary}{r.by_ai && <span className="ml-2 whitespace-nowrap text-xs font-normal text-charcoal/50">written by AI</span>}</p>}
      <ul className="mt-2 space-y-1.5">{list.map((c, i) => (
        <li key={i} className="flex gap-2">
          {c.ok === true ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-label="Fits" /> : c.ok === false ? <X className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-label="Problem" /> : <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#9a6b12]" aria-label="Please look" />}
          <span className={c.ok === true ? "text-charcoal/65" : ""}>{c.text}</span>
        </li>
      ))}</ul>
      {onDone && r.status === "open" && <button type="button" disabled={busy} onClick={() => onDone(r)} className="mt-3 min-h-[40px] rounded-full border border-[#b5ad9d] bg-white px-4 text-sm font-semibold hover:border-charcoal disabled:opacity-50">Checked</button>}
    </div>
  );
}
