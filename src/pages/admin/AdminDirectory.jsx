import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Copy, ExternalLink, Pencil, Check, FileText } from "lucide-react";
import { getAllProperties } from "../../services/properties.js";
import { supabase } from "../../lib/supabase.js";

/**
 * Admin — Property Directory: complete data table of every property with a
 * one-click share link. The link opens the full property page for anyone,
 * without login (secure token, 90-day expiry).
 */
export default function AdminDirectory() {
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState("");
  const [copied, setCopied] = useState("");
  const [sel, setSel] = useState({});          // propertyId -> true
  const [listTitle, setListTitle] = useState("Allocation List");
  const [listDates, setListDates] = useState("");
  const [genBusy, setGenBusy] = useState(false);

  useEffect(() => { getAllProperties().then(setRows).catch(() => setRows([])); }, []);

  // Visibility: who can see this listing
  const visValue = (p) =>
    p.visiblePublic !== false ? "public" : p.visibleAgents !== false ? "agents" : "admin";
  async function saveCode(p, code) {
    const val = code.trim() || null;
    if (val === (p.propertyCode || null)) return;
    const { error } = await supabase.from("properties")
      .update({ property_code: val }).eq("id", p.id);
    if (error) { alert("Error: " + error.message); return; }
    setRows((rs) => rs.map((r) => r.id === p.id ? { ...r, propertyCode: val } : r));
  }

  async function setVisibility(p, v) {
    const patch = {
      visible_public: v === "public",
      visible_agents: v !== "admin",
    };
    const { error } = await supabase.from("properties").update(patch).eq("id", p.id);
    if (error) { alert("Error: " + error.message); return; }
    setRows((rs) => rs.map((r) => r.id === p.id
      ? { ...r, visiblePublic: patch.visible_public, visibleAgents: patch.visible_agents }
      : r));
  }

  const copyLink = async (p) => {
    try {
      const { data: token, error } = await supabase.rpc("create_property_link", {
        p_property: p.id, p_days: 90,
      });
      if (error) throw error;
      const url = `${window.location.origin}/p/${token}`;
      await navigator.clipboard?.writeText(url);
      setCopied(p.id);
      setTimeout(() => setCopied(""), 2500);
    } catch (e) { alert(e.message); }
  };

  const generateAllocation = async () => {
    const chosen = rows.filter((p) => sel[p.id]);
    if (chosen.length === 0) return alert("Pehle properties select karen (checkbox).");
    setGenBusy(true);
    try {
      const out = [];
      for (const p of chosen) {
        let link = null;
        try {
          const { data: token } = await supabase.rpc("create_property_link", {
            p_property: p.id, p_days: 180,
          });
          if (token) link = `${window.location.origin}/p/${token}`;
        } catch { /* link optional */ }
        const congress = (p.nearbyPlaces || []).find((n) =>
          `${n.type} ${n.name}`.toLowerCase().includes("congress"));
        out.push({
          code: p.propertyCode || null,
          title: p.title,
          bedrooms: p.bedrooms,
          congress: congress ? `${congress.distance} to Congress Center` : null,
          description: p.shortDescription || p.fullDescription || "",
          price: p.price,
          link,
        });
      }
      sessionStorage.setItem("sp_allocation", JSON.stringify({
        title: listTitle || "Allocation List",
        dates: listDates || "",
        rows: out,
      }));
      window.open("/allocation-list", "_blank");
    } catch (e) { alert(e.message); }
    setGenBusy(false);
  };

  if (!rows) return <div className="p-8 text-charcoal/50">Loading…</div>;

  const selCount = Object.values(sel).filter(Boolean).length;

  const filtered = rows.filter((p) =>
    `${p.propertyCode || ""} ${p.title} ${p.location} ${p.propertyType} ${p.address}`
      .toLowerCase().includes(q.toLowerCase())
  );

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-charcoal">Property Directory</h1>
          <p className="text-sm text-charcoal/55">
            {rows.length} properties — "Copy Link" creates a private link anyone can open without logging in.
          </p>
        </div>
        <input className="field-luxe w-full sm:w-72" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {/* Allocation PDF toolbar */}
      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-2xl border border-gold/30 bg-gold/5 p-4">
        <label className="text-xs font-semibold text-charcoal/50">List title
          <input className="field-luxe mt-1 w-56" value={listTitle} onChange={(e) => setListTitle(e.target.value)} />
        </label>
        <label className="text-xs font-semibold text-charcoal/50">Rental dates (e.g. 16.01.–22.01.2027)
          <input className="field-luxe mt-1 w-56" placeholder="16.01.–22.01.2027" value={listDates} onChange={(e) => setListDates(e.target.value)} />
        </label>
        <button disabled={genBusy || selCount === 0} onClick={generateAllocation}
          className="btn-gold py-2.5 disabled:opacity-40">
          <FileText className="h-4 w-4" />
          {genBusy ? "Generating links…" : `Allocation PDF (${selCount} selected)`}
        </button>
        {selCount > 0 && (
          <button onClick={() => setSel({})} className="text-xs font-semibold text-charcoal/50 underline">
            clear selection
          </button>
        )}
      </div>

      <div className="card-luxe overflow-x-auto">
        <table className="w-full min-w-[980px] text-sm">
          <thead>
            <tr className="border-b border-charcoal/[0.08] bg-cloud text-left text-[11px] font-bold uppercase tracking-wide text-charcoal/50">
              <th className="px-3 py-3">
                <input type="checkbox"
                  checked={filtered.length > 0 && filtered.every((p) => sel[p.id])}
                  onChange={(e) => {
                    const v = e.target.checked;
                    setSel((s) => {
                      const n = { ...s };
                      filtered.forEach((p) => { n[p.id] = v; });
                      return n;
                    });
                  }} />
              </th>
              <th className="px-4 py-3">Property</th>
              <th className="px-3 py-3">Location</th>
              <th className="px-3 py-3">Type</th>
              <th className="px-3 py-3">Beds</th>
              <th className="px-3 py-3">Baths</th>
              <th className="px-3 py-3">Guests</th>
              <th className="px-3 py-3">Size</th>
              <th className="px-3 py-3">Price</th>
              <th className="px-3 py-3">Booking</th>
              <th className="px-3 py-3">Visible</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-charcoal/[0.05]">
            {filtered.map((p) => (
              <tr key={p.id} className="hover:bg-cloud/60">
                <td className="px-3 py-2.5">
                  <input type="checkbox" checked={!!sel[p.id]}
                    onChange={(e) => setSel((s) => ({ ...s, [p.id]: e.target.checked }))} />
                </td>
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-3">
                    {p.gallery?.[0]?.url && (
                      <img loading="lazy" src={p.gallery[0].url} alt="" className="h-10 w-14 shrink-0 rounded-md object-cover" />
                    )}
                    <div className="min-w-0">
                      <p className="flex max-w-[260px] items-center font-bold text-charcoal">
                        <span className="mr-2 inline-block shrink-0 rounded bg-gold/15 px-1.5 align-middle text-[10px] font-bold text-gold">
                          <input defaultValue={p.propertyCode || ""} placeholder="ID"
                            onClick={(e) => e.stopPropagation()}
                            onBlur={(e) => saveCode(p, e.target.value)}
                            className="w-12 bg-transparent text-center text-[10px] font-bold text-gold outline-none placeholder:text-gold/40" />
                        </span>
                        <span className="truncate">{p.title}</span>
                      </p>
                      <p className="max-w-[220px] truncate text-[11px] text-charcoal/45">{p.address}</p>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-2.5 text-charcoal/70">{p.location}</td>
                <td className="px-3 py-2.5 text-charcoal/70">{p.propertyType}</td>
                <td className="px-3 py-2.5">{p.bedrooms}</td>
                <td className="px-3 py-2.5">{p.bathrooms}</td>
                <td className="px-3 py-2.5">{p.maxGuests ?? "—"}</td>
                <td className="px-3 py-2.5">{p.size || "—"}</td>
                <td className="px-3 py-2.5 whitespace-nowrap font-semibold">{p.price}</td>
                <td className="px-3 py-2.5">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    p.bookingMode === "instant" ? "bg-gold/10 text-gold" : "bg-charcoal/5 text-charcoal/50"}`}>
                    {p.bookingMode === "instant" ? "INSTANT" : "ENQUIRY"}
                  </span>
                </td>
                <td className="px-3 py-2.5">
                  <select
                    value={visValue(p)}
                    onChange={(e) => setVisibility(p, e.target.value)}
                    className={`rounded-lg border px-1.5 py-1 text-[11px] font-bold ${
                      visValue(p) === "public" ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : visValue(p) === "agents" ? "border-gold/40 bg-gold/10 text-gold"
                      : "border-red-200 bg-red-50 text-red-500"}`}>
                    <option value="public">Public</option>
                    <option value="agents">Agents only</option>
                    <option value="admin">Admin only</option>
                  </select>
                </td>
                <td className="px-4 py-2.5">
                  <div className="flex items-center justify-end gap-1.5">
                    <button onClick={() => copyLink(p)} title="Copy share link (no login needed)"
                      className={`flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold transition ${
                        copied === p.id ? "bg-emerald-50 text-emerald-700" : "bg-gold/10 text-gold hover:bg-gold hover:text-white"}`}>
                      {copied === p.id ? <><Check className="h-3.5 w-3.5" /> Copied</> : <><Copy className="h-3.5 w-3.5" /> Copy Link</>}
                    </button>
                    <a href={`/property/${p.slug}`} target="_blank" rel="noreferrer" title="Open on site"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-charcoal/50 hover:bg-cloud hover:text-gold">
                      <ExternalLink className="h-4 w-4" />
                    </a>
                    <Link to={`/admin/edit/${p.slug}`} title="Edit"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-charcoal/50 hover:bg-cloud hover:text-gold">
                      <Pencil className="h-4 w-4" />
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && <p className="p-8 text-center text-charcoal/45">No matches.</p>}
      </div>
    </div>
  );
}
