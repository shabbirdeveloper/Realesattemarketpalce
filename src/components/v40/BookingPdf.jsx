import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Sheet from "../v35/Sheet.jsx";
import { ContractPages, InvoicePages, facts, qrBill } from "./ContractPaper.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { stateOf } from "../../utils/bookings.js";

const PICT = { por: ["Portrait", "Upright A4, best for phones and printing", "M9 8h6M9 11h6M9 14h4", [6, 3, 12, 18]], land: ["Landscape", "Sideways A4, best for screens and meetings", "M7 10h10M7 13h7", [3, 6, 18, 12]] };

/** QR code of a Swiss payment part: error level M with the Swiss cross (7 of 46 mm) in the middle. */
async function swissQr(text) {
  const m = await import("qrcode"), c = document.createElement("canvas"); await (m.default || m).toCanvas(c, text, { margin: 0, width: 690, errorCorrectionLevel: "M" });
  const g = c.getContext("2d"), s = (c.width * 7) / 46, o = (c.width - s) / 2, box = (col, x, y, w, h) => { g.fillStyle = col; g.fillRect(o + (x * s) / 20, o + (y * s) / 20, (w * s) / 20, (h * s) / 20); };
  box("#fff", 0, 0, 20, 20); box("#000", 1.4, 1.4, 17.2, 17.2); box("#fff", 8.3, 4.2, 3.4, 11.6); box("#fff", 4.2, 8.3, 11.6, 3.4);
  return c.toDataURL();
}

/** Draws the pages off screen and turns them into an A4 PDF. */
function Maker({ job, onDone }) {
  const box = useRef(null), [step, setStep] = useState("Loading fonts…"), [qr, setQr] = useState(job.v ? null : "");
  useEffect(() => {
    if (!job.v) return;
    swissQr(qrBill(job.v, job.r)).then(setQr, () => setQr(""));
  }, [job]);
  useEffect(() => {
    if (qr === null) return undefined;
    let off = false;
    (async () => {
      try {
        const [{ default: h2c }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
        await Promise.all(["800 40px Montserrat", "400 13px Figtree", "600 13px Figtree", "700 13px Figtree"].map((f) => document.fonts.load(f).catch(() => {}))); await document.fonts.ready;
        await Promise.all([...box.current.querySelectorAll("img")].map((i) => i.decode().catch(() => {})));
        const land = job.o === "land", pdf = new jsPDF({ orientation: land ? "landscape" : "portrait", unit: "mm", format: "a4", compress: true }), pages = [...box.current.querySelectorAll("[data-page]")];
        for (let i = 0; i < pages.length; i++) {
          if (off) return; setStep(`Page ${i + 1} of ${pages.length}`);
          const c = await h2c(pages[i], { scale: 2, useCORS: true, backgroundColor: "#f3f0e9", logging: false });
          if (i) pdf.addPage("a4", land ? "landscape" : "portrait");
          pdf.addImage(c.toDataURL("image/jpeg", 0.9), "JPEG", 0, 0, land ? 297 : 210, land ? 210 : 297);
        }
        if (!off) { pdf.save(`${job.name.replace(/[^\p{L}\p{N} .-]/gu, "").trim()}.pdf`); onDone(true); }
      } catch (e) { console.error("[booking pdf]", e); if (!off) onDone(false); }
    })();
    return () => { off = true; };
  }, [qr, job, onDone]);
  return createPortal(
    <>
      <div className="pdstage" ref={box} aria-hidden="true">{qr !== null && (job.v ? <InvoicePages r={job.r} v={job.v} o={job.o} qr={qr} /> : <ContractPages r={job.r} o={job.o} blank={job.blank} />)}</div>
      <div className="v35 pdveil" role="status"><div><i /><b>Preparing your PDF</b><span>{step}</span></div></div>
    </>, document.body);
}

/** const { ask, ui } = useBookingPdf(); ask({ r, blank }) for the contract · ask({ r, v }) for an invoice */
export function useBookingPdf() {
  const [q, setQ] = useState(null), [job, setJob] = useState(null), toast = useToast();
  const close = useCallback(() => setQ(null), []), done = useCallback((ok) => { setJob(null); if (ok) toast.success("PDF downloaded"); else toast.error("The PDF could not be made. Please try again."); /* eslint-disable-next-line */ }, []);
  const what = q && (q.v ? q.v.t : q.blank ? "Contract" : stateOf(q.r) === "booked" ? "Signed contract" : "Contract"), name = q && facts(q.r).title;
  return {
    ask: setQ,
    ui: <>
      {q && <Sheet title="Download PDF" onClose={close}><p className="vcount">{name} · {what}</p>
        <div className="pdfopts">{Object.entries(PICT).map(([o, [t, s, d, [x, y, w, h]]]) => <button key={o} type="button" onClick={() => { setJob({ ...q, o, name: `${name} ${q.v ? q.v.number : what.toLowerCase()}` }); setQ(null); }}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x={x} y={y} width={w} height={h} rx="1.5" /><path d={d} /></svg><span><b>{t}</b><small>{s}</small></span></button>)}</div></Sheet>}
      {job && <Maker job={job} onDone={done} />}
    </>,
  };
}
