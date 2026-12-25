import { ServicePage, Top } from "../components/v35/ServiceParts.jsx";
import { useEnquire } from "../components/v35/Enquire.jsx";
import Ic from "../components/v35/Ic.jsx";
import { CONC, EVSV, MAILTO } from "../data/services.js";

export default function ContactPage() {
  const { enquire, ui } = useEnquire();
  const card = (ic, t, s, topic, gold) => (
    <button type="button" className={`ctcard ${gold ? "gold" : ""}`} onClick={() => enquire(topic)}><Ic n={ic} /><b>{t}</b><span>{s}</span></button>
  );
  return (
    <ServicePage title="Contact">
      <Top eye="Contact" h="Talk to us" p="Send your request. Only authentic requests receive an answer, and a mobile number is mandatory." />
      <div className="ctgrid">
        {card("bed", "Ask for a home", "Dates, people, town and budget", "Accommodation", true)}
        {card("hand", "Ask the concierge", "Drivers, chefs, security and planning", CONC[0][1])}
        {card("guests", "Plan an event", "Venues, speakers, media and badges", EVSV[0][1])}
        <a className="ctcard" href={`mailto:${MAILTO}`}><Ic n="mail" /><b>Write an email</b><span>{MAILTO}</span></a>
      </div>
      {ui}
    </ServicePage>
  );
}
