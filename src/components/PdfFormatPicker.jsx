import { useCallback, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

/**
 * "Which PDF?" — Landscape (A4) or Portrait (mobile).
 * Usage:
 *   const [pickFormat, pickerUi] = usePdfFormat();
 *   const fmt = await pickFormat();   // "landscape" | "portrait" | null (cancelled)
 *   …render {pickerUi} somewhere in the component.
 */
export function usePdfFormat() {
  const [req, setReq] = useState(null); // { resolve, title }
  const pick = useCallback((title) => new Promise((resolve) => setReq({ resolve, title })), []);
  const done = (v) => { req?.resolve(v); setReq(null); };
  const ui = req
    ? createPortal(<PdfFormatDialog title={req.title} onPick={done} />, document.body)
    : null;
  return [pick, ui];
}

function Shape({ portrait }) {
  return (
    <span
      className={`block rounded-[4px] border-2 border-current ${portrait ? "h-12 w-7" : "h-8 w-11"}`}
      aria-hidden="true"
    >
      <span className={`m-[3px] block rounded-[2px] bg-current opacity-25 ${portrait ? "h-6" : "h-3"}`} />
    </span>
  );
}

function PdfFormatDialog({ title, onPick }) {
  const Opt = ({ value, label, hint, portrait }) => (
    <button
      type="button"
      onClick={() => onPick(value)}
      className="flex flex-1 flex-col items-center gap-3 rounded-2xl border border-charcoal/10 bg-white px-4 py-5 text-charcoal transition hover:border-gold hover:text-gold"
    >
      <span className="grid h-14 place-items-center"><Shape portrait={portrait} /></span>
      <span className="text-sm font-bold">{label}</span>
      <span className="-mt-2 text-[11px] text-charcoal/50">{hint}</span>
    </button>
  );
  return (
    <div
      data-keep-search
      className="fixed inset-0 z-[95] flex items-end justify-center bg-charcoal/50 p-3 sm:items-center"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onPick(null); }}
    >
      <div className="w-full max-w-sm overflow-hidden rounded-2xl bg-cloud shadow-lift">
        <div className="flex items-center justify-between border-b border-charcoal/[0.06] px-5 py-4">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-charcoal">Download PDF</h3>
            {title && <p className="truncate text-xs text-charcoal/55">{title}</p>}
          </div>
          <button type="button" onClick={() => onPick(null)} aria-label="Close">
            <X className="h-5 w-5 text-charcoal/50" />
          </button>
        </div>
        <div className="flex gap-3 p-4">
          <Opt value="landscape" label="Landscape" hint="A4 · desktop / print" />
          <Opt value="portrait" label="Portrait" hint="Mobile · phone screen" portrait />
        </div>
      </div>
    </div>
  );
}
