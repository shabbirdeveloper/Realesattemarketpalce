import { useState } from "react";
import { CalendarCheck, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { sendAvailabilityRequest } from "../services/availability.js";

/**
 * "Check Availability" — e-mails the vendor (from our Gmail, via the server)
 * and asks whether this property is free for the WEF period.
 * Shown to admins, approved agents and customers.
 */
export default function CheckAvailabilityButton({ property, className = "" }) {
  const { user, role, agent } = useAuth();
  const [state, setState] = useState("idle"); // idle | sending | sent | failed
  const [message, setMessage] = useState("");
  const [detail, setDetail] = useState(""); // admins only: the technical reason

  const allowed = !!user && (role === "admin" || role === "customer" || (role === "agent" && agent?.approved && !agent?.suspended_at));
  if (!allowed || !property?.id) return null;

  const send = async () => {
    if (state === "sending" || state === "sent") return; // no double sends
    setState("sending");
    setMessage("");
    setDetail("");
    const r = await sendAvailabilityRequest(property.id);
    setState(r.ok ? "sent" : "failed");
    setMessage(r.message);
    setDetail(r.detail || "");
  };

  return (
    <div className={className}>
      <button
        type="button"
        onClick={send}
        disabled={state === "sending" || state === "sent"}
        aria-busy={state === "sending"}
        className="btn-outline w-full justify-center px-3 py-3 text-sm disabled:cursor-not-allowed disabled:opacity-70"
      >
        {state === "sending" ? <Loader2 className="h-4 w-4 animate-spin" /> : state === "sent" ? <CheckCircle2 className="h-4 w-4 text-emerald-700" /> : <CalendarCheck className="h-4 w-4" />}
        {state === "sending" ? "Sending…" : state === "sent" ? "Request sent" : "Check Availability"}
      </button>
      {message && (
        <p
          role={state === "failed" ? "alert" : "status"}
          className={`mt-2 flex items-start gap-1.5 rounded-xl px-3 py-2 text-[13.5px] font-semibold ${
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
