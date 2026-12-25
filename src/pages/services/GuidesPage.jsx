import { ServicePage, Top, AskBar } from "../../components/v35/ServiceParts.jsx";
import { useEnquire } from "../../components/v35/Enquire.jsx";
import Ic from "../../components/v35/Ic.jsx";
import { GUIDES } from "../../data/services.js";

export default function GuidesPage() {
  const { enquire, ui } = useEnquire();
  const jump = (i) => { const e = document.getElementById(`guide-${i}`); e?.focus({ preventScroll: true }); e?.scrollIntoView({ block: "start", behavior: "smooth" }); };
  return (
    <ServicePage title="Guides">
      <Top eye="Good to know" h="Guides" p="Short answers for the week in Davos." />
      <nav className="gnav" aria-label="Guides">{GUIDES.map(([t], i) => <button key={t} type="button" className="vpill" onClick={() => jump(i)}>{t}</button>)}</nav>
      {GUIDES.map(([t, ic, l], i) => (
        <section key={t} className="guide" id={`guide-${i}`} tabIndex={-1}>
          <div className="ghead"><i className="svci" aria-hidden="true"><Ic n={ic} /></i><h2>{t}</h2></div>
          <dl>{l.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
        </section>
      ))}
      <AskBar t="Did not find your answer?" p="Send us your question." b="Ask a question" onAsk={enquire} />
      {ui}
    </ServicePage>
  );
}
