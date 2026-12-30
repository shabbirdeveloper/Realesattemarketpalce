import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Ic from "../v35/Ic.jsx";

/** The small (i) next to a heading: hover, focus or tap shows the text. */
export function Tip({ text, label = "More information" }) {
  const btn = useRef(null), id = useId(), [at, setAt] = useState(null);
  const show = () => { const r = btn.current?.getBoundingClientRect(); if (r) setAt({ x: Math.min(Math.max(r.left + r.width / 2, 150), window.innerWidth - 150), y: r.bottom + 8, up: r.bottom > window.innerHeight - 130 ? r.top - 8 : 0 }); };
  useEffect(() => {
    if (!at) return undefined;
    const off = () => setAt(null), key = (e) => { if (e.key === "Escape") off(); };
    window.addEventListener("scroll", off, true); window.addEventListener("keydown", key);
    return () => { window.removeEventListener("scroll", off, true); window.removeEventListener("keydown", key); };
  }, [at]);
  if (!text) return null;
  return (
    <>
      <button ref={btn} type="button" className={`tip ${at ? "on" : ""}`} aria-label={`${label}: ${text}`} aria-describedby={at ? id : undefined}
        onMouseEnter={show} onMouseLeave={() => setAt(null)} onFocus={show} onBlur={() => setAt(null)} onClick={(e) => { e.preventDefault(); e.stopPropagation(); show(); }}><Ic n="tip" /></button>
      {at && createPortal(<div id={id} role="tooltip" className="v35 tipbox" style={at.up ? { left: at.x, bottom: window.innerHeight - at.up } : { left: at.x, top: at.y }}>{text}</div>, document.body)}
    </>
  );
}

/** [before, bold, after] */
export const Say = ({ parts }) => <>{parts?.[0]}{parts?.[1] && <b>{parts[1]}</b>}{parts?.[2]}</>;
