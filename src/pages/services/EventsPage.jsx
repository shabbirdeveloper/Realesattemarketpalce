import { Link } from "react-router-dom";
import { ServicePage, Top, ServiceCard, AskBar } from "../../components/v35/ServiceParts.jsx";
import { useEnquire } from "../../components/v35/Enquire.jsx";
import Ic from "../../components/v35/Ic.jsx";
import { EVSV, VENUES, STEPS3, FAQE } from "../../data/services.js";

export default function EventsPage() {
  const { enquire, ui } = useEnquire();
  return (
    <ServicePage title="Events">
      <Top eye="Services" h="Events in Davos" p="Host your own, speak at the right one, or be seen by the right people.">
        <Link className="vbtn soft" to="/calendar"><Ic n="cal" />What’s on that week</Link>
      </Top>
      <div className="svgrid">{EVSV.map((s) => <ServiceCard key={s[0]} s={s} onAsk={enquire} />)}</div>
      <h2 className="svh">Where events are held</h2>
      <ul className="venues">
        {VENUES.map(([t, p]) => <li key={t}><div><b>{t}</b><span>{p}</span></div><button type="button" className="vpill" onClick={() => enquire(EVSV[0][1], `Space: ${t}`)}>Ask for this space</button></li>)}
      </ul>
      <h2 className="svh">How planning works</h2>
      <ol className="svsteps">{STEPS3.map(([t, p], i) => <li key={t}><i>{i + 1}</i><b>{t}</b><span>{p}</span></li>)}</ol>
      <h2 className="svh">Common questions</h2>
      <div className="svfaq">{FAQE.map(([q, a]) => <details key={q}><summary>{q}<Ic n="next" /></summary><p>{a}</p></details>)}</div>
      <AskBar t="Planning something for January 2027?" p="Tell us the idea. We answer with what is still possible." onAsk={enquire} />
      {ui}
    </ServicePage>
  );
}
