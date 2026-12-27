/* Which questions are offered to whom, and on which page. quick = answered without AI, ask = free question, to = page. */
const has = (m, k) => m.includes(k);

export const pageOf = (path) => {
  let m;
  if ((m = /^\/property\/([^/]+)/.exec(path))) return { type: "property", id: decodeURIComponent(m[1]) };
  if ((m = /^\/agent\/delegations\/([0-9a-f-]{36})/.exec(path))) return { type: "delegation", id: m[1] };
  if (/^\/(agent|admin)\/booking/.test(path)) return { type: "bookings" };
  if (path.startsWith("/admin")) return { type: "admin" };
  if (path === "/" || path.startsWith("/listings")) return { type: "listings" };
  return null;
};

export function suggestions({ role, modules, page }) {
  const free = has(modules, "interactive"), out = [];
  const quick = (label, key, mod = "chat") => has(modules, mod) && out.push({ label, quick: key }), ask = (label, text, mod) => free && has(modules, mod) && out.push({ label, ask: text || label });
  if (page?.type === "property") { quick("About this property", "property", "property_search"); if (role !== "customer") ask("Is this home free in the WEF week?", "Is this property free from 16 to 23 January 2027?", "property_search"); ask("Find similar homes", "Find homes similar to this one", "property_search"); }
  if (page?.type === "delegation") { quick("About this proposal", "proposal", "proposal"); ask("What is missing in this proposal?", "Look at this proposal. Do the homes fit the number of guests, and what is missing?", "proposal"); }
  if (role === "agent") {
    ask("Find accommodation", "I am looking for accommodation", "property_search"); if (has(modules, "planner")) out.push(free ? { label: "Plan a delegation", ask: "Help me plan the accommodation for a delegation" } : { label: "Plan a delegation", finder: true });
    quick("Show pending offers", "offers"); quick("Check vendor responses", "requests"); quick("Check my bookings", "bookings"); ask("Generate a proposal", "I want to create a proposal", "proposal"); quick("Show my proposals", "proposals", "proposal"); quick("Show outstanding invoices", "unpaid"); quick("Free homes by size", "sizes", "property_search"); ask("What is on in Davos this week?", "Which events take place in the WEF week, and which are open to everyone?", "chat");
  } else if (role === "admin") {
    quick("What is open right now?", "overview", "copilot"); quick("Show pending booking requests", "waiting"); quick("Show vendor responses to check", "replies"); quick("Show offers ending in 48 hours", "expiring"); quick("Show outstanding deposits and invoices", "unpaid"); quick("Report for this month", "report", "copilot"); quick("Free homes by size", "sizes", "property_search"); quick("Properties by status", "states", "property_search"); quick("Properties by place", "towns", "property_search"); ask("Which properties have no price?", "Which properties have no price yet?", "property_search"); ask("Find accommodation", "I am looking for accommodation", "property_search");
  } else ask("Find accommodation", "I am looking for accommodation", "property_search");
  return out;
}
/** Signed-out visitors: only ways to our pages, no AI. */
export const VISITOR = [["Find accommodation", "/accommodations"], ["Explore available properties", "/listings"], ["Learn about us", "/about"], ["Contact an agent", "/contact"], ["Sign in", "/agent/login"]];
