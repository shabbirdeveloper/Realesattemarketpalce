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
          { label: "Promenade", icon: Footprints, value: nearbyDistance(property.nearbyPlaces, "promenade") },
          { label: "Congress Center", icon: MapPin, value: nearbyDistance(property.nearbyPlaces, "congress") || property.distanceFromCityCenter },
        ],
        [
          { label: "Drive to Congress", icon: Car, value: congressTravel(nearbyDistance(property.nearbyPlaces, "congress") || property.distanceFromCityCenter)?.drive },
          { label: "Walk to Congress", icon: Footprints, value: congressTravel(nearbyDistance(property.nearbyPlaces, "congress") || property.distanceFromCityCenter)?.walk },
        ],
      ]}
    />
  );
}
