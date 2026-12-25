import { createPortal } from "react-dom";
import Ic from "./Ic.jsx";
import { imgUrl } from "../../utils/media.js";
import { clearSelected } from "../../utils/selection.js";

/** The black bar at the bottom while properties are being selected. */
export default function SelectBar({ list, onSend, onOff }) {
  const n = list.length;
  return createPortal(
    <div className="v35">
      <div className="selbar" role="region" aria-label="Selected properties">
        <span className="cmpthumbs">{list.filter((p) => p.gallery?.[0]).slice(0, 4).map((p) => <img key={p.id} src={imgUrl(p.gallery[0], 200)} alt="" />)}</span>
        <b role="status">{n ? `${n} selected` : "Tap properties to select"}</b>
        {n > 0 && <button type="button" className="vtext" onClick={clearSelected}>Clear</button>}
        <button type="button" className="vbtn gold" disabled={!n} onClick={onSend}><Ic n="send" />Send offer</button>
        {onOff && <button type="button" className="vx" onClick={onOff} aria-label="Stop selecting"><Ic n="close" /></button>}
      </div>
    </div>,
    document.body
  );
}
