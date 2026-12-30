import Sheet from "../v35/Sheet.jsx";
import Ic from "../v35/Ic.jsx";
import { imgUrl } from "../../utils/media.js";
import { chf, n0, plural } from "../../utils/homes.js";
import { roomsText } from "../../utils/bookings.js";
import { bedOf, walkOf } from "../../utils/planNeed.js";
import { askRent } from "../../utils/clientRequest.js";

export const roomsOf = (p) => roomsText(n0(p.bedrooms), n0(p.bathrooms));

/** Choose another home instead of one that is taken or not wanted. */
export default function SwapSheet({ old, list, need = {}, full, onPick, onClose, busy }) {
  return (
    <Sheet title="Swap property" onClose={onClose}>
      <p className="vcount">Instead of {old.title} · {roomsOf(old)}. The closest match comes first.</p>
      {list.length ? <ul className="know acct acts-c">{list.slice(0, 60).map((p) => {
        const n = bedOf(p) - bedOf(old), w = walkOf(p), rent = full ? askRent(p, need) : null;
        return <li key={p.id}><button className="kr" type="button" disabled={busy} onClick={() => onPick(p)}>{p.gallery?.[0] ? <img src={imgUrl(p.gallery[0], 300)} alt="" /> : <span className="inpic" />}<span><b>{p.title}</b><small>{roomsOf(p)} · {n === 0 ? "same bedrooms" : n > 0 ? `+${plural(n, "bedroom")}` : `${plural(-n, "bedroom")} fewer`}{w != null ? ` · ${w} min walk` : ""}{rent ? ` · ${chf(rent)}` : ""}</small></span><em className="dtick"><Ic n="swap" /></em></button></li>;
      })}</ul> : <p>No other property is free.</p>}
      <div className="vsheet-foot"><span /><button className="vbtn" type="button" onClick={onClose}>Cancel</button></div>
    </Sheet>
  );
}
