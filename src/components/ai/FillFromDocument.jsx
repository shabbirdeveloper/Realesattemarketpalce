import { useRef, useState } from "react";
import { FileUp, Loader2 } from "lucide-react";
import { readDocument } from "../../services/ai.js";

/** Add Property: read a PDF, photo or text and fill in the form. Nothing is saved before the admin presses Save. */
export default function FillFromDocument({ fill, onFill }) {
  const input = useRef(null), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [list, setList] = useState(null);
  const read = async (f) => {
    if (!f) return; setBusy(true); setErr(""); setList(null);
    try { const r = await readDocument(f); if (!r.length) setErr("No property was found in this document."); else if (r.length === 1) onFill(r[0]); else setList(r); } catch (e) { setErr(e.message); }
    setBusy(false); if (input.current) input.current.value = "";
  };
  return (
    <div className="mb-6 rounded-[20px] border border-[#e0dbd0] bg-[#fcfbf7] p-4 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <input ref={input} type="file" hidden accept=".pdf,.csv,.txt,.md,image/jpeg,image/png,image/webp" onChange={(e) => read(e.target.files?.[0])} />
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-[#b5ad9d] bg-white px-5 font-bold transition hover:border-charcoal disabled:opacity-60">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />}{busy ? "Reading…" : "Fill from a document"}</button>
        <span className="text-charcoal/60">PDF, photo or CSV, up to 3 MB. The document is sent to the AI service.</span>
      </div>
      {err && <p role="alert" className="mt-3 font-semibold text-red-700">{err}</p>}
      {list && <div className="mt-3"><p className="font-semibold">{list.length} properties found. Which one?</p><div className="mt-2 flex flex-wrap gap-2">{list.map((p, i) => <button key={i} type="button" className="rounded-full border border-[#b5ad9d] bg-white px-3.5 py-2 font-semibold hover:border-charcoal" onClick={() => { onFill(p); setList(null); }}>{p.title || p.address || `Property ${i + 1}`}</button>)}</div></div>}
      {fill && <p role="status" className="mt-3 rounded-xl bg-[#fdf3dc] px-3.5 py-2.5 text-[#6b4e12]"><b>Filled in from the document. Please check every value before saving.</b>{fill.priceNote && ` Price in the document: ${fill.priceNote}.`}{fill.unclear.length > 0 && ` Unclear: ${fill.unclear.join("; ")}.`}</p>}
    </div>
  );
}
