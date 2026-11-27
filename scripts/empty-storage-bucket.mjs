/**
 * Empty a Supabase Storage bucket via the Storage API (SQL deletes are blocked).
 * All images now live on Cloudinary, so these files are no longer used.
 *
 * Run:
 *   set SUPABASE_URL=https://fdbpcguuuyszfsydgdhx.supabase.co
 *   set SUPABASE_SERVICE_ROLE_KEY=YOUR-KEY
 *   node scripts/empty-storage-bucket.mjs
 */
const URL = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
if (!URL || !KEY) { console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first."); process.exit(1); }
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

// find all buckets
const buckets = await (await fetch(`${URL}/storage/v1/bucket`, { headers: H })).json();
console.log("Buckets:", buckets.map((b) => b.name).join(", ") || "(none)");

for (const b of buckets) {
  // ONLY the SwissProperty bucket — everything else (e.g. naseeb-media) untouched.
  if (b.name !== "property-images") {
    console.log(`skip "${b.name}"`);
    continue;
  }
  let total = 0;
  while (true) {
    // list up to 1000 objects (any folder) via the search endpoint
    const r = await fetch(`${URL}/storage/v1/object/list/${b.name}`, {
      method: "POST", headers: H,
      body: JSON.stringify({ prefix: "", limit: 1000, offset: 0,
        sortBy: { column: "name", order: "asc" } }),
    });
    const items = await r.json();
    if (!Array.isArray(items) || items.length === 0) break;

    // folders come back without id — recurse one level by prefixing
    const files = [];
    const walk = async (prefix, list) => {
      for (const it of list) {
        const p = prefix ? `${prefix}/${it.name}` : it.name;
        if (it.id) files.push(p);
        else {
          const rr = await fetch(`${URL}/storage/v1/object/list/${b.name}`, {
            method: "POST", headers: H,
            body: JSON.stringify({ prefix: p, limit: 1000, offset: 0,
              sortBy: { column: "name", order: "asc" } }),
          });
          await walk(p, await rr.json());
        }
      }
    };
    await walk("", items);
    if (files.length === 0) break;

    // delete in chunks of 100
    for (let i = 0; i < files.length; i += 100) {
      const chunk = files.slice(i, i + 100);
      const dr = await fetch(`${URL}/storage/v1/object/${b.name}`, {
        method: "DELETE", headers: H, body: JSON.stringify({ prefixes: chunk }),
      });
      if (!dr.ok) console.error("delete failed:", (await dr.text()).slice(0, 200));
      total += chunk.length;
      process.stdout.write(`\r${b.name}: deleted ${total}`);
    }
  }
  console.log(`\n${b.name}: done (${total} files removed)`);
}
console.log("All buckets emptied.");
