import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Lock, Mail, AlertCircle, Eye, EyeOff } from "lucide-react";
import Logo from "../../components/Logo.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { checkAgentCountry, countryName } from "../../utils/geoGate.js";
import { loginEmail } from "../../utils/username.js";

export default function AgentLogin() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      // Geo gate: only countries the admin has allowed (Admin → Agents → Login countries)
      const geo = await checkAgentCountry();
      if (!geo.allowed) {
        setError(
          `Access blocked: the agent portal is not open in your country${geo.country ? ` (${countryName(geo.country)})` : ""}. Please contact the admin to request access.`
        );
        setBusy(false);
        return;
      }
      await signIn(loginEmail(email), password); // username or email
      navigate("/", { replace: true });
    } catch (err) {
      setError(err.message || "Sign in failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-cloud px-5">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <div className="card-luxe p-8">
          <span className="eyebrow">Agent Portal</span>
          <h1 className="mt-2 text-2xl font-semibold text-charcoal">Agent Sign In</h1>
          <p className="mt-2 text-sm text-charcoal/55">
            Manage your profile and listings.
          </p>

          {error && (
            <div className="mt-5 flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          <form onSubmit={submit} className="mt-6 space-y-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium uppercase tracking-wide text-charcoal/50">
                Email or Username
              </span>
              <div className="relative flex items-center">
                <Mail className="pointer-events-none absolute left-3 h-4 w-4 text-gold" />
                <input
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="field-luxe pl-9"
                />
              </div>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium uppercase tracking-wide text-charcoal/50">
                Password
              </span>
              <div className="relative flex items-center">
                <Lock className="pointer-events-none absolute left-3 h-4 w-4 text-gold" />
                <input
                  type={showPw ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="field-luxe pl-9 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? "Hide password" : "Show password"}
                  className="absolute right-3 text-charcoal/40 transition hover:text-gold"
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>
            <button
              type="submit"
              disabled={busy}
              className="btn-primary w-full py-3.5 disabled:opacity-60"
            >
              {busy ? "Signing in…" : "Sign In"}
            </button>
          </form>

          <div className="mt-5 space-y-2 text-center text-sm text-charcoal/55">
            <p>
              <Link
                to="/forgot-password"
                className="font-medium text-charcoal/60 hover:text-gold"
              >
                Forgot password?
              </Link>
            </p>
            <p>
              New agent?{" "}
              <Link to="/agent/signup" className="font-semibold text-gold hover:underline">Register</Link>
              <span className="text-charcoal/50"> — access opens after admin approval.</span>
            </p>
          </div>
        </div>
        <p className="mt-6 text-center text-sm text-charcoal/50">
          <Link to="/" className="transition hover:text-gold">
            ← Back to website
          </Link>
        </p>
      </div>
    </div>
  );
}
