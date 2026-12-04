import { Link } from "react-router-dom";
import { Lock } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";

/** true => user may see full property details (admin or approved agent) */
export function useFullAccess() {
  const { role, agent, loading } = useAuth();
  const full =
    role === "admin" ||
    role === "vendor" || // vendors only ever receive their OWN properties (database rule)
    (role === "agent" && agent?.approved && !agent?.suspended_at);
  return { full, loading, role };
}

/** Premium locked-content panel shown to guests / pending agents. */
export default function AgentLock({ title = "Private — sign in to continue" }) {
  const { role } = useAuth();
  const pending = role === "agent";
  return (
    <div className="card-luxe flex flex-col items-center p-10 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gold/10">
        <Lock className="h-8 w-8 text-gold" />
      </span>
      <h3 className="mt-5 font-serif text-xl font-bold text-charcoal">{title}</h3>
      {pending ? (
        <p className="mt-3 max-w-md text-sm leading-relaxed text-charcoal/60">
          Your agent registration is awaiting administrator approval. Full
          property details, pricing and delegation booking unlock once approved.
        </p>
      ) : (
        <>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-charcoal/60">
            Rebook is private. Properties, photos and prices are only for
            invited agents and the admin team.
          </p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row">
            <Link to="/agent/login" className="btn-gold px-8 py-3">Sign In</Link>
          </div>
        </>
      )}
    </div>
  );
}
