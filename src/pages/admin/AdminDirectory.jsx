import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Copy, ExternalLink, Pencil, Check } from "lucide-react";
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

  useEffect(() => { getAllProperties().then(setRows).catch(() => setRows([])); }, []);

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

  if (!rows) return <div className="p-8 text-charcoal/50">Loading…</div>;

  const filtered = rows.filter((p) =>
    `${p.title} ${p.location} ${p.propertyType} ${p.address}`
      .toLowerCase().includes(q.toLowerCase())
  );

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-charcoal">Property Directory</h1>
          <p className="text-sm text-charcoal/55">
            {rows.length} properties — "Copy Link" se share link banta hai jo koi bhi bina login khol sakta hai.
          </p>
        </div>
        <input className="field-luxe w-72" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="card-luxe overflow-x-auto">
        <table className="w-full min-w-[980px] text-sm">
          <thead>
            <tr className="border-b border-charcoal/[0.08] bg-cloud text-left text-[11px] font-bold uppercase tracking-wide text-charcoal/50">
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
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-3">
                    {p.gallery?.[0]?.url && (
                      <img src={p.gallery[0].url} alt="" className="h-10 w-14 shrink-0 rounded-md object-cover" />
                    )}
                    <div className="min-w-0">
                      <p className="max-w-[220px] truncate font-bold text-charcoal">{p.title}</p>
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
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    p.visiblePublic !== false ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-500"}`}>
                    {p.visiblePublic !== false ? "PUBLIC" : "HIDDEN"}
                  </span>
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
