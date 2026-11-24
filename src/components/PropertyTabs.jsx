import { displayAddress } from "../utils/address.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useState } from "react";
import AmenitiesGrid from "./AmenitiesGrid.jsx";
import NearbyPlaces from "./NearbyPlaces.jsx";
import PropertyHighlights from "./PropertyHighlights.jsx";

const tabs = [
  "Amenities",
  "Location",
  "Nearby Places",
  "Highlights",
];

export default function PropertyTabs({ property }) {
  const { role } = useAuth();
  const [active, setActive] = useState("Amenities");

  return (
    <div className="card-luxe p-6 sm:p-8">
      {/* Tab nav */}
      <div className="no-scrollbar -mx-1 mb-8 flex gap-2 overflow-x-auto border-b border-charcoal/[0.06] pb-px">
        {tabs.map((t) => (
          <button
            key={t}
            onClick={() => setActive(t)}
            className={`relative whitespace-nowrap px-4 py-3 text-sm font-medium transition ${
              active === t
                ? "text-charcoal"
                : "text-charcoal/45 hover:text-charcoal"
            }`}
          >
            {t}
            {active === t && (
              <span className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-gold" />
            )}
          </button>
        ))}
      </div>

      {/* Panels */}
      {active === "Amenities" && (
        <div className="animate-fadeUp">
          <AmenitiesGrid amenities={property.amenities} />
        </div>
      )}

      {active === "Location" && (
        <div className="space-y-5 animate-fadeUp">
          <p className="leading-relaxed text-charcoal/70">
            Located at{" "}
            <span className="font-medium text-charcoal">
              {displayAddress(property.address, role === "admin")}
            </span>
            , this property enjoys an enviable position in {property.location},
            just {property.distanceFromCityCenter} from the city center with
            excellent access to transport, schools, and amenities.
          </p>
          <div className="relative h-72 overflow-hidden rounded-2xl border border-charcoal/[0.06]">
            <iframe
              title="Map"
              className="h-full w-full grayscale-[0.2]"
              loading="lazy"
              src={`https://maps.google.com/maps?q=${encodeURIComponent(
                displayAddress(property.address, role === "admin") || `${property.location}, Switzerland`
              )}&z=16&output=embed`}
            />
          </div>
        </div>
      )}

      {active === "Nearby Places" && (
        <div className="animate-fadeUp">
          <NearbyPlaces places={property.nearbyPlaces} />
        </div>
      )}

      {active === "Highlights" && (
        <div className="animate-fadeUp">
          <PropertyHighlights highlights={property.highlights} />
        </div>
      )}
    </div>
  );
}
