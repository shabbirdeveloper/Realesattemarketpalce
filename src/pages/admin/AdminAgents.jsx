import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Pencil, Trash2, Plus, Star, AlertCircle, Check, Clock, KeyRound } from "lucide-react";
import ChangePasswordDialog from "../../components/admin/ChangePasswordDialog.jsx";
import { displayLogin } from "../../utils/username.js";
import {
  getAgents,
  deleteAgent,
  setAgentApproval,
  adminCreateAgent,
} from "../../services/agents.js";
import { useProperties } from "../../hooks/useProperties.js";
import { isSupabaseConfigured, supabase } from "../../lib/supabase.js";
import { loginEmail, isUsername } from "../../utils/username.js";
import LoginCountriesCard from "../../components/admin/LoginCountriesCard.jsx";


/** Admin creates a login (email+password). Optionally restricted to a
 *  hand-picked list of properties (e.g. show this partner only 10 units). */
function CreateAgentCard({ onCreated, open, setOpen }) {
  const { properties } = useProperties();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [restricted, setRestricted] = useState(true);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState([]); // [{id,title,code}]
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const hits = q.trim().length < 2 ? [] : properties
    .filter((p) => (`${p.title} ${p.propertyCode || ""} ${p.location || ""}`)
      .toLowerCase().includes(q.trim().toLowerCase()))
    .filter((p) => !picked.some((x) => x.id === p.id))
    .slice(0, 8);

  const submit = async (e) => {
    e.preventDefault();
    setMsg("");
    const login = email.trim();
    if (!login.includes("@") && !isUsername(login)) {
      setMsg("Username: 3–30 letters/numbers (dot, dash, underscore allowed), no spaces.");
      return;
    }
    setBusy(true);
    try {
      await adminCreateAgent({
        name, email: loginEmail(login), password, restricted,
        propertyIds: restricted ? picked.map((p) => p.id) : [],
      });
      setMsg(`✓ Agent "${name}" created — sign in with username "${login}" and the password you set.`);
      setName(""); setEmail(""); setPassword(""); setPicked([]);
      onCreated?.();
    } catch (err) {
      setMsg(err.message || "Could not create agent.");
    }
    setBusy(false);
  };

  return (
    <div id="create-agent" className={`card-luxe mb-6 scroll-mt-28 p-5 ${open ? "ring-2 ring-gold" : ""}`}>
      <button type="button" onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between text-left">
        <span>
          <span className="block font-serif text-lg font-bold text-charcoal">Create Agent Login</span>
          <span className="block text-xs text-charcoal/55">
            Make a username + password for an agent (e.g. a demo agent). Optionally limit them to chosen properties.
          </span>
        </span>
        <Plus className={`h-5 w-5 text-gold transition ${open ? "rotate-45" : ""}`} />
      </button>
      {open && (
        <form onSubmit={submit} className="mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input required value={name} onChange={(e) => setName(e.target.value)}
              placeholder="Name" className="field-luxe" />
            <input required value={email} onChange={(e) => setEmail(e.target.value.replace(/\s/g, ""))}
              autoCapitalize="none" placeholder="Username (e.g. demo1) — or an email" className="field-luxe" />
            <input required value={password} onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 6)" className="field-luxe" />
          </div>
          <label className="flex items-center gap-2 text-sm text-charcoal/75">
            <input type="checkbox" checked={restricted}
              onChange={(e) => setRestricted(e.target.checked)}
              className="h-4 w-4 accent-[#B8924A]" />
            Restricted — this agent only sees the properties picked below
          </label>
          {restricted && (
            <div>
              <input value={q} onChange={(e) => setQ(e.target.value)}
                placeholder="Search properties to allow (name, code, area)…"
                className="field-luxe" />
              {hits.length > 0 && (
                <div className="mt-1 overflow-hidden rounded-xl border border-charcoal/10 bg-white">
                  {hits.map((p) => (
                    <button type="button" key={p.id}
                      onClick={() => { setPicked((a) => [...a, { id: p.id, title: p.title, code: p.propertyCode }]); setQ(""); }}
                      className="block w-full px-3 py-2 text-left text-sm hover:bg-cloud">
                      {p.title} {p.propertyCode ? `· ${p.propertyCode}` : ""}
                    </button>
                  ))}
                </div>
              )}
              {picked.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {picked.map((p) => (
                    <span key={p.id}
                      className="flex items-center gap-1 rounded-full bg-gold/10 px-2.5 py-1 text-xs font-bold text-charcoal">
                      {p.title}
                      <button type="button"
                        onClick={() => setPicked((a) => a.filter((x) => x.id !== p.id))}
                        className="text-charcoal/50 hover:text-red-500">×</button>
                    </span>
                  ))}
                  <span className="px-1 py-1 text-xs text-charcoal/45">{picked.length} selected</span>
                </div>
              )}
            </div>
          )}
          {restricted && picked.length === 0 && (
            <p className="text-xs font-semibold text-gold">
              Pick at least one property above — or untick "Restricted" to let this agent see all properties.
            </p>
          )}
          {msg && <p className="text-sm font-semibold text-charcoal/70">{msg}</p>}
          <button disabled={busy || (restricted && picked.length === 0)}
            className="btn-gold px-6 py-2.5 text-sm disabled:opacity-50">
            {busy ? "Creating…" : "Create Agent"}
          </button>
        </form>
      )}
    </div>
  );
}

/** Admin: one login per vendor (EW, B, STP …) — they see only their own properties. */
function VendorLoginCard() {
  const { properties } = useProperties();
  const [open, setOpen] = useState(false);
  const [prefix, setPrefix] = useState("");
  const [name, setName] = useState("");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [existing, setExisting] = useState([]);

  const loadExisting = () =>
    supabase.from("vendors").select("vendor_prefix,name,created_at").order("vendor_prefix")
      .then(({ data }) => setExisting(data || []));
  useEffect(() => { if (open) loadExisting(); }, [open]);

  // every vendor found in the vendor codes, with how many properties it has
  const vendors = Object.entries(
    properties.reduce((m, p) => {
      const pre = String(p.vendorCode || "").split("-")[0].trim().toUpperCase();
      if (pre) m[pre] = (m[pre] || 0) + 1;
      return m;
    }, {})
  ).sort((a, b) => a[0].localeCompare(b[0]));

  const submit = async (e) => {
    e.preventDefault();
    setMsg("");
    const l = login.trim();
    if (!prefix) { setMsg("Choose the vendor first."); return; }
    if (!l.includes("@") && !isUsername(l)) {
      setMsg("Username: 3–30 letters/numbers (dot, dash, underscore allowed), no spaces.");
      return;
    }
    setBusy(true);
    try {
      await adminCreateAgent({
        kind: "vendor", vendorPrefix: prefix,
        name: name || prefix, email: loginEmail(l), password,
      });
      setMsg(`✓ Vendor login for ${prefix} created — sign in at /vendor/login with "${l}".`);
      setLogin(""); setPassword(""); setName("");
      loadExisting();
    } catch (err) {
      setMsg(err.message || "Could not create vendor login.");
    }
    setBusy(false);
  };

  return (
    <div id="create-vendor" className={`card-luxe mb-6 scroll-mt-28 p-5 ${open ? "ring-2 ring-gold" : ""}`}>
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between text-left">
        <span>
          <span className="block font-serif text-lg font-bold text-charcoal">Create Vendor Login</span>
          <span className="block text-xs text-charcoal/55">
            A separate login per vendor (EW, B, STP …). The vendor sees only its own properties, their status and bookings.
          </span>
        </span>
        <Plus className={`h-5 w-5 text-gold transition ${open ? "rotate-45" : ""}`} />
      </button>
      {open && (
        <form onSubmit={submit} className="mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select required value={prefix} onChange={(e) => { setPrefix(e.target.value); if (!name) setName(e.target.value); }} className="field-luxe">
              <option value="">Vendor…</option>
              {vendors.map(([v, n]) => <option key={v} value={v}>{v} — {n} properties</option>)}
            </select>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Display name (e.g. EW Rentals)" className="field-luxe" />
            <input required value={login} onChange={(e) => setLogin(e.target.value.replace(/\s/g, ""))}
              autoCapitalize="none" placeholder="Username (e.g. vendor-ew)" className="field-luxe" />
            <input required value={password} onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 6)" className="field-luxe" />
          </div>
          {msg && <p className="text-sm font-semibold text-charcoal/70">{msg}</p>}
          <button disabled={busy} className="btn-gold px-6 py-2.5 text-sm disabled:opacity-50">
            {busy ? "Creating…" : "Create Vendor Login"}
          </button>
          {existing.length > 0 && (
            <div className="border-t border-charcoal/[0.06] pt-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-charcoal/50">Existing vendor logins</p>
              <div className="flex flex-wrap gap-2">
                {existing.map((v, i) => (
                  <span key={i} className="rounded-full bg-cloud px-3 py-1 text-xs font-semibold">
                    <b className="mr-1 rounded bg-charcoal px-1.5 text-white">{v.vendor_prefix}</b>{v.name}
                  </span>
                ))}
              </div>
            </div>
          )}
        </form>
      )}
    </div>
  );
}

export default function AdminAgents() {
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  const load = () => {
    setLoading(true);
    getAgents()
      .then(setAgents)
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const handleDelete = async (a) => {
    if (!window.confirm(`Delete agent "${a.name}"?`)) return;
    setBusyId(a.id);
    try {
      await deleteAgent(a.id);
      setAgents((prev) => prev.filter((x) => x.id !== a.id));
    } catch (e) {
      alert(e.message || "Delete failed.");
    } finally {
      setBusyId(null);
    }
  };

  const toggleApproval = async (a) => {
    setBusyId(a.id);
    try {
      await setAgentApproval(a.id, !a.approved);
      setAgents((prev) =>
        prev.map((x) => (x.id === a.id ? { ...x, approved: !a.approved } : x))
      );
    } catch (e) {
      alert(e.message || "Update failed.");
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = agents.filter((a) => !a.approved).length;
  const [pwFor, setPwFor] = useState(null); // agent whose password is being changed
  const [createOpen, setCreateOpen] = useState(false);
  const openCreate = () => {
    setCreateOpen(true);
    setTimeout(() => document.getElementById("create-agent")?.scrollIntoView({ behavior: "smooth" }), 50);
  };

  return (
    <div>
      {pwFor && (
        <ChangePasswordDialog
          userId={pwFor.userId}
          agentId={pwFor.id}
          email={pwFor.email}
          name={pwFor.name}
          login={displayLogin(pwFor.email)}
          onClose={() => setPwFor(null)}
        />
      )}
      <CreateAgentCard onCreated={load} open={createOpen} setOpen={setCreateOpen} />
      <VendorLoginCard />
      <LoginCountriesCard />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-charcoal">Agents</h1>
          <p className="text-sm text-charcoal/55">
            {agents.length} {agents.length === 1 ? "agent" : "agents"}
            {pendingCount > 0 && (
              <span className="ml-2 rounded-full bg-gold/10 px-2 py-0.5 text-xs font-semibold text-gold">
                {pendingCount} pending approval
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={openCreate} className="btn-gold">
            <Plus className="h-4 w-4" />
            Create Agent Login
          </button>
          <Link to="/admin/agents/new" className="btn-outline">
            Agent Profile Only
          </Link>
        </div>
      </div>

      {!isSupabaseConfigured && (
        <div className="mb-6 flex items-start gap-2 rounded-xl bg-gold/10 px-4 py-3 text-sm text-gold">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          Read-only preview using sample agents. Connect Supabase (.env) to
          register and manage agents.
        </div>
      )}

      {loading ? (
        <p className="text-charcoal/50">Loading…</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {agents.map((a) => (
            <div key={a.id || a.email} className="card-luxe overflow-hidden">
              <div className="flex items-center gap-4 p-5">
                <img
                  src={a.avatar}
                  alt={a.name}
                  className="h-14 w-14 rounded-xl object-cover"
                />
                <div className="min-w-0">
                  <h3 className="truncate font-semibold text-charcoal">
                    {a.name}
                  </h3>
                  <p className="truncate text-sm text-gold">{a.designation}</p>
                  <div className="mt-0.5 flex items-center gap-1 text-xs text-charcoal/45">
                    <Star className="h-3 w-3 fill-gold text-gold" />
                    {a.rating} · {a.reviews} reviews
                  </div>
                </div>
              </div>

              {/* Approval status */}
              <div className="px-5">
                {a.approved ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-700">
                    <Check className="h-3 w-3" /> Approved
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-gold/10 px-2.5 py-1 text-xs font-semibold text-gold">
                    <Clock className="h-3 w-3" /> Pending
                  </span>
                )}
              </div>

              <div className="mt-3 flex gap-2 border-t border-charcoal/[0.06] p-3">
                {isSupabaseConfigured && (
                  <button
                    onClick={() => toggleApproval(a)}
                    disabled={busyId === a.id}
                    className={`flex-1 rounded-full py-2 text-sm font-medium transition disabled:opacity-40 ${
                      a.approved
                        ? "border border-charcoal/10 text-charcoal hover:border-red-400 hover:text-red-600"
                        : "bg-charcoal text-white hover:bg-gold"
                    }`}
                  >
                    {a.approved ? "Revoke" : "Approve"}
                  </button>
                )}
                {(a.userId || a.email) && isSupabaseConfigured && (
                  <button
                    type="button"
                    onClick={() => setPwFor(a)}
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-charcoal/10 text-charcoal transition hover:border-gold hover:text-gold"
                    aria-label="Change password"
                    title="Change password"
                  >
                    <KeyRound className="h-4 w-4" />
                  </button>
                )}
                <Link
                  to={`/admin/agents/${a.id}/edit`}
                  className={`flex h-10 w-10 items-center justify-center rounded-full border border-charcoal/10 text-charcoal transition hover:border-gold hover:text-gold ${
                    !isSupabaseConfigured ? "pointer-events-none opacity-40" : ""
                  }`}
                  aria-label="Edit"
                >
                  <Pencil className="h-4 w-4" />
                </Link>
                <button
                  onClick={() => handleDelete(a)}
                  disabled={busyId === a.id || !isSupabaseConfigured}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-charcoal/10 text-charcoal transition hover:border-red-500 hover:text-red-600 disabled:opacity-40"
                  aria-label="Delete"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
