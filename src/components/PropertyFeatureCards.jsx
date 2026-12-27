import { Users, CalendarDays, MapPin } from "lucide-react";
import { BathIcon, BedIcon, CarIcon, WalkIcon } from "./PropertyIcons.jsx";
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
          { label: "Bedrooms", icon: BedIcon, value: property.bedrooms },
          { label: "Bathrooms", icon: BathIcon, value: property.bathrooms },
          { label: "Max Guests", icon: Users, value: property.maxGuests ?? property.bedrooms },
        ],
        [
          { label: "Promenade", icon: WalkIcon, value: nearbyDistance(property.nearbyPlaces, "promenade") },
          { label: "Congress Center", icon: MapPin, value: nearbyDistance(property.nearbyPlaces, "congress") || property.distanceFromCityCenter },
        ],
        [
          { label: "Drive to Congress", icon: CarIcon, value: congressTravel(nearbyDistance(property.nearbyPlaces, "congress") || property.distanceFromCityCenter)?.drive },
          { label: "Walk to Congress", icon: WalkIcon, value: congressTravel(nearbyDistance(property.nearbyPlaces, "congress") || property.distanceFromCityCenter)?.walk },
        ],
      ]}
    />
  );
}
