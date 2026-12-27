import { useCallback, useEffect, useState } from "react";
import SmartFinder from "../components/v35/SmartFinder.jsx";
import SelectedPanel from "../components/SelectedPanel.jsx";
import { clearSelected, addSelected } from "../utils/selection.js";

/** Smart Finder → Send offer, usable on any page: const { ask, send, ui } = useOfferFlow(); ask(text) starts from a client's message. */
export function useOfferFlow({ onSent } = {}) {
  const [view, setView] = useState(null); // null | { k: "ask", text } | { k: "send", request }
  const close = useCallback(() => setView(null), []);
  const ask = useCallback((text) => setView({ k: "ask", text: typeof text === "string" ? text : "" }), []);
  /** ids: replace the ticked properties (omit to use what is ticked) */
  const send = useCallback((ids, request = null) => {
    if (Array.isArray(ids)) { clearSelected(); addSelected(ids); }
    setView({ k: "send", request });
  }, []);
  const ui = view?.k === "ask" ? <SmartFinder initial={view.text} onClose={close} onSend={send} />
    : view?.k === "send" ? <SelectedPanel request={view.request} onClose={close} onSent={onSent} /> : null;
  return { ask, send, ui, open: !!view };
}

/** Pasting a client's long message anywhere on the page (outside a text field) opens the request. */
export function useRequestPaste(on, ask) {
  useEffect(() => {
    if (!on) return;
    const f = (e) => {
      if (e.defaultPrevented || document.querySelector("[role=dialog]")) return;
      const el = e.target.closest?.("input, textarea, [contenteditable]");
      const t = (e.clipboardData?.getData("text/plain") || "").trim();
      if ((el && el.type !== "search") || t.length < 60 || !/\s/.test(t)) return;
      e.preventDefault();
      ask(t);
    };
    document.addEventListener("paste", f);
    return () => document.removeEventListener("paste", f);
  }, [on, ask]);
}
