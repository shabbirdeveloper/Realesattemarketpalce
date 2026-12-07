import { useState } from "react";
import { createPortal } from "react-dom";
import { KeyRound, X, Check, Loader2, Wand2 } from "lucide-react";
import PasswordInput from "../PasswordInput.jsx";
import { adminSetPassword } from "../../services/agents.js";
import { displayLogin } from "../../utils/username.js";

/** Random easy-to-type password, e.g. "Davos-4821-Kpx" */
function suggest() {
  const a = "abcdefghjkmnpqrstuvwxyz";
  const r = (n) => Array.from({ length: n }, () => a[Math.floor(Math.random() * a.length)]).join("");
  return `Davos-${Math.floor(1000 + Math.random() * 9000)}-${r(1).toUpperCase()}${r(2)}`;
}

/** Admin → Agents: set a new password for one agent (or vendor) login. */
export default function ChangePasswordDialog({ userId, agentId, email, name, login, onClose }) {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(null); // server reply

  const save = async (e) => {
    e.preventDefault();
    setErr("");
    if (pw.length < 6) return setErr("Password must be at least 6 characters.");
    if (pw !== pw2) return setErr("The two passwords do not match.");
    setBusy(true);
    try {
      const res = await adminSetPassword(userId, pw, { agentId, email, name });
      if (res?.verified === undefined) {
        // old function version answered → nothing was changed
        throw new Error("The 'admin-create-agent' Edge Function is an old version. Paste the new code from supabase/admin-create-agent-function.ts in Supabase → Edge Functions and Deploy, then try again.");
      }
      if (!res.verified) {
        throw new Error("Password was saved but a test sign-in with it failed. Please try again or contact support.");
      }
      setDone(res);
    } catch (e2) {
      setErr(e2.message || "Could not change the password.");
    } finally {
      setBusy(false);
    }
  };

  const input = "w-full rounded-xl border border-charcoal/15 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-gold";

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-charcoal/50 p-4"
      onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <form onSubmit={save} className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-lift">
        <div className="flex items-center justify-between border-b border-charcoal/[0.06] px-5 py-4">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 text-lg font-bold text-charcoal">
              <KeyRound className="h-4 w-4 text-gold" /> Change password
            </h3>
            <p className="truncate text-xs text-charcoal/55">{name}{login ? ` · ${login}` : ""}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close"><X className="h-5 w-5 text-charcoal/50" /></button>
        </div>

        {done ? (
          <div className="px-6 py-8 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-emerald-50 text-emerald-600"><Check className="h-6 w-6" /></span>
            <p className="mt-3 font-semibold text-charcoal">Password changed and tested ✓</p>
            <p className="mt-1 text-sm text-charcoal/55">{name} signs in on the Agent login page with:</p>
            <div className="mt-3 space-y-1.5 rounded-lg bg-cloud px-3 py-2.5 text-left text-sm">
              <p><span className="text-charcoal/50">Email / username: </span><b className="select-all font-mono">{displayLogin(done.loginEmail)}</b></p>
              <p><span className="text-charcoal/50">Password: </span><b className="select-all font-mono">{pw}</b></p>
            </div>
            {done.approved === false && (
              <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                This agent is not approved yet — press <b>Approve</b> on the card, otherwise they can't use the site.
              </p>
            )}
            <button type="button" onClick={onClose} className="btn-gold mt-5">Done</button>
          </div>
        ) : (
          <div className="space-y-3 p-5">
            <label className="block text-xs font-semibold text-charcoal/60">
              New password
              <div className="mt-1"><PasswordInput value={pw} onChange={(e) => setPw(e.target.value)} className={input} autoComplete="new-password" autoFocus /></div>
            </label>
            <label className="block text-xs font-semibold text-charcoal/60">
              Repeat new password
              <div className="mt-1"><PasswordInput value={pw2} onChange={(e) => setPw2(e.target.value)} className={input} autoComplete="new-password" /></div>
            </label>
            <button type="button" onClick={() => { const s = suggest(); setPw(s); setPw2(s); }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-gold hover:text-charcoal">
              <Wand2 className="h-3.5 w-3.5" /> Suggest a password
            </button>
            {err && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={onClose} className="btn-outline flex-1 justify-center py-2.5 text-sm">Cancel</button>
              <button type="submit" disabled={busy} className="btn flex-1 justify-center bg-charcoal py-2.5 text-sm text-white hover:bg-gold disabled:opacity-50">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />} Save password
              </button>
            </div>
            <p className="text-[11px] text-charcoal/45">The agent signs in with the new password from now on.</p>
          </div>
        )}
      </form>
    </div>,
    document.body
  );
}
