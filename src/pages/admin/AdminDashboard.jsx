import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, AlertCircle, Search } from "lucide-react";
import { useProperties } from "../../hooks/useProperties.js";
import { isSupabaseConfigured } from "../../lib/supabase.js";
import { codeSearch, vendorOf, stageGroup } from "../../utils/filterProperties.js";
import { usePropertySources } from "../../hooks/usePropertySources.js";
import { sourceWords } from "../../utils/propertySource.js";
import PropertyTable from "../../components/admin/PropertyTable.jsx";
import SitePdfExport from "../../components/admin/SitePdfExport.jsx";
import PhotoHashCard from "../../components/admin/PhotoHashCard.jsx";

/* Admin → Properties: the old "Listings" and "Property Table" in one place.
   Shows every property, also hidden and archived ones. */
const sel = "h-11 rounded-full border border-[#e0dbd0] bg-[#fcfbf7] px-4 text-sm font-semibold text-charcoal outline-none focus:border-charcoal";

export default function AdminDashboard() {
  const { properties, loading } = useProperties(), sources = usePropertySources();
  const [q, setQ] = useState("");
  const [vendor, setVendor] = useState("");
  const [vis, setVis] = useState("");
  const [stage, setStage] = useState("");
  const vendors = useMemo(() => [...new Set(properties.map(vendorOf).filter(Boolean))].sort(), [properties]);
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    const byCode = t ? codeSearch(properties, t) : null;
    return (byCode || properties).filter((p) =>
      (byCode || !t || t.split(/\s+/).every((w) => `${p.propertyCode || ""} ${p.vendorCode || ""} ${p.title} ${p.location} ${p.propertyType} ${p.address} ${sourceWords(sources?.get(p.id))}`.toLowerCase().includes(w))) &&
      (!vendor || vendorOf(p) === vendor) && (!stage || stageGroup(p.stage) === stage) &&
      (!vis || (vis === "archived" ? !!p.archivedAt : vis === "admin" ? p.visibleAgents === false : vis === "agents" ? p.visiblePublic === false && p.visibleAgents !== false : p.visiblePublic !== false)));
  }, [properties, q, vendor, vis, stage, sources]);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-[34px] font-bold leading-tight tracking-[-.025em] sm:text-[40px]">Properties</h1>
          <p className="mt-1 text-[15px] text-[#625d54]">
            {loading && !properties.length ? "Loading…" : rows.length === properties.length ? `${properties.length} properties` : `${rows.length} of ${properties.length} properties`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {properties.length > 0 && <SitePdfExport properties={properties} />}
          <Link to="/admin/new" className="btn-primary"><Plus className="h-4 w-4" /> Add property</Link>
        </div>
      </div>

      {isSupabaseConfigured ? <PhotoHashCard /> : (
        <div className="mb-6 flex items-start gap-2 rounded-xl bg-gold/10 px-4 py-3 text-sm text-[#765920]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          Read-only preview using sample data. Connect Supabase (.env) to add, edit, and delete real listings.
        </div>
      )}

      <div className="mb-5 flex flex-wrap gap-2">
        <label className="flex h-11 w-full items-center gap-2 rounded-full border border-[#e0dbd0] bg-[#fcfbf7] px-4 focus-within:border-charcoal sm:w-80">
          <Search className="h-4 w-4 text-gold" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, street, company or owner…" className="w-full border-0 bg-transparent text-sm outline-none focus:ring-0" />
        </label>
        <select value={vendor} onChange={(e) => setVendor(e.target.value)} aria-label="Vendor" className={sel}><option value="">All vendors</option>{vendors.map((v) => <option key={v}>{v}</option>)}</select>
        <select value={stage} onChange={(e) => setStage(e.target.value)} aria-label="Status" className={sel}>
          {[["", "All statuses"], ["available", "Available"], ["offered", "Offered"], ["reserved", "Reserved"], ["sold", "Sold out"], ["next", "Next year"]].map(([k, t]) => <option key={k} value={k}>{t}</option>)}
        </select>
        <select value={vis} onChange={(e) => setVis(e.target.value)} aria-label="Visible to" className={sel}>
          {[["", "Visible to: all"], ["public", "Everyone"], ["agents", "Agents only"], ["admin", "Admin only"], ["archived", "Archived"]].map(([k, t]) => <option key={k} value={k}>{t}</option>)}
        </select>
      </div>

      {loading && !properties.length ? <p className="text-charcoal/50">Loading…</p> : <PropertyTable rows={rows} />}
    </div>
  );
}
