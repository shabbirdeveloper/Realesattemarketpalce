/**
 * Lists the 22 photos that are partly GREY (cut off) and which property each belongs to,
 * so the admin can replace them (property page → Report → Wrong photos → Replace).
 * Read-only: changes NOTHING.
 *
 * Run on YOUR computer, in the project folder:
 *   set SUPABASE_URL=https://fdbpcguuuyszfsydgdhx.supabase.co
 *   set SUPABASE_SECRET_KEY=sb_secret_...
 *   node scripts/list-grey-photos.mjs
 *
 * Writes scripts/grey-photos-list.txt
 */
import fs from "node:fs";

const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const SITE = "https://rebooksp.vercel.app";
if (!SUPABASE_URL || !KEY || KEY.startsWith("sb_publishable_")) {
  console.error("Set SUPABASE_URL and SUPABASE_SECRET_KEY (sb_secret_…) first.");
  process.exit(1);
}
const auth = { apikey: KEY, ...(KEY.startsWith("eyJ") ? { Authorization: `Bearer ${KEY}` } : {}) };

// Found by scanning all 11,062 migrated photos (percent of the picture that is grey).
const GREY = {
  "145b358b-6e0f-4568-b522-dea605cc7ee9": 100, "580ea715-0af2-4bc3-9ae3-1587de484640": 98,
  "84e334fe-0e38-475e-89bc-92ed22662b94": 98, "7fe9f8b1-5e44-4817-9d67-ec002b9bbfb2": 90,
  "0f079414-7fa9-4824-a451-56d13783e8d0": 89, "548797a8-8bc0-4291-b98e-7f80a41a8ff3": 89,
  "9e411d51-fada-453b-9ba9-393685a9b965": 89, "ea22b631-1604-48f8-a299-45148beb385f": 89,
  "452cdbb0-0a5d-4767-821f-5a2825eacc42": 88, "bdd752ec-4449-41db-940c-42c7d6f42a04": 88,
  "6f73c597-f45d-4acc-a20a-67f81fbeba3d": 87, "155d38e9-1cfd-4870-ae12-dff768f2ea46": 85,
  "6565b38a-2961-4ab5-a8a3-744d9f506052": 84, "747be340-c73a-4e99-b0c8-792cc8c62140": 84,
  "a44990fa-e689-4ee7-a905-027a15b9fe45": 79, "a5a2e413-9a9e-4dc3-bd82-050e645c4f11": 73,
  "af9ae156-44d5-4e4d-953d-ad46d27301e8": 67, "99a098bf-0134-4bfa-9433-d6b32959e654": 64,
  "e8902335-2007-4508-8f1e-abcc04e2dff9": 63, "a4a4481e-0c4e-43d0-992c-9873bbfc5a53": 62,
  "ac29a279-cd0b-473f-8af5-4b93d397723f": 62, "ff5c2361-1d9e-4d75-aa13-7e8625e80434": 57,
};

async function rest(path) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: auth });
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 160)}`);
  return r.json();
}

const rows = [];
for (const id of Object.keys(GREY)) {
  const found = await rest(`property_images?select=id,property_id,sort_order,url&url=like.*${id}*`);
  if (!found.length) rows.push({ id, pct: GREY[id], img: null });
  for (const img of found) rows.push({ id, pct: GREY[id], img });
}
const pids = [...new Set(rows.filter((r) => r.img).map((r) => r.img.property_id))];
const props = pids.length ? await rest(`properties?select=id,slug,title&id=in.(${pids.join(",")})`) : [];
const byId = Object.fromEntries(props.map((p) => [p.id, p]));

const groups = {};
for (const r of rows) {
  const key = r.img ? r.img.property_id : "(not used by any property)";
  (groups[key] ||= []).push(r);
}
const out = [`Grey photos: ${Object.keys(GREY).length}   Properties affected: ${pids.length}`, ""];
for (const [pid, list] of Object.entries(groups)) {
  const p = byId[pid];
  out.push(p ? `${p.title || p.slug}\n  ${SITE}/property/${p.slug || p.id}` : pid);
  for (const r of list.sort((a, b) => (a.img?.sort_order ?? 0) - (b.img?.sort_order ?? 0))) {
    const pos = r.img ? `photo #${(r.img.sort_order ?? 0) + 1}` : "-";
    out.push(`    ${pos.padEnd(10)} ${String(r.pct).padStart(3)}% grey   ${r.id}`);
  }
  out.push("");
}
const text = out.join("\n");
console.log(text);
fs.writeFileSync(new URL("./grey-photos-list.txt", import.meta.url), text);
console.log("Saved scripts/grey-photos-list.txt");
