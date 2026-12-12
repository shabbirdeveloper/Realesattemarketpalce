import { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import { supabase, isSupabaseConfigured } from "../lib/supabase.js";

/**
 * Auth with roles.
 *  - role: "admin" | "agent" | null
 *  - agent: the agent's own record (id, approved, ...) when role === "agent"
 * Admins and agents are separate accounts distinguished by their profile role.
 */
const AuthContext = createContext(null);

/** True when this browser already holds a saved role for this user. */
function hasSavedAuth(uid) {
  try {
    return Boolean(localStorage.getItem(`rb_auth_v1_${uid}`));
  } catch {
    return false;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState(null);
  const [agent, setAgent] = useState(null);
  const [vendor, setVendor] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadRole = useCallback(async (sessionUser) => {
    if (!sessionUser) {
      setRole(null);
      setAgent(null);
      setVendor(null);
      setProfile(null);
      return;
    }
    const uid = sessionUser.id;
    // 1) instant: last known role/profile/agent from this browser
    const key = `rb_auth_v1_${uid}`;
    try {
      const c = JSON.parse(localStorage.getItem(key) || "null");
      if (c) { setRole(c.role); setProfile(c.profile); setAgent(c.agent); setVendor(c.vendor); }
    } catch { /* ignore */ }

    // 2) fresh copy — profile, agent row and vendor row fetched in PARALLEL
    const [{ data: prof }, { data: agentRow }, { data: v }] = await Promise.all([
      supabase.from("profiles").select("role, full_name, avatar").eq("id", uid).maybeSingle(),
      supabase.from("agents").select("*").eq("user_id", uid).maybeSingle(),
      supabase.from("vendors").select("vendor_prefix, name").eq("user_id", uid).maybeSingle(),
    ]);
    const r = prof?.role || "agent";
    const prf = prof
      ? { fullName: prof.full_name || "", avatar: prof.avatar || "" }
      : { fullName: "", avatar: "" };

    let ag = null;
    let vd = null;
    if (r === "agent") {
      ag = agentRow || null;
      // Restricted agents only see their assigned properties
      if (ag?.restricted) {
        const { data: allowed } = await supabase
          .from("agent_allowed_properties")
          .select("property_id")
          .eq("agent_id", ag.id);
        ag = { ...ag, allowedPropertyIds: (allowed || []).map((x) => x.property_id) };
      }
    } else if (r === "vendor") {
      // Vendor login: which vendor prefix (EW, STP …) this account belongs to
      vd = v ? { prefix: v.vendor_prefix, name: v.name || v.vendor_prefix } : null;
    }
    setRole(r);
    setProfile(prf);
    setAgent(ag);
    setVendor(vd);
    try { localStorage.setItem(key, JSON.stringify({ role: r, profile: prf, agent: ag, vendor: vd })); } catch { /* full */ }
  }, []);
  const loadedFor = useRef(null); // user id whose role is already loaded

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    let active = true;
    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!active) return;
        const u = data.session?.user ?? null;
        setUser(u);
        loadedFor.current = u?.id || null;
        // Returning user with a saved role on this device: open the page now
        // and refresh the role quietly in the background (data access is
        // still enforced by the database rules, not by this saved copy).
        if (u && hasSavedAuth(u.id)) setLoading(false);
        await loadRole(u);
      })
      .catch((err) => {
        // eslint-disable-next-line no-console
        console.error("Auth init failed:", err);
      })
      // Always end the loading state, even if the role lookup failed —
      // otherwise every guarded page stays on "Loading…" forever.
      .finally(() => {
        if (active) setLoading(false);
      });

    // IMPORTANT: this callback must NOT await any Supabase call.
    // supabase-js runs it while holding its auth lock (e.g. during the token
    // refresh on page load). Awaiting a query here waits for that same lock,
    // which deadlocks every Supabase request and leaves pages stuck on
    // "Loading…". So the role reload is deferred until the callback returns.
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      const u = session?.user ?? null;
      setUser(u);
      // token refresh / tab focus for the SAME user → nothing to reload
      if ((u?.id || null) === loadedFor.current) return;
      loadedFor.current = u?.id || null;
      setTimeout(() => {
        if (!active) return;
        loadRole(u).catch((err) => {
          // eslint-disable-next-line no-console
          console.error("Role reload failed:", err);
        });
      }, 0);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadRole]);

  const signIn = async (email, password) => {
    if (!isSupabaseConfigured)
      throw new Error("Supabase is not configured. Add keys to .env.");
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;
    loadedFor.current = data.user?.id || null;
    await loadRole(data.user);
    return data.user;
  };

  const signUpAgent = async ({
    email,
    password,
    name,
    designation,
    phone,
    whatsapp,
  }) => {
    if (!isSupabaseConfigured)
      throw new Error("Supabase is not configured. Add keys to .env.");
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { role: "agent", name, designation, phone, whatsapp },
      },
    });
    if (error) throw error;

    // Safety net: create the profile + agent record from the app, so the agent
    // always shows up for admin approval even if the DB trigger isn't present.
    // (Requires a session, i.e. "Confirm email" turned off in Supabase.)
    if (data.user && data.session) {
      try {
        await supabase
          .from("profiles")
          .upsert({ id: data.user.id, role: "agent" }, {
            onConflict: "id",
            ignoreDuplicates: true,
          });
        await supabase.from("agents").upsert(
          {
            user_id: data.user.id,
            name,
            designation,
            email,
            phone,
            whatsapp,
            approved: false,
          },
          { onConflict: "email", ignoreDuplicates: true }
        );
      } catch {
        /* the DB trigger / backfill will cover it */
      }
    }
    return data;
  };

  const resetPassword = async (email) => {
    if (!isSupabaseConfigured)
      throw new Error("Supabase is not configured. Add keys to .env.");
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) throw error;
  };

  const updatePassword = async (newPassword) => {
    if (!isSupabaseConfigured)
      throw new Error("Supabase is not configured. Add keys to .env.");
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
  };

  const signUpCustomer = async ({ email, password, fullName }) => {
    if (!isSupabaseConfigured)
      throw new Error("Supabase is not configured. Add keys to .env.");
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { role: "customer", name: fullName } },
    });
    if (error) throw error;
    if (data.user && data.session) {
      try {
        await supabase
          .from("profiles")
          .upsert(
            { id: data.user.id, role: "customer", full_name: fullName },
            { onConflict: "id" }
          );
      } catch {
        /* trigger covers profile creation */
      }
    }
    return data;
  };

  const updateMyProfile = async ({ fullName, avatar }) => {
    if (!isSupabaseConfigured || !user) return;
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: fullName, avatar })
      .eq("id", user.id);
    if (error) throw error;
    setProfile({ fullName, avatar });
  };

  const refreshAgent = useCallback(async () => {
    if (user) await loadRole(user);
  }, [user, loadRole]);

  const signOut = async () => {
    if (isSupabaseConfigured) await supabase.auth.signOut();
    // forget the saved property list on this device
    try {
      Object.keys(localStorage).filter((k) => (k.startsWith("rb_props_v1_") || k.startsWith("rb_auth_v1_") || k.startsWith("rb_dash_v1_"))).forEach((k) => localStorage.removeItem(k));
    } catch { /* ignore */ }
    setUser(null);
    setRole(null);
    setAgent(null);
    setVendor(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        agent,
        vendor,
        profile,
        loading,
        signIn,
        signUpAgent,
        signUpCustomer,
        updateMyProfile,
        signOut,
        refreshAgent,
        resetPassword,
        updatePassword,
        isAdmin: role === "admin",
        isAgent: role === "agent",
        isCustomer: role === "customer",
        isConfigured: isSupabaseConfigured,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}
