import { BedDouble, Bath, Users, CalendarDays, MapPin, Footprints, Car } from "lucide-react";
import SpecGrid, { nearbyDistance, congressTravel } from "./SpecGrid.jsx";

export default function PropertyFeatureCards({ property }) {
  return (
    <SpecGrid
      className="rounded-2xl shadow-soft"
      rows={[
        [
          { label: "Check-in", icon: CalendarDays, value: "16 Jan 2027" },
          { label: "Check-out", icon: CalendarDays, value: "23 Jan 2027" },
        ],
        [
          { label: "Bedrooms", icon: BedDouble, value: property.bedrooms },
          { label: "Bathrooms", icon: Bath, value: property.bathrooms },
          { label: "Max Guests", icon: Users, value: property.maxGuests ?? property.bedrooms },
        ],
        [
          (() => { const v = nearbyDistance(property.nearbyPlaces, "promenade"); return v ? { label: "Promenade", icon: Footprints, value: v } : null; })(),
          (() => { const v = nearbyDistance(property.nearbyPlaces, "congress") || property.distanceFromCityCenter; return v ? { label: "Congress Center", icon: MapPin, value: v } : null; })(),
        ],
        [
          (() => { const t = congressTravel(nearbyDistance(property.nearbyPlaces, "congress") || property.distanceFromCityCenter); return t ? { label: "Drive to Congress", icon: Car, value: t.drive } : null; })(),
          (() => { const t = congressTravel(nearbyDistance(property.nearbyPlaces, "congress") || property.distanceFromCityCenter); return t ? { label: "Walk to Congress", icon: Footprints, value: t.walk } : null; })(),
        ],
      ]}
    />
  );
}
