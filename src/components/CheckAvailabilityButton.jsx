import { useEffect, useState } from "react";
import { CalendarCheck, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { sendAvailabilityRequest } from "../services/availability.js";

/**
 * "Check Availability" — e-mails the vendor (from our Gmail, via the server)
 * and asks whether this property is free for the WEF period.
 * Shown to admins, approved agents and customers.
 */
/* one request per property per visit: every button on the page shows "Request sent" */
const sentIds = new Set();

/**
 * buttonClassName — the look of the button (default: outline);
 * floatMessage    — show the result above the button (for the phone bottom bar).
 */
export default function CheckAvailabilityButton({ property, className = "", buttonClassName = "", floatMessage = false, label = "Check Availability" }) {
  const { user, role, agent } = useAuth();
  const [state, setState] = useState(() => (sentIds.has(property?.id) ? "sent" : "idle")); // idle | sending | sent | failed
  const [message, setMessage] = useState("");
  const [detail, setDetail] = useState(""); // admins only: the technical reason

  useEffect(() => {
    const on = (e) => { if (e.detail === property?.id) setState("sent"); };
    window.addEventListener("rb:avail-sent", on);
    return () => window.removeEventListener("rb:avail-sent", on);
  }, [property?.id]);
  // the result text goes away by itself after a while in the bottom bar
  useEffect(() => {
    if (!floatMessage || !message) return;
    const t = setTimeout(() => setMessage(""), 6000);
    return () => clearTimeout(t);
  }, [floatMessage, message]);

  const allowed = !!user && (role === "admin" || role === "customer" || (role === "agent" && agent?.approved && !agent?.suspended_at));
  if (!allowed || !property?.id) return null;

  const send = async () => {
    if (state === "sending" || state === "sent") return; // no double sends
    setState("sending");
    setMessage("");
    setDetail("");
    const r = await sendAvailabilityRequest(property.id);
    setState(r.ok ? "sent" : "failed");
    if (r.ok) { sentIds.add(property.id); window.dispatchEvent(new CustomEvent("rb:avail-sent", { detail: property.id })); }
    setMessage(r.message);
    setDetail(r.detail || "");
  };

  return (
    <div className={`${floatMessage ? "relative" : ""} ${className}`}>
      <button
        type="button"
        onClick={send}
        disabled={state === "sending" || state === "sent"}
        aria-busy={state === "sending"}
        className={`${buttonClassName || "btn-outline w-full justify-center px-3 py-3 text-sm"} disabled:cursor-not-allowed disabled:opacity-70`}
      >
        {state === "sending" ? <Loader2 className="h-4 w-4 animate-spin" /> : state === "sent" ? <CheckCircle2 className="h-4 w-4 text-emerald-700" /> : <CalendarCheck className="h-4 w-4" />}
        {state === "sending" ? "Sending…" : state === "sent" ? "Request sent" : label}
      </button>
      {message && (
        <p
          role={state === "failed" ? "alert" : "status"}
          className={`${floatMessage ? "absolute bottom-full right-0 z-10 mb-2 w-[min(320px,calc(100vw-32px))] shadow-[0_8px_24px_#0002]" : "mt-2"} flex items-start gap-1.5 rounded-xl px-3 py-2 text-left text-[13.5px] font-semibold ${
            state === "sent" ? "bg-[#e6f2ec] text-[#14573a]" : "bg-red-50 text-red-700"}`}
        >
          {state === "sent" ? <CheckCircle2 className="mt-0.5 h-4 w-4 flex-none" /> : <AlertCircle className="mt-0.5 h-4 w-4 flex-none" />}
          <span>
            {message}
            {detail && <small className="mt-1 block break-words font-medium text-red-700/80">Admin: {detail}</small>}
          </span>
        </p>
      )}
    </div>
  );
}
