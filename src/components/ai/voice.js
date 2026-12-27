/* Voice for the assistant, with what the browser offers itself: no key, no cost, nothing on our server.
   Listening: Chrome, Edge and Safari (the browser may use its maker's speech service). Reading aloud: all browsers. */
import { useCallback, useEffect, useRef, useState } from "react";

export const LANGS = [["en-US", "English"], ["de-DE", "Deutsch"], ["fr-FR", "Français"], ["it-IT", "Italiano"], ["ur-PK", "اردو"], ["hi-IN", "हिन्दी"]];
const KEY = "rb_ai_voice_lang";
export const savedLang = () => { try { const l = localStorage.getItem(KEY); if (LANGS.some(([k]) => k === l)) return l; } catch { /* off */ } const n = String(navigator.language || "").slice(0, 2); return LANGS.find(([k]) => k.startsWith(n))?.[0] || "en-US"; };
const PROBLEM = { "not-allowed": "Please allow the microphone for this website in your browser.", "service-not-allowed": "Please allow the microphone for this website in your browser.", "audio-capture": "No microphone was found.", "no-speech": "I did not hear anything. Please try again.", network: "Speech recognition needs an internet connection.", "language-not-supported": "Your browser does not support this language for voice." };

/** onText(words so far) while speaking; onDone(words) once at the end */
export function useListening({ onText, onDone }) {
  const [on, setOn] = useState(false), [error, setError] = useState(""), rec = useRef(null), cb = useRef({}); cb.current = { onText, onDone };
  const stop = useCallback((keep = true) => { const r = rec.current; if (!r) return; r.keep = keep; if (keep) r.stop(); else r.abort(); }, []);
  const start = useCallback((lang) => {
    const R = window.SpeechRecognition || window.webkitSpeechRecognition; setError("");
    if (!R) { setError("Your browser cannot listen. Please use Chrome, Edge or Safari."); return; }
    if (rec.current) { rec.current.keep = false; rec.current.abort(); }
    const r = new R(); let words = ""; r.keep = true; r.lang = lang; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
    r.onresult = (e) => { words = Array.from(e.results).map((x) => x[0].transcript).join(" ").replace(/\s+/g, " ").trim(); if (rec.current === r) cb.current.onText?.(words); };
    r.onerror = (e) => { if (rec.current === r && e.error !== "aborted") setError(PROBLEM[e.error] || "The voice input did not work. Please try again."); };
    r.onend = () => { if (rec.current !== r) return; rec.current = null; setOn(false); cb.current.onDone?.(r.keep ? words : ""); };
    rec.current = r;
    try { r.start(); setOn(true); } catch { rec.current = null; setOn(false); setError("The voice input did not work. Please try again."); }
  }, []);
  useEffect(() => () => { const r = rec.current; rec.current = null; r?.abort(); }, []);
  const saveLang = (l) => { try { localStorage.setItem(KEY, l); } catch { /* off */ } };
  return { on, error, start, stop, saveLang, clear: () => setError("") };
}

/** Markdown → what a person would read out. Tables stay on the screen. */
export function spoken(text) {
  let table = false;
  const out = String(text || "").split("\n").map((l) => { if (/^\s*\|/.test(l)) { if (table) return ""; table = true; return "The table is on the screen."; } return l.replace(/^\s*(#{1,6}|[-*•])\s+/, ""); }).join("\n")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*_`]/g, "").replace(/\bCHF\s?([\d'’., ]*\d)/g, (m, n) => `${n.replace(/['’]/g, ",")} francs`).replace(/≈/g, "about ").replace(/\s*→\s*/g, " to ").replace(/https?:\/\/\S+/g, "");
  return out.split(/\n+/).map((x) => x.trim()).filter(Boolean).map((x) => (/[.!?:,;]$/.test(x) ? x : `${x}.`)).join(" ").slice(0, 1500);
}
/** Short pieces: some browsers stop in the middle of a long one. */
export const pieces = (t) => (t.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$|[^\s]+/g) || []).reduce((a, s) => { const x = s.trim(); if (!x) return a; if (a.length && a.at(-1).length + x.length < 180) a[a.length - 1] += ` ${x}`; else a.push(x); return a; }, []);

export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
/** Must be called inside a tap once, otherwise iPhones stay silent. */
export const unlockSpeech = () => { if (!canSpeak()) return; const u = new SpeechSynthesisUtterance(" "); u.volume = 0; window.speechSynthesis.speak(u); };
export function useSpeaking() {
  const [who, setWho] = useState(""), run = useRef(0);
  const stop = useCallback(() => { run.current++; setWho(""); if (canSpeak()) window.speechSynthesis.cancel(); }, []);
  const say = useCallback((key, text) => {
    if (!canSpeak()) return; window.speechSynthesis.cancel(); const id = ++run.current, list = pieces(spoken(text)); if (!list.length) return; setWho(key);
    const v = window.speechSynthesis.getVoices().filter((x) => /^en[-_]/i.test(x.lang)), voice = v.find((x) => /en[-_]GB/i.test(x.lang) && /natural|google|siri|premium/i.test(x.name)) || v.find((x) => /natural|google|siri|premium/i.test(x.name)) || v[0];
    list.forEach((p, i) => { const u = new SpeechSynthesisUtterance(p); u.lang = voice?.lang || "en-GB"; if (voice) u.voice = voice; const end = () => { if (run.current === id) setWho(""); }; if (i === list.length - 1) u.onend = end; u.onerror = end; window.speechSynthesis.speak(u); });
  }, []);
  useEffect(() => () => { if (canSpeak()) window.speechSynthesis.cancel(); }, []);
  return { who, say, stop };
}
