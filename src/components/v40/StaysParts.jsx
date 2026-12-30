import { Link } from "react-router-dom";
import { BedIcon } from "../PropertyIcons.jsx";
import { imgUrl } from "../../utils/media.js";
import { plural } from "../../utils/homes.js";
import { freeNow, fromText, kindsIn, sizeName, slugOf } from "../../utils/stays.js";

/** One card per size: a photo of a home in that group, how many, which kinds and the lowest price. */
export function GroupCard({ town, size, list, full }) {
  const p = list.find((x) => x.gallery?.length), free = list.filter(freeNow).length;
  return (
    <Link className="gcard" to={`/accommodations/${slugOf(town)}/${size}`}>
      <span className="gpic">{p ? <img src={imgUrl(p.gallery[0], 800)} alt="" loading="lazy" /> : <i aria-hidden="true"><BedIcon className="h-10 w-10" /></i>}<em>{plural(list.length, "home")}</em></span>
      <span className="gtx"><b>{sizeName(size)}</b><small>{kindsIn(list)}</small><small className="gline">{[free ? `${free} available now` : "Upon request", fromText(list, full)].filter(Boolean).join(" · ")}</small></span>
    </Link>
  );
}
export const RecBox = ({ onAsk }) => (
  <aside className="recbox"><div><h2>Not every home is shown here</h2><p>Some owners share their home only on request. Tell us your dates and how many people, and we suggest the homes that suit you.</p></div><button className="vbtn gold" type="button" onClick={onAsk}>Get recommendations</button></aside>
);
/** Opens the request form, already filled with the town and the size on the screen. */
export const askHomes = (enquire, town = "", size = "") => enquire("Accommodation", town
  ? `We are looking for a home in ${town}${size && size !== "ask" ? `: ${sizeName(size).toLowerCase()}` : ""}. Please also suggest homes that are not shown on the site.` : "Please suggest homes that suit us, also those that are not shown on the site.",
{ town: town || "Any", stay: size === "studio" ? "Studio" : size === "hotel" ? "Whole hotel" : "Any" });
