/**
 * Tools that open the rest of the website to the assistant: every list of properties with exact numbers,
 * the calendar, the other records of the person or the admin, and the texts of the pages.
 * Same rules as in tools.js: login of the person, fixed columns, no contact data of clients.
 */
import { ACCESS, CONC, EVENTS, EVSV, FAQE, GUIDES, MAILTO, STEPS3, VENUES } from "../../src/data/services.js";
import { TOWNS, chf, congressKm, hasAmenity, hasLift, hasParking, isStudio, n0, rentOf, sizeCode, townOf, walkMin, VAT, DEPOSIT } from "../../src/utils/homes.js";
import { stageGroup } from "../../src/utils/filterProperties.js";
import { ensuiteOf, floorFact, floorKind } from "../../src/utils/rooms.js";
import { STAGE, findProperty } from "./catalog.js";
import { DATE, PROPERTY, dates, fail, money, obj, ok, openRole, taken } from "./toolkit.js";

const int = (description, maximum = 100) => ({ type: "integer", minimum: 0, maximum, description });
const walk = (p) => { const km = congressKm(p); return km == null ? null : walkMin(km); };
const vendor = (p) => String(p.vendorCode || "").split("-")[0].trim().toUpperCase();
const GROUPS = {
  bedrooms: (p) => (isStudio(p) ? "Studio" : n0(p.bedrooms) ? `${p.bedrooms}` : "not recorded"), town: townOf, type: (p) => p.propertyType || "not recorded", status: (p) => ({ available: "available", offered: "offered", reserved: "reserved", sold: "sold out", next: "next year" }[stageGroup(p.stage)] || p.stage), vendor: (p) => vendor(p) || "without a code",
};
const MISSING = { price: (p) => !rentOf(p), bedrooms: (p) => !isStudio(p) && !n0(p.bedrooms), bathrooms: (p) => !n0(p.bathrooms), max_guests: (p) => !n0(p.maxGuests), congress_distance: (p) => congressKm(p) == null, amenities: (p) => !p.amenities.length, description: (p) => !String(p.shortDescription || "").trim(), floor: (p) => !!floorKind(p.propertyType) && !floorFact(p), ensuite: (p) => n0(p.bathrooms) > 0 && ensuiteOf(p) === null };
const SORT = { price_low: (p) => rentOf(p), price_high: (p) => (rentOf(p) == null ? null : -rentOf(p)), nearest: congressKm, bedrooms: (p) => -n0(p.bedrooms), guests: (p) => -n0(p.maxGuests), newest: (p) => (p.createdAt ? -Date.parse(p.createdAt) : null), name: (p) => p.title };

const FILTERS = {
  status: { type: "string", enum: ["any", "available", "offered", "reserved", "sold", "next"], description: "default any" }, town: { type: "string", enum: TOWNS }, type: { type: "string", maxLength: 40, description: "Apartment, Chalet, Hotel, Office, Shop, …" },
  bedrooms: int("exactly"), min_bedrooms: int("at least"), min_bathrooms: int("at least"), min_guests: int("sleeps at least", 1000), min_price_chf: int("list price of the WEF week", 1e8), max_price_chf: int("list price of the WEF week", 1e8), max_walk_minutes: int("to the Congress Centre", 600),
  amenity: { type: "string", maxLength: 40, description: "one word, e.g. parking, lift, sauna, balcony, wifi" }, words: { type: "string", maxLength: 80, description: "words in the name or description" }, vendor: { type: "string", maxLength: 20, description: "owner code, e.g. EW (admin only)" }, missing: { type: "string", enum: Object.keys(MISSING) },
  check_in: DATE, check_out: DATE,
};
/** All properties of the person that fit the filters. */
async function filtered(ctx, a) {
  if ((a.vendor || a.group_by === "vendor") && ctx.role !== "admin") fail("Owner codes are only for the admin.");
  const busy = dates(ctx, a) ? await taken(ctx, a.check_in, a.check_out) : null, low = (s) => String(s || "").toLowerCase(), min = (v, n) => n === undefined || n0(v) >= n;
  const amen = (p) => { const w = low(a.amenity); return /park|garage/.test(w) ? hasParking(p) : /lift|elevator/.test(w) ? hasLift(p) : hasAmenity(p, new RegExp(/wi-?fi|internet/.test(w) ? "wi-?fi|wlan|internet" : w.replace(/[^\p{L}\p{N} ]/gu, "."), "i")); };
  const list = (await ctx.catalog()).filter((p) => !(ctx.role === "admin" && p.archivedAt) && !busy?.has(p.id) && (!a.status || a.status === "any" || stageGroup(p.stage) === a.status) && (!a.town || townOf(p) === a.town || low(p.location) === low(a.town)) && (!a.type || low(p.propertyType).includes(low(a.type)) || (low(a.type) === "studio" && isStudio(p)))
    && (a.bedrooms === undefined || (a.bedrooms === 0 ? isStudio(p) : Math.floor(n0(p.bedrooms)) === a.bedrooms)) && min(p.bedrooms, a.min_bedrooms) && min(p.bathrooms, a.min_bathrooms) && min(p.maxGuests, a.min_guests) && (a.min_price_chf === undefined || (rentOf(p) ?? -1) >= a.min_price_chf) && (a.max_price_chf === undefined || (rentOf(p) ?? Infinity) <= a.max_price_chf)
    && (a.max_walk_minutes === undefined || (walk(p) ?? Infinity) <= a.max_walk_minutes) && (!a.amenity || amen(p) === true) && (!a.words || low(a.words).split(/\s+/).every((w) => low(`${p.title} ${p.location} ${p.propertyType} ${p.shortDescription} ${p.highlights.join(" ")}`).includes(w))) && (!a.vendor || vendor(p) === a.vendor.trim().toUpperCase() || low(p.vendorCode) === low(a.vendor.trim())) && (!a.missing || MISSING[a.missing](p)));
  return { list, busy };
}
const sortBy = (list, key) => { const by = SORT[key || "name"]; return [...list].sort((x, y) => { const u = by(x), v = by(y); return u == null ? 1 : v == null ? -1 : typeof u === "string" ? u.localeCompare(v, "de", { numeric: true }) : u - v; }); };

export const list_properties = {
  title: "Counting and sorting the properties", module: "property_search", roles: ["admin", "agent", "customer", "vendor"],
  description: "Exact counts, prices and lists over ALL properties: how many, cheapest, most expensive, nearest, biggest, newest, average price, with a certain amenity, by owner code (admin), with missing details. Use it for 'how many', 'which is the …', 'list all …'. 'group_by' gives a table with counts and prices. Page through long lists with 'skip'.",
  schema: obj({
    ...FILTERS,
    group_by: { type: "string", enum: Object.keys(GROUPS) }, sort: { type: "string", enum: Object.keys(SORT) }, limit: { type: "integer", minimum: 1, maximum: 25 }, skip: int("for the next page", 5000),
  }),
  async run(ctx, a) {
    const { list, busy } = await filtered(ctx, a);
    const stats = (l) => { const q = l.map(rentOf).filter((x) => x != null).sort((x, y) => x - y); return { count: l.length, with_price: q.length, lowest_chf: q[0] ?? null, average_chf: q.length ? Math.round(q.reduce((s, x) => s + x, 0) / q.length) : null, highest_chf: q.at(-1) ?? null }; };
    const out = { ...stats(list), prices: "list price of the WEF week, 7 nights, without VAT and deposit", dates: busy ? `without the ones taken in our calendar from ${a.check_in} to ${a.check_out}` : "no dates checked" };
    if (a.group_by) {
      const g = new Map(); for (const p of list) { const k = GROUPS[a.group_by](p); g.set(k, [...(g.get(k) || []), p]); }
      out.group_by = a.group_by; out.groups = [...g].map(([k, l]) => ({ group: k, ...stats(l) })).sort((x, y) => (a.group_by === "bedrooms" ? String(x.group).localeCompare(String(y.group), "en", { numeric: true }) : y.count - x.count)).slice(0, 60);
      if (!a.sort && !a.limit) return { data: out };
    }
    const sorted = sortBy(list, a.sort), skip = a.skip || 0, shown = sorted.slice(skip, skip + (a.limit || 10));
    out.shown = `${shown.length ? skip + 1 : 0} to ${skip + shown.length} of ${list.length}`;
    out.properties = shown.map((p) => ({ id: p.id, title: p.title, link: `/property/${p.slug}`, place: townOf(p), type: p.propertyType || null, size: sizeCode(p) || null, max_guests: n0(p.maxGuests) || null, list_price_chf: rentOf(p), walk_minutes_estimate: walk(p), status: STAGE[p.stage] || p.stage, ...(ctx.role === "admin" && p.vendorCode ? { vendor_code: p.vendorCode } : {}) }));
    return { data: out, cards: shown.slice(0, 12).map((p) => p.id) };
  },
  say: (d) => (d.groups ? `**${d.count} properties**\n\n| ${{ bedrooms: "Bedrooms", town: "Place", type: "Kind", status: "Status", vendor: "Owner code" }[d.group_by]} | Number | From | Average |\n|---|---|---|---|\n${d.groups.map((g) => `| ${g.group} | ${g.count} | ${g.lowest_chf ? chf(g.lowest_chf) : "on request"} | ${g.average_chf ? chf(g.average_chf) : ""} |`).join("\n")}\n\nList prices for the WEF week, without VAT and deposit.` : `${d.count} properties, shown ${d.shown}`),
};

const SIZE = { pdf: 40, excel: 1000 };
export const make_file = {
  title: "Preparing the file", module: "chat", roles: ["admin", "agent"],
  description: "Create a file and download it on the user's device: kind 'pdf' = our brochure of one property or a catalogue of up to 40 (all photos, details, location); kind 'excel' = a table of properties that opens in Excel (up to 1000). Give 'properties', or 'filters' for a whole list. Use it whenever the user asks for a PDF, brochure, download, export, print version or Excel list. For contracts, invoices and quotations open the page with open_page (documents, quotations): they are downloaded there.",
  schema: obj({ kind: { type: "string", enum: ["pdf", "excel"] }, properties: { type: "array", items: PROPERTY, minItems: 1, maxItems: 40 }, filters: obj(FILTERS), sort: { type: "string", enum: Object.keys(SORT) }, title: { type: "string", maxLength: 80, description: "title of the catalogue or the list" }, format: { type: "string", enum: ["landscape", "portrait"], description: "pdf only: landscape = A4 (default), portrait = for the phone" } }, ["kind"]),
  async run(ctx, a) {
    let list;
    if (a.properties) { const all = await ctx.catalog(), hit = a.properties.map((x) => findProperty(all, x, ctx.page)), miss = a.properties.filter((x, i) => !hit[i]); if (miss.length) fail(`Property not found: ${miss.join(", ")}`); list = [...new Set(hit)]; }
    else if (a.filters && Object.keys(a.filters).length) list = sortBy((await filtered(ctx, a.filters)).list, a.sort);
    else if (a.kind === "excel") list = sortBy((await filtered(ctx, {})).list, a.sort);
    else { const p = findProperty(await ctx.catalog(), "", ctx.page); if (!p) fail("Which property?"); list = [p]; }
    if (!list.length) fail("No property fits."); if (list.length > SIZE[a.kind]) fail(`${list.length} properties are too many for one file. At most ${SIZE[a.kind]}. Ask the user to narrow it down${a.kind === "pdf" ? "; the admin can export the whole catalogue under Admin → Properties" : ""}.`);
    const title = (a.title || (list.length === 1 ? list[0].title : "Properties")).replace(/[\u0000-\u001f]/g, " ").trim(), file = { kind: a.kind, title, ids: list.map((p) => p.id), format: a.format || "landscape" };
    return { data: { started: true, kind: a.kind, title, properties: list.length, note: "The download starts on the user's device now; the card below shows the progress and a button to download again." }, file };
  },
};

export const get_calendar = {
  title: "Reading the calendar", module: "property_search", roles: ["admin", "agent"],
  description: "What is entered in our booking calendar for one property: booked, reserved or blocked dates.",
  schema: obj({ property: PROPERTY, from: DATE, to: DATE }, ["property", "from", "to"]),
  async run(ctx, a) {
    openRole(ctx); if (!(a.from < a.to)) fail("The end must be after the start.");
    const p = findProperty(await ctx.catalog(), a.property, ctx.page); if (!p) fail("No property with this name.");
    const rows = ok(await ctx.sb.rpc("get_property_calendar", { p_property: p.id, p_from: a.from, p_to: a.to })), admin = ctx.role === "admin";
    // other agents and their bookings stay invisible for an agent
    return { data: { property: p.title, from: a.from, to: a.to, entries: rows.slice(0, 60).map((r) => ({ from: r.check_in, to: r.check_out, state: { booking: "booked", block: "reserved or blocked", maintenance: "maintenance" }[r.kind] || r.kind, ...(admin ? { unit: r.unit_label, note: r.note, booking: r.reference, agent: r.agent_name } : {}) })), note: rows.length ? undefined : "Nothing is entered in this period. The owner still has to confirm." }, cards: [p.id] };
  },
};

/* what → [who, columns …]. Never names, addresses, phone numbers or messages of clients. */
const since = (d) => String(d || "").slice(0, 10);
const RECORDS = {
  sent_offers: { roles: ["admin", "agent"], text: "offers the person sent by mail or WhatsApp", link: () => "/admin/proposals", async read(sb) { return ok(await sb.from("sent_offers").select("property_ids,date_from,date_to,guests,country,sent_on,followed_on,status,via").order("created_at", { ascending: false }).limit(200)).map((r) => ({ sent: r.sent_on, homes: r.property_ids.length, stay: r.date_from ? `${r.date_from} to ${r.date_to}` : null, guests: r.guests, country: r.country || null, answer: { wait: "waiting", yes: "accepted", no: "declined" }[r.status], followed_up: r.followed_on, by: r.via === "wa" ? "WhatsApp" : "e-mail" })); } },
  quotations: { roles: ["admin", "agent"], text: "quotations with the answer of the client", link: (a) => (a ? "/admin/proposals" : "/agent/quotations"), async read(sb) { return ok(await sb.from("quotations").select("number,total_minor,valid_until,client_status,created_at,delegations(name)").order("created_at", { ascending: false }).limit(200)).map((r) => ({ number: r.number, delegation: r.delegations?.name, total_chf: money(r.total_minor), valid_until: r.valid_until, client: r.client_status, created: since(r.created_at) })); } },
  price_requests: { roles: ["admin", "agent"], text: "requests for a price", link: (a) => (a ? "/admin/price-requests" : "/agent/price-requests"), async read(sb, admin) { return ok(await sb.from("price_requests").select(`status,check_in,check_out,guests,created_at,properties(title)${admin ? ",agents(name)" : ""}`).order("created_at", { ascending: false }).limit(200)).map((r) => ({ property: r.properties?.title, stay: `${r.check_in} to ${r.check_out}`, guests: r.guests, status: r.status, agent: r.agents?.name, created: since(r.created_at) })); } },
  availability_mails: { roles: ["admin", "agent", "customer"], text: "'Check availability' mails to owners", link: () => null, async read(sb) { return ok(await sb.from("availability_requests").select("property_title,status,created_at").order("created_at", { ascending: false }).limit(200)).map((r) => ({ property: r.property_title, status: r.status, sent: since(r.created_at) })); } },
  notifications: { roles: ["admin", "agent"], text: "the latest notifications", link: () => null, async read(sb) { return ok(await sb.from("notifications").select("title,body,read_at,created_at").order("created_at", { ascending: false }).limit(60)).map((r) => ({ title: r.title, text: r.body, new: !r.read_at, at: r.created_at })); } },
  property_reports: { roles: ["admin", "agent"], text: "reported mistakes on listings", link: (a) => (a ? "/admin/property-reports" : null), async read(sb, admin, ctx) { const t = new Map((await ctx.catalog()).map((p) => [p.id, p.title])); return ok(await sb.from("property_reports").select("property_id,message,status,created_at").order("created_at", { ascending: false }).limit(200)).map((r) => ({ property: t.get(r.property_id) || "?", report: String(r.message).split("\n")[0].slice(0, 160), status: r.status, created: since(r.created_at) })); } },
  agents: { roles: ["admin"], text: "agents and their state", link: () => "/admin/agents", async read(sb) { return ok(await sb.from("agents").select("name,designation,approved,suspended_at,restricted,created_at").order("name").limit(500)).map((r) => ({ name: r.name, role: r.designation, state: r.suspended_at ? "suspended" : r.approved ? "active" : "waiting for approval", sees: r.restricted ? "only assigned properties" : "all properties", since: since(r.created_at) })); } },
  vendors: { roles: ["admin"], text: "owners with a login, their code and number of properties", link: () => "/admin", async read(sb, admin, ctx) { const n = {}; for (const p of await ctx.catalog()) n[vendor(p)] = (n[vendor(p)] || 0) + 1; return ok(await sb.from("vendors").select("vendor_prefix,name").order("vendor_prefix").limit(500)).map((r) => ({ code: r.vendor_prefix, name: r.name, properties: n[String(r.vendor_prefix).toUpperCase()] || 0 })); } },
  enquiries: { roles: ["admin"], text: "enquiries from the website, without the names of the people", link: () => "/admin/messages", async read(sb) { const [a, b] = await Promise.all([sb.from("contact_messages").select("created_at").order("created_at", { ascending: false }).limit(300), sb.from("property_requests").select("property_title,request_type,status,created_at").order("created_at", { ascending: false }).limit(300)]); return [...ok(a).map((r) => ({ kind: "contact form", created: since(r.created_at) })), ...ok(b).map((r) => ({ kind: `request: ${r.request_type}`, property: r.property_title, status: r.status, created: since(r.created_at) }))].sort((x, y) => (x.created < y.created ? 1 : -1)); } },
};
export const get_records = {
  title: "Reading the records", module: "chat", roles: ["admin", "agent"],
  description: `Other lists of the platform. what: ${Object.entries(RECORDS).map(([k, r]) => `${k} (${r.text}${r.roles.length === 1 ? "; admin only" : ""})`).join(", ")}. Names, addresses and messages of clients are not in it; the page behind 'link' shows them.`,
  schema: obj({ what: { type: "string", enum: Object.keys(RECORDS) }, status: { type: "string", maxLength: 40, description: "only entries with this status or answer" }, limit: { type: "integer", minimum: 1, maximum: 50 } }, ["what"]),
  async run(ctx, a) {
    const r = RECORDS[a.what], admin = ctx.role === "admin"; if (!r.roles.includes(ctx.role) || (r.roles.length === 1 && !("copilot" in (ctx.modules || {})))) fail("This list is only for the admin.");
    let rows = await r.read(ctx.sb, admin, ctx); const count = (l) => { const n = {}; for (const x of l) { const k = x.status || x.answer || x.state || x.client || x.kind; if (k) n[k] = (n[k] || 0) + 1; } return n; }, all = rows.length, by_status = count(rows);
    if (a.status) rows = rows.filter((x) => [x.status, x.answer, x.state, x.client].some((v) => String(v || "").toLowerCase() === a.status.toLowerCase()));
    return { data: { count: rows.length, all, by_status, link: r.link(admin), entries: rows.slice(0, a.limit || 20) } };
  },
};

/* ---------- texts of the website ---------- */
const service = ([, title, , line, need, points]) => ({ title, what: line, we_need: need, included: points });
const INFO = {
  concierge: () => ({ page: "/concierge", services: CONC.map(service), how_it_works: STEPS3.map((s) => s.join(": ")) }),
  event_services: () => ({ page: "/events", services: EVSV.map(service), venues: VENUES.map((v) => v.join(": ")), questions: FAQE.map(([q, a]) => ({ q, a })) }),
  event_calendar: () => ({ page: "/calendar", note: "Publicly announced events; the host decides on access and may change the times.", events: EVENTS.map((e) => ({ event: e.t, host: e.h, place: e.p || "not announced", from: e.from, to: e.to, access: ACCESS[e.x] })) }),
  guides: () => ({ page: "/guides", guides: GUIDES.map(([title, , parts]) => ({ title, text: parts.map((x) => x.join(": ")) })) }),
  prices_and_terms: () => ({ list_price: "for 7 nights, 16 to 23 January 2027", other_dates: "worked out by the number of nights; an estimate until the offer", vat_percent: VAT, refundable_deposit_percent: DEPOSIT, visitors_tax: "paid on top", house_rules: GUIDES[3][2].map((x) => x.join(": ")) }),
  statuses: () => ({ available: "free, no offer sent yet", high_demand: "still free, asked for by several clients", offered: "an offer is out; not binding, still possible", reserved: "a client has accepted; payment is open", booked_or_sold_out: "paid, no longer possible", next_year: "only for the following WEF" }),
  contact: () => ({ page: "/contact", email: MAILTO, note: "The contact form reaches the team. After sign-in there are also messages in the account." }),
  how_to: ({ role }) => (role === "admin" ? {
    edit_a_property: "Open the property and press Edit; or Admin → Properties. Photos: full form.", add_a_property: "Admin → Add Property. 'Fill from a document' reads a PDF or photo.", approve_a_proposal: "Admin → Proposals", booking_requests_and_offers: "Admin → Booking Requests: check replies, make an offer, change the end time; 'Offer settings' for the standard time", payments: "Admin → Bookings: set the deadline, record a payment", status_of_a_property: "Admin → Statuses", block_dates: "Admin → Calendar", agents: "Admin → Agents: create a login, approve, limit to some properties", documents: "Covering letter, proposal, invoice and contract: from the delegation, 'Documents'", ai_settings: "Admin → AI Center",
  } : {
    plan_a_delegation: "Smart Finder on the start page, or ask me here", create_a_proposal: "Agent → Delegations → New Delegation, add homes, then send it to Rebook", after_approval: "Open the delegation and send the booking requests. You get an offer with an end time.", accept_an_offer: "Bookings → Requests and offers → Accept offer", quotation_for_the_client: "In the delegation: Generate PDF, then Share", saved_homes: "The heart on a property; list under Wishlist", check_availability: "Button on the property page: asks the owner by e-mail", report_a_mistake: "The flag on the property page",
  }),
};
export const website_info = {
  title: "Reading the website", module: "chat", roles: ["admin", "agent", "customer", "vendor"],
  description: "Texts and facts of the website: concierge (transfers, chefs, security, planning), event_services (hosting, speaking, media, badges, advertising, venues, questions), event_calendar (events of the WEF week with place and access), guides (getting to Davos, the town, security zone, house rules), prices_and_terms, statuses, contact, how_to (where to do what in the platform). Use it before you answer such questions.",
  schema: obj({ topics: { type: "array", minItems: 1, maxItems: 4, items: { type: "string", enum: Object.keys(INFO) } } }, ["topics"]),
  run: async (ctx, a) => ({ data: Object.fromEntries(a.topics.map((t) => [t, INFO[t](ctx)])) }),
};
