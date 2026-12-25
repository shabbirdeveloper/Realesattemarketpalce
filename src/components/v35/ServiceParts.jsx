import { useEffect } from "react";
import { Link } from "react-router-dom";
import Ic from "./Ic.jsx";

/* Parts shared by the service pages (v35). */

export function ServicePage({ title, children, className = "" }) {
  useEffect(() => { const t = document.title; document.title = `${title} · Rebook`; return () => { document.title = t; }; }, [title]);
  return <div className="v35 svpage"><section className={`mx-auto w-full max-w-[1288px] px-5 pb-16 pt-8 md:px-6 md:pb-24 md:pt-12 ${className}`}>{children}</section></div>;
}
export const Top = ({ eye, h, p, children }) => (
  <div className="svtop"><div><p className="veyebrow">{eye}</p><h1>{h}</h1><p className="vlead">{p}</p></div>{children}</div>
);
export const AskBar = ({ t, p, b = "Send a request", onAsk }) => (
  <div className="svask"><div><h2>{t}</h2><p>{p}</p></div><button type="button" className="vbtn gold" onClick={() => onAsk("Something else")}>{b}</button></div>
);
export const ServiceCard = ({ s, onAsk }) => (
  <article className="svc" id={`svc-${s[0]}`}>
    <i className="svci" aria-hidden="true"><Ic n={s[2]} /></i>
    <h3>{s[1]}</h3><p>{s[3]}</p>
    <ul className="vticks">{s[5].map((x) => <li key={x}>{x}</li>)}</ul>
    <button type="button" className="vbtn soft" onClick={() => onAsk(s[1])}>Enquire</button>
  </article>
);

export const SERVICE_LINKS = [
  ["/accommodations", "bed", "Accommodations", "By town and kind"],
  ["/concierge", "hand", "VIP Concierge", "Drivers, chefs, security"],
  ["/events", "guests", "Events", "Host, speak, be seen"],
  ["/calendar", "cal", "Calendar", "What’s on that week"],
  ["/guides", "book", "Guides", "Good to know"],
  ["/contact", "mail", "Contact", "Send a request"],
];
/** The services in one row under the search on the start page. */
export function ServiceRow() {
  return (
    <div className="v35 svrowwrap">
      <nav className="svrow mx-auto w-full max-w-[1288px] md:px-6" aria-label="Services">
        {SERVICE_LINKS.map(([to, ic, t, s]) => <Link key={to} to={to}><i aria-hidden="true"><Ic n={ic} /></i><span><b>{t}</b><small>{s}</small></span></Link>)}
      </nav>
    </div>
  );
}
