import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Briefcase } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { listDelegations } from "../services/booking.js";

/** Delegation basket icon in the public navbar — approved agents only. */
export default function NavbarBasket() {
  const { role, agent } = useAuth();
  const [count, setCount] = useState(0);

  const approved = role === "agent" && agent?.approved && !agent?.suspended_at;

  useEffect(() => {
    if (!approved) return;
    const load = () =>
      listDelegations(agent.id)
        .then((ds) =>
          setCount(
            ds.reduce(
              (s, d) =>
                s + (d.delegation_items || []).filter((i) => i.status === "selected").length,
              0
            )
          )
        )
        .catch(() => {});
    load();
    window.addEventListener("basket-changed", load);
    const t = setInterval(load, 60000);
    return () => { window.removeEventListener("basket-changed", load); clearInterval(t); };
  }, [approved, agent?.id]);

  if (!approved) return null;

  const active = localStorage.getItem("sp_active_delegation");
  const to = active ? `/agent/delegations/${active}` : "/agent/delegations";

  return (
    <Link to={to} aria-label="Delegation basket"
      className="relative flex h-10 w-10 items-center justify-center rounded-xl text-charcoal/70 transition hover:bg-cloud hover:text-gold">
      <img src="/delegation-icon2.png" alt="Delegations" className="h-6 w-6 object-contain" />
      {count > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold text-white">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
