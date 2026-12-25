import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Ic from "./Ic.jsx";

/** The v35 sheet: from below on phones, centred on wider screens. Esc or a tap outside closes it. */
export default function Sheet({ title, onClose, children, className = "", label }) {
  const box = useRef(null);
  useEffect(() => {
    const before = document.activeElement;
    const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    document.addEventListener("keydown", key);
    const y = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = y;
      before?.focus?.({ preventScroll: true });
    };
  }, [onClose]);
  return createPortal(
    <div data-keep-search className="v35 vsheetwrap" onMouseDown={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}
      onClick={(e) => e.stopPropagation()}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={label || title} className={`vsheet ${className}`}>
        <div className="vshead">
          <h2>{title}</h2>
          <button type="button" className="vx" onClick={onClose} aria-label="Close"><Ic n="close" /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}
