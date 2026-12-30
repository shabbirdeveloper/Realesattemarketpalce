import SwapSheet from "../../components/v40/SwapSheet.jsx";
import { swapList } from "../../utils/planNeed.js";
import { refreshPropertyStages, useProperties } from "../../hooks/useProperties.js";
import { roomsSum } from "../../utils/bookings.js";
import Ic from "../../components/v35/Ic.jsx";
import { BathIcon, BedIcon, WalkIcon } from "../../components/PropertyIcons.jsx";
import { useRooms } from "../../hooks/useRooms.js";
import { ensuiteText, floorFact } from "../../utils/rooms.js";
import { useEffect, useMemo, useState } from "react";
import { useParams, Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeft, Plus, Trash2, Calendar, Users, Tag, Share2,
  FileText, CheckCircle2, AlertCircle, X, Copy, Sparkles,
  MapPin, Pencil, ShoppingCart,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext.jsx";
import { supabase } from "../../lib/supabase.js";
import { ACTIVE_LOCATIONS } from "./AgentDelegations.jsx";
import { COUNTRIES } from "../../config/countries.js";
import {
  getDelegation, addItem, removeItem, itemPrice, listGroups, updateDelegation,
  groupAvailability, shortlistCount, createPriceRequest,
  confirmBooking, issueQuotation, listQuotations, createShareLink, requestBookingConfirmation,
  revokeShareLink, chf, findMatchingProperties,
} from "../../services/booking.js";
import { getAllProperties } from "../../services/properties.js";
import SubmitRequests from "../../components/booking/SubmitRequests.jsx";
import SpecGrid from "../../components/SpecGrid.jsx";
import { locations } from "../../data/sampleProperties.js";

export default function AgentDelegationDetail() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { agent } = useAuth();
  const [d, setD] = useState(null);
  const [prices, setPrices] = useState({});    // itemId -> price row
  const [avail, setAvail] = useState({});      // itemId -> remaining units
  const [quotes, setQuotes] = useState([]);
  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [matchOpen, setMatchOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const [lastToken, setLastToken] = useState(null);
  const [lastPdf, setLastPdf] = useState(null);
  const [emailedTo, setEmailedTo] = useState(null);
  const [emailFail, setEmailFail] = useState(false);
  const [err, setErr] = useState("");
  const [pimg, setPimg] = useState({}); // property_id -> {img, slug}

  const load = async () => {
    // Fetch the delegation and its quotations at the same time, not one after the other
    const quotesPromise = listQuotations({ delegationId: id });
    quotesPromise.catch(() => {}); // handled by the await below
    const data = await getDelegation(id);
    setD(data);
    setQuotes(await quotesPromise);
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
      .select("id,slug,bedrooms,bathrooms,max_guests,property_type,property_code,nearby_places(name,type,distance),property_images(url,sort_order)")
      .in("id", ids)
      .then(({ data }) => {
        const m = {};
        (data || []).forEach((pr) => {
          const near = pr.nearby_places || [];
          const find = (w) => near.find((n) =>
            `${n.type || ""} ${n.name || ""}`.toLowerCase().includes(w));
          m[pr.id] = {
            slug: pr.slug,
            img: (pr.property_images || [])
              .sort((a, b) => a.sort_order - b.sort_order)[0]?.url,
            beds: pr.bedrooms, baths: pr.bathrooms,
            guests: pr.max_guests ?? pr.bedrooms,
            type: pr.property_type, code: pr.property_code,
            congress: find("congress")?.distance,
            promenade: find("promenade")?.distance,
          };
        });
        setPimg(m);
      });
  }, [d]);

  const { properties } = useProperties(), byId = useMemo(() => new Map(properties.map((p) => [p.id, p])), [properties]), [swap, setSwap] = useState(null);
  const rooms = useRooms((d?.delegation_items || []).map((i) => i.property_id));
  const items = useMemo(
    () => (d?.delegation_items || []).filter((i) => i.status !== "removed"),
    [d]
  );
  const selected = items.filter((i) => i.status === "selected");
  const total = selected.reduce((s, i) => s + (prices[i.id]?.line_total_minor || 0), 0);
  const missing = selected.filter((i) => prices[i.id] && prices[i.id].line_total_minor == null);

  // Swap: the new home is added for the same dates first, then the old one is taken out
  const taken = (it) => it.status === "selected" && ((avail[it.id] != null && avail[it.id] < (it.units || 1)) || ["reserved", "sold", "booked"].includes(byId.get(it.property_id)?.stage));
  const doSwap = async (p) => {
    const it = swap; setBusy("swap"); setErr("");
    try {
      const g = (await listGroups(p.id))[0]?.id || null;
      if (g && (await groupAvailability(g, it.check_in, it.check_out)) < 1) throw new Error(`${p.title} is not free for these dates. Please choose another home.`);
      await addItem({ delegation_id: id, property_id: p.id, group_id: g, units: 1, check_in: it.check_in, check_out: it.check_out, guests: p.maxGuests || null });
      await removeItem(it.id); refreshPropertyStages(); window.dispatchEvent(new Event("basket-changed")); await load();
    } catch (e) { setErr(e.message || "The swap did not work."); }
    setSwap(null); setBusy("");
  };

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
      alert("Price request sent to Rebook admin.");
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

  const doRequestBooking = async () => {
    const latest = quotes[0];
    let override = false;
    if (!latest) {
      alert("Generate and share a quotation with the client first.");
      return;
    }
    if (latest.client_status !== "accepted") {
      override = window.confirm(
        "The client has not accepted this proposal yet.\nSubmit to admin anyway (override client approval)?");
      if (!override) return;
    } else if (!window.confirm("Request booking confirmation from the Rebook admin?")) {
      return;
    }
    setBusy("proposal");
    try {
      await requestBookingConfirmation(id, override);
      await load();
      alert("Booking confirmation requested. You will be notified once the admin verifies availability.");
    } catch (e) {
      const msgs = {
        EMPTY_BASKET: "Add at least one property first.",
        CLIENT_NOT_APPROVED: "The client has not accepted the proposal yet.",
        ALREADY_PENDING: "A request is already awaiting admin approval.",
      };
      alert(msgs[e.message] || e.message);
    }
    setBusy("");
  };

  const shareText = (url) =>
    `Dear ${d?.client_name || "Client"},%0D%0A%0D%0A` +
    `Please review your private accommodation proposal for ` +
    `${encodeURIComponent(d?.name || "your delegation")} ` +
    `(${d?.arrival || ""} - ${d?.departure || ""}):%0D%0A%0D%0A` +
    `${encodeURIComponent(url)}%0D%0A%0D%0A` +
    `You can accept, request alternatives, or decline directly on the page.`;

  const emailProposal = (url) => {
    // Opens Gmail in the browser with everything pre-filled — no mail app needed.
    const to = (d?.client_contact || "").trim();
    const subject = encodeURIComponent(`Rebook Proposal - ${d?.name || ""}`);
    window.open(
      `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to.includes("@") ? to : "")}&su=${subject}&body=${shareText(url)}`,
      "_blank");
    return true;
  };

  const whatsappProposal = (url) => {
    window.open(`https://wa.me/?text=${shareText(url)}`, "_blank");
  };

  // Arriving from "Request Book" (?autosend=1): run the same
  // Request-to-Client flow automatically, exactly once.
  useEffect(() => {
    if (searchParams.get("autosend") !== "1") return;
    if (!d || selected.length === 0 || busy) return;
    setSearchParams({}, { replace: true });
    requestToClient();
    // eslint-disable-next-line
  }, [d, selected.length]);

  // One click: always build a fresh quotation from the current
  // basket, then link + email it to the client. No extra steps.
  const requestToClient = async () => {
    setBusy("quote");
    let q = null;
    try {
      await issueQuotation(id);
      const qs = await listQuotations({ delegationId: id });
      q = qs[0];
      await load();
    } catch (e) { alert(e.message); setBusy(""); return; }
    setBusy("");
    if (q) await doShare(q);
  };

  const doShare = async (q) => {
    setBusy("share" + q.id);
    try {
      // Expire links of OLDER quotations so the client can only act
      // on the newest proposal (old emails stop working).
      for (const oldQ of quotes) {
        if (oldQ.id === q.id) continue;
        for (const l of (oldQ.share_links || [])) {
          if (!l.revoked_at) {
            try { await revokeShareLink(l.id); } catch { /* best effort */ }
          }
        }
      }
      const token = await createShareLink(q.id, 30);
      const url = `${window.location.origin}/proposal/${token}`;
      setLastToken(url);
      setLastPdf(`/quotation/${q.id}?share=${token}`);
      navigator.clipboard?.writeText(url);
      await load();
      // Automatic email via the deployed send-proposal function;
      // if it fails (not set up / client has no email), Gmail opens pre-filled.
      const to = (d?.client_contact || "").trim();
      setEmailedTo(null); setEmailFail(false);
      if (to.includes("@")) {
        try {
          const { data: fx, error: fxErr } = await supabase.functions.invoke("send-proposal", {
            body: { to, clientName: d?.client_name, delegationName: d?.name,
                    arrival: d?.arrival, departure: d?.departure, url },
          });
          if (fxErr || fx?.error) {
            console.error("send-proposal failed:", fxErr || fx?.error);
            setEmailFail(true);
          } else {
            setEmailedTo(to);
          }
        } catch (e) {
          console.error("send-proposal failed:", e);
          setEmailFail(true);
        }
      }
    } catch (e) { alert(e.message); }
    setBusy("");
  };

  if (!d) return <div className="p-8 text-charcoal/50">{err || "Loading…"}</div>;

  const nights = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);

  const fmtD = (x) => x
    ? new Date(x + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
    : "—";

  const Cell = ({ label, children, className = "" }) => (
    <div className={`px-4 py-3 ${className}`}>
      <p className="text-[9px] font-bold uppercase tracking-[0.22em] text-charcoal/45">{label}</p>
      <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-charcoal">{children}</p>
    </div>
  );

  return (
    <div className="py-1">
      <Link to="/agent/delegations"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-charcoal/60 transition hover:text-gold">
        <ArrowLeft className="h-4 w-4" /> All delegations
      </Link>

      <h1 className="mt-3 font-serif text-2xl font-extrabold capitalize text-charcoal sm:text-4xl lg:text-5xl">{d.name}</h1>

      {/* Client strip */}
      {(d.client_name || d.country || d.client_contact) && (
        <div className="relative mt-5 overflow-hidden rounded-2xl bg-white shadow-soft lg:max-w-3xl">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-gold via-gold/40 to-transparent" />
          <div className="grid grid-cols-3">
            {[["Client", d.client_name], ["Country", d.country], ["Contact", d.client_contact]]
              .filter(([, v]) => v).map(([k, v], i) => (
                <div key={k} className={`min-w-0 px-4 py-4 sm:px-5 ${i > 0 ? "border-l border-charcoal/[0.07]" : ""}`}>
                  <p className="text-[9px] font-bold uppercase tracking-[0.22em] text-charcoal/45">{k}</p>
                  <p className="mt-1.5 truncate font-serif text-sm font-bold capitalize text-charcoal sm:text-xl" title={v}>{v}</p>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Stay card */}
      <div className="relative mt-5 overflow-hidden rounded-2xl bg-white shadow-soft lg:max-w-3xl">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-gold via-gold/40 to-transparent" />
        <div className="grid grid-cols-2 lg:grid-cols-4">
          {[
            ["Check-in", fmtD(d.arrival)],
            ["Check-out", fmtD(d.departure)],
            ["Nights", d.arrival && d.departure ? nights(d.arrival, d.departure) : "—"],
            ["Total Guests", d.total_guests || "—"],
          ].map(([k, v], i) => (
            <div key={k}
              className={`px-4 py-4 sm:px-5 ${i % 2 === 1 ? "border-l border-charcoal/[0.07]" : ""} ${i > 1 ? "border-t border-charcoal/[0.07] lg:border-t-0" : ""} ${i === 2 ? "lg:border-l lg:border-charcoal/[0.07]" : ""}`}>
              <p className="text-[9px] font-bold uppercase tracking-[0.22em] text-charcoal/45">{k}</p>
              <p className="mt-1.5 font-serif text-xl font-bold text-charcoal">{v}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Actions */}
      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <Link to={`/agent/planner?for=${d.id}`} className="btn justify-center border border-gold/60 bg-white text-charcoal hover:bg-gold hover:text-white"><Ic n="ask" className="h-4 w-4 fill-none stroke-current stroke-2" /> Write requirement</Link>
        <button onClick={() => setMatchOpen(true)}
          className="btn justify-center border border-gold/60 bg-white text-charcoal hover:bg-gold hover:text-white">
          <Sparkles className="h-4 w-4 text-gold" /> Smart Match
        </button>
        <button onClick={() => setAddOpen(true)} className="btn-gold justify-center">
          <Plus className="h-4 w-4" /> Add Property
        </button>
        <button onClick={() => setEditOpen(true)}
          className="btn justify-center border border-charcoal/20 bg-white text-charcoal hover:border-gold hover:text-gold">
          <Pencil className="h-4 w-4" /> Edit Delegation
        </button>
      </div>

      {err && (
        <div className="mt-5 flex items-start gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {err}
        </div>
      )}
      {lastToken && emailedTo && !emailFail ? (
        /* Email delivered — no need to show the raw link */
        <div className="mt-5 flex items-center gap-2 rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          Proposal sent to {emailedTo} — awaiting client decision.
        </div>
      ) : lastToken && (
        <div className="mt-5 flex flex-wrap items-center gap-2 rounded-xl bg-gold/10 p-4 text-sm text-charcoal">
          <Share2 className="h-4 w-4 text-gold" />
          <span className="font-semibold">Private link (copied):</span>
          {emailFail && (
            <span className="w-full rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-700">
              Automatic email could not be sent — use the Email or WhatsApp button below to send the link.
            </span>
          )}
          <code className="break-all text-xs">{lastToken}</code>
          <button onClick={() => navigator.clipboard?.writeText(lastToken)} className="btn-outline px-2 py-1 text-xs"><Copy className="h-3 w-3" />Copy</button>
          <button onClick={() => emailProposal(lastToken)} className="btn-gold px-3 py-1 text-xs">
            Email{(d?.client_contact || "").includes("@") ? ` to ${d.client_contact}` : ""}
          </button>
          <button onClick={() => whatsappProposal(lastToken)}
            className="rounded-full bg-[#25D366] px-3 py-1 text-xs font-bold text-white hover:opacity-90">
            WhatsApp
          </button>
          {lastPdf && (
            <Link to={lastPdf} className="btn-gold px-3 py-1 text-xs">
              Open PDF with clickable links
            </Link>
          )}
        </div>
      )}

      {/* Documents prepared by the admin (Covering Letter · Proposal · Invoice) */}
      <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-[#e0dbd0] bg-[#fcfbf7] px-4 py-3">
        <Link to={`/delegation-docs/${d.id}`} className="btn bg-[#B64455] px-4 py-2 text-sm text-white hover:bg-[#8f2f3d]">
          Documents
        </Link>
        <span className="text-xs text-charcoal/55">Covering Letter · Proposal · Invoice and Contract — available once the admin has issued them.</span>
      </div>

      {/* Section head */}
      <div className="mt-9">
        <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-gold">
          {d.name}{d.arrival ? ` · ${fmtD(d.arrival)} – ${fmtD(d.departure)}` : ""}
        </p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-x-4">
          <h2 className="font-serif text-3xl font-extrabold text-charcoal">Selected Properties</h2>
          <span className="pb-1 text-sm font-bold text-charcoal/50">{selected.length > 0 && items.some((i) => byId.has(i.property_id)) ? `${selected.length} selected · ${roomsSum(items.map((i) => byId.get(i.property_id)).filter(Boolean))}` : selected.length}</span>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="card-luxe mt-4 p-10 text-center text-charcoal/50">
          Basket is empty — add properties for this delegation.
        </div>
      ) : (
        <div className="mt-4 space-y-5">
          {items.map((it) => {
            const p = prices[it.id]; const a = avail[it.id];
            const info = pimg[it.property_id] || {};
            return (
              <div key={it.id} className="relative overflow-hidden rounded-2xl bg-white shadow-soft">
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-gold via-gold/40 to-transparent" />

                {/* Header */}
                <div className="flex items-center gap-4 p-4 sm:p-5">
                  {info.img && (() => {
                    // 1 person per bedroom → "3 persons" label on the photo
                    const persons = Number(info.beds) > 0 ? Number(info.beds) * (it.units || 1) : 0;
                    const pic = (
                      <span className="relative block shrink-0">
                        <img loading="lazy" src={info.img} alt="" className="h-20 w-24 rounded-xl object-cover sm:h-24 sm:w-32" />
                        {persons > 0 && (
                          <span className="absolute inset-x-1 bottom-1 flex items-center justify-center gap-1 rounded-lg bg-charcoal/85 px-1.5 py-0.5 text-[11px] font-bold text-white backdrop-blur">
                            <Users className="h-3 w-3 text-gold" /> {persons} {persons === 1 ? "person" : "persons"}
                          </span>
                        )}
                      </span>
                    );
                    return info.slug ? <Link to={`/property/${info.slug}`} className="shrink-0">{pic}</Link> : pic;
                  })()}
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-gold">
                      {(info.type || "Residence")}{info.code ? ` · ${info.code}` : ""}
                    </p>
                    <p className="mt-0.5 truncate font-serif text-xl font-extrabold text-charcoal">
                      {info.slug ? (
                        <Link to={`/property/${info.slug}`} className="transition hover:text-gold">{it.properties?.title}</Link>
                      ) : it.properties?.title}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-charcoal/50">
                      {it.properties?.location}
                      {it.inventory_groups?.name ? ` · ${it.inventory_groups.name}` : ""}
                      {` · ${it.units} unit${it.units > 1 ? "s" : ""}`}
                      {floorFact(rooms[it.property_id]) ? ` · ${floorFact(rooms[it.property_id]).value}` : ""}
                    </p>
                  </div>
                </div>

                {/* Details grid */}
                <div className="grid grid-cols-2 border-t border-charcoal/[0.07] bg-cloud/40">
                  <Cell label="Check-in"><Calendar className="h-3.5 w-3.5 text-gold" />{fmtD(it.check_in)}</Cell>
                  <Cell label="Check-out" className="border-l border-charcoal/[0.07]"><Calendar className="h-3.5 w-3.5 text-gold" />{fmtD(it.check_out)}</Cell>
                </div>
                <div className="grid grid-cols-3 border-t border-charcoal/[0.07] bg-cloud/40">
                  <Cell label="Bedrooms"><BedIcon className="h-3.5 w-3.5 text-gold" />{info.beds ?? "—"}</Cell>
                  <Cell label="Bathrooms" className="border-l border-charcoal/[0.07]"><BathIcon className="h-3.5 w-3.5 text-gold" /><span>{info.baths ?? "—"}{ensuiteText(rooms[it.property_id]) && <small className="block text-[11px] font-medium text-charcoal/55">{ensuiteText(rooms[it.property_id])}</small>}</span></Cell>
                  <Cell label="Max Guests" className="border-l border-charcoal/[0.07]"><Users className="h-3.5 w-3.5 text-gold" />{info.guests ?? it.guests ?? "—"}</Cell>
                </div>
                {(() => {
                  const km = parseFloat(String(info.congress || "").replace(",", "."));
                  const cols = km ? "grid-cols-4" : "grid-cols-2";
                  return (
                    <div className={`grid ${cols} border-t border-charcoal/[0.07] bg-cloud/40`}>
                      <Cell label="Promenade"><WalkIcon className="h-3.5 w-3.5 text-gold" />{info.promenade || "—"}</Cell>
                      <Cell label="Congress Center" className="border-l border-charcoal/[0.07]"><MapPin className="h-3.5 w-3.5 text-gold" />{info.congress || "—"}</Cell>
                      {km ? (<>
                        <Cell label="Drive" className="border-l border-charcoal/[0.07]">≈{Math.max(1, Math.round(km * 2))} min</Cell>
                        <Cell label="Walk" className="border-l border-charcoal/[0.07]">≈{Math.max(1, Math.round(km * 12))} min</Cell>
                      </>) : null}
                    </div>
                  );
                })()}

                {/* Footer */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-charcoal/[0.07] px-4 py-3 sm:px-5">
                  <div className="text-xs font-bold">
                    {a != null && (
                      <span className={`rounded-full px-3 py-1.5 ${a >= it.units ? "bg-gold/15 text-gold" : "bg-red-50 text-red-500"}`}>
                        {a >= it.units ? `${a} available` : a === 0 ? "Sold out" : `Only ${a} left`}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    {it.status === "booked" ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-charcoal px-4 py-2 text-xs font-bold text-white">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Booked
                      </span>
                    ) : p == null ? (
                      <span className="text-xs text-charcoal/40">…</span>
                    ) : p.line_total_minor != null ? (
                      <div className="text-right">
                        <p className="font-serif text-xl font-extrabold text-charcoal">{chf(p.line_total_minor)}</p>
                        <p className="text-[11px] text-charcoal/45">{chf(p.unit_price_minor)} / {p.basis}</p>
                      </div>
                    ) : (
                      <button disabled={busy === "pr" + it.id} onClick={() => doPriceRequest(it)}
                        className="rounded-full bg-gold/10 px-4 py-2 text-xs font-bold text-gold hover:bg-gold hover:text-white">
                        <Tag className="mr-1 inline h-3 w-3" />Request Price
                      </button>
                    )}
                    {taken(it) && byId.get(it.property_id) && <span className="v35"><button type="button" className="vbtn gold" onClick={() => setSwap(it)}><Ic n="swap" />Swap</button></span>}
                    {it.status === "selected" && (
                      <button aria-label="Remove from the delegation" onClick={() => doRemove(it.id)} className="text-charcoal/30 transition hover:text-red-500">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {swap && <div className="v35"><SwapSheet old={byId.get(swap.property_id)} full busy={busy === "swap"} list={swapList(properties, byId.get(swap.property_id), items.map((i) => i.property_id))} onClose={() => setSwap(null)} onPick={doSwap} /></div>}

      {/* Provisional total */}
      {selected.length > 0 && (
        <div className="relative mt-6 overflow-hidden rounded-2xl bg-white p-5 shadow-soft sm:p-6">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-gold via-gold/40 to-transparent" />
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-charcoal/45">
                Provisional Total{missing.length ? ` (${missing.length} price${missing.length > 1 ? "s" : ""} pending)` : ""}
              </p>
              <p className="mt-1 font-serif text-4xl font-extrabold text-charcoal">{chf(total)}</p>
            </div>
          </div>
          {/* Workflow status chips */}
          <div className="mt-3 flex flex-wrap gap-2 text-xs font-bold">
            {quotes[0] && (
              quotes[0].client_status === "accepted" ? (
                <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-emerald-700">✓ Client accepted</span>
              ) : quotes[0].client_status === "rejected" ? (
                <span className="rounded-full bg-red-50 px-3 py-1.5 text-red-600">
                  Client rejected{quotes[0].client_comment ? ` — ${quotes[0].client_comment}` : ""}
                </span>
              ) : quotes[0].client_status === "changes_requested" ? (
                <span className="rounded-full bg-amber-50 px-3 py-1.5 text-amber-600">
                  Client requested changes{quotes[0].client_comment ? ` — ${quotes[0].client_comment}` : ""}
                </span>
              ) : (
                <span className="rounded-full bg-cloud px-3 py-1.5 text-charcoal/60">Awaiting client decision</span>
              )
            )}
            {d.proposal_status === "pending" && (
              <span className="rounded-full bg-amber-50 px-3 py-1.5 text-amber-600">Awaiting admin approval</span>
            )}
            {d.proposal_status === "approved" && (
              <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-emerald-700">✓ Admin approved</span>
            )}
            {d.proposal_status === "rejected" && (
              <span className="rounded-full bg-red-50 px-3 py-1.5 text-red-600">
                Admin rejected{d.proposal_note ? ` — ${d.proposal_note}` : ""}
              </span>
            )}
          </div>

          {d.proposal_status === "approved" && (
            <SubmitRequests delegationId={d.id} items={selected.filter((i) => i.status === "selected")} />
          )}
          {/* properties set to "instant" can still be booked directly */}
          {d.proposal_status === "approved" && selected.some((i) => i.status === "selected") && selected.every((i) => i.properties?.booking_mode === "instant") && (
            <div className="mt-4">
              <button disabled={busy === "book"} onClick={doBook}
                className="btn w-full justify-center bg-charcoal text-white hover:bg-gold sm:w-auto">
                <CheckCircle2 className="h-4 w-4" /> {busy === "book" ? "Booking…" : "Confirm Booking (reserve dates)"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Floating action bar — Generate PDF · Share · Request Booking Confirmation */}
      {selected.length > 0 && (
        <div className="sticky bottom-3 z-30 mt-6 print:hidden">
          <div className="flex gap-2 rounded-2xl border border-gold/25 bg-white/95 p-2.5 shadow-lift backdrop-blur sm:gap-3 sm:p-3">
            <button
              disabled={busy === "quote"}
              onClick={async () => {
                if (quotes[0]) { window.open(`/quotation/${quotes[0].id}`, "_blank"); return; }
                setBusy("quote");
                try {
                  await issueQuotation(id);
                  const qs = await listQuotations({ delegationId: id });
                  await load();
                  if (qs[0]) window.open(`/quotation/${qs[0].id}`, "_blank");
                } catch (e) { alert(e.message); }
                setBusy("");
              }}
              className="btn-outline flex-1 justify-center whitespace-nowrap px-2 py-3 text-xs sm:text-sm">
              <FileText className="h-4 w-4" />
              {busy === "quote" ? "Generating…" : "Generate PDF"}
            </button>
            <button
              disabled={!quotes[0] || busy === ("share" + quotes[0]?.id)}
              onClick={() => quotes[0] && doShare(quotes[0])}
              className="btn-outline flex-1 justify-center whitespace-nowrap px-2 py-3 text-xs disabled:opacity-40 sm:text-sm">
              <Share2 className="h-4 w-4" /> Share
            </button>
            {quotes[0]?.client_status === "accepted" || d.proposal_status === "pending" || d.proposal_status === "approved" ? (
              /* Client approved → send the contract/invoice request to admin */
              <button
                disabled={busy === "proposal" || d.proposal_status === "pending" || d.proposal_status === "approved"}
                onClick={doRequestBooking}
                className="btn-gold flex-1 justify-center whitespace-nowrap px-2 py-3 text-xs disabled:opacity-40 sm:text-sm">
                <CheckCircle2 className="h-4 w-4" />
                {busy === "proposal" ? "Sending…"
                  : d.proposal_status === "pending" ? "Sent to Admin"
                  : d.proposal_status === "approved" ? "Approved"
                  : "Contract Invoice"}
              </button>
            ) : (quotes[0]?.client_status === "pending" || !quotes[0]?.client_status) &&
              (quotes[0]?.share_links || []).some((l) => !l.revoked_at && (!l.expires_at || new Date(l.expires_at) > new Date())) ? (
              /* Proposal already emailed → waiting for the client to decide */
              <button disabled
                className="btn flex-1 justify-center whitespace-nowrap bg-cloud px-2 py-3 text-xs text-charcoal/60 sm:text-sm">
                <Share2 className="h-4 w-4" /> Awaiting Client Decision
              </button>
            ) : (
              /* Before client approval → send the proposal to the client */
              <button
                disabled={!!busy}
                onClick={requestToClient}
                className="btn-gold flex-1 justify-center whitespace-nowrap px-2 py-3 text-xs sm:text-sm">
                <Share2 className="h-4 w-4" />
                {quotes[0]?.client_status === "rejected" || quotes[0]?.client_status === "changes_requested"
                  ? "Re-send to Client" : "Request to Client"}
              </button>
            )}
          </div>
        </div>
      )}

      <div className="mt-10 border-t border-charcoal/10 pt-4 text-center text-[10px] font-bold uppercase tracking-[0.35em] text-charcoal/35">
        Confidential · Subject to NDA / NCA
      </div>

      {editOpen && (
        <EditDelegationModal
          delegation={d}
          onClose={() => setEditOpen(false)}
          onSaved={() => { setEditOpen(false); load(); }}
        />
      )}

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

  // 1 guest = 1 bedroom: the guests input drives the bedroom requirement
  const bedNeed = guests ? Number(guests)
    : delegation.rooms_required ? Number(delegation.rooms_required) : null;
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
    if (bedsRemaining != null && bedsRemaining > 0)
      su = Math.max(1, Math.ceil(bedsRemaining / bedPerUnit(r)));
    return Math.min(r.free_units, su);
  };

  const addRow = async (r, units) => {
    if (bedsRemaining === 0) {
      alert("All required bedrooms are already allocated."); return;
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

        {bedNeed != null && results && (
          <div className={`px-5 py-2.5 text-sm font-bold ${bedsRemaining === 0 ? "bg-emerald-50 text-emerald-700" : "bg-gold/10 text-charcoal"}`}>
            🛏 {bedsCovered} / {bedNeed} bedrooms allocated
            {bedsRemaining === 0 ? " ✓" : ` — ${bedsRemaining} remaining`}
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
                  <div key={r.group_id} className="px-4 py-3.5 sm:px-5">
                    {/* Line 1: photo + title + availability */}
                    <div className="flex items-start gap-3">
                      {r.image && <img loading="lazy" src={r.image} alt="" className="h-14 w-20 shrink-0 rounded-xl object-cover" />}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-bold leading-tight text-charcoal">{r.title}</p>
                        <p className="truncate text-xs text-charcoal/50">
                          {r.location} · {r.group_name}
                          {r.instant ? " · Instant" : " · Enquiry"}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                        {r.free_units} free
                      </span>
                    </div>

                    {/* Line 2: spec grid */}
                    <SpecGrid
                      className="mt-2.5"
                      rows={[[
                        { label: "Bedrooms", icon: BedIcon, value: r.bedrooms },
                        { label: "Bathrooms", icon: BathIcon, value: r.bathrooms },
                        { label: "Promenade", icon: WalkIcon, value: r.promenade },
                        { label: "Congress", icon: MapPin, value: r.congress },
                      ]]}
                    />

                    {/* Line 3: price + action */}
                    <div className="mt-2.5 flex items-center justify-between gap-3">
                      <span className="text-sm font-bold text-charcoal">
                        {r.price_minor != null
                          ? <>{chf(r.price_minor)}<span className="ml-1 text-[10px] font-normal text-charcoal/45">/{r.basis}{r.basis === "night" && nightsN ? ` × ${nightsN}n` : ""}</span></>
                          : <span className="text-[10px] font-bold text-amber-600">PRICE ON REQUEST</span>}
                      </span>
                      {added ? (
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-500 text-white shadow-soft">
                          <CheckCircle2 className="h-5 w-5" />
                        </span>
                      ) : (
                        <button disabled={busy === r.group_id} onClick={() => addRow(r, su)}
                          className="btn-gold px-5 py-2 text-xs">
                          <ShoppingCart className="h-3.5 w-3.5" /> Add{su > 1 ? ` ${su}` : ""}
                        </button>
                      )}
                    </div>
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
                  {p.gallery?.[0]?.url && <img loading="lazy" src={p.gallery[0].url} alt="" className="h-12 w-16 rounded-lg object-cover" />}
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
              {sel.gallery?.[0]?.url && <img loading="lazy" src={sel.gallery[0].url} alt="" className="h-14 w-20 rounded-lg object-cover" />}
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


/* ---- Edit delegation details (same fields as creation) ---- */
function EditDelegationModal({ delegation: d, onClose, onSaved }) {
  const [f, setF] = useState({
    name: d.name || "", client_name: d.client_name || "",
    client_contact: d.client_contact || "", country: d.country || "",
    event_name: d.event_name || "", arrival: d.arrival || "", departure: d.departure || "",
    total_guests: d.total_guests || "", rooms_required: d.rooms_required || "",
    max_guests_per_unit: d.max_guests_per_unit || "",
    preferred_location: d.preferred_location || "",
    accommodation_preference: d.accommodation_preference || "anywhere",
    requirements: d.requirements || "",
  });
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setF((v) => ({ ...v, [k]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateDelegation(d.id, {
        name: f.name.trim(),
        client_name: f.client_name || null,
        client_contact: f.client_contact || null,
        country: f.country || null,
        event_name: f.event_name || null,
        arrival: f.arrival || null,
        departure: f.departure || null,
        total_guests: f.total_guests ? Number(f.total_guests) : null,
        rooms_required: f.rooms_required ? Number(f.rooms_required) : null,
        max_guests_per_unit: f.max_guests_per_unit ? Number(f.max_guests_per_unit) : null,
        preferred_location: f.preferred_location || null,
        accommodation_preference: f.accommodation_preference || "anywhere",
        requirements: f.requirements || null,
      });
      onSaved();
    } catch (err) { alert(err.message); }
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4">
      <form onSubmit={save} className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-lift">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-serif text-xl font-bold text-charcoal">Edit Delegation</h2>
          <button type="button" onClick={onClose}><X className="h-5 w-5 text-charcoal/50" /></button>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input className="field-luxe sm:col-span-2" placeholder="Delegation name *" value={f.name} onChange={set("name")} required />
          <input className="field-luxe" placeholder="Client / organization" value={f.client_name} onChange={set("client_name")} />
          <input className="field-luxe" placeholder="Client contact (email/phone)" value={f.client_contact} onChange={set("client_contact")} />
          <select className="field-luxe" value={f.country} onChange={set("country")}>
            <option value="">Country…</option>
            {COUNTRIES.map(([n, c]) => <option key={c} value={n}>{n}</option>)}
          </select>
          <input className="field-luxe" placeholder="Event name" value={f.event_name} onChange={set("event_name")} />
          <label className="text-xs font-semibold text-charcoal/50">Total Guests
            <input type="number" min="1" className="field-luxe mt-1" value={f.total_guests} onChange={set("total_guests")} />
          </label>
          <label className="text-xs font-semibold text-charcoal/50">Bedrooms Required
            <input type="number" min="1" className="field-luxe mt-1" value={f.rooms_required} onChange={set("rooms_required")} />
          </label>
          <label className="text-xs font-semibold text-charcoal/50">Max Guests Per Unit
            <input type="number" min="1" className="field-luxe mt-1" value={f.max_guests_per_unit} onChange={set("max_guests_per_unit")} />
          </label>
          <label className="text-xs font-semibold text-charcoal/50">Preferred Location
            <select className="field-luxe mt-1 w-full" value={f.preferred_location} onChange={set("preferred_location")}>
              <option value="">Any location</option>
              {ACTIVE_LOCATIONS.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-charcoal/50">Check-in
            <input type="date" className="field-luxe mt-1" value={f.arrival} onChange={set("arrival")} />
          </label>
          <label className="text-xs font-semibold text-charcoal/50">Check-out
            <input type="date" className="field-luxe mt-1" value={f.departure} onChange={set("departure")} />
          </label>
          <label className="text-xs font-semibold text-charcoal/50 sm:col-span-2">Accommodation Preference
            <select className="field-luxe mt-1 w-full" value={f.accommodation_preference} onChange={set("accommodation_preference")}>
              <option value="one_property">All at One Property</option>
              <option value="clustered">Close Vicinity / Clustered</option>
              <option value="anywhere">Anywhere</option>
            </select>
          </label>
          <textarea className="field-luxe sm:col-span-2" rows="2" placeholder="Special requirements" value={f.requirements} onChange={set("requirements")} />
        </div>
        <button disabled={saving} className="btn-gold mt-5 w-full py-3">
          {saving ? "Saving…" : "Save Changes"}
        </button>
      </form>
    </div>
  );
}
