import { EnsuiteIcon } from "./PropertyIcons.jsx";
import { Ed, useInline } from "./admin/InlineEditor.jsx";
import { FLOORS_OPTIONS, FLOOR_OPTIONS, checkEnsuite, ensuiteText, floorFact, floorKind, floorName, floorsName, withValue } from "../utils/rooms.js";

/** En-suite count under the bathrooms: small text; a field while the page is edited. Nothing when not entered. */
export function EnsuiteLine({ property, className = "" }) {
  const c = useInline(), text = ensuiteText(property);
  if (c?.on) return (
    <span className={`mt-1 flex items-center gap-1.5 ${className}`}>
      <span>En-suite</span><Ed k="ensuiteBathrooms" as="number" label="En-suite bathrooms" placeholder="–" className="w-12 text-center !text-[15px]" />
    </span>
  );
  return text ? <span className={`flex items-center gap-1.5 ${className}`}><EnsuiteIcon className="h-[26px] w-[26px] flex-none" strokeWidth={1.8} />{text}</span> : null;
}

/** Floor of an apartment or number of floors of a house, as the type says. render(label, value) places it in the layout. */
export function FloorPlace({ property, className = "", render }) {
  const c = useInline(), kind = floorKind(c?.on ? c.draft.propertyType : property.propertyType), fact = floorFact(property);
  if (c?.on) {
    if (!kind) return null;
    const k = kind === "floor" ? "floorNumber" : "numberOfFloors", v = c.draft[k];
    return render(kind === "floor" ? "Floor" : "Number of Floors", <Ed k={k} as="select" empty="Not set" label={kind === "floor" ? "Floor" : "Number of Floors"} options={kind === "floor" ? withValue(FLOOR_OPTIONS, v, floorName) : withValue(FLOORS_OPTIONS, v, floorsName)} className={className} />);
  }
  return fact ? render(fact.label, fact.value) : null;
}

/** The select of the form and of the property table (outside the inline editor). */
export function FloorSelect({ type, floorNumber, numberOfFloors, onChange, ...rest }) {
  const kind = floorKind(type); if (!kind) return null;
  const v = kind === "floor" ? floorNumber : numberOfFloors, list = kind === "floor" ? withValue(FLOOR_OPTIONS, v, floorName) : withValue(FLOORS_OPTIONS, v, floorsName);
  return <select {...rest} value={v ?? ""} onChange={(e) => onChange(kind === "floor" ? "floorNumber" : "numberOfFloors", e.target.value === "" ? null : Number(e.target.value))}><option value="">Not set</option>{list.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>;
}
export { checkEnsuite };
