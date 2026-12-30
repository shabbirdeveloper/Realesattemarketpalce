/**
 * Bookings with their contract and invoices (supabase/schema_contracts_fix35.sql).
 * Every step is a database function; the browser never writes a status, a signature or a payment itself.
 */
import { supabase } from "../lib/supabase.js";

const call = async (fn, args) => { const { data, error } = await supabase.rpc(fn, args); if (error) throw error; return data; };
const BASE = `*, agents(id,name), delegations(name,client_name), booking_request_log(id,status,text,created_at),
  properties(id,slug,title,address,location,property_type,bedrooms,bathrooms,max_guests,numeric_price,vendor_code,property_images(url,label,sort_order))`;
const HEAD = "number,state,amounts,facts,client_name,client_email,guest_names,issued_at,client_signed_at,final_at,updated_at";
const INV = "invoices:booking_invoices(id,kind,number,amount_minor,issued_on,due_on,paid_at)";
let hasContracts = true; // false until fix35 has been run

const tidy = ({ contract, ...r }) => {
  const { invoices, ...c } = contract || {};
  const photos = [...(r.properties?.property_images || [])].sort((a, b) => a.sort_order - b.sort_order);
  return { ...r, photos, photo: photos[0]?.url || "", contract: contract ? c : null, invoices: invoices || [], ready: hasContracts,
    log: [...(r.booking_request_log || [])].sort((a, b) => a.id - b.id) };
};
async function read(make, cols) {
  if (hasContracts) {
    const { data, error } = await make(`${BASE}, contract:booking_contracts(${cols}, ${INV})`);
    if (!error) return data;
    if (!/booking_contracts|booking_invoices/.test(error.message || "")) throw error;
    hasContracts = false;
  }
  const { data, error } = await make(BASE);
  if (error) throw error;
  return data;
}
/** All bookings this person may see (the database decides), newest first. Without the pictures of signatures. */
export async function listAllBookings({ agentId } = {}) {
  const data = await read((sel) => { let q = supabase.from("booking_requests").select(sel).order("created_at", { ascending: false }).limit(300)
    .order("sort_order", { referencedTable: "properties.property_images" }).limit(1, { referencedTable: "properties.property_images" }); if (agentId) q = q.eq("agent_id", agentId); return q; }, HEAD);
  return (data || []).map(tidy);
}
export async function getBooking(id) {
  const data = await read((sel) => supabase.from("booking_requests").select(sel).eq("id", id).maybeSingle(), `${HEAD},client_sign,landlord_sign`);
  return data ? tidy(data) : null;
}
export const signContract = (id, name, image) => call("sign_contract", { p_request: id, p_name: name, p_image: image || null });
export const setPeople = (id, { client = null, email = null, names = null }) => call("set_booking_people", { p_request: id, p_client: client, p_email: email, p_names: names });
export const markInvoice = (id, paid) => call("mark_booking_invoice", { p_invoice: id, p_paid: paid });
