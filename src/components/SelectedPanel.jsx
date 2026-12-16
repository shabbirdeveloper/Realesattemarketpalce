import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, Trash2, Link2, Copy, Check, Loader2, Mail, Share2 } from "lucide-react";
import { useProperties } from "../hooks/useProperties.js";
import { imgUrl } from "../utils/media.js";
import { useSelected, removeSelected, clearSelected, createSelectionLink } from "../utils/selection.js";

/** Sheet with the "Selected" properties → one share link (copy / WhatsApp / e-mail). */
export default function SelectedPanel({ onClose }) {
  const ids = useSelected();
  const { properties } = useProperties();
  const byId = Object.fromEntries(properties.map((p) => [p.id, p]));
  const list = ids.map((id) => byId[id]).filter(Boolean);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => { setLink(""); setCopied(false); }, [ids.length]); // list changed → old link no longer matches
  useEffect(() => {
    const k = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose]);

  const make = async () => {
    if (!list.length || busy) return;
    setBusy(true);
    setErr("");
    try {
      setLink(await createSelectionLink(list.map((p) => p.id), title.trim()));
    } catch (e) {
      setErr(e.message || "Could not make the link.");
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2200); }
    catch { window.prompt("Copy this link:", link); }
  };
  const text = `${title.trim() || `${list.length} ${list.length === 1 ? "property" : "properties"} in Davos`} — ${link}`;

  return createPortal(
    <div
      data-keep-search
      className="fixed inset-0 z-[85] flex items-end justify-center bg-[#0b171c99] sm:items-center sm:p-4"
      onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="selTitle"
        className="flex max-h-[92dvh] w-full flex-col rounded-t-[28px] bg-[#fcfbf7] text-charcoal sm:w-[min(560px,calc(100vw-32px))] sm:rounded-[20px]">
        <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-6 sm:px-7 sm:pt-7">
          <div>
            <h2 id="selTitle" className="font-heading text-[26px] font-bold leading-tight tracking-[-.025em]">Selected</h2>
            <p className="mt-0.5 text-[14.5px] text-[#625d54]">
              {list.length ? `${list.length} ${list.length === 1 ? "property" : "properties"} · one link for all of them` : "Nothing selected yet."}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-11 w-11 flex-none place-items-center rounded-full bg-[#e7e2d7]"><X className="h-5 w-5" /></button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 sm:px-7">
          {list.length === 0 ? (
            <p className="rounded-[14px] border border-dashed border-[#e0dbd0] px-4 py-8 text-center text-sm text-[#625d54]">
              Tick properties in the search list, then press “Add to Selected”.
            </p>
          ) : (
            <ul className="grid gap-0">
              {list.map((p, i) => (
                <li key={p.id} className={`flex items-center gap-3 py-2.5 ${i ? "border-t border-[#e0dbd0]" : ""}`}>
                  {p.gallery?.[0] ? (
                    <img src={imgUrl(p.gallery[0], 200)} alt="" className="h-[46px] w-[58px] flex-none rounded-[10px] object-cover" />
                  ) : <span className="h-[46px] w-[58px] flex-none rounded-[10px] bg-[#e7e2d7]" />}
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-[15px] font-semibold">{p.title}</b>
                    <small className="block truncate text-[13px] text-[#4b4740]">
                      {[p.location, Number(p.bedrooms) > 0 && `${p.bedrooms} bed`, Number(p.bathrooms) > 0 && `${p.bathrooms} bath`, p.vendorCode].filter(Boolean).join(" · ")}
                    </small>
                  </span>
                  <button type="button" onClick={() => removeSelected(p.id)} aria-label={`Remove ${p.title}`}
                    className="grid h-9 w-9 flex-none place-items-center rounded-full text-[#8a8478] transition hover:bg-[#fbe3dc] hover:text-[#9a3412]">
                    <X className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {list.length > 0 && (
          <div className="border-t border-[#e0dbd0] px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-4 sm:px-7 sm:pb-7">
            {!link ? (
              <>
                <label htmlFor="selFor" className="mb-1.5 block text-sm font-bold">Prepared for <small className="font-medium text-[#8a8478]">(optional)</small></label>
                <input id="selFor" value={title} onChange={(e) => setTitle(e.target.value.slice(0, 80))} placeholder="Client or company name"
                  className="h-11 w-full rounded-xl border border-[#b5ad9d] bg-white px-3 text-[15px] outline-none focus:outline focus:outline-2 focus:outline-gold" />
                {err && <p className="mt-2 text-sm font-semibold text-[#b42318]" role="alert">{err}</p>}
                <div className="mt-4 flex items-center gap-2.5">
                  <button type="button" onClick={() => { if (window.confirm("Remove all properties from Selected?")) clearSelected(); }}
                    className="inline-flex min-h-[46px] items-center gap-1.5 rounded-full border border-[#b5ad9d] px-4 text-sm font-semibold hover:border-charcoal">
                    <Trash2 className="h-4 w-4" /> Clear
                  </button>
                  <button type="button" onClick={make} disabled={busy}
                    className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-full bg-gold px-5 text-[15px] font-bold text-charcoal transition hover:bg-[#c7a25c] disabled:opacity-60">
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />} Create link
                  </button>
                </div>
                <p className="mt-2.5 text-xs text-[#8a8478]">Anyone with the link can see these properties for 90 days, without logging in. The house number stays hidden.</p>
              </>
            ) : (
              <>
                <p className="mb-1.5 text-sm font-bold">Your link</p>
                <div className="flex items-center gap-2 rounded-xl border border-[#b5ad9d] bg-white p-1.5 pl-3">
                  <input readOnly value={link} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
                  <button type="button" onClick={copy}
                    className="inline-flex h-9 flex-none items-center gap-1.5 rounded-lg bg-charcoal px-3 text-sm font-semibold text-white">
                    {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied ? "Copied" : "Copy"}
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer noopener"
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#1f7a4f] px-3 text-sm font-bold text-white">WhatsApp</a>
                  <a href={`mailto:?subject=${encodeURIComponent(title.trim() || "Properties in Davos")}&body=${encodeURIComponent(text)}`}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#b5ad9d] px-3 text-sm font-semibold"><Mail className="h-4 w-4" /> E-mail</a>
                  <button type="button"
                    onClick={() => (navigator.share ? navigator.share({ title: title.trim() || "Properties in Davos", url: link }).catch(() => {}) : copy())}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#b5ad9d] px-3 text-sm font-semibold"><Share2 className="h-4 w-4" /> Share</button>
                </div>
                <button type="button" onClick={() => setLink("")} className="mt-3 text-sm font-semibold text-[#765920] underline underline-offset-2">Make another link</button>
              </>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
