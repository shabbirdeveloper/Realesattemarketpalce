/*
 * The client's own icon set ("Icon set.pdf", December 2026): line icons, 24 px grid, 1.5 px stroke.
 * The shapes are the exact lines of that PDF. Every property icon of the site comes from here.
 */
const BED = <path d="M5 9a2 2 0 1 0 4 0a2 2 0 1 0-4 0M22 17v-3H2M2 8v9M12 14h10v-2a3 3 0 0 0-3-3h-7z" />;
const BATH = <path d="M4 12h16a1 1 0 0 1 1 1v3a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4v-3a1 1 0 0 1 1-1zM6 12V5a2 2 0 0 1 2-2h3v2.25M4 21l1-1.5M20 21l-1-1.5" />;

export const SHAPES = {
  bed: BED,
  bath: BATH,
  ensuite: <><g transform="translate(.5 1.5) scale(.56)">{BED}</g><g transform="translate(10 10) scale(.56)">{BATH}</g><path d="M10 9.5L8.5 11" /></>,
  wc: <path d="M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM6.5 9L7 15l2-4l2 4l.5-6M17 10.5a1.5 1.5 0 0 0-3 0v3a1.5 1.5 0 0 0 3 0" />,
  floor: <path d="M22 5h-5v5h-5v5H7v5H2" />,
  lift: <path d="M5 5a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1zM10 10l2-2l2 2M10 14l2 2l2-2" />,
  mountain: <path d="M3 20h18L14.08 5.39a2.3 2.3 0 0 0-4.16 0zM7.5 11l2 2.5L12 11l2 3l2.5-2" />,
  walk: <path d="M11 5a2 2 0 1 0 4 0a2 2 0 1 0-4 0M7 21l3-4M16 21l-2-4l-3-3l1-6M6 12l2-3l4-1l3 3l3 1" />,
  car: <path d="M5 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0M15 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0M5 17H3v-6l2-5h9l4 5h1a2 2 0 0 1 2 2v4h-2M15 17H9M3 11h15M12 11V6" />,
  sofa: <path d="M4 11a2 2 0 0 1 2 2v1h12v-1a2 2 0 1 1 4 0v5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-5a2 2 0 0 1 2-2zM4 11V8a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v3M12 5v9" />,
  park: <path d="M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM10 16V8h2.67C13.4 8 14 8.9 14 10s-.6 2-1.33 2H10" />,
  wifi: <path d="M12 18h.01M9.17 15.17a4 4 0 0 1 5.66 0M6.34 12.34a8 8 0 0 1 11.32 0M3.51 9.52c4.69-4.69 12.29-4.69 17 0" />,
  fire: <path d="M12 10.94C14.33 7.63 12.17 3.12 11 2c0 3.4-2.23 5.3-3.67 6.71C5.9 10.11 5 12 5 14.29C5 18 8.13 21 12 21s7-3 7-6.71c0-1.71-1.23-4.4-2.33-5.58c-2.09 3.35-3.26 3.35-4.67 2.23z" />,
  guestbath: <><g transform="translate(1.5 1.5) scale(.8)">{BATH}</g><path d="M19 5v4M17 7h4" /></>,
};

/** 1.5 px on the 24 px grid as drawn; small signs get a stronger line so they stay readable. */
const make = (name) => {
  const Icon = ({ className = "h-6 w-6", strokeWidth, ...rest }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" className={className}
      strokeWidth={strokeWidth ?? (/(^|\s)h-(3|3\.5|4)(\s|$)/.test(className) ? 2 : 1.5)}
      role={rest["aria-label"] ? "img" : undefined} aria-hidden={rest["aria-label"] ? undefined : true} {...rest}>
      {SHAPES[name]}
    </svg>
  );
  Icon.displayName = `Icon(${name})`;
  return Icon;
};
export const BedIcon = make("bed");
export const BathIcon = make("bath");
export const EnsuiteIcon = make("ensuite");
export const WcIcon = make("wc");
export const FloorIcon = make("floor");
export const LiftIcon = make("lift");
export const MountainIcon = make("mountain");
export const WalkIcon = make("walk");
export const CarIcon = make("car");
export const SofaIcon = make("sofa");
export const ParkingIcon = make("park");
export const WifiIcon = make("wifi");
export const FireIcon = make("fire");
export const GuestBathIcon = make("guestbath");

/* The most exact word first: "guest bathroom" before "bathroom", "guest toilet" before "toilet". */
const WORDS = [
  [/en[\s-]?suite/i, EnsuiteIcon],
  [/guest\s*(bath|shower)|gästebad/i, GuestBathIcon],
  [/\bwc\b|toilet|powder room|restroom/i, WcIcon],
  [/wi-?fi|wlan|internet/i, WifiIcon],
  [/sauna|fire\s?place|chimney|cheminée|kamin|wood stove/i, FireIcon],
  [/mountain|alpine view|bergblick|bergsicht/i, MountainIcon],
  [/parking|garage|car\s?port|parkplatz/i, ParkingIcon],
  [/\blift\b|elevator|aufzug/i, LiftIcon],
  [/bath|shower|badezimmer|jacuzzi/i, BathIcon],
  [/living|lounge|sofa|wohnzimmer/i, SofaIcon],
  [/bed\s?room|\bbeds?\b|schlafzimmer|master suite/i, BedIcon],
  [/stairs|staircase|\bstor(e)?y|(ground|top|upper|first|second|third|\d(st|nd|rd|th)?) floor|floors\b/i, FloorIcon],
];
/** The icon for an amenity or a room name, or null when the set has none for it. */
export const iconForWord = (text) => WORDS.find(([re]) => re.test(text || ""))?.[1] || null;
