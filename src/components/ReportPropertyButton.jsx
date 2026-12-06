import { useState } from "react";
import { createPortal } from "react-dom";
import { Flag, X, Check, Loader2 } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { displayLogin } from "../utils/username.js";
import { sendPropertyReport } from "../services/propertyReports.js";

/** Quick reasons in the report dropdown. */
const REASONS = [
  "Room mismatch",
  "Wrong photos",
  "Wrong price",
  "Wrong distance / location",
  "Beds / baths / guests incorrect",
  "Property not available",
];

/**
 * "Report" — on every property (cards, detail page, search preview).
 * Opens a reason dropdown; the chosen reason goes to Admin → Property Reports.
 *  variant="icon"   → round icon (card photo corner)
 *  variant="button" → outline button with text
 *  variant="link"   → small text link
 */
export default function ReportPropertyButton({ property, variant = "button", className = "" }) {
  const { user, role, agent, profile } = useAuth();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");

  if (!user || !property?.id) return null; // private site: signed-in users only

  const openBox = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setText("");
    setSent(false);
    setErr("");
    setOpen(true);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setErr("");
    try {
      await sendPropertyReport({
        propertyId: property.id,
        message: text,
        reporterName: agent?.name || profile?.fullName || displayLogin(user.email),
        reporterEmail: user.email,
        reporterRole: role,
      });
      setSent(true);
      setTimeout(() => setOpen(false), 1400);
    } catch (e2) {
      setErr(e2.message || "Could not send the report. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const trigger =
    variant === "icon" ? (
      <button type="button" onClick={openBox} aria-label="Report this property" title="Report"
        className={`flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-charcoal shadow-soft transition hover:scale-110 hover:text-red-600 ${className}`}>
        <Flag className="h-[18px] w-[18px]" />
      </button>
    ) : variant === "link" ? (
      <button type="button" onClick={openBox}
        className={`inline-flex items-center gap-1.5 text-xs font-semibold text-charcoal/55 transition hover:text-red-600 ${className}`}>
        <Flag className="h-3.5 w-3.5" /> Report
      </button>
    ) : (
      <button type="button" onClick={openBox} className={`btn-outline ${className}`}>
        <Flag className="h-4 w-4" /> Report
      </button>
    );

  return (
    <>
      {trigger}
      {open && createPortal(
        <div
          data-keep-search
          className="fixed inset-0 z-[80] flex items-center justify-center bg-charcoal/50 p-4"
          onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget && !busy) setOpen(false); }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <form onSubmit={submit} className="w-full max-w-md overflow-hidden rounded-2xl bg-white text-left shadow-lift">
            <div className="flex items-center justify-between border-b border-charcoal/[0.06] px-5 py-4">
              <div className="min-w-0">
                <h3 className="flex items-center gap-2 text-lg font-bold text-charcoal">
                  <Flag className="h-4 w-4 text-red-500" /> Report
                </h3>
                <p className="truncate text-xs text-charcoal/55">
                  {property.title}{property.vendorCode ? ` · ${property.vendorCode}` : ""}
                </p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close"><X className="h-5 w-5 text-charcoal/50" /></button>
            </div>

            {sent ? (
              <div className="flex flex-col items-center px-6 py-10 text-center">
                <span className="grid h-12 w-12 place-items-center rounded-full bg-emerald-50 text-emerald-600"><Check className="h-6 w-6" /></span>
                <p className="mt-3 font-semibold text-charcoal">Report sent</p>
                <p className="mt-1 text-sm text-charcoal/55">The admin team will check it.</p>
              </div>
            ) : (
              <div className="p-5">
                {/* pick one reason — that is the report */}
                <select
                  autoFocus
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  className="h-12 w-full cursor-pointer rounded-xl border border-charcoal/15 bg-white px-3 text-sm font-medium text-charcoal outline-none focus:border-gold"
                >
                  <option value="">Choose a reason…</option>
                  {REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
                {err && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
                <div className="mt-4 flex gap-2">
                  <button type="button" onClick={() => setOpen(false)} className="btn-outline flex-1 justify-center py-2.5 text-sm">Cancel</button>
                  <button type="submit" disabled={!text.trim() || busy}
                    className="btn flex-1 justify-center bg-charcoal py-2.5 text-sm text-white hover:bg-gold disabled:opacity-50">
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Flag className="h-4 w-4" />} Send report
                  </button>
                </div>
              </div>
            )}
          </form>
        </div>,
        document.body
      )}
    </>
  );
}
