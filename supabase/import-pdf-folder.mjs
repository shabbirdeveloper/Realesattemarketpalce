/**
 * SwissProperty — PDF-folder importer.
 *
 * Claude extracts photos + details from brochure PDFs into:
 *   pdf-import/<slug>/01.jpg, 02.jpg, ... + meta.json
 * This script then creates/updates each property in Supabase and uploads
 * the photos to the public "property-images" storage bucket, so they are
 * hosted by your own site (no dependence on WordPress).
 *
 * Usage (PowerShell / CMD, from the project folder):
 *   set SUPABASE_URL=https://xxxx.supabase.co
 *   set SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi...
 *   node supabase/import-pdf-folder.mjs
 *
 * Safe to re-run: upserts by slug and replaces that property's images.
 */
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const ROOT = "pdf-import";
const BUCKET = "property-images";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY env variables.");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });

async function run() {
  if (!existsSync(ROOT)) {
    console.error(`Folder "${ROOT}" not found. Run from the project folder.`);
    process.exit(1);
  }
  const slugs = readdirSync(ROOT, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
  console.log(`Found ${slugs.length} propert${slugs.length === 1 ? "y" : "ies"} in ${ROOT}/`);

  for (const slug of slugs) {
    const dir = join(ROOT, slug);
    const metaPath = join(dir, "meta.json");
    if (!existsSync(metaPath)) {
      console.warn(`Skip ${slug}: no meta.json`);
      continue;
    }
    const m = JSON.parse(readFileSync(metaPath, "utf8"));

    // 1) Property row
    const { data: prop, error } = await db
      .from("properties")
      .upsert(
        {
          slug: m.slug || slug,
          title: m.title,
          location: m.location || "Davos",
          address: m.address || m.location || "Switzerland",
          price: m.price || "Price on request",
          numeric_price: m.numericPrice || 0,
          property_type: m.propertyType || "Apartment",
          status: "For Rent",
          availability: "Available",
          short_description: m.shortDescription || m.title,
          full_description: m.fullDescription || m.shortDescription || m.title,
          bedrooms: m.bedrooms ?? 1,
          bathrooms: m.bathrooms ?? 1,
          max_guests: m.maxGuests ?? null,
          size: m.numericSize ? `${m.numericSize} m²` : null,
          numeric_size: m.numericSize || null,
          parking: "No",
          furnished: "Furnished",
          featured: false,
          amenities: m.amenities || [],
          highlights: m.highlights || [],
          agent_id: null,
        },
        { onConflict: "slug" }
      )
      .select()
      .single();
    if (error) {
      console.error(`DB error for ${slug}: ${error.message}`);
      continue;
    }

    // 2) Upload photos to storage
    const photos = readdirSync(dir)
      .filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
      .sort();
    const urls = [];
    for (const f of photos) {
      const path = `${slug}/${f}`;
      const file = readFileSync(join(dir, f));
      const { error: upErr } = await db.storage
        .from(BUCKET)
        .upload(path, file, { contentType: "image/jpeg", upsert: true });
      if (upErr) {
        console.error(`  upload failed ${path}: ${upErr.message}`);
        continue;
      }
      const { data: pub } = db.storage.from(BUCKET).getPublicUrl(path);
      urls.push(pub.publicUrl);
      process.stdout.write(".");
    }
    console.log("");

    // 3) Replace gallery rows
    await db.from("property_images").delete().eq("property_id", prop.id);
    if (urls.length) {
      const { error: imgErr } = await db.from("property_images").insert(
        urls.map((u, i) => ({
          property_id: prop.id,
          url: u,
          label: null,
          sort_order: i,
        }))
      );
      if (imgErr) console.error(`  images insert failed: ${imgErr.message}`);
    }

    console.log(`Imported: ${m.title} (${urls.length} photos)`);
  }

  console.log("\n✅ PDF import complete.");
}

run().catch((e) => {
  console.error("Import failed:", e.message || e);
  process.exit(1);
});
