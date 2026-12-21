import { useEffect, useRef, useState } from "react";
import { HardDrive, Loader2, Check, AlertTriangle } from "lucide-react";
import { cdn } from "../../config/cloudinary.js";
import { scanImages, moveAll, checkAll, sampleMoves, undoAllMoves } from "../../services/imageMove.js";

/**
 * Admin → Listings: move the old Cloudinary images to Supabase Storage,
 * check that every Supabase image loads, compare samples, undo.
 * Nothing runs by itself — every step starts with a button.
 */
const btn = "rounded-full bg-charcoal px-3 py-1.5 text-xs font-bold text-white hover:bg-gold disabled:opacity-50";
const btnLine = "rounded-full border border-charcoal/15 px-3 py-1.5 text-xs font-bold text-charcoal hover:border-charcoal disabled:opacity-50";

function Problems({ title, items }) {
  if (!items?.length) return null;
  return (
    <details className="mt-2 w-full rounded-xl bg-red-50 px-3 py-2 text-xs text-red-800">
      <summary className="cursor-pointer font-semibold">{title} ({items.length})</summary>
      <ul className="mt-1 max-h-60 space-y-1 overflow-auto">
        {items.slice(0, 200).map((f, i) => (
          <li key={i} className="break-all"><b>{f.label || "?"}</b>: {f.reason} <span className="text-red-800/60">{f.url}</span></li>
        ))}
      </ul>
    </details>
  );
}

export default function ImageStorageCard() {
  const [counts, setCounts] = useState(null);
  const [setupErr, setSetupErr] = useState("");
  const [job, setJob] = useState(""); // "", "move", "check", "undo"
  const [move, setMove] = useState(null);
  const [check, setCheck] = useState(null);
  const [samples, setSamples] = useState(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const stop = useRef(false);

  const refresh = () =>
    scanImages().then((c) => { setCounts(c); setSetupErr(""); }, (e) => setSetupErr(e.message || "Not set up"));

  useEffect(() => {
    refresh();
    return () => { stop.current = true; };
  }, []);

  const run = async (name, fn) => {
    if (job) return;
    setJob(name);
    setErr("");
    setMsg("");
    stop.current = false;
    try { await fn(); } catch (e) { setErr(e.message || "Could not finish."); }
    finally { setJob(""); refresh(); }
  };

  const startMove = () => {
    if (!window.confirm(`Copy ${counts?.cloudinary ?? ""} Cloudinary images to Supabase and switch their links?\n\nEach image is checked after copying; only matching copies are switched. Nothing is deleted from Cloudinary, and Undo puts the old links back.`)) return;
    run("move", async () => {
      const r = await moveAll({ onProgress: (p) => setMove({ ...p, failed: [...p.failed] }), shouldStop: () => stop.current });
      setMove({ ...r, failed: [...r.failed] });
      setMsg(r.stopped ? `Paused: ${r.moved} moved.` : `Done: ${r.moved} of ${r.total} moved${r.failed.length ? `, ${r.failed.length} not moved (still on Cloudinary)` : ""}.`);
    });
  };

  const startCheck = () =>
    run("check", async () => {
      const r = await checkAll({ onProgress: (p) => setCheck({ ...p, broken: [...p.broken] }), shouldStop: () => stop.current });
      setCheck({ ...r, broken: [...r.broken] });
      setMsg(`Checked ${r.done} Supabase images: ${r.broken.length ? `${r.broken.length} do not load` : "all load"}.`);
    });

  const startUndo = () => {
    if (!window.confirm("Put every moved image back on its old Cloudinary link?")) return;
    run("undo", async () => {
      const n = await undoAllMoves();
      setMsg(`${n} links put back on Cloudinary.`);
    });
  };

  const showSamples = () => run("sample", async () => setSamples(await sampleMoves(8)));

  if (setupErr) {
    return (
      <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-charcoal/[0.06] bg-white px-4 py-3 text-sm">
        <HardDrive className="h-4 w-4 text-gold" />
        <span className="font-semibold text-charcoal">Image storage</span>
        <span className="text-charcoal/60">{setupErr}</span>
      </div>
    );
  }
  if (!counts) return null;

  const pct = (d, t) => (t ? Math.round((d / t) * 100) : 0);

  return (
    <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-charcoal/[0.06] bg-white px-4 py-3 text-sm">
      <HardDrive className="h-4 w-4 text-gold" />
      <span className="font-semibold text-charcoal">Image storage</span>
      <span className="text-charcoal/60">
        {counts.supabase} on Supabase · {counts.cloudinary} on Cloudinary{counts.other ? ` · ${counts.other} other links` : ""}
      </span>
      {counts.cloudinary === 0 && <span className="flex items-center gap-1 text-emerald-700"><Check className="h-3.5 w-3.5" /> all moved</span>}

      <div className="ml-auto flex flex-wrap gap-2">
        {job ? (
          <>
            <span className="flex items-center gap-1.5 text-xs text-charcoal/60">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {job === "move" && move && `moving… ${move.done}/${move.total} (${pct(move.done, move.total)}%)`}
              {job === "check" && check && `checking… ${check.done}/${check.total}`}
              {(job === "undo" || job === "sample") && "working…"}
            </span>
            {(job === "move" || job === "check") && (
              <button type="button" className={btnLine} onClick={() => { stop.current = true; }}>Pause</button>
            )}
          </>
        ) : (
          <>
            {counts.cloudinary > 0 && <button type="button" className={btn} onClick={startMove}>Move to Supabase</button>}
            <button type="button" className={btnLine} onClick={startCheck} disabled={!counts.supabase}>Check all images</button>
            <button type="button" className={btnLine} onClick={showSamples}>Compare samples</button>
            <button type="button" className={btnLine} onClick={startUndo}>Undo</button>
          </>
        )}
      </div>

      {msg && <p className="w-full text-xs text-charcoal/70">{msg}</p>}
      {err && <p className="flex w-full items-center gap-1 text-xs text-red-600"><AlertTriangle className="h-3.5 w-3.5" /> {err}</p>}
      <Problems title="Not moved" items={move?.failed} />
      <Problems title="Do not load" items={check?.broken} />

      {samples && (
        <div className="mt-2 w-full">
          <p className="mb-1 text-xs text-charcoal/60">Left: old Cloudinary · Right: new Supabase. They should be the same picture.</p>
          {samples.length === 0 ? (
            <p className="text-xs text-charcoal/60">Nothing moved yet.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {samples.map((s) => (
                <div key={`${s.src_table}-${s.src_id}`} className="flex gap-2 rounded-xl border border-charcoal/[0.06] p-2">
                  <img src={cdn(s.old_url, 300)} alt="old" className="h-24 w-1/2 rounded-lg object-cover" />
                  <img src={cdn(s.new_url, 300)} alt="new" className="h-24 w-1/2 rounded-lg object-cover" />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
