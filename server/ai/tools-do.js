/**
 * Doing things for the person.
 *  open_page: opens a page of our site on the screen (only pages of the own role; the page itself checks the rights again).
 *  Everything else here is prepared, shown as a card and done once after "Confirm", with the login of the person and
 *  the same database functions as the buttons on the pages. Not possible on purpose: payments received, contracts,
 *  deleting, users and rights, settings of the AI.
 */
import { TOWNS, chf, isFree } from "../../src/utils/homes.js";
import { FLOORS_MAX, FLOOR_MAX, FLOOR_MIN, checkEnsuite, floorKind, floorName, roomError } from "../../src/utils/rooms.js";
import { listPrice } from "../../src/utils/requests.js";
import { findProperty } from "./catalog.js";
import { DATE, PROPERTY, day, fail, money, obj, ok, taken } from "./toolkit.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const int = (maximum, description) => ({ type: "integer", minimum: 1, maximum, description });

/* ---------------- open a page ---------------- */
const ALL = { home: ["/", "Start page"], listings: ["/listings", "Properties"], wishlist: ["/wishlist", "Saved properties"], accommodations: ["/accommodations", "Accommodations"], concierge: ["/concierge", "VIP Concierge"], events: ["/events", "Events"], calendar_of_events: ["/calendar", "Calendar"], guides: ["/guides", "Guides"], contact: ["/contact", "Contact"], about: ["/about", "About us"] };
const PAGES = {
  customer: { ...ALL, account: ["/account", "My account"] }, vendor: { ...ALL, account: ["/vendor", "My properties"] },
  agent: { ...ALL, account: ["/agent", "My account"], profile: ["/agent/profile", "Profile"], delegations: ["/agent/delegations", "Delegations"], bookings: ["/agent/bookings", "Bookings, requests and offers"], quotations: ["/agent/quotations", "Quotations"], price_requests: ["/agent/price-requests", "Price requests"], messages: ["/agent/messages", "Messages"] },
  admin: { ...ALL, account: ["/admin", "Properties (admin)"], manage_properties: ["/admin", "Properties (admin)"], add_property: ["/admin/new", "Add Property"], statuses: ["/admin/statuses", "Statuses"], agents: ["/admin/agents", "Agents"], add_agent: ["/admin/agents/new", "New agent"], requests: ["/admin/requests", "Requests"], delegations: ["/admin/delegations", "Delegations"], price_requests: ["/admin/price-requests", "Price requests"], proposals: ["/admin/proposals", "Proposals"], booking_requests: ["/admin/booking-requests", "Booking requests"], bookings: ["/admin/bookings", "Bookings"], booking_calendar: ["/admin/calendar", "Booking calendar"], report: ["/admin/report", "Report"], property_reports: ["/admin/property-reports", "Property reports"], booking_setup: ["/admin/booking-setup", "Booking setup"], messages: ["/admin/inbox", "Messages"], enquiries: ["/admin/messages", "Enquiries"], ai_center: ["/admin/ai", "AI Center"] },
};
const NAMES = [...new Set([...Object.values(PAGES).flatMap((x) => Object.keys(x)), "property", "edit_property", "delegation", "documents", "smart_finder"])];
export const open_page = {
  title: "Opening the page", module: "chat", roles: ["admin", "agent", "customer", "vendor"],
  description: "Open a page of the website on the user's screen. Use it when the user asks to open, show or go to something, or when the page is needed for the next step. 'listings' can have filters. 'property', 'edit_property' (admin) need 'property'; 'delegation' and 'documents' need 'id' from get_proposals.",
  schema: obj({ page: { type: "string", enum: NAMES }, property: PROPERTY, id: { type: "string", maxLength: 40 }, filters: obj({ words: { type: "string", maxLength: 80 }, town: { type: "string", enum: TOWNS }, bedrooms: int(20), bathrooms: int(20), guests: int(60), max_price_chf: int(1e8), min_price_chf: int(1e8), max_walk_minutes: int(120), type: { type: "string", maxLength: 40 }, status: { type: "string", enum: ["available", "offered", "reserved", "sold", "next"] } }) }, ["page"]),
  async run(ctx, a) {
    let path, name;
    if (a.page === "property" || a.page === "edit_property") {
      if (a.page === "edit_property" && ctx.role !== "admin") fail("Only the admin can edit properties.");
      const p = findProperty(await ctx.catalog(), a.property, ctx.page); if (!p) fail("No property with this name. Search for it first.");
      path = `/property/${encodeURIComponent(p.slug)}${a.page === "edit_property" ? "?edit=1" : ""}`; name = p.title;
    } else if (a.page === "delegation" || a.page === "documents") {
      if (!["admin", "agent"].includes(ctx.role)) fail("This page is not for you."); if (!UUID.test(a.id || "")) fail("Use the id from get_proposals.");
      const [d] = ok(await ctx.sb.from("delegations").select("id,name").eq("id", a.id).limit(1)); if (!d) fail("No delegation with this id.");
      path = a.page === "documents" ? `/delegation-docs/${d.id}` : ctx.role === "admin" ? "/admin/delegations" : `/agent/delegations/${d.id}`; name = d.name;
    } else if (a.page === "smart_finder") { if (!["admin", "agent"].includes(ctx.role)) fail("This page is not for you."); path = "smart-finder"; name = "Smart Finder"; }
    else { const x = PAGES[ctx.role]?.[a.page]; if (!x) fail("This page does not exist for this user."); [path, name] = x; }
    if (a.page === "listings" && a.filters) {
      const f = a.filters, q = new URLSearchParams(), put = (k, v) => v !== undefined && q.set(k, String(v));
      put("keyword", f.words); put("location", f.town); put("bedrooms", f.bedrooms); put("bathrooms", f.bathrooms); put("guests", f.guests); put("minPrice", f.min_price_chf); put("maxPrice", f.max_price_chf); put("congressWalk", f.max_walk_minutes); put("propertyType", f.type); put("stage", f.status);
      if (String(q)) path += `?${q}`;
    }
    return { data: { opened: name, note: "The page opens on the user's screen now." }, go: { path, name } };
  },
};

/* ---------------- agent ---------------- */
const byRef = async (ctx, ref, cols) => { const [r] = ok(await ctx.sb.from("booking_requests").select(cols).eq("reference", String(ref).trim().toUpperCase()).limit(1)); return r || fail("No request with this reference. Read the list first."); };
const run = async (ctx, fn, args, texts = {}) => { const { data, error } = await ctx.sb.rpc(fn, args); if (error) { const k = Object.keys(texts).find((x) => error.message.includes(x)); if (!k) console.error(`[ai] ${fn}:`, error.message); fail(k ? texts[k] : "It was not possible. Please try it on the page itself."); } return data; };
const REF = { type: "string", maxLength: 40, description: "reference, e.g. BR-261227-AB12C" };
const OFFER = { TAKEN: "These dates have just been taken.", NOT_OPEN: "This offer is no longer open.", NOT_ALLOWED: "This is not allowed.", BAD_STATUS: "The status has changed. Please ask again.", BAD_PRICE: "Please check the price.", BAD_DATES: "The dates have passed." };

export const answer_offer = {
  title: "Preparing the answer", module: "chat", roles: ["agent"], write: true,
  description: "Prepare accepting or rejecting an open offer (reference from get_booking_requests). Accepting reserves the dates.",
  schema: obj({ reference: REF, accept: { type: "boolean" } }, ["reference", "accept"]),
  async prepare(ctx, a) {
    const r = await byRef(ctx, a.reference, "id,reference,property_id,property_title,check_in,check_out,status,price_minor,deposit_minor,conditions,offer_expires_at");
    if (r.status !== "offered" || new Date(r.offer_expires_at) <= new Date()) fail("This offer is no longer open.");
    return { title: a.accept ? "Accept the offer and reserve the dates" : "Reject the offer", args: { id: r.id, accept: a.accept, title: r.property_title }, details: [["Property", r.property_title], ["Stay", `${day(r.check_in)} to ${day(r.check_out)}`], ["Price", chf(money(r.price_minor))], ["Refundable deposit", chf(money(r.deposit_minor) || 0)], ...(r.conditions ? [["Conditions", r.conditions]] : [])], cards: [r.property_id] };
  },
  async execute(ctx, a) {
    const s = await run(ctx, "respond_offer", { p_request: a.id, p_accept: a.accept }, OFFER);
    if (s === "expired") fail("The time to accept is over.");
    return { text: a.accept ? `**${a.title}** is reserved. Rebook prepares the contract. [Bookings](/agent/bookings)` : `The offer for **${a.title}** is rejected.` };
  },
};
export const cancel_request = {
  title: "Preparing the cancellation", module: "chat", roles: ["agent"], write: true,
  description: "Prepare cancelling an own booking request that is not reserved yet.", schema: obj({ reference: REF }, ["reference"]),
  async prepare(ctx, a) { const r = await byRef(ctx, a.reference, "id,property_title,check_in,check_out,status"); if (!["pending", "awaiting_vendor", "review", "offered"].includes(r.status)) fail("This request can no longer be cancelled here."); return { title: "Cancel the booking request", args: { id: r.id, title: r.property_title }, details: [["Property", r.property_title], ["Stay", `${day(r.check_in)} to ${day(r.check_out)}`]] }; },
  async execute(ctx, a) { await run(ctx, "cancel_booking_request", { p_request: a.id, p_reason: "" }, { ...OFFER, ASK_ADMIN: "The dates are already reserved. Please contact Rebook." }); return { text: `The request for **${a.title}** is cancelled.` }; },
};
const delegation = async (ctx, id) => { if (!UUID.test(id)) fail("Use the id from get_proposals."); const [d] = ok(await ctx.sb.from("delegations").select("id,name,arrival,departure,proposal_status,delegation_items(property_id,status)").eq("id", id).limit(1)); return d || fail("No proposal with this id."); };
export const add_to_proposal = {
  title: "Preparing the change", module: "proposal", roles: ["agent"], write: true,
  description: "Prepare adding homes to an existing delegation of the agent. Dates come from the delegation unless given.",
  schema: obj({ proposal: { type: "string", description: "id from get_proposals" }, homes: { type: "array", minItems: 1, maxItems: 20, items: PROPERTY }, check_in: DATE, check_out: DATE }, ["proposal", "homes"]),
  async prepare(ctx, a) {
    const d = await delegation(ctx, a.proposal), from = a.check_in || d.arrival, to = a.check_out || d.departure; if (!from || !to || !(from < to)) fail("Which dates? The delegation has none."); if (from <= ctx.today) fail("The dates are not in the future.");
    const list = await ctx.catalog(), have = new Set(d.delegation_items.filter((i) => i.status !== "removed").map((i) => i.property_id)), busy = await taken(ctx, from, to);
    const homes = a.homes.map((h) => findProperty(list, h, ctx.page) || fail(`Property not found: ${h}`)), bad = homes.filter((p) => !isFree(p) || busy.has(p.id)), add = homes.filter((p) => !have.has(p.id)); if (bad.length) fail(`Not available: ${bad.map((p) => p.title).join(", ")}`); if (!add.length) fail("These homes are already in the proposal.");
    return { title: `Add ${add.length === 1 ? "1 home" : `${add.length} homes`} to the proposal`, args: { id: d.id, name: d.name, from, to, homes: add.map((p) => ({ id: p.id, title: p.title })) }, details: [["Proposal", d.name], ["Homes", add.map((p) => p.title).join(", ")], ["Stay", `${day(from)} to ${day(to)}`], ...(d.proposal_status === "approved" ? [["Note", "The proposal is already approved. The new homes are asked for separately."]] : [])], cards: add.map((p) => p.id) };
  },
  async execute(ctx, a) {
    const missed = [];
    for (const h of a.homes) { const { data: g } = await ctx.sb.from("inventory_groups").select("id").eq("property_id", h.id).eq("active", true).order("created_at").limit(1), r = await ctx.sb.from("delegation_items").insert({ delegation_id: a.id, property_id: h.id, group_id: g?.[0]?.id || null, units: 1, check_in: a.from, check_out: a.to }); if (r.error) { console.error("[ai] item:", r.error.message); missed.push(h.title); } }
    if (missed.length === a.homes.length) fail("The homes could not be added.");
    return { text: `Added to **${a.name}**. [Open it](/agent/delegations/${a.id})${missed.length ? `\n\nNot added: ${missed.join(", ")}` : ""}`, basket: true };
  },
};
export const send_proposal = {
  title: "Preparing the proposal", module: "proposal", roles: ["agent"], write: true,
  description: "Prepare sending an existing proposal to Rebook for approval.", schema: obj({ proposal: { type: "string", description: "id from get_proposals" } }, ["proposal"]),
  async prepare(ctx, a) { const d = await delegation(ctx, a.proposal), n = d.delegation_items.filter((i) => i.status === "selected").length; if (d.proposal_status === "pending") fail("It is already waiting for approval."); if (!n) fail("There are no homes in it yet."); return { title: "Send the proposal to Rebook", args: { id: d.id, name: d.name }, details: [["Proposal", d.name], ["Homes", String(n)], ...(d.arrival ? [["Stay", `${day(d.arrival)} to ${day(d.departure)}`]] : [])] }; },
  async execute(ctx, a) { await run(ctx, "send_proposal", { p_delegation: a.id }, { EMPTY_BASKET: "There are no homes in it yet." }); return { text: `**${a.name}** is sent to Rebook for approval.` }; },
};

/* ---------------- admin ---------------- */
export const decide_proposal = {
  title: "Preparing the decision", module: "copilot", roles: ["admin"], write: true,
  description: "Prepare approving or rejecting a proposal that waits for approval.", schema: obj({ proposal: { type: "string", description: "id from get_proposals" }, approve: { type: "boolean" }, note: { type: "string", maxLength: 500, description: "reason for the agent" } }, ["proposal", "approve"]),
  async prepare(ctx, a) {
    const d = await delegation(ctx, a.proposal); if (d.proposal_status !== "pending") fail("This proposal does not wait for approval.");
    const [r] = ok(await ctx.sb.from("ai_reviews").select("checks").eq("kind", "proposal").eq("entity_id", d.id).limit(1)), bad = (r?.checks || []).filter((c) => c.ok === false).map((c) => c.text);
    return { title: a.approve ? "Approve the proposal" : "Reject the proposal", args: { id: d.id, name: d.name, approve: a.approve, note: a.note || null }, details: [["Proposal", d.name], ["Homes", String(d.delegation_items.filter((i) => i.status !== "removed").length)], ...(a.note ? [["Note to the agent", a.note]] : []), ...(bad.length ? [["Automatic check", bad.join("; ")]] : [])] };
  },
  async execute(ctx, a) { await run(ctx, "decide_proposal", { p_delegation: a.id, p_approve: a.approve, p_note: a.note }, { NOT_PENDING: "Somebody has already decided it." }); return { text: `**${a.name}** is ${a.approve ? "approved" : "rejected"}. The agent was told.` }; },
};
export const make_offer = {
  title: "Preparing the offer", module: "copilot", roles: ["admin"], write: true,
  description: "Prepare the answer to a booking request: an offer to the agent (price for the whole stay; without a price our list price is used) or 'not available'.",
  schema: obj({ reference: REF, available: { type: "boolean" }, price_chf: int(1e8), deposit_chf: { type: "integer", minimum: 0, maximum: 1e8 }, conditions: { type: "string", maxLength: 1500 }, hours: int(2160, "time to accept; empty = the setting") }, ["reference", "available"]),
  async prepare(ctx, a) {
    const r = await byRef(ctx, a.reference, "id,property_id,property_title,check_in,check_out,status,agents(name),properties(numeric_price)");
    if (!["pending", "awaiting_vendor", "review", ...(a.available ? ["expired", "unavailable"] : [])].includes(r.status)) fail("This request is no longer open.");
    const base = [["Property", r.property_title], ["Agent", r.agents?.name || "?"], ["Stay", `${day(r.check_in)} to ${day(r.check_out)}`]];
    if (!a.available) return { title: "Tell the agent: not available", args: { id: r.id, title: r.property_title, available: false, note: a.conditions || "" }, details: base, cards: [r.property_id] };
    const list = listPrice(r.properties?.numeric_price, r.check_in, r.check_out), price = a.price_chf || list; if (!price) fail("There is no list price. Which price?"); const deposit = a.deposit_chf ?? Math.round(price * 0.1);
    return { title: "Send the offer to the agent", args: { id: r.id, title: r.property_title, available: true, price, deposit, conditions: a.conditions || "", hours: a.hours || null }, details: [...base, ["Price", `${chf(price)}${list && list !== price ? ` (list price ${chf(list)})` : ""}`], ["Refundable deposit", chf(deposit)], ["Time to accept", a.hours ? `${a.hours} hours` : "as in the settings"], ...(a.conditions ? [["Conditions", a.conditions]] : [])], cards: [r.property_id] };
  },
  async execute(ctx, a) {
    if (a.available) await run(ctx, "admin_make_offer", { p_request: a.id, p_price_minor: a.price * 100, p_deposit_minor: a.deposit * 100, p_conditions: a.conditions, p_hours: a.hours }, OFFER); else await run(ctx, "admin_close_request", { p_request: a.id, p_note: a.note }, OFFER);
    return { text: a.available ? `The offer for **${a.title}** is sent to the agent. [Booking requests](/admin/booking-requests)` : `The agent was told that **${a.title}** is not available.` };
  },
};
const FIELDS = { price_chf: ["List price", "numeric_price", "numericPrice"], bedrooms: ["Bedrooms", "bedrooms", "bedrooms"], bathrooms: ["Bathrooms", "bathrooms", "bathrooms"], max_guests: ["Max. guests", "max_guests", "maxGuests"], size: ["Area", "size", "size"], floor: ["Floor", "floor_number", "floorNumber"], number_of_floors: ["Number of Floors", "number_of_floors", "numberOfFloors"], ensuite_bathrooms: ["En-suite bathrooms", "ensuite_bathrooms", "ensuiteBathrooms"], parking: ["Parking", "parking", "parking"], description: ["Short description", "short_description", "shortDescription"], visible_to_agents: ["Shown to agents", "visible_agents", "visibleAgents"] };
export const update_property = {
  title: "Preparing the change", module: "copilot", roles: ["admin"], write: true,
  description: "Prepare changing details of one property: list price of the WEF week, bedrooms, bathrooms, guests, area, floor (apartments and other homes in a building; 0 = ground floor, -1 = basement), number of floors (chalet, bungalow, villa, house), en-suite bathrooms (part of all bathrooms), parking, short description, shown to agents or hidden. Only values the admin has given.",
  schema: obj({ property: PROPERTY, price_chf: int(1e7), bedrooms: { type: "integer", minimum: 0, maximum: 60 }, bathrooms: { type: "integer", minimum: 0, maximum: 60 }, max_guests: int(1000), size: { type: "string", maxLength: 40 }, floor: { type: "integer", minimum: FLOOR_MIN, maximum: FLOOR_MAX }, number_of_floors: int(FLOORS_MAX), ensuite_bathrooms: { type: "integer", minimum: 0, maximum: 60 }, parking: { type: "string", maxLength: 80 }, description: { type: "string", maxLength: 600 }, visible_to_agents: { type: "boolean" } }, ["property"]),
  async prepare(ctx, a) {
    const p = findProperty(await ctx.catalog(), a.property, ctx.page); if (!p) fail("No property with this name."); const keys = Object.keys(FIELDS).filter((k) => a[k] !== undefined); if (!keys.length) fail("What should be changed?");
    const [now] = ok(await ctx.sb.from("properties").select(`numeric_price,bedrooms,bathrooms,max_guests,size,parking,short_description,visible_agents${keys.some((k) => /floor|ensuite/.test(k)) ? ",floor_number,number_of_floors,ensuite_bathrooms" : ""}`).eq("id", p.id).limit(1)), show = (k, v) => (v === null || v === undefined || v === "" ? "empty" : typeof v === "boolean" ? (v ? "yes" : "no") : k === "floor" ? floorName(v) : k === "price_chf" ? (Number(v) > 0 ? chf(v) : "on request") : String(v).slice(0, 200));
    const kind = floorKind(p.propertyType); if (a.floor !== undefined && kind !== "floor") fail(`${p.title} is a ${p.propertyType}: it has a number of floors, not a floor.`); if (a.number_of_floors !== undefined && kind !== "floors") fail(`${p.title} is a ${p.propertyType}: it has a floor, not a number of floors.`);
    const wrong = checkEnsuite(a.ensuite_bathrooms ?? now?.ensuite_bathrooms ?? "", a.bathrooms ?? now?.bathrooms); if (wrong) fail(wrong);
    return { title: `Change ${p.title}`, args: { id: p.id, title: p.title, slug: p.slug, set: Object.fromEntries(keys.map((k) => [k, a[k]])) }, details: keys.map((k) => [FIELDS[k][0], `${show(k, now?.[FIELDS[k][1]])} → ${show(k, a[k])}`]), cards: [p.id] };
  },
  async execute(ctx, a) {
    const row = {}, patch = {}; for (const [k, v] of Object.entries(a.set)) if (FIELDS[k]) { row[FIELDS[k][1]] = v; patch[FIELDS[k][2]] = v; }
    if ("numeric_price" in row) { row.price = `CHF ${Number(row.numeric_price).toLocaleString("en-US")}`; patch.price = row.price; }
    const { data, error } = await ctx.sb.from("properties").update(row).eq("id", a.id).select("id"); if (error || !data?.length) { if (error) console.error("[ai] property:", error.message); fail(roomError(error?.message) || "The change could not be saved."); }
    return { text: `**[${a.title}](/property/${a.slug})** is changed.`, patch: { id: a.id, ...patch } };
  },
};
const STEPS = ["available", "offered", "reserved", "sold"], LABEL = { available: "Available", offered: "Offered", reserved: "Reserved", sold: "Sold out", next: "Book for next year" };
export const set_property_status = {
  title: "Preparing the status", module: "copilot", roles: ["admin"], write: true,
  description: "Prepare a new status set by hand: available → offered → reserved → sold, one step at a time; next = for the next year (only from available or sold).",
  schema: obj({ property: PROPERTY, status: { type: "string", enum: Object.keys(LABEL) } }, ["property", "status"]),
  async prepare(ctx, a) {
    const p = findProperty(await ctx.catalog(), a.property, ctx.page); if (!p) fail("No property with this name.");
    const [f] = ok(await ctx.sb.from("property_flags").select("sale_status").eq("property_id", p.id).limit(1)), now = f?.sale_status || "available", good = a.status === "next" ? ["available", "sold"].includes(now) : now === "next" ? a.status === "available" : Math.abs(STEPS.indexOf(a.status) - STEPS.indexOf(now)) === 1;
    if (now === a.status) fail(`It is already ${LABEL[now]}.`); if (!good) fail(`Now it is ${LABEL[now]}. Only one step at a time is possible.`);
    return { title: `Set the status of ${p.title}`, args: { id: p.id, title: p.title, status: a.status }, details: [["Property", p.title], ["Status", `${LABEL[now]} → ${LABEL[a.status]}`]], cards: [p.id] };
  },
  async execute(ctx, a) { const { error } = await ctx.sb.from("property_flags").upsert({ property_id: a.id, sale_status: a.status }, { onConflict: "property_id" }); if (error) { console.error("[ai] status:", error.message); fail("The status could not be changed."); } return { text: `**${a.title}** is now ${LABEL[a.status]}.`, flag: { id: a.id, status: a.status } }; },
};
export const set_payment_deadline = {
  title: "Preparing the date", module: "copilot", roles: ["admin"], write: true,
  description: "Prepare the payment deadline of a booking. It does not record a payment.", schema: obj({ booking: { type: "string", maxLength: 60, description: "reference of the booking" }, date: DATE }, ["booking", "date"]),
  async prepare(ctx, a) { const [b] = ok(await ctx.sb.from("bookings").select("id,reference,payment_deadline,payment_status,status").eq("reference", a.booking.trim()).limit(1)); if (!b) fail("No booking with this reference."); if (b.status === "Cancelled" || b.payment_status === "paid") fail("This booking is cancelled or already paid."); if (a.date < ctx.today) fail("The date is in the past."); return { title: "Set the payment deadline", args: { id: b.id, reference: b.reference, date: a.date }, details: [["Booking", b.reference], ["Pay by", `${b.payment_deadline ? `${day(b.payment_deadline)} → ` : ""}${day(a.date)}`]] }; },
  async execute(ctx, a) { await run(ctx, "set_payment_deadline", { p_booking: a.id, p_deadline: a.date, p_note: null, p_apply_increase: false }); return { text: `**${a.reference}**: payment due ${day(a.date)}. The agent was told.` }; },
};
