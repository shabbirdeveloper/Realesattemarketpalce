import { useEffect, useMemo, useState } from "react";
import { useParams, Link } from "react-router-dom";
import {
  ArrowLeft, Plus, Trash2, Calendar, Users, Tag, Share2,
  FileText, CheckCircle2, AlertCircle, X, Copy, Sparkles,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext.jsx";
import { supabase } from "../../lib/supabase.js";
import { ACTIVE_LOCATIONS } from "./AgentDelegations.jsx";
import {
  getDelegation, addItem, removeItem, itemPrice, listGroups,
  groupAvailability, shortlistCount, createPriceRequest,
  confirmBooking, issueQuotation, listQuotations, createShareLink, sendProposal,
  revokeShareLink, chf, findMatchingProperties,
} from "../../services/booking.js";
import { getAllProperties } from "../../services/properties.js";
import { locations } from "../../data/sampleProperties.js";

export default function AgentDelegationDetail() {
  const { id } = useParams();
  const { agent } = useAuth();
  const [d, setD] = useState(null);
  const [prices, setPrices] = useState({});    // itemId -> price row
  const [avail, setAvail] = useState({});      // itemId -> remaining units
  const [quotes, setQuotes] = useState([]);
  const [addOpen, setAddOpen] = useState(false);
  const [matchOpen, setMatchOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const [lastToken, setLastToken] = useState(null);
  const [lastPdf, setLastPdf] = useState(null);
  const [err, setErr] = useState("");
  const [pimg, setPimg] = useState({}); // property_id -> {img, slug}

  const load = async () => {
    const data = await getDelegation(id);
    setD(data);
    setQuotes(await listQuotations({ delegationId: id }));
    const items = (data.delegation_items || []).filter((i) => i.status !== "removed");
    for (const it of items) {
      itemPrice(it.id).then((p) => setPrices((m) => ({ ...m, [it.id]: p }))).catch(() => {});
      if (it.group_id) {
        groupAvailability(it.group_id, it.check_in, it.check_out)
          .then((n) => setAvail((m) => ({ ...m, [it.id]: n }))).catch(() => {});
      }
    }
  };
  useEffect(() => { load().catch((e) => setErr(e.message)); /* eslint-disable-next-line */ }, [id]);

  useEffect(() => {
    const ids = [...new Set((d?.delegation_items || [])
      .map((i) => i.property_id).filter(Boolean))];
    if (!ids.length) return;
    supabase
      .from("properties")
      .select("id,slug,property_images(url,sort_order)")
      .in("id", ids)
      .then(({ data }) => {
        const m = {};
        (data || []).forEach((pr) => {
          m[pr.id] = {
            slug: pr.slug,
            img: (pr.property_images || [])
              .sort((a, b) => a.sort_order - b.sort_order)[0]?.url,
          };
        });
        setPimg(m);
      });
  }, [d]);

  const items = useMemo(
    () => (d?.delegation_items || []).filter((i) => i.status !== "removed"),
    [d]
  );
  const selected = items.filter((i) => i.status === "selected");
  const total = selected.reduce((s, i) => s + (prices[i.id]?.line_total_minor || 0), 0);
  const missing = selected.filter((i) => prices[i.id] && prices[i.id].line_total_minor == null);

  const doRemove = async (itemId) => { await removeItem(itemId); load(); };

  const doPriceRequest = async (it) => {
    setBusy("pr" + it.id);
    try {
      await createPriceRequest({
        item_id: it.id, delegation_id: id, agent_id: agent.id,
        property_id: it.property_id, group_id: it.group_id,
        check_in: it.check_in, check_out: it.check_out,
        units: it.units, guests: it.guests,
      });
      alert("Price request sent to SwissProperty admin.");
    } catch (e) { alert(e.message); }
    setBusy("");
  };

  const doBook = async () => {
    if (!window.confirm(`Confirm booking for ${selected.length} item(s)?\nAll items confirm together or none.`)) return;
    setBusy("book"); setErr("");
    try {
      const res = await confirmBooking(id);
      alert(`Booking confirmed!\nReference: ${res.reference}\nTotal: ${chf(res.total_minor)}`);
      load();
    } catch (e) { setErr(e.message); }
    setBusy("");
  };

  const doQuote = async () => {
    setBusy("quote");
    try { await issueQuotation(id); await load(); }
    catch (e) { alert(e.message); }
    setBusy("");
  };

  const doProposal = async () => {
    if (!window.confirm("Send this proposal to the SwissProperty admin for approval?")) return;
    setBusy("proposal");
    try { await sendProposal(id); await load(); alert("Proposal sent. You will be notified once the admin approves it."); }
    catch (e) { alert(e.message === "EMPTY_BASKET" ? "Add at least one property first." : e.message); }
    setBusy("");
  };

  const doShare = async (q) => {
    setBusy("share" + q.id);
    try {
      const token = await createShareLink(q.id, 30);
      const url = `${window.location.origin}/proposal/${token}`;
      setLastToken(url);
      setLastPdf(`/quotation/${q.id}?share=${token}`);
      navigator.clipboard?.writeText(url);
      await load();
    } catch (e) { alert(e.message); }
    setBusy("");
  };

  if (!d) return <div className="p-8 text-charcoal/50">{err || "Loading…"}</div>;

  const nights = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);

  const fmtD = (x) => x
    ? new Date(x + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
    : "—";

  return (
    <div className="py-1">
      <div className="overflow-hidden rounded-3xl border border-charcoal/10 bg-[#FBF9F4] px-5 py-8 text-charcoal shadow-card sm:px-8 lg:px-12 lg:py-10">

        <Link to="/agent/delegations"
          className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.3em] text-charcoal/50 transition hover:text-gold">
          <ArrowLeft className="h-4 w-4" /> All delegations
        </Link>

        {/* Title + actions */}
        <div className="mt-8 flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.35em] text-gold">Delegation</p>
            <h1 className="mt-3 font-serif text-5xl font-medium capitalize leading-none lg:text-6xl">{d.name}</h1>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button onClick={() => setMatchOpen(true)}
              className="flex items-center justify-center gap-2 bg-charcoal px-6 py-3.5 text-[12px] font-bold uppercase tracking-[0.2em] text-white transition hover:bg-gold">
              <Sparkles className="h-4 w-4" /> Smart Match
            </button>
            <button onClick={() => setAddOpen(true)}
              className="flex items-center justify-center gap-2 border border-charcoal/30 px-6 py-3.5 text-[12px] font-bold uppercase tracking-[0.2em] text-charcoal transition hover:border-gold hover:text-gold">
              <Plus className="h-4 w-4" /> Add Property
            </button>
          </div>
        </div>

        {/* Client strip */}
        {(d.client_name || d.country || d.client_contact) && (
          <div className="mt-9 border-y border-charcoal/15 py-5">
            <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-6">
              {[["Client", d.client_name], ["Country", d.country], ["Contact", d.client_contact]]
                .filter(([, v]) => v).map(([k, v]) => (
                  <div key={k} className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-charcoal/45">{k}</p>
                    <p className="mt-1.5 truncate text-lg capitalize">{v}</p>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* Stay grid — stacked 2x2 on mobile, one row on desktop */}
        <div className="mt-6 grid grid-cols-2 border border-charcoal/15 lg:grid-cols-4">
          {[
            ["Check-in", fmtD(d.arrival)],
            ["Check-out", fmtD(d.departure)],
            ["Nights", d.arrival && d.departure ? nights(d.arrival, d.departure) : "—"],
            ["Total Guests", d.total_guests || "—"],
          ].map(([k, v], i) => (
            <div key={k}
              className={`p-5 ${i % 2 === 1 ? "border-l border-charcoal/15" : ""} ${i > 1 ? "border-t border-charcoal/15 lg:border-t-0" : ""} ${i === 2 ? "lg:border-l lg:border-charcoal/15" : ""}`}>
              <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-charcoal/45">{k}</p>
              <p className="mt-2 font-serif text-2xl">{v}</p>
            </div>
          ))}
        </div>

        {err && (
          <div className="mt-6 flex items-start gap-2 border border-red-200 bg-red-50 p-4 text-sm text-red-600">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {err}
          </div>
        )}
        {lastToken && (
          <div className="mt-6 flex flex-wrap items-center gap-2 border border-gold/30 bg-gold/5 p-4 text-sm">
            <Share2 className="h-4 w-4 text-gold" />
            <span className="font-semibold">Private link (copied):</span>
            <code className="break-all text-xs text-charcoal/70">{lastToken}</code>
            <button onClick={() => navigator.clipboard?.writeText(lastToken)}
              className="border border-charcoal/30 px-2.5 py-1 text-xs font-bold uppercase tracking-wide hover:border-gold hover:text-gold">
              <Copy className="mr-1 inline h-3 w-3" />Copy
            </button>
            {lastPdf && (
              <Link to={lastPdf} className="bg-charcoal px-3 py-1 text-xs font-bold uppercase tracking-wide text-white hover:bg-gold">
                Open PDF with clickable links
              </Link>
            )}
          </div>
        )}

        {/* Selected properties */}
        <div className="mt-11 flex items-end justify-between border-b border-charcoal/15 pb-3">
          <h2 className="font-serif text-3xl">Selected properties</h2>
          <span className="text-[11px] font-semibold tracking-[0.35em] text-charcoal/40">
            {String(selected.length).padStart(2, "0")}
          </span>
        </div>

        {items.length === 0 ? (
          <p className="mt-5 border border-charcoal/15 p-10 text-center text-sm uppercase tracking-[0.2em] text-charcoal/40">
            Basket is empty — add properties for this delegation
          </p>
        ) : (
          <div className="mt-5 space-y-4">
            {items.map((it) => {
              const p = prices[it.id]; const a = avail[it.id];
              return (
                <div key={it.id} className="border border-charcoal/15 p-4 transition hover:border-gold/50 sm:p-5">
                  <div className="flex flex-wrap items-center gap-4">
                    {pimg[it.property_id]?.img && (
                      pimg[it.property_id]?.slug ? (
                        <Link to={`/property/${pimg[it.property_id].slug}`} className="shrink-0">
                          <img src={pimg[it.property_id].img} alt=""
                            className="h-20 w-28 object-cover sm:h-24 sm:w-36" />
                        </Link>
                      ) : (
                        <img src={pimg[it.property_id].img} alt=""
                          className="h-20 w-28 shrink-0 object-cover sm:h-24 sm:w-36" />
                      )
                    )}
                    <div className="min-w-[200px] flex-1">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-charcoal/45">
                        {it.properties?.location}
                        {it.inventory_groups?.name ? ` · ${it.inventory_groups.name}` : ""}
                      </p>
                      <p className="mt-1 font-serif text-xl leading-snug">
                        {pimg[it.property_id]?.slug ? (
                          <Link to={`/property/${pimg[it.property_id].slug}`}
                            className="transition hover:text-gold">{it.properties?.title}</Link>
                        ) : it.properties?.title}
                      </p>
                      <p className="mt-1 text-xs text-charcoal/45">
                        {it.check_in} → {it.check_out} ({nights(it.check_in, it.check_out)} nights)
                        · {it.units} unit{it.units > 1 ? "s" : ""}{it.guests ? ` · ${it.guests} guests` : ""}
                      </p>
                    </div>
                    <div className="text-xs font-semibold">
                      {a != null && (
                        <span className={`border px-2.5 py-1 uppercase tracking-wide ${
                          a >= it.units ? "border-emerald-600/40 bg-emerald-50 text-emerald-700" : "border-red-300 bg-red-50 text-red-600"}`}>
                          {a >= it.units ? `${a} available` : a === 0 ? "Sold out" : `Only ${a} left`}
                        </span>
                      )}
                    </div>
                    <div className="w-36 text-right">
                      {it.status === "booked" ? (
                        <span className="inline-flex items-center gap-1 bg-charcoal px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide text-white">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Booked
                        </span>
                      ) : p == null ? (
                        <span className="text-xs text-charcoal/30">…</span>
                      ) : p.line_total_minor != null ? (
                        <div>
                          <p className="font-serif text-lg">{chf(p.line_total_minor)}</p>
                          <p className="text-[11px] text-charcoal/40">{chf(p.unit_price_minor)} / {p.basis}</p>
                        </div>
                      ) : (
                        <button disabled={busy === "pr" + it.id} onClick={() => doPriceRequest(it)}
                          className="border border-gold/60 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide text-gold transition hover:bg-gold hover:text-white">
                          <Tag className="mr-1 inline h-3 w-3" />Request Price
                        </button>
                      )}
                    </div>
                    {it.status === "selected" && (
                      <button onClick={() => doRemove(it.id)} className="text-charcoal/30 transition hover:text-red-400">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Total band — white on black */}
        {selected.length > 0 && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-charcoal p-5 text-white sm:p-6">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-white/50">
                Provisional total{missing.length ? ` (${missing.length} price${missing.length > 1 ? "s" : ""} pending)` : ""}
              </p>
              <p className="mt-1 font-serif text-3xl">{chf(total)}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {d.proposal_status === "approved" ? (
                <>
                  <span className="border border-emerald-400/40 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide text-emerald-300">
                    ✓ Proposal approved
                  </span>
                  <button disabled={busy === "quote"} onClick={doQuote}
                    className="border border-white/70 px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.15em] text-white transition hover:bg-white hover:text-charcoal">
                    <FileText className="mr-1.5 inline h-4 w-4" />{busy === "quote" ? "Generating…" : "Generate Quotation"}
                  </button>
                  <button disabled={busy === "book"} onClick={doBook}
                    className="bg-gold px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.15em] text-white transition hover:bg-white hover:text-charcoal">
                    <CheckCircle2 className="mr-1.5 inline h-4 w-4" />{busy === "book" ? "Booking…" : "Confirm Booking"}
                  </button>
                </>
              ) : d.proposal_status === "pending" ? (
                <span className="border border-amber-400/40 bg-amber-500/10 px-4 py-2 text-[11px] font-bold uppercase tracking-wide text-amber-300">
                  Proposal sent — awaiting admin approval
                </span>
              ) : (
                <>
                  {d.proposal_status === "rejected" && (
                    <span className="border border-red-400/40 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide text-red-300">
                      Rejected{d.proposal_note ? ` — ${d.proposal_note}` : ""}
                    </span>
                  )}
                  <button disabled={busy === "proposal"} onClick={doProposal}
                    className="bg-gold px-6 py-2.5 text-[11px] font-bold uppercase tracking-[0.15em] text-white transition hover:bg-white hover:text-charcoal">
                    <FileText className="mr-1.5 inline h-4 w-4" />
                    {busy === "proposal" ? "Sending…" : d.proposal_status === "rejected" ? "Send Proposal Again" : "Send Proposal"}
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Quotations */}
        {quotes.length > 0 && (
          <div className="mt-11">
            <div className="flex items-end justify-between border-b border-charcoal/15 pb-3">
              <h2 className="font-serif text-2xl">Quotations</h2>
            </div>
            <div className="mt-4 divide-y divide-charcoal/10 border border-charcoal/15">
              {quotes.map((q) => (
                <div key={q.id} className="flex flex-wrap items-center gap-3 px-4 py-3.5 text-sm sm:px-5">
                  <span className="font-bold">{q.number}</span>
                  <span className="text-charcoal/40">v{q.version}</span>
                  {q.provisional && (
                    <span className="border border-amber-500/40 bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-600">
                      Provisional
                    </span>
                  )}
                  <span className="font-serif">{chf(q.total_minor)}</span>
                  <span className="flex-1" />
                  <Link to={`/quotation/${q.id}`}
                    className="border border-charcoal/30 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide transition hover:border-gold hover:text-gold">
                    Open / PDF
                  </Link>
                  <button disabled={busy === "share" + q.id} onClick={() => doShare(q)}
                    className="bg-charcoal px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide text-white transition hover:bg-gold hover:text-white">
                    <Share2 className="mr-1 inline h-3.5 w-3.5" /> Share Link
                  </button>
                  {(q.share_links || []).filter((l) => !l.revoked_at).map((l) => (
                    <button key={l.id} onClick={() => revokeShareLink(l.id).then(load)}
                      className="text-[11px] font-semibold text-red-500 underline-offset-2 hover:underline">
                      revoke link
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-12 border-t border-charcoal/10 pt-5 text-center text-[10px] font-semibold uppercase tracking-[0.35em] text-charcoal/35">
          Confidential · Subject to NDA / NCA
        </div>
      </div>

      {addOpen && (
        <AddPropertyModal
          delegation={d}
          onClose={() => setAddOpen(false)}
          onAdded={() => { setAddOpen(false); load(); }}
        />
      )}

      {matchOpen && (
        <SmartMatchModal
          delegation={d}
          onClose={() => setMatchOpen(false)}
          onAdded={() => load()}
        />
      )}
    </div>
  );
}

/* ---------- Smart Match modal ---------- */
function SmartMatchModal({ delegation, onClose, onAdded }) {
  const [checkIn, setCheckIn] = useState(delegation.arrival || "");
  const [checkOut, setCheckOut] = useState(delegation.departure || "");
  const [guests, setGuests] = useState(delegation.total_guests || "");
  const [loc, setLoc] = useState(delegation.preferred_location || "");
  const [results, setResults] = useState(null);
  const [covered, setCovered] = useState(0);   // guests covered by items added now
  const [bedsCovered, setBedsCovered] = useState(0); // bedrooms allocated now
  const [addedIds, setAddedIds] = useState({}); // group_id -> units added
  const [busy, setBusy] = useState("");

  const bedNeed = delegation.rooms_required ? Number(delegation.rooms_required) : null;
  const maxPerUnit = delegation.max_guests_per_unit
    ? Number(delegation.max_guests_per_unit) : null;
  const pref = delegation.accommodation_preference || "anywhere";
  // Bedrooms one unit contributes: whole apartment/chalet = property's
  // bedrooms; a hotel room counts as 1 bedroom.
  const bedPerUnit = (r) =>
    (r.group_name || "").toLowerCase().includes("entire")
      ? Math.max(1, Number(r.bedrooms) || 1) : 1;

  const search = async () => {
    if (!checkIn || !checkOut || checkOut <= checkIn)
      return alert("Please choose valid check-in / check-out dates.");
    setBusy("search");
    try {
      const rows = await findMatchingProperties(
        checkIn, checkOut, guests ? Number(guests) : null, loc || null
      );
      // One-property preference: combinations that can host everyone first
      const needN = guests ? Number(guests) : null;
      const sorted = [...rows].sort((a, b) => {
        const fits = (r) => (needN ? r.free_units * r.capacity >= needN : false);
        if (pref === "one_property") return (fits(b) ? 1 : 0) - (fits(a) ? 1 : 0);
        return 0;
      });
      setResults(sorted);
      setCovered(0); setBedsCovered(0); setAddedIds({});
    } catch (e) { alert(e.message); }
    setBusy("");
  };

  const need = guests ? Number(guests) : null;
  const remaining = need != null ? Math.max(0, need - covered) : null;
  const bedsRemaining = bedNeed != null ? Math.max(0, bedNeed - bedsCovered) : null;
  const done = (remaining === 0 || remaining == null) &&
               (bedsRemaining === 0 || bedsRemaining == null) &&
               (remaining === 0 || bedsRemaining === 0);

  // Effective guests one unit can take (respects Max Guests Per Unit)
  const effCap = (r) => Math.max(1, Math.min(r.capacity || 1, maxPerUnit || r.capacity || 1));

  const suggestedUnits = (r) => {
    let su = 1;
    if (remaining != null && remaining > 0)
      su = Math.max(1, Math.ceil(remaining / effCap(r)));
    if (bedsRemaining != null && bedsRemaining > 0)
      su = Math.max(su, 1);
    if (bedsRemaining != null)
      su = Math.min(su, Math.max(1, Math.ceil((bedsRemaining || 1) / bedPerUnit(r))));
    return Math.min(r.free_units, su);
  };

  const addRow = async (r, units) => {
    if (bedsRemaining === 0 && remaining === 0) {
      alert("Requirement already fully allocated."); return;
    }
    if (bedsRemaining != null && units * bedPerUnit(r) > bedsRemaining) {
      const ok = window.confirm(
        `This adds ${units * bedPerUnit(r)} bedrooms but only ${bedsRemaining} are still required. Add anyway?`);
      if (!ok) return;
    }
    setBusy(r.group_id);
    try {
      await addItem({
        delegation_id: delegation.id,
        property_id: r.property_id,
        group_id: r.group_id,
        units,
        check_in: checkIn, check_out: checkOut,
        guests: Math.min(units * effCap(r), remaining ?? units * effCap(r)) || null,
      });
      setCovered((c) => c + units * effCap(r));
      setBedsCovered((b) => b + units * bedPerUnit(r));
      setAddedIds((m) => ({ ...m, [r.group_id]: units }));
      window.dispatchEvent(new Event("basket-changed"));
      onAdded();
    } catch (e) { alert(e.message); }
    setBusy("");
  };

  const nightsN = checkIn && checkOut ? Math.round((new Date(checkOut) - new Date(checkIn)) / 86400000) : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-lift">
        <div className="flex items-center justify-between border-b border-charcoal/[0.06] px-5 py-4">
          <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-charcoal">
            <Sparkles className="h-5 w-5 text-gold" /> Smart Match — {delegation.name}
          </h2>
          <button onClick={onClose}><X className="h-5 w-5 text-charcoal/50" /></button>
        </div>

        <div className="grid grid-cols-1 gap-3 border-b border-charcoal/[0.06] p-4 xs:grid-cols-2 sm:grid-cols-5" style={{gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))"}}>
          <label className="text-xs font-semibold text-charcoal/50">Check-in
            <input type="date" className="field-luxe mt-1" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} />
          </label>
          <label className="text-xs font-semibold text-charcoal/50">Check-out
            <input type="date" className="field-luxe mt-1" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
          </label>
          <label className="text-xs font-semibold text-charcoal/50">Total guests
            <input type="number" min="1" className="field-luxe mt-1" value={guests} onChange={(e) => setGuests(e.target.value)} />
          </label>
          <label className="text-xs font-semibold text-charcoal/50">Location / Area
            <select className="field-luxe mt-1" value={loc} onChange={(e) => setLoc(e.target.value)}>
              <option value="">All Locations</option>
              {ACTIVE_LOCATIONS.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </label>
          <div className="flex items-end">
            <button disabled={busy === "search"} onClick={search} className="btn-gold w-full py-2.5">
              {busy === "search" ? "Searching…" : "Find Matches"}
            </button>
          </div>
        </div>

        {need != null && results && (
          <div className={`px-5 py-2.5 text-sm font-bold ${remaining === 0 ? "bg-emerald-50 text-emerald-700" : "bg-gold/10 text-charcoal"}`}>
            {remaining === 0
              ? `✓ All ${need} guests covered!`
              : `${covered} / ${need} guests covered — ${remaining} remaining`}
            {bedNeed != null && (
              <span className="ml-4">
                🛏 {bedsCovered} / {bedNeed} bedrooms allocated
                {bedsRemaining === 0 ? " ✓" : ` — ${bedsRemaining} remaining`}
              </span>
            )}
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto">
          {results === null ? (
            <p className="p-10 text-center text-sm text-charcoal/45">
              Enter dates and guests, then "Find Matches" — only properties
              available on those dates will appear.
            </p>
          ) : results.length === 0 ? (
            <p className="p-10 text-center text-sm text-charcoal/45">
              No available inventory found for these dates. Configure rooms/units in Admin → Booking Setup first.
            </p>
          ) : (
            <div className="divide-y divide-charcoal/[0.05]">
              {results.map((r) => {
                const added = addedIds[r.group_id];
                const su = suggestedUnits(r);
                return (
                  <div key={r.group_id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    {r.image && <img src={r.image} alt="" className="h-12 w-16 shrink-0 rounded-lg object-cover" />}
                    <div className="min-w-[180px] flex-1">
                      <p className="font-bold leading-tight text-charcoal">{r.title}</p>
                      <p className="text-xs text-charcoal/50">
                        {r.location} · {r.group_name} · sleeps {r.capacity}/unit
                        {r.bedrooms ? ` · ${r.bedrooms} bed` : ""}
                        {r.instant ? " · Instant" : " · Enquiry"}
                      </p>
                      {(r.promenade || r.congress) && (
                        <p className="text-[11px] text-charcoal/45">
                          {r.promenade ? `Promenade ${r.promenade}` : ""}
                          {r.promenade && r.congress ? " · " : ""}
                          {r.congress ? `Congress ${r.congress}` : ""}
                        </p>
                      )}
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                      {r.free_units} free
                    </span>
                    <span className="text-right text-sm font-semibold sm:w-28">
                      {r.price_minor != null
                        ? <>{chf(r.price_minor)}<span className="block text-[10px] font-normal text-charcoal/45">/{r.basis}{r.basis === "night" && nightsN ? ` × ${nightsN}n` : ""}</span></>
                        : <span className="text-[10px] font-bold text-amber-600">PRICE ON REQUEST</span>}
                    </span>
                    {added ? (
                      <span className="flex items-center gap-1 rounded-full bg-charcoal px-3 py-1.5 text-xs font-bold text-white">
                        <CheckCircle2 className="h-3.5 w-3.5" /> {added} added
                      </span>
                    ) : (
                      <button disabled={busy === r.group_id} onClick={() => addRow(r, su)}
                        className="btn-gold px-3 py-1.5 text-xs">
                        <Plus className="h-3.5 w-3.5" /> Add {su} unit{su > 1 ? "s" : ""}
                        {need != null ? ` (${Math.min(su * r.capacity, remaining || su * r.capacity)} guests)` : ""}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="border-t border-charcoal/[0.06] p-4 text-right">
          <button onClick={onClose} className="btn-outline px-6 py-2.5">Done</button>
        </div>
      </div>
    </div>
  );
}

/* ---------- Add Property modal ---------- */
function AddPropertyModal({ delegation, onClose, onAdded }) {
  const [list, setList] = useState([]);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(null);       // property
  const [groups, setGroups] = useState([]);
  const [groupId, setGroupId] = useState("");
  const [units, setUnits] = useState(1);
  const [checkIn, setCheckIn] = useState(delegation.arrival || "");
  const [checkOut, setCheckOut] = useState(delegation.departure || "");
  const [guests, setGuests] = useState("");
  const [shortlist, setShortlist] = useState(null);
  const [remaining, setRemaining] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getAllProperties().then((ps) =>
      setList(ps.filter((p) => p.visibleAgents !== false && !p.archivedAt))
    );
  }, []);

  useEffect(() => {
    if (!sel) return;
    setGroups([]); setGroupId(""); setRemaining(null);
    listGroups(sel.id).then((gs) => {
      setGroups(gs);
      if (gs.length === 1) setGroupId(gs[0].id);
    }).catch(() => {});
    shortlistCount(sel.id).then(setShortlist);
  }, [sel]);

  useEffect(() => {
    if (groupId && checkIn && checkOut && checkOut > checkIn) {
      groupAvailability(groupId, checkIn, checkOut).then(setRemaining).catch(() => {});
    } else setRemaining(null);
  }, [groupId, checkIn, checkOut]);

  const filtered = list.filter((p) =>
    `${p.title} ${p.location} ${p.propertyType}`.toLowerCase().includes(q.toLowerCase())
  ).slice(0, 30);

  const add = async () => {
    if (!sel || !checkIn || !checkOut) return alert("Select property and dates.");
    setSaving(true);
    try {
      await addItem({
        delegation_id: delegation.id,
        property_id: sel.id,
        group_id: groupId || null,
        units: Number(units) || 1,
        check_in: checkIn, check_out: checkOut,
        guests: guests ? Number(guests) : null,
      });
      onAdded();
    } catch (e) { alert(e.message); }
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-lift">
        <div className="flex items-center justify-between border-b border-charcoal/[0.06] px-5 py-4">
          <h2 className="font-serif text-lg font-bold text-charcoal">Add Property to {delegation.name}</h2>
          <button onClick={onClose}><X className="h-5 w-5 text-charcoal/50" /></button>
        </div>

        {!sel ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="p-4">
              <input autoFocus className="field-luxe w-full" placeholder="Search property by name, area, type…"
                value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div className="min-h-0 flex-1 divide-y divide-charcoal/[0.06] overflow-y-auto">
              {filtered.map((p) => (
                <button key={p.id} onClick={() => setSel(p)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-cloud">
                  {p.gallery?.[0]?.url && <img src={p.gallery[0].url} alt="" className="h-12 w-16 rounded-lg object-cover" />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-charcoal">{p.title}</span>
                    <span className="text-xs text-charcoal/50">{p.location} · {p.propertyType}
                      {p.bookingMode === "instant" ? " · Instant booking" : " · Enquiry"}</span>
                  </span>
                </button>
              ))}
              {filtered.length === 0 && <p className="p-6 text-center text-sm text-charcoal/45">No matches.</p>}
            </div>
          </div>
        ) : (
          <div className="space-y-4 overflow-y-auto p-5">
            <div className="flex items-center gap-3">
              {sel.gallery?.[0]?.url && <img src={sel.gallery[0].url} alt="" className="h-14 w-20 rounded-lg object-cover" />}
              <div className="flex-1">
                <p className="font-bold text-charcoal">{sel.title}</p>
                <p className="text-xs text-charcoal/55">{sel.location} · {sel.propertyType}</p>
                {shortlist > 1 && (
                  <p className="mt-1 text-[11px] font-semibold text-gold">
                    {shortlist - 1} other agent{shortlist - 1 > 1 ? "s have" : " has"} shortlisted this property
                  </p>
                )}
              </div>
              <button onClick={() => setSel(null)} className="text-xs font-semibold text-charcoal/50 underline">change</button>
            </div>

            {groups.length > 0 ? (
              <label className="block text-xs font-semibold text-charcoal/50">Room / Unit type
                <select className="field-luxe mt-1 w-full" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
                  <option value="">Select…</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} — {g.quantity} unit{g.quantity > 1 ? "s" : ""}, sleeps {g.capacity}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-700">
                No bookable inventory configured yet — you can still add it to the basket and request a price;
                admin must configure inventory before instant booking.
              </p>
            )}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="text-xs font-semibold text-charcoal/50">Check-in
                <input type="date" className="field-luxe mt-1" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} />
              </label>
              <label className="text-xs font-semibold text-charcoal/50">Check-out
                <input type="date" className="field-luxe mt-1" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
              </label>
              <label className="text-xs font-semibold text-charcoal/50">Units / rooms
                <input type="number" min="1" className="field-luxe mt-1" value={units} onChange={(e) => setUnits(e.target.value)} />
              </label>
              <label className="text-xs font-semibold text-charcoal/50">Guests
                <input type="number" min="1" className="field-luxe mt-1" value={guests} onChange={(e) => setGuests(e.target.value)} />
              </label>
            </div>

            {remaining != null && (
              <p className={`text-sm font-semibold ${remaining >= units ? "text-emerald-600" : "text-red-500"}`}>
                {remaining === 0 ? "Sold out for these dates."
                  : remaining >= units ? `${remaining} unit${remaining > 1 ? "s" : ""} available for these dates.`
                  : `Only ${remaining} available — reduce units or change dates.`}
              </p>
            )}

            <button disabled={saving} onClick={add} className="btn-gold w-full py-3">
              {saving ? "Adding…" : "Add to Basket"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
