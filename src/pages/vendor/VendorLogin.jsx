import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Mail, Lock, AlertCircle } from "lucide-react";
import Logo from "../../components/Logo.jsx";
import PasswordInput from "../../components/PasswordInput.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { supabase } from "../../lib/supabase.js";
import { loginEmail } from "../../utils/username.js";

/** Vendor sign-in — each vendor only ever sees its own properties. */
export default function VendorLogin() {
  const { signIn, signOut } = useAuth();
  const navigate = useNavigate();
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const u = await signIn(loginEmail(login), password);
      const { data: prof } = await supabase.from("profiles").select("role").eq("id", u.id).maybeSingle();
      if (prof?.role !== "vendor") {
        await signOut();
        throw new Error("This is not a vendor account. Use the agent or admin login instead.");
      }
      navigate("/vendor", { replace: true });
    } catch (err) {
      setError(err.message || "Sign in failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-cloud px-5">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center"><Logo /></div>
        <div className="card-luxe p-8">
          <span className="eyebrow">Vendor Portal</span>
          <h1 className="mt-2 text-2xl font-semibold text-charcoal">Vendor Sign In</h1>
          <p className="mt-2 text-sm text-charcoal/55">See your properties, their live status and bookings.</p>

          {error && (
            <div className="mt-5 flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          <form onSubmit={submit} className="mt-6 space-y-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium uppercase tracking-wide text-charcoal/50">Username or Email</span>
              <div className="relative flex items-center">
                <Mail className="pointer-events-none absolute left-3 z-10 h-4 w-4 text-gold" />
                <input
                  type="text"
                  required
                  autoComplete="username"
                  autoCapitalize="none"
                  value={login}
                  onChange={(e) => setLogin(e.target.value)}
                  className="field-luxe pl-9"
                />
              </div>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium uppercase tracking-wide text-charcoal/50">Password</span>
              <div className="relative flex items-center">
                <Lock className="pointer-events-none absolute left-3 z-10 h-4 w-4 text-gold" />
                <PasswordInput
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="field-luxe pl-9"
                />
              </div>
            </label>
            <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-60">
              {busy ? "Signing in…" : "Sign In"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
