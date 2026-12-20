import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, Trash2, Link2, Copy, Check, Loader2, Mail, Share2 } from "lucide-react";
import { useProperties } from "../hooks/useProperties.js";
import { useAuth } from "../context/AuthContext.jsx";
import { supabase } from "../lib/supabase.js";
import { listDelegations } from "../services/booking.js";
import { priceOf } from "../utils/filterProperties.js";
import { useFullAccess } from "./AgentLock.jsx";

const chf = (n) => `CHF ${Math.round(n).toLocaleString("de-CH").replace(/[\u2019\u02bc]/g, "'")}`;
import { imgUrl } from "../utils/media.js";
import { useSelected, removeSelected, clearSelected, createSelectionLink } from "../utils/selection.js";

const WaIcon = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
    <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.4-.3z" />
  </svg>
);
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || "").trim());
const phoneDigits = (v) => {
  const d = String(v || "").replace(/[^\d+]/g, "").replace(/^00/, "+");
  const n = d.replace(/\D/g, "");
  return n.length >= 8 && n.length <= 15 ? n : "";
};

/** The delegations this user may pick: an agent's own, or (admin) everyone's. */
async function loadDelegations(role, agent) {
  if (role === "admin") {
    const { data } = await supabase
      .from("delegations")
      .select("id,name,client_name,client_contact,status")
      .neq("status", "Cancelled")
      .order("created_at", { ascending: false })
      .limit(300);
    return data || [];
  }
  if (agent?.id) return (await listDelegations(agent.id)).filter((d) => d.status !== "Cancelled");
  return [];
}

/** Sheet with the "Selected" properties → one share link (copy / WhatsApp / Gmail). */
export default function SelectedPanel({ onClose }) {
  const ids = useSelected();
  const { properties } = useProperties();
  const byId = Object.fromEntries(properties.map((p) => [p.id, p]));
  const list = ids.map((id) => byId[id]).filter(Boolean);
  const { role, agent } = useAuth();
  const { full } = useFullAccess(); // prices only for those who already see them
  const [mode, setMode] = useState("client"); // client | delegation
  const [client, setClient] = useState("");
  const [dels, setDels] = useState(null);
  const [delId, setDelId] = useState("");
  const [to, setTo] = useState(""); // WhatsApp number or e-mail (optional)
  const del = (dels || []).find((d) => d.id === delId);
  const title = mode === "delegation"
    ? (del ? [del.name, del.client_name].filter(Boolean).join(" · ").slice(0, 80) : "")
    : client;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => { setLink(""); setCopied(false); }, [ids.length, title]); // list or name changed → old link no longer matches
  useEffect(() => {
    if (mode !== "delegation" || dels) return;
    loadDelegations(role, agent).then(setDels).catch(() => setDels([]));
  }, [mode, dels, role, agent]);
  // picking a delegation fills "Send to" with its client contact
  useEffect(() => { if (del?.client_contact) setTo(del.client_contact); }, [delId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const k = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose]);

  /** Make the link (once). Returns the URL, or "" on error. */
  const make = async () => {
    if (link) return link;
    if (!list.length || busy) return "";
    setBusy(true);
    setErr("");
    try {
      const url = await createSelectionLink(list.map((p) => p.id), title.trim());
      setLink(url);
      return url;
    } catch (e) {
      setErr(e.message || "Could not make the link.");
      return "";
    } finally {
      setBusy(false);
    }
  };
  const subject = title.trim() || "Properties in Davos";
  const message = (url) =>
    `${title.trim() ? `${title.trim()}: ` : ""}${list.length} ${list.length === 1 ? "property" : "properties"} in Davos for WEF 2027\n${url}`;
  const waUrl = (url) => {
    const n = phoneDigits(to);
    return `https://wa.me/${n}?text=${encodeURIComponent(message(url))}`;
  };
  const gmailUrl = (url) =>
    `https://mail.google.com/mail/?view=cm&fs=1${isEmail(to) ? `&to=${encodeURIComponent(to.trim())}` : ""}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(message(url))}`;
  /** WhatsApp / Gmail straight away: opens the tab first (so it is not blocked), then fills it once the link exists. */
  const sendVia = async (kind) => {
    const w = link ? null : window.open("about:blank", "_blank");
    const url = await make();
    if (!url) { w?.close(); return; }
    const target = kind === "wa" ? waUrl(url) : gmailUrl(url);
    if (w) { w.opener = null; w.location.href = target; }
    else window.open(target, "_blank", "noopener,noreferrer");
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2200); }
    catch { window.prompt("Copy this link:", link); }
  };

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
              {full && list.some((p) => priceOf(p) > 0) && (
                <> · <b className="font-semibold text-charcoal">{chf(list.reduce((t, p) => t + (priceOf(p) > 0 ? priceOf(p) : 0), 0))}</b> total{list.some((p) => !(priceOf(p) > 0)) ? " (some on request)" : ""}</>
              )}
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
                  {full && (priceOf(p) > 0 ? (
                    <span className="grid flex-none justify-items-end leading-[1.2]">
                      <b className="whitespace-nowrap font-heading text-[13.5px] font-extrabold tracking-[-.01em]">{chf(priceOf(p))}</b>
                      <small className="text-[11px] font-semibold text-[#8a8478]">per week</small>
                    </span>
                  ) : (
                    <b className="flex-none whitespace-nowrap text-[13px] font-bold text-[#8a8478]">Price on request</b>
                  ))}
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
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-sm font-bold">Prepared for <small className="font-medium text-[#8a8478]">(optional)</small></span>
                  <div className="flex rounded-full border border-[#b5ad9d] p-0.5 text-[13px] font-semibold" role="group" aria-label="Prepared for">
                    {[["client", "Client"], ["delegation", "Delegation"]].map(([k, t]) => (
                      <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)}
                        className={`rounded-full px-3 py-1 transition ${mode === k ? "bg-charcoal text-white" : "text-charcoal"}`}>{t}</button>
                    ))}
                  </div>
                </div>
                {mode === "client" ? (
                  <input id="selFor" value={client} onChange={(e) => setClient(e.target.value.slice(0, 80))} placeholder="Client or company name"
                    className="h-11 w-full rounded-xl border border-[#b5ad9d] bg-white px-3 text-[15px] outline-none focus:outline focus:outline-2 focus:outline-gold" />
                ) : (
                  <select value={delId} onChange={(e) => setDelId(e.target.value)} aria-label="Delegation"
                    className="h-11 w-full cursor-pointer rounded-xl border border-[#b5ad9d] bg-white px-3 text-[15px] outline-none focus:outline focus:outline-2 focus:outline-gold">
                    <option value="">{dels === null ? "Loading delegations…" : dels.length ? "Choose a delegation" : "No delegations yet"}</option>
                    {(dels || []).map((d) => (
                      <option key={d.id} value={d.id}>{d.name}{d.client_name ? ` · ${d.client_name}` : ""}</option>
                    ))}
                  </select>
                )}
                <label htmlFor="selTo" className="mb-1.5 mt-3 block text-sm font-bold">Send to <small className="font-medium text-[#8a8478]">(optional — WhatsApp number or e-mail)</small></label>
                <input id="selTo" value={to} onChange={(e) => setTo(e.target.value.slice(0, 120))} placeholder="+41 79 123 45 67 or name@company.com"
                  inputMode="email" autoComplete="off"
                  className="h-11 w-full rounded-xl border border-[#b5ad9d] bg-white px-3 text-[15px] outline-none focus:outline focus:outline-2 focus:outline-gold" />
                {err && <p className="mt-2 text-sm font-semibold text-[#b42318]" role="alert">{err}</p>}
                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <button type="button" onClick={() => sendVia("wa")} disabled={busy}
                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[#1f7a4f] px-4 text-[15px] font-bold text-white transition hover:bg-[#186641] disabled:opacity-60">
                    <WaIcon /> WhatsApp
                  </button>
                  <button type="button" onClick={() => sendVia("gmail")} disabled={busy}
                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full border border-[#b5ad9d] bg-white px-4 text-[15px] font-bold text-charcoal transition hover:border-charcoal disabled:opacity-60">
                    <Mail className="h-4 w-4 text-[#c5221f]" /> Gmail
                  </button>
                </div>
                <div className="mt-2.5 flex items-center gap-2.5">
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
                  <a href={waUrl(link)} target="_blank" rel="noreferrer noopener"
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#1f7a4f] px-3 text-sm font-bold text-white"><WaIcon /> WhatsApp</a>
                  <a href={gmailUrl(link)} target="_blank" rel="noreferrer noopener"
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#b5ad9d] px-3 text-sm font-semibold"><Mail className="h-4 w-4 text-[#c5221f]" /> Gmail</a>
                  <button type="button"
                    onClick={() => (navigator.share ? navigator.share({ title: subject, text: message(""), url: link }).catch(() => {}) : copy())}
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
