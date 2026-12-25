import { ServicePage, Top, ServiceCard, AskBar } from "../../components/v35/ServiceParts.jsx";
import { useEnquire } from "../../components/v35/Enquire.jsx";
import { CONC } from "../../data/services.js";

export default function ConciergePage() {
  const { enquire, ui } = useEnquire();
  return (
    <ServicePage title="VIP Concierge">
      <Top eye="Services" h="VIP Concierge" p="Everything around your stay in Davos, arranged by one team." />
      <div className="svgrid two">{CONC.map((s) => <ServiceCard key={s[0]} s={s} onAsk={enquire} />)}</div>
      <AskBar t="Something not on the list?" p="Ask. If it can be done in Davos that week, we find a way." onAsk={enquire} />
      {ui}
    </ServicePage>
  );
}
