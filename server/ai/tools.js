/**
 * Everything the assistant can do. Nothing else is possible for the model: no SQL, no other tables, no mails.
 *
 * name, title     name for the model / short text for the screen while it runs
 * module, roles   switch in the AI Center / who may use it
 * write           true = nothing is done; the person gets a card to confirm (prepare → confirm → execute)
 * run(ctx, args)  → { data, cards? }   data goes to the model, cards are property ids for the screen
 * say(data, ctx)  → the same result in plain words, for the ready-made questions without AI
 *
 * ctx: { sb (Supabase client with the PERSON'S login), role, agent, userId, page, catalog(), today }
 */
import { askFind } from "../../src/utils/clientRequest.js";
import { makePlans, checkDates, checkAnswer, isEstimate, EMPTY, bedroomsNeeded, sleeps, bedsOf } from "../../src/utils/planner.js";
import { TOWNS, chf, nightsOf, rentOf, WEEK, VAT, DEPOSIT } from "../../src/utils/homes.js";
import { compute, withDefaults } from "../../src/utils/delegationDocs.js";
import { REQUEST_STATUS, listPrice } from "../../src/utils/requests.js";
import { facts, findProperty, isFree, pages } from "./catalog.js";

export class ToolError extends Error {}
const fail = (t) => { throw new ToolError(t); };
const ok = ({ data, error }) => { if (error) { console.error("[ai tool]", error.message); fail("The data could not be read."); } return data || []; };
const money = (minor) => (minor == null ? null : Math.round(minor / 100));
const day = (iso) => (iso ? String(iso).slice(0, 10).split("-").reverse().join(".") : "?");
const WISHES = ["Parking", "Lift", "Wi-Fi", "Workspace", "Balcony", "Fireplace", "Dishwasher", "Washing machine", "Luxury", "Modern"];
const DATE = { type: "string", format: "date", description: "YYYY-MM-DD" };
const obj = (properties, required = []) => ({ type: "object", additionalProperties: false, properties, required });
const PROPERTY = { type: "string", description: "id, slug or exact title of a property; empty for the property that is open on the screen" };

/** Properties that our booking calendar has taken on these dates (same rule as takenProperties in the browser). */
async function taken(ctx, from, to) {
  const known = new Set((await pages((a, b) => ctx.sb.from("inventory_groups").select("id,property_id").eq("active", true).order("id").range(a, b))).map((g) => g.property_id));
  if (!known.size) return known;
  const free = new Set(ok(await ctx.sb.rpc("find_matching_properties", { p_in: from, p_out: to, p_guests: null, p_location: null })).map((r) => r.property_id));
  return new Set([...known].filter((id) => !free.has(id)));
}
const dates = (ctx, a) => { if (!a.check_in && !a.check_out) return false; const e = checkDates(a.check_in, a.check_out, ctx.today); if (e) fail(e); return true; };
const stateOn = (p, busy) => (!isFree(p) ? "not available" : busy?.has(p.id) ? "taken on these dates in our calendar" : "no conflict in our system; the owner still has to confirm");
const openRole = (ctx) => ctx.role === "admin" || ctx.role === "agent" || fail("This is only for agents and the admin.");

/* ---------------- properties ---------------- */
const search_properties = {
  title: "Searching properties", module: "property_search", roles: ["admin", "agent", "customer", "vendor"],
  description: "Search the real property database. Use it for every request to find or list homes. Returns the best matches; the screen shows them as cards. 'open_points' must be told to the user, never guessed.",
  schema: obj({
    guests: { type: "integer", minimum: 1, maximum: 300, description: "people in ONE home" }, bedrooms: { type: "integer", minimum: 1, maximum: 60, description: "at least, in one home" }, bathrooms: { type: "integer", minimum: 1, maximum: 60 },
    town: { type: "string", enum: TOWNS }, max_price_chf: { type: "integer", minimum: 1, maximum: 100000000, description: "rent for the whole stay" }, max_walk_minutes: { type: "integer", minimum: 1, maximum: 180, description: "walk to the Congress Centre" },
    check_in: DATE, check_out: DATE, type: { type: "string", enum: ["Apartment", "Villa", "House", "Penthouse", "Chalet", "Studio", "Hotel"] }, wishes: { type: "array", items: { type: "string", enum: WISHES }, maxItems: 10 }, limit: { type: "integer", minimum: 1, maximum: 12 },
  }),
  async run(ctx, a) {
    const withDates = dates(ctx, a);
    const busy = withDates ? await taken(ctx, a.check_in, a.check_out) : null;
    let list = (await ctx.catalog()).filter((p) => !busy?.has(p.id));
    if (a.type) list = list.filter((p) => String(p.propertyType || "").toLowerCase() === a.type.toLowerCase());
    const r = askFind(list, { guests: a.guests || 0, beds: a.bedrooms || 0, baths: a.bathrooms || 0, budget: a.max_price_chf || 0, town: a.town || "", walk: a.max_walk_minutes || 0, wish: a.wishes || [], from: withDates ? a.check_in : null, to: withDates ? a.check_out : null });
    const best = r.all.slice(0, a.limit || 6);
    return { data: { searched: list.length, full_matches: r.good, shown: best.map((x) => ({ ...facts(x.p), does_not_fit: x.miss.map((m) => m.t), open_points: x.open.map((m) => m.t) })), note: withDates ? "Homes that our calendar has taken on these dates are left out. The owner still has to confirm." : "No dates given: availability was not checked." }, cards: best.map((x) => x.p.id) };
  },
};
const get_property = {
  title: "Reading the property", module: "property_search", roles: ["admin", "agent", "customer", "vendor"],
  description: "Details of one property, or up to 4 to compare them.",
  schema: obj({ properties: { type: "array", items: PROPERTY, minItems: 1, maxItems: 4 } }, ["properties"]),
  async run(ctx, a) {
    const list = await ctx.catalog(), hits = a.properties.map((x) => findProperty(list, x, ctx.page)), miss = a.properties.filter((x, i) => !hits[i]);
    if (!hits.some(Boolean)) fail("No property with this name. Search for it first.");
    return { data: { properties: hits.filter(Boolean).map((p) => facts(p, true)), not_found: miss }, cards: hits.filter(Boolean).map((p) => p.id) };
  },
  say: (d) => d.properties.map((p) => [`**[${p.title}](${p.link})**`, `- ${[p.type, p.place, p.size].filter(Boolean).join(", ")}`, `- Status: ${p.status}`, `- ${p.list_price_chf ? `${chf(p.list_price_chf)} for the WEF week (16 to 23 January 2027), without VAT and deposit` : "Price on request"}`, p.max_guests ? `- Up to ${p.max_guests} guests` : "", p.walk_minutes_estimate ? `- About ${p.walk_minutes_estimate} min walk to the Congress Centre` : "", p.amenities.length ? `- ${p.amenities.slice(0, 12).join(", ")}` : ""].filter(Boolean).join("\n")).join("\n\n"),
};
const check_availability = {
  title: "Checking the calendar", module: "property_search", roles: ["admin", "agent"],
  description: "Check our own calendar for up to 10 properties on given dates. It does not ask the owner.",
  schema: obj({ properties: { type: "array", items: PROPERTY, minItems: 1, maxItems: 10 }, check_in: DATE, check_out: DATE }, ["properties", "check_in", "check_out"]),
  async run(ctx, a) {
    dates(ctx, a);
    const list = await ctx.catalog(), busy = await taken(ctx, a.check_in, a.check_out), hits = a.properties.map((x) => findProperty(list, x, ctx.page)).filter(Boolean);
    if (!hits.length) fail("No property with this name.");
    return { data: { check_in: a.check_in, check_out: a.check_out, result: hits.map((p) => ({ id: p.id, title: p.title, availability: stateOn(p, busy) })) }, cards: hits.map((p) => p.id) };
  },
};
const plan_accommodation = {
  title: "Planning the accommodation", module: "planner", roles: ["admin", "agent"],
  description: "Find homes that together fit a delegation. Ask first for missing answers: delegates, VIPs, executives, dates; then budget and number of homes if the user has a wish. Every VIP and every executive gets an own bedroom, others share two per bedroom. Capacity and prices are calculated here, never by you.",
  schema: obj({ delegates: { type: "integer", minimum: 1, maximum: 500 }, vips: { type: "integer", minimum: 0, maximum: 500 }, executives: { type: "integer", minimum: 0, maximum: 500 }, homes: { type: "integer", minimum: 1, maximum: 60 }, check_in: DATE, check_out: DATE, budget_chf: { type: "integer", minimum: 1, maximum: 100000000 }, town: { type: "string", enum: TOWNS }, max_walk_minutes: { type: "integer", minimum: 1, maximum: 180 }, wishes: { type: "array", items: { type: "string", enum: WISHES }, maxItems: 10 } }, ["delegates", "vips", "executives", "check_in", "check_out"]),
  async run(ctx, a) {
    dates(ctx, a);
    const q = { ...EMPTY, delegates: a.delegates, vip: a.vips, exec: a.executives, homes: a.homes || null, from: a.check_in, to: a.check_out, budget: a.budget_chf || null, town: a.town || null, walk: a.max_walk_minutes || 0, wish: a.wishes || [] };
    for (const k of ["vip", "exec", ...(a.homes ? ["homes"] : [])]) { const e = checkAnswer(k, q[k], q); if (e) fail(e); }
    const r = makePlans(await ctx.catalog(), q, { busy: await taken(ctx, a.check_in, a.check_out) });
    if (!r.plans.length) return { data: { plans: [], reason: r.reason, bedrooms_needed: r.need } };
    const plans = r.plans.map((p) => ({
      name: p.title, homes: p.homes.map((h) => ({ ...facts(h.p), sleeps: sleeps(h.p), bedrooms_counted: bedsOf(h.p), people: { vip: h.people.vip, executives: h.people.exec, others: h.people.other }, open_points: [...h.check.miss, ...h.check.open].map((m) => m.t) })),
      bedrooms: p.beds, rent_chf: p.rent, total_with_vat_and_deposit_chf: p.total, homes_without_price: p.homes.length - p.priced, over_budget_chf: p.over || 0,
    }));
    return { data: { bedrooms_needed: r.need, prices: isEstimate(q) ? "estimate: worked out from the price of the WEF week" : "list price for the WEF week", vat_percent: VAT, deposit_percent: DEPOSIT, plans }, cards: [...new Set(r.plans[0].homes.map((h) => h.p.id))] };
  },
};

/* ---------------- proposals, requests, bookings (own data; the admin sees all) ---------------- */
const PROPOSAL = { none: "not submitted", pending: "waits for approval", approved: "approved", rejected: "rejected" };
const get_proposals = {
  title: "Reading proposals", module: "proposal", roles: ["admin", "agent"],
  description: "Delegations with their proposal status. With 'proposal' (id or name; empty string for the one on the screen) also the homes in it.",
  schema: obj({ proposal: { type: "string" }, status: { type: "string", enum: Object.keys(PROPOSAL) } }),
  async run(ctx, a) {
    openRole(ctx);
    let q = ctx.sb.from("delegations").select("id,name,arrival,departure,total_guests,budget_minor,proposal_status,proposal_note,created_at,delegation_items(property_id,status,check_in,check_out,guests,units,properties(title,slug,bedrooms,max_guests,numeric_price))").order("created_at", { ascending: false }).limit(200);
    if (a.status) q = q.eq("proposal_status", a.status);
    const link = (d) => (ctx.role === "admin" ? "/admin/proposals" : `/agent/delegations/${d.id}`), short = (d) => ({ id: d.id, name: d.name, link: link(d), arrival: d.arrival, departure: d.departure, guests: d.total_guests, status: PROPOSAL[d.proposal_status] || d.proposal_status, homes: d.delegation_items.filter((i) => i.status !== "removed").length });
    const rows = ok(await q), ref = a.proposal ?? null;
    if (ref !== null) {
      const s = String(ref).trim().toLowerCase(), d = s ? rows.find((x) => x.id === s) || rows.find((x) => x.name.trim().toLowerCase() === s) || (rows.filter((x) => x.name.toLowerCase().includes(s)).length === 1 && rows.find((x) => x.name.toLowerCase().includes(s))) : ctx.page?.type === "delegation" && rows.find((x) => x.id === ctx.page.id);
      if (!d) fail("No proposal with this name.");
      const items = d.delegation_items.filter((i) => i.status !== "removed");
      return { data: { ...short(d), note: d.proposal_note || null, budget_chf: money(d.budget_minor), items: items.map((i) => ({ property_id: i.property_id, title: i.properties?.title || "not visible any more", check_in: i.check_in, check_out: i.check_out, guests: i.guests, bedrooms: i.properties?.bedrooms ?? null, max_guests: i.properties?.max_guests ?? null, list_price_for_stay_chf: listPrice(i.properties?.numeric_price, i.check_in, i.check_out) })) }, cards: items.map((i) => i.property_id) };
    }
    return { data: { count: rows.length, proposals: rows.slice(0, 25).map(short) } };
  },
  say: (d) => (d.items ? `**${d.name}** · ${d.status}\n${d.items.map((i) => `- ${i.title}: ${day(i.check_in)} to ${day(i.check_out)}${i.list_price_for_stay_chf ? `, ${chf(i.list_price_for_stay_chf)}` : ""}`).join("\n")}` : d.count ? `${d.count === 1 ? "1 proposal" : `${d.count} proposals`}:\n${d.proposals.slice(0, 12).map((p) => `- [${p.name}](${p.link}): ${p.status}, ${p.homes === 1 ? "1 home" : `${p.homes} homes`}`).join("\n")}` : "There are no proposals here."),
};
const get_booking_requests = {
  title: "Reading booking requests", module: "chat", roles: ["admin", "agent"],
  description: "Booking requests and time-limited offers with status, price, deposit, end time and a summary of the owner's answer. Use group 'offers' for open offers, 'waiting' for unanswered ones, 'check' for replies the admin has to check.",
  schema: obj({ group: { type: "string", enum: ["all", "offers", "waiting", "check", "reserved", "closed"] }, ends_within_hours: { type: "integer", minimum: 1, maximum: 2160 } }),
  async run(ctx, a) {
    openRole(ctx);
    const G = { offers: ["offered"], waiting: ["pending", "awaiting_vendor"], check: ["review"], reserved: ["accepted"], closed: ["declined", "expired", "unavailable", "cancelled"] };
    let q = ctx.sb.from("booking_requests").select(`id,reference,property_id,property_title,check_in,check_out,guests,status,price_minor,deposit_minor,conditions,vendor_summary,offer_expires_at,created_at${ctx.role === "admin" ? ",review_reason,agents(name)" : ""}`).order("created_at", { ascending: false }).limit(200);
    if (G[a.group]) q = q.in("status", G[a.group]);
    if (a.ends_within_hours) q = q.eq("status", "offered").lt("offer_expires_at", new Date(Date.now() + a.ends_within_hours * 36e5).toISOString());
    const rows = ok(await q);
    return { data: { count: rows.length, link: ctx.role === "admin" ? "/admin/booking-requests" : "/agent/bookings", requests: rows.slice(0, 25).map((r) => ({ reference: r.reference, property: r.property_title, agent: r.agents?.name, check_in: r.check_in, check_out: r.check_out, guests: r.guests, status: REQUEST_STATUS[r.status]?.[0] || r.status, price_chf: money(r.price_minor), deposit_chf: money(r.deposit_minor), conditions: r.conditions || null, owner_said: r.vendor_summary || null, to_check: r.review_reason || null, offer_ends: r.offer_expires_at })) } };
  },
  say: (d) => (d.count ? `${d.count === 1 ? "1 entry" : `${d.count} entries`}, see [all](${d.link}):\n${d.requests.slice(0, 12).map((r) => `- **${r.property}**, ${day(r.check_in)} to ${day(r.check_out)}: ${r.status}${r.price_chf ? `, ${chf(r.price_chf)}` : ""}${r.status === "Offer open" && r.offer_ends ? `, until ${new Date(r.offer_ends).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Zurich" })} (Davos time)` : ""}${r.to_check ? `. ${r.to_check}` : ""}${r.agent ? ` (${r.agent})` : ""}`).join("\n")}` : "Nothing here at the moment."),
};
const get_bookings = {
  title: "Reading bookings and payments", module: "chat", roles: ["admin", "agent"],
  description: "Confirmed bookings with invoices, payments received, outstanding amount and payment deadline.",
  schema: obj({ only_unpaid: { type: "boolean" }, reference: { type: "string", maxLength: 60 } }),
  async run(ctx, a) {
    openRole(ctx);
    let q = ctx.sb.from("bookings").select(`id,reference,status,total_minor,payment_status,payment_received_minor,payment_deadline,created_at,booking_items(property_title,check_in,check_out,line_total_minor),invoices(number,status,total_minor)${ctx.role === "admin" ? ",agents(name)" : ""}`).order("created_at", { ascending: false }).limit(300);
    if (a.reference) q = q.eq("reference", a.reference.trim());
    let rows = ok(await q);
    if (a.only_unpaid) rows = rows.filter((b) => b.status !== "Cancelled" && b.payment_status !== "paid");
    const left = (b) => (b.status === "Cancelled" ? 0 : Math.max(0, b.total_minor - (b.payment_received_minor || 0)));
    return { data: { count: rows.length, outstanding_total_chf: money(rows.reduce((s, b) => s + left(b), 0)), link: ctx.role === "admin" ? "/admin/bookings" : "/agent/bookings", bookings: rows.slice(0, 25).map((b) => ({ reference: b.reference, agent: b.agents?.name, status: b.status, total_chf: money(b.total_minor), received_chf: money(b.payment_received_minor || 0), outstanding_chf: money(left(b)), payment: b.payment_status || "awaiting", pay_by: b.payment_deadline, homes: b.booking_items.map((i) => `${i.property_title}, ${i.check_in} to ${i.check_out}`), invoices: b.invoices.map((i) => `${i.number}: ${i.status}`) })) } };
  },
  say: (d) => (d.count ? `${d.count === 1 ? "1 booking" : `${d.count} bookings`}, ${chf(d.outstanding_total_chf || 0)} open. [Show all](${d.link})\n${d.bookings.slice(0, 12).map((b) => `- **${b.reference}**${b.agent ? ` (${b.agent})` : ""}: ${chf(b.total_chf || 0)}, ${b.payment === "paid" ? "paid" : `${chf(b.outstanding_chf || 0)} open${b.pay_by ? `, pay by ${day(b.pay_by)}` : ""}`}`).join("\n")}` : "There are no bookings here."),
};
const get_documents = {
  title: "Reading the documents", module: "contract", roles: ["admin", "agent"],
  description: "Totals, deposit and payment dates of the issued documents (covering letter, proposal, invoice and contract) of one delegation. It is information, not legal advice.",
  schema: obj({ proposal: { type: "string", description: "id of the delegation" } }, ["proposal"]),
  async run(ctx, a) {
    openRole(ctx);
    if (!/^[0-9a-f-]{36}$/i.test(a.proposal)) fail("Use the id from get_proposals.");
    const [row] = ok(await ctx.sb.from("delegation_docs").select("data,status,updated_at").eq("delegation_id", a.proposal).limit(1));
    if (!row) return { data: { issued: false, note: "No documents are issued for this delegation yet." } };
    const doc = withDefaults(row.data), c = compute(doc);
    return { data: { status: row.status, link: `/delegation-docs/${a.proposal}`, stay_from: doc.stayFrom, stay_to: doc.stayTo, homes: doc.accommodation.rows.map((r) => ({ name: r.name, chf: Number(r.chf) || null })), subtotal_chf: c.subtotal, total_chf: c.total, first_payment_chf: c.pay1, first_payment_by: doc.invoice.deadline1, rest_chf: c.pay2, rest_by: doc.invoice.deadline2 } };
  },
};

/* ---------------- admin ---------------- */
const count = async (q) => { const { count: n, error } = await q; if (error) return null; return n; };
const admin_overview = {
  title: "Reading open work", module: "copilot", roles: ["admin"],
  description: "What is open right now: proposals, booking requests, replies to check, offers ending soon, unpaid bookings, failed automatic steps.",
  schema: obj({}),
  async run(ctx) {
    const n = (t) => ctx.sb.from(t).select("*", { count: "exact", head: true }), soon = new Date(Date.now() + 48 * 36e5).toISOString();
    const [proposals, waiting, check, offers, ending, reserved, failed, unpaid, price] = await Promise.all([
      count(n("delegations").eq("proposal_status", "pending")), count(n("booking_requests").in("status", ["pending", "awaiting_vendor"])), count(n("booking_requests").eq("status", "review")), count(n("booking_requests").eq("status", "offered")),
      count(n("booking_requests").eq("status", "offered").lt("offer_expires_at", soon)), count(n("booking_requests").eq("status", "accepted")), count(n("system_events").eq("status", "failed")), count(n("bookings").eq("status", "Confirmed").neq("payment_status", "paid")), count(n("price_requests").in("status", ["Pending", "Under Review"])),
    ]);
    return { data: { proposals_waiting: proposals, requests_waiting_for_owner: waiting, replies_to_check: check, open_offers: offers, offers_ending_within_48h: ending, reserved_not_yet_booked: reserved, unpaid_bookings: unpaid, open_price_requests: price, failed_automatic_steps: failed, note: "null = could not be read" } };
  },
  say: (d) => [["Proposals to approve", d.proposals_waiting, "/admin/proposals"], ["Owner replies to check", d.replies_to_check, "/admin/booking-requests"], ["Waiting for the owner", d.requests_waiting_for_owner, "/admin/booking-requests"], ["Open offers", d.open_offers, "/admin/booking-requests"], ["Offers ending within 48 hours", d.offers_ending_within_48h, "/admin/booking-requests"], ["Unpaid bookings", d.unpaid_bookings, "/admin/bookings"], ["Failed automatic steps", d.failed_automatic_steps, "/admin/ai?tab=events"]].map(([t, v, l]) => `- [${t}](${l}): **${v ?? "not readable"}**`).join("\n"),
};
const admin_report = {
  title: "Calculating the report", module: "copilot", roles: ["admin"],
  description: "Bookings, amounts and payments created in a period, per month, compared with the same length of time before. Only recorded figures.",
  schema: obj({ from: DATE, to: { ...DATE, description: "YYYY-MM-DD, included" } }, ["from", "to"]),
  async run(ctx, a) {
    if (!(a.from <= a.to) || nightsOf(a.from, a.to) > 800) fail("Please choose a period of up to two years.");
    const len = nightsOf(a.from, a.to) + 1, before = new Date(Date.parse(`${a.from}T00:00:00Z`) - len * 864e5).toISOString().slice(0, 10), end = new Date(Date.parse(`${a.to}T00:00:00Z`) + 864e5).toISOString().slice(0, 10);
    const read = (t, cols) => pages((x, y) => ctx.sb.from(t).select(cols).gte("created_at", before).lt("created_at", end).order("created_at").order("id").range(x, y));
    const [bookings, requests] = await Promise.all([read("bookings", "id,status,total_minor,payment_received_minor,payment_status,created_at"), read("booking_requests", "id,status,created_at").catch(() => [])]);
    const sum = (rows, req) => { const live = rows.filter((b) => b.status !== "Cancelled"); return { bookings: live.length, cancelled: rows.length - live.length, amount_chf: money(live.reduce((s, b) => s + b.total_minor, 0)), received_chf: money(live.reduce((s, b) => s + (b.payment_received_minor || 0), 0)), booking_requests: req.length, offers_accepted: req.filter((r) => r.status === "accepted").length }; };
    const now = (r) => r.created_at.slice(0, 10) >= a.from, months = {};
    for (const b of bookings.filter(now)) if (b.status !== "Cancelled") { const m = (months[b.created_at.slice(0, 7)] ||= { bookings: 0, amount_chf: 0 }); m.bookings++; m.amount_chf += money(b.total_minor); }
    return { data: { from: a.from, to: a.to, period: sum(bookings.filter(now), requests.filter(now)), period_before: { from: before, ...sum(bookings.filter((r) => !now(r)), requests.filter((r) => !now(r))) }, per_month: months } };
  },
  say: (d) => `${day(d.from)} to ${day(d.to)}\n- Bookings: **${d.period.bookings}** (before: ${d.period_before.bookings})\n- Amount: **${chf(d.period.amount_chf)}** (before: ${chf(d.period_before.amount_chf)})\n- Received: **${chf(d.period.received_chf)}**\n- Cancelled: ${d.period.cancelled}\n- Booking requests: ${d.period.booking_requests}, accepted offers: ${d.period.offers_accepted}`,
};

/* ---------------- actions: prepared here, done only after "Confirm" ---------------- */
const draft_proposal = {
  title: "Preparing the proposal", module: "proposal", roles: ["agent"], write: true,
  description: "Prepare a new delegation with homes as a proposal draft. The user gets a card to check and confirm; nothing is saved before. Use only property ids from earlier results. Do not say it is done.",
  schema: obj({ name: { type: "string", minLength: 2, maxLength: 120 }, check_in: DATE, check_out: DATE, delegates: { type: "integer", minimum: 1, maximum: 500 }, vips: { type: "integer", minimum: 0, maximum: 500 }, executives: { type: "integer", minimum: 0, maximum: 500 }, homes: { type: "array", minItems: 1, maxItems: 30, items: obj({ property: PROPERTY, guests: { type: "integer", minimum: 1, maximum: 300 } }, ["property"]) }, submit_for_approval: { type: "boolean", description: "true only when the user asked to send it to Rebook" } }, ["name", "check_in", "check_out", "delegates", "homes"]),
  async prepare(ctx, a) {
    if (!ctx.agent) fail("Only an agent can create proposals.");
    dates(ctx, a);
    const list = await ctx.catalog(), homes = [];
    for (const h of a.homes) { const p = findProperty(list, h.property, ctx.page); if (!p) fail(`Property not found: ${h.property}`); if (!homes.some((x) => x.id === p.id)) homes.push({ id: p.id, title: p.title, guests: h.guests || null, p }); }
    const busy = await taken(ctx, a.check_in, a.check_out), bad = homes.filter((h) => !isFree(h.p) || busy.has(h.id));
    if (bad.length) fail(`Not available: ${bad.map((h) => h.title).join(", ")}`);
    const rent = homes.map((h) => listPrice(rentOf(h.p), a.check_in, a.check_out)), sum = rent.reduce((s, x) => s + (x || 0), 0), q = { ...EMPTY, delegates: a.delegates, vip: a.vips || 0, exec: a.executives || 0 };
    return {
      title: a.submit_for_approval ? "Create the proposal and send it to Rebook" : "Create the proposal draft",
      args: { name: a.name.trim(), check_in: a.check_in, check_out: a.check_out, delegates: a.delegates, vips: q.vip, executives: q.exec, rooms: bedroomsNeeded(q), homes: homes.map((h) => ({ id: h.id, title: h.title, guests: h.guests })), submit: a.submit_for_approval === true },
      details: [["Name", a.name.trim()], ["Stay", `${day(a.check_in)} to ${day(a.check_out)}`], ["Delegates", String(a.delegates)], ["Homes", homes.map((h) => h.title).join(", ")], ["Rent, list price", sum ? `${chf(sum)}${rent.some((x) => !x) ? " (some prices on request)" : ""}` : "On request"]], cards: homes.map((h) => h.id),
    };
  },
  async execute(ctx, a) {
    const { data: d, error } = await ctx.sb.from("delegations").insert({ agent_id: ctx.agent, name: a.name, client_name: a.name, arrival: a.check_in, departure: a.check_out, total_guests: a.delegates, rooms_required: a.rooms, accommodation_preference: "anywhere", requirements: `${a.vips} VIP, ${a.executives} executives` }).select("id").single();
    if (error) { console.error("[ai] proposal:", error.message); fail("The proposal could not be saved."); }
    const missed = [];
    for (const h of a.homes) {
      const { data: g } = await ctx.sb.from("inventory_groups").select("id").eq("property_id", h.id).eq("active", true).order("created_at").limit(1);
      const r = await ctx.sb.from("delegation_items").insert({ delegation_id: d.id, property_id: h.id, group_id: g?.[0]?.id || null, units: 1, check_in: a.check_in, check_out: a.check_out, guests: h.guests });
      if (r.error) { console.error("[ai] item:", r.error.message); missed.push(h.title); }
    }
    let sent = false;
    if (a.submit && !missed.length) { const r = await ctx.sb.rpc("send_proposal", { p_delegation: d.id }); sent = !r.error; }
    const text = `The proposal **${a.name}** is saved${sent ? " and sent to Rebook for approval" : ""}. [Open it](/agent/delegations/${d.id})`;
    return { text: missed.length ? `${text}\n\nNot added: ${missed.join(", ")}. Please check it.` : a.submit && !sent ? `${text}\n\nIt could not be sent. Please open it and send it from there.` : text, basket: true };
  },
};
const submit_booking_requests = {
  title: "Preparing the booking requests", module: "chat", roles: ["agent"], write: true,
  description: "Prepare booking requests for the homes of an APPROVED proposal. After the user confirms, the owners are asked by e-mail. It is not a booking. Do not say it is done.",
  schema: obj({ proposal: { type: "string", description: "id from get_proposals" }, properties: { type: "array", items: { type: "string" }, maxItems: 30, description: "property ids; empty for all homes of the proposal" } }, ["proposal"]),
  async prepare(ctx, a) {
    if (!/^[0-9a-f-]{36}$/i.test(a.proposal)) fail("Use the id from get_proposals.");
    const [d] = ok(await ctx.sb.from("delegations").select("id,name,proposal_status,delegation_items(property_id,status,check_in,check_out,guests,properties(title))").eq("id", a.proposal).limit(1));
    if (!d) fail("No proposal with this id.");
    if (d.proposal_status !== "approved") fail(`This proposal is not approved yet (${PROPOSAL[d.proposal_status] || d.proposal_status}). Rebook has to approve it first.`);
    const items = d.delegation_items.filter((i) => i.status === "selected" && (!a.properties?.length || a.properties.includes(i.property_id)));
    if (!items.length) fail("There are no homes to ask for in this proposal.");
    return { title: items.length === 1 ? "Send the booking request" : `Send ${items.length} booking requests`, args: { proposal: d.id, items: items.map((i) => ({ property: i.property_id, title: i.properties?.title || "", check_in: i.check_in, check_out: i.check_out, guests: i.guests })) }, details: [["Proposal", d.name], ["Homes", items.map((i) => i.properties?.title).join(", ")], ["Stay", `${day(items[0].check_in)} to ${day(items[0].check_out)}`], ["Then", "The owners are asked by e-mail. You get an offer to accept."]], cards: items.map((i) => i.property_id) };
  },
  async execute(ctx, a) {
    const TEXT = { NOT_APPROVED: "the proposal is not approved", DUPLICATE: "already requested", TAKEN: "just taken", BAD_DATES: "dates not possible", NOT_FOUND: "no longer offered", RATE_LIMITED: "too many requests, try later" }, good = [], bad = [];
    for (const i of a.items) {
      const { error } = await ctx.sb.rpc("create_booking_request", { p_property: i.property, p_in: i.check_in, p_out: i.check_out, p_guests: i.guests || null, p_note: "", p_delegation: a.proposal });
      if (error) bad.push(`${i.title}: ${TEXT[Object.keys(TEXT).find((k) => error.message.includes(k))] || "not possible"}`); else good.push(i.title);
    }
    if (!good.length) fail(`Nothing was sent. ${bad.join("; ")}`);
    return { text: `Sent: ${good.join(", ")}. The owners are asked now. [See my requests](/agent/bookings)${bad.length ? `\n\nNot sent: ${bad.join("; ")}` : ""}`, wake: true };
  },
};

export const TOOLS = { search_properties, get_property, check_availability, plan_accommodation, get_proposals, get_booking_requests, get_bookings, get_documents, admin_overview, admin_report, draft_proposal, submit_booking_requests };
for (const [name, t] of Object.entries(TOOLS)) t.name = name;

/** Tools of this person: role and switches. modules: object with the keys that are on. */
export const toolsFor = (role, modules) => Object.values(TOOLS).filter((t) => t.roles.includes(role) && t.module in modules);

/** Check the model's arguments against the schema: wrong → ToolError, unknown fields → dropped. */
export function checkArgs(schema, v, path = "") {
  const at = path || "arguments", bad = (t) => fail(`${at}: ${t}`);
  if (schema.type === "object") {
    if (!v || typeof v !== "object" || Array.isArray(v)) bad("must be an object");
    const out = {};
    for (const k of schema.required || []) if (v[k] === undefined || v[k] === null) fail(`${path ? `${path}.` : ""}${k} is missing`);
    for (const [k, s] of Object.entries(schema.properties)) if (v[k] !== undefined && v[k] !== null) out[k] = checkArgs(s, v[k], path ? `${path}.${k}` : k);
    return out;
  }
  if (schema.type === "array") { if (!Array.isArray(v)) bad("must be a list"); if (v.length < (schema.minItems || 0) || v.length > (schema.maxItems ?? 100)) bad("wrong number of entries"); return v.map((x, i) => checkArgs(schema.items, x, `${at}[${i}]`)); }
  if (schema.type === "integer") { if (!Number.isInteger(v)) bad("must be a whole number"); if (v < (schema.minimum ?? -1e12) || v > (schema.maximum ?? 1e12)) bad(`must be between ${schema.minimum} and ${schema.maximum}`); return v; }
  if (schema.type === "boolean") { if (typeof v !== "boolean") bad("must be true or false"); return v; }
  if (typeof v !== "string") bad("must be text");
  if (schema.enum && !schema.enum.includes(v)) bad(`must be one of ${schema.enum.join(", ")}`);
  if (schema.format === "date" && (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`)) || new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) !== v)) bad("must be a date like 2027-01-16");
  if (v.length < (schema.minLength || 0) || v.length > (schema.maxLength || 300)) bad("wrong length");
  return v;
}
