/**
 * SwissProperty — WordPress (bookingwebsite.bloggersinn.com) importer.
 *
 * Reads all "accommodation" listings from the WordPress site (REST API +
 * page HTML) and inserts them into Supabase. Safe to re-run: upserts by slug.
 *
 * Dry run (no database, writes wp-preview.json so you can check the data):
 *   node supabase/import-wordpress.mjs --dry
 *
 * Real import (PowerShell / CMD):
 *   set SUPABASE_URL=https://xxxx.supabase.co
 *   set SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi...   (Settings -> API -> service_role)
 *   node supabase/import-wordpress.mjs
 *
 * Options:
 *   --dry        parse only, write wp-preview.json, no DB writes
 *   --limit=10   only process first N listings (for testing)
 */
import { writeFileSync } from "node:fs";

const WP = "https://bookingwebsite.bloggersinn.com";

const DRY = process.argv.includes("--dry");
const limitArg = process.argv.find((a) => a.startsWith("--limit="));
const LIMIT = limitArg ? Number(limitArg.split("=")[1]) : Infinity;

// ---------- helpers ----------

const decode = (s) =>
  (s || "")
    .replace(/&#8211;|&ndash;/g, "–")
    .replace(/&#8217;|&rsquo;/g, "'")
    .replace(/&#8216;|&lsquo;/g, "'")
    .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/<[^>]+>/g, "")
    .trim();

const KNOWN_TYPES = [
  ["apartment", "Apartment"],
  ["chalet", "Chalet"],
  ["villa", "Villa"],
  ["penthouse", "Penthouse"],
  ["studio", "Studio"],
  ["house", "House"],
  ["hotel", "Hotel"],
  ["room", "Room"],
];

function htmlToLines(html) {
  // Drop scripts/styles, turn tags into line breaks, decode entities.
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<\/(p|div|li|h1|h2|h3|h4|span|a|section)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n");
  return decode(text.replace(/<[^>]+>/g, "\n"))
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function parseListing(html, wp) {
  const lines = htmlToLines(html);

  // Title line like: "#P98 Apartments – Talstrasse"
  const titleLine = lines.find((l) => /^#\s*[A-Z]?\d+/i.test(l)) || "";
  const codeMatch = titleLine.match(/^#\s*([A-Z]?\d+)\s*(.*)$/i);
  const code = codeMatch ? codeMatch[1].toUpperCase() : null;
  const cleanTitle = decode(wp.title?.rendered || "") || (codeMatch ? codeMatch[2] : wp.slug);

  // Address: the line right after the "#Pxx" title that contains a Swiss
  // postal code (4 digits) or at least two commas.
  let address = null;
  const tIdx = lines.indexOf(titleLine);
  for (let i = tIdx + 1; i < Math.min(tIdx + 6, lines.length); i++) {
    if (/\d{4}\s+\w/.test(lines[i]) || (lines[i].match(/,/g) || []).length >= 1) {
      address = lines[i];
      break;
    }
  }

  // Location (city) = last word(s) after the postal code.
  let location = null;
  const cityMatch = (address || "").match(/\d{4}\s+(.+)$/);
  if (cityMatch) location = cityMatch[1].trim();

  // Property type
  let propertyType = null;
  for (const l of lines.slice(tIdx, tIdx + 8)) {
    const low = l.toLowerCase();
    const hit = KNOWN_TYPES.find(([k]) => low === k || low === k + "s");
    if (hit) {
      propertyType = hit[1];
      break;
    }
  }

  const num = (re) => {
    const m = lines.map((l) => l.match(re)).find(Boolean);
    return m ? Number(m[1]) : null;
  };
  const bedrooms = num(/^(\d+)\s*Bedrooms?$/i);
  const bathrooms = num(/^(\d+)\s*Bathrooms?$/i);
  const guests = num(/^(\d+)\s*Guests?$/i);

  const dist = (re) => {
    const m = lines.map((l) => l.match(re)).find(Boolean);
    return m ? `${m[1]} ${m[2]}` : null;
  };
  const congress = dist(/From Congress:?\s*([\d.,]+)\s*(km|m)\b/i);
  const promenade = dist(/From Promenade(?:\s*63)?:?\s*([\d.,]+)\s*(km|m)\b/i);

  // Gallery: uploaded images on the page (skip logo / thumbnails / banner)
  const FALLBACK_BANNER =
    "https://bookingwebsite.bloggersinn.com/wp-content/uploads/2026/06/property-banner-scaled.jpg";
  let imgs = [
    ...new Set(
      [...html.matchAll(/https:\/\/[^"' )\\]+\/wp-content\/uploads\/[^"' )\\]+\.(?:jpe?g|png|webp)/gi)]
        .map((m) => m[0])
        .filter((u) => !/logo|favicon|icon/i.test(u))
        .filter((u) => !/-\d+x\d+\.(?:jpe?g|png|webp)$/i.test(u)) // drop thumbnails
        .filter((u) => !/property-banner/i.test(u)) // generic banner, used only as fallback
    ),
  ];
  if (imgs.length === 0) imgs = [FALLBACK_BANNER];

  // Room label from the filename (bedroom_1.1_original-21.jpg -> "Bedroom")
  const labelFor = (u) => {
    const f = u.split("/").pop().toLowerCase();
    if (f.startsWith("bedroom")) return "Bedroom";
    if (f.startsWith("bathroom")) return "Bathroom";
    if (f.startsWith("kitchen")) return "Kitchen";
    if (f.startsWith("living")) return "Living Room";
    if (f.startsWith("dining")) return "Dining Room";
    if (f.startsWith("balcony") || f.startsWith("terrace")) return "Balcony";
    if (f.startsWith("house") || f.startsWith("exterior") || f.startsWith("building"))
      return "Exterior";
    return null;
  };
  const gallery = imgs.map((u) => ({ url: u, label: labelFor(u) }));

  // Price: the "CHF 1,742/night/person" line is the site's displayed rate.
  const nightMatch = lines
    .map((l) => l.match(/CHF\s*([\d,'’.]+)\s*\/\s*night/i))
    .find(Boolean);
  const nightlyPrice = nightMatch
    ? Number(nightMatch[1].replace(/[^0-9]/g, ""))
    : null;

  return {
    slug: wp.slug,
    code,
    nightlyPrice,
    title: cleanTitle,
    address: address || location || "Switzerland",
    location: location || "Davos",
    propertyType: propertyType || "Apartment",
    bedrooms: bedrooms ?? 1,
    bathrooms: bathrooms ?? 1,
    maxGuests: guests ?? null,
    congress,
    promenade,
    gallery,
    link: wp.link,
  };
}

async function fetchAllAccommodations() {
  const all = [];
  for (let page = 1; ; page++) {
    const res = await fetch(
      `${WP}/wp-json/wp/v2/accommodation?per_page=100&page=${page}&status=publish`
    );
    if (!res.ok) break; // 400 = past the last page
    const batch = await res.json();
    all.push(...batch);
    if (batch.length < 100) break;
  }
  return all;
}

// ---------- main ----------

async function run() {
  console.log("Fetching accommodation list from WordPress...");
  let posts = await fetchAllAccommodations();
  console.log(`Found ${posts.length} listings.`);
  if (Number.isFinite(LIMIT)) posts = posts.slice(0, LIMIT);

  const parsed = [];
  for (const [i, post] of posts.entries()) {
    try {
      const res = await fetch(post.link);
      const html = await res.text();
      const p = parseListing(html, post);
      parsed.push(p);
      console.log(
        `(${i + 1}/${posts.length}) ${p.code || "?"} ${p.title} — ${p.location}, ` +
          `${p.bedrooms}bd/${p.bathrooms}ba/${p.maxGuests ?? "?"}g, imgs:${p.gallery.length}, ` +
          `price:${p.nightlyPrice ? "CHF " + p.nightlyPrice + "/night" : "—"}`
      );
    } catch (e) {
      console.warn(`(${i + 1}) FAILED ${post.link}: ${e.message}`);
    }
  }

  if (DRY) {
    writeFileSync("wp-preview.json", JSON.stringify(parsed, null, 2));
    console.log(`\nDry run: wrote ${parsed.length} listings to wp-preview.json`);
    return;
  }

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY env variables.");
    process.exit(1);
  }
  const { createClient } = await import("@supabase/supabase-js");
  const db = createClient(url, key, { auth: { persistSession: false } });

  let ok = 0;
  for (const p of parsed) {
    const title = p.code ? `${p.title} ${p.code}` : p.title;
    const row = {
      slug: p.slug,
      title,
      location: p.location,
      address: p.address,
      price: p.nightlyPrice
        ? `CHF ${p.nightlyPrice.toLocaleString("en-US")} / night`
        : "Price on request",
      numeric_price: p.nightlyPrice || 0,
      property_type: p.propertyType,
      status: "For Rent",
      availability: "Available",
      short_description: `${p.propertyType} in ${p.location} — ${p.bedrooms} bedroom${
        p.bedrooms === 1 ? "" : "s"
      }, ${p.bathrooms} bathroom${p.bathrooms === 1 ? "" : "s"}${
        p.maxGuests ? `, up to ${p.maxGuests} guests` : ""
      }.`,
      full_description: `Imported from ${p.link}`,
      bedrooms: p.bedrooms,
      bathrooms: p.bathrooms,
      max_guests: p.maxGuests,
      size: null,
      numeric_size: null,
      parking: "No",
      furnished: "Furnished",
      featured: false,
      amenities: [],
      highlights: [],
      agent_id: null,
    };

    const { data: prop, error } = await db
      .from("properties")
      .upsert(row, { onConflict: "slug" })
      .select()
      .single();
    if (error) {
      console.error(`DB error for ${p.slug}: ${error.message}`);
      continue;
    }

    await db.from("property_images").delete().eq("property_id", prop.id);
    await db.from("nearby_places").delete().eq("property_id", prop.id);

    if (p.gallery.length) {
      await db.from("property_images").insert(
        p.gallery.map((g, i) => ({
          property_id: prop.id,
          url: g.url,
          label: g.label,
          sort_order: i,
        }))
      );
    }

    const places = [];
    if (p.congress)
      places.push({ type: "Congress Centre", name: "Congress Centre", distance: p.congress });
    if (p.promenade)
      places.push({ type: "Promenade 63", name: "Promenade 63", distance: p.promenade });
    if (places.length) {
      await db
        .from("nearby_places")
        .insert(places.map((n, i) => ({ property_id: prop.id, ...n, sort_order: i })));
    }

    ok++;
    console.log(`Imported: ${title}`);
  }

  console.log(`\n✅ Done. ${ok}/${parsed.length} listings imported.`);
}

run().catch((e) => {
  console.error("Import failed:", e.message || e);
  process.exit(1);
});
