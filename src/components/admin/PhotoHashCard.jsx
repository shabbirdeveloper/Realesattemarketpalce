import { useEffect, useRef, useState } from "react";
import { Camera, Loader2, Check } from "lucide-react";
import { fillMissingHashes, hashTodoCount } from "../../utils/photoHash.js";

/**
 * Admin → Listings: keeps the photo-search fingerprints complete.
 * New photos are fingerprinted automatically when a property is saved;
 * this also fills in old / imported photos. Runs by itself when photos are waiting.
 */
export default function PhotoHashCard() {
  const [todo, setTodo] = useState(null); // null = unknown / not set up
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [err, setErr] = useState("");
  const stop = useRef(false);

  useEffect(() => {
    hashTodoCount().then(setTodo);
    return () => { stop.current = true; };
  }, []);

  const run = async () => {
    if (busy) return;
    setBusy(true);
    setErr("");
    stop.current = false;
    try {
      await fillMissingHashes({ onProgress: setDone, shouldStop: () => stop.current });
      setTodo(await hashTodoCount());
    } catch (e) {
      setErr(e.message || "Could not finish.");
    } finally {
      setBusy(false);
    }
  };

  // start automatically when there is work (admin page open = it keeps up by itself)
  useEffect(() => {
    if (todo > 0 && !busy && !err) run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todo]);

  if (todo === null) return null; // SQL not run yet → stay quiet
  const left = Math.max(0, todo - done);

  return (
    <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-charcoal/[0.06] bg-white px-4 py-3 text-sm">
      <Camera className="h-4 w-4 text-gold" />
      <span className="font-semibold text-charcoal">Photo search</span>
      {busy ? (
        <span className="flex items-center gap-1.5 text-charcoal/60">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> preparing photos… {done} done{left ? ` · ${left} left` : ""}
        </span>
      ) : todo === 0 ? (
        <span className="flex items-center gap-1.5 text-emerald-700"><Check className="h-3.5 w-3.5" /> all photos ready</span>
      ) : (
        <span className="text-charcoal/60">{todo} photos waiting</span>
      )}
      {err && <span className="text-red-600">{err}</span>}
      {!busy && todo > 0 && (
        <button type="button" onClick={run} className="ml-auto rounded-full bg-charcoal px-3 py-1.5 text-xs font-bold text-white hover:bg-gold">
          Prepare now
        </button>
      )}
      {busy && (
        <button type="button" onClick={() => { stop.current = true; }} className="ml-auto rounded-full border border-charcoal/15 px-3 py-1.5 text-xs font-bold text-charcoal">
          Pause
        </button>
      )}
    </div>
  );
}
