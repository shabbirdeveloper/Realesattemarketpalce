import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FileText, Share2 } from "lucide-react";
import { useAuth } from "../../context/AuthContext.jsx";
import SentOffers from "../../components/v35/SentOffers.jsx";
import { listQuotations, createShareLink, revokeShareLink, chf } from "../../services/booking.js";

export default function AgentQuotations() {
  const { agent, loading: authLoading } = useAuth();
  const [rows, setRows] = useState(null);
  const [lastUrl, setLastUrl] = useState("");
  const [lastPdf, setLastPdf] = useState("");

  const load = () =>
    agent?.id && listQuotations({ agentId: agent.id }).then(setRows).catch(() => setRows([]));
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [agent?.id]);

  const share = async (q) => {
    try {
      const token = await createShareLink(q.id, 30);
      const url = `${window.location.origin}/proposal/${token}`;
      navigator.clipboard?.writeText(url);
      setLastUrl(url);
      setLastPdf(`/quotation/${q.id}?share=${token}`);
      load();
    } catch (e) { alert(e.message); }
  };

  if (!authLoading && !agent)
    return <div className="p-8"><div className="card-luxe p-10 text-center text-charcoal/60">
      Agent profile not found — please ask the admin to approve your account.</div></div>;

  return (
    <div className="p-6 lg:p-8">
      <h1 className="mb-6 font-serif text-[clamp(30px,4vw,48px)] font-extrabold tracking-[-.025em] text-charcoal">Quotations</h1>
      <SentOffers />
      <h2 className="mb-[18px] font-heading text-[21px] font-bold tracking-[-.025em] text-charcoal md:text-2xl">Your quotations</h2>
      {lastUrl && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-gold/10 p-4 text-sm">
          <span><b>Private link copied:</b> <code className="break-all text-xs">{lastUrl}</code></span>
          {lastPdf && <Link to={lastPdf} className="btn-gold px-3 py-1 text-xs">Open PDF with clickable links</Link>}
        </div>
      )}
      {!rows ? <p className="text-charcoal/50">Loading…</p> : rows.length === 0 ? (
        <div className="card-luxe p-10 text-center text-charcoal/55">
          No quotations yet — generate one from a delegation.
        </div>
      ) : (
        <div className="card-luxe divide-y divide-charcoal/[0.06] overflow-hidden">
          {rows.map((q) => (
            <div key={q.id} className="flex flex-wrap items-center gap-3 px-5 py-4 text-sm">
              <FileText className="h-5 w-5 text-gold" />
              <div className="min-w-[160px]">
                <p className="font-bold text-charcoal">{q.number} <span className="text-charcoal/40">v{q.version}</span></p>
                <p className="text-xs text-charcoal/50">{q.delegations?.name}</p>
              </div>
              {q.provisional && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-600">PROVISIONAL</span>}
              <span className="flex-1" />
              <span className="font-serif font-bold">{chf(q.total_minor)}</span>
              <Link to={`/quotation/${q.id}`} className="btn-outline px-3 py-1.5 text-xs">Open / PDF</Link>
              <button onClick={() => share(q)} className="btn-gold px-3 py-1.5 text-xs">
                <Share2 className="h-3.5 w-3.5" /> Share
              </button>
              {(q.share_links || []).filter((l) => !l.revoked_at).length > 0 && (
                <button
                  onClick={() => Promise.all(
                    (q.share_links || []).filter((l) => !l.revoked_at).map((l) => revokeShareLink(l.id))
                  ).then(load)}
                  className="text-[11px] font-semibold text-red-500 underline-offset-2 hover:underline">
                  revoke links
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
