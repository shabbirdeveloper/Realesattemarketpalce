import { useEffect, useState } from "react";
import { REQUEST_STATUS, TONE, timeLeft } from "../../utils/requests.js";
import { clockOffset } from "../../services/bookingRequests.js";

export const day = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
export const moment = (iso) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Zurich" }) : "");
export const nights = (r) => Math.round((new Date(r.check_out) - new Date(r.check_in)) / 864e5);

export const BTN = "inline-flex min-h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 py-2.5 text-sm font-bold transition disabled:opacity-50";
export const GOLD = `${BTN} bg-gold text-charcoal hover:bg-[#c7a25c]`;
export const LINE = `${BTN} border border-[#b5ad9d] bg-[#fcfbf7] text-charcoal hover:border-charcoal`;
export const FIELD = "min-h-[42px] w-full rounded-xl border border-[#d8d2c4] bg-white px-3 text-[15px] text-charcoal outline-none focus:border-charcoal";

export const StatusPill = ({ status, late }) => {
  const [label, tone] = REQUEST_STATUS[late && status === "offered" ? "expired" : status] || [status, "off"];
  return <span className={`inline-block whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold ${TONE[tone]}`}>{label}</span>;
};

/** Now, by the clock of the database; ticks every second while something is running. */
export function useServerNow(running) {
  const [offset, setOffset] = useState(0), [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (running) clockOffset().then(setOffset).catch(() => {}); }, [running]);
  useEffect(() => { if (!running) return undefined; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [running]);
  return now + offset;
}

export function Countdown({ until, now, from }) {
  const left = new Date(until) - now, all = new Date(until) - new Date(from || until);
  if (left <= 0) return <p className="text-sm font-bold text-red-600">The offer has expired</p>;
  const hurry = left < 6 * 36e5;
  return (
    <div>
      <p className={`text-sm ${hurry ? "text-red-600" : "text-charcoal/70"}`}>
        <b className="text-[17px] tabular-nums" role="timer">{timeLeft(left)}</b> left to accept · until {moment(until)} (Davos time)
      </p>
      {all > 0 && <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-[#e8e2d4]"><i className={`block h-full rounded-full ${hurry ? "bg-red-500" : "bg-gold"}`} style={{ width: `${Math.max(1, Math.min(100, (left / all) * 100))}%` }} /></span>}
    </div>
  );
}

export function Timeline({ log }) {
  if (!log?.length) return null;
  return (
    <details className="text-sm">
      <summary className="w-fit cursor-pointer py-1 font-semibold text-[#765920] underline underline-offset-2">History</summary>
      <ol className="mt-2 space-y-1.5 border-l border-[#d8d2c4] pl-4">
        {log.map((l) => <li key={l.id} className="text-charcoal/75"><span className="tabular-nums text-charcoal/50">{moment(l.created_at)}</span> · {l.text}</li>)}
      </ol>
    </details>
  );
}
