/**
 * Property brochure PDF — the ONE design used for every PDF on the site
 * (single property download, wishlist, search / vendor catalogues).
 *
 * Copied 1:1 from the reference brochure "Studio Apartment Stockenstrasse 9":
 * A4 landscape, Cormorant Garamond (titles) + Rubik (labels/body),
 * same positions and font sizes (all numbers below are PDF points).
 *
 * Pages per property:
 *   1. Cover        — full photo, title, location, italic line, 3 stat boxes
 *   2. At a glance  — photo left, charcoal panel with numbers + detail rows
 *   3… Rooms        — one page per photo (landscape photo = full page,
 *                     portrait photo = photo left + blurred panel right)
 *   last. Location  — charcoal panel (address, car / foot to Congress) + photo
 * Footer on every page: confidentiality text · "n / total" · QR (Google Maps).
 */
import { imgUrl } from "./media.js";
import { displayAddress } from "./address.js";
import { nearbyDistance, congressTravel } from "../components/SpecGrid.jsx";
import { supabase, isSupabaseConfigured } from "../lib/supabase.js";

/* ---------------- page geometry & colours (from the reference PDF) ---------------- */
const W = 841.92;
const H = 595.92;
const PH = 561; // photo area height (footer bar below)
const C = {
  page: [46, 46, 46],
  foot: [27, 27, 27],
  beige: [216, 209, 196],
  cream: [238, 232, 221],
  footText: [207, 202, 194],
  line: [106, 106, 106],
  white: [255, 255, 255],
  black: [0, 0, 0],
};
const FOOT_TEXT =
  "Confidential · Subject to NDA and NCA. Receipt of this document implies acceptance; no signature required. Not to be shared without the author's consent. If received in error, please do not forward it, and delete it.";
const EVENT = "WEF DAVOS 2027";
const EVENT_LINE = "WEF January 2027";
const DATES = "16 – 23 January 2027";

/* ---------------- fonts (public/fonts, embedded into the PDF) ---------------- */
const FONT_FILES = [
  ["CormorantGaramond-Bold.ttf", "Cormorant", "bold"],
  ["CormorantGaramond-MediumItalic.ttf", "Cormorant", "italic"],
  ["Rubik-Regular.ttf", "Rubik", "normal"],
  ["Rubik-Medium.ttf", "Rubik", "bold"], // "bold" slot = Rubik Medium
];
let _fonts = null;
function toB64(buf) {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function loadFonts() {
  if (!_fonts) {
    _fonts = Promise.all(
      FONT_FILES.map(async ([file]) => {
        const r = await fetch(`/fonts/${file}`);
        if (!r.ok) throw new Error(`Font missing: ${file}`);
        return toB64(await r.arrayBuffer());
      })
    ).catch((e) => { _fonts = null; throw e; });
  }
  return _fonts;
}
function registerFonts(pdf, data) {
  FONT_FILES.forEach(([file, family, style], i) => {
    pdf.addFileToVFS(file, data[i]);
    pdf.addFont(file, family, style);
  });
}

/* ---------------- photos ---------------- */
/** The list copy only has 1 photo — fetch ALL photos (with labels) for these ids. */
export async function fetchAllPhotos(ids) {
  const map = {};
  if (!isSupabaseConfigured || !ids.length) return map;
  for (let i = 0; i < ids.length; i += 25) {
    const { data } = await supabase
      .from("property_images")
      .select("property_id,url,label,sort_order")
      .in("property_id", ids.slice(i, i + 25))
      .order("sort_order", { ascending: true })
      .limit(1000);
    (data || []).forEach((r) => {
      (map[r.property_id] = map[r.property_id] || []).push({ url: r.url, label: r.label || "" });
    });
  }
  return map;
}

function loadImg(url) {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/** Draw img into a w×h canvas like CSS object-fit: cover, then optional paint(ctx). */
function coverCanvas(img, w, h, paint) {
  const c = document.createElement("canvas");
  c.width = Math.round(w);
  c.height = Math.round(h);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#2e2e2e";
  ctx.fillRect(0, 0, c.width, c.height);
  if (img) {
    const s = Math.max(c.width / img.naturalWidth, c.height / img.naturalHeight);
    const dw = img.naturalWidth * s;
    const dh = img.naturalHeight * s;
    ctx.drawImage(img, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh);
  }
  if (paint) paint(ctx, c.width, c.height);
  return c;
}
const jpg = (c, q = 0.84) => {
  try { return c.toDataURL("image/jpeg", q); } catch { return null; } // tainted canvas → skip photo
};

/** Soft, darkened, blurred version of the photo (panel behind the text on split pages). */
function blurredCanvas(img, w, h) {
  const tiny = coverCanvas(img, 28, Math.max(2, Math.round((28 * h) / w)));
  const mid = document.createElement("canvas");
  mid.width = 140;
  mid.height = Math.max(2, Math.round((140 * h) / w));
  const m = mid.getContext("2d");
  m.imageSmoothingQuality = "high";
  m.drawImage(tiny, 0, 0, mid.width, mid.height);
  const c = document.createElement("canvas");
  c.width = Math.round(w);
  c.height = Math.round(h);
  const ctx = c.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(mid, 0, 0, c.width, c.height);
  ctx.fillStyle = "rgba(34,34,34,0.62)";
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}

const shadeCover = (ctx, w, h) => {
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.fillRect(0, 0, w, h);
  let g = ctx.createLinearGradient(0, h * 0.3, 0, h);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,0.78)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  g = ctx.createLinearGradient(0, 0, w * 0.7, 0);
  g.addColorStop(0, "rgba(0,0,0,0.35)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
};
const shadeBottom = (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, h * (374.2 / PH), 0, h);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,0.82)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
};

/* ---------------- text helpers ---------------- */
const up = (s) => String(s || "").toUpperCase();
const clean = (s) => String(s || "").replace(/≈\s*/g, "approx. ").trim();

function font(pdf, family, style, size, color) {
  pdf.setFont(family, style);
  pdf.setFontSize(size);
  pdf.setTextColor(...color);
}
/** Cut text with "…" so it fits maxW (cs = letter spacing). */
function fit(pdf, text, maxW, cs = 0) {
  const width = (t) => pdf.getTextWidth(t) + cs * Math.max(0, t.length - 1);
  let t = String(text || "");
  if (width(t) <= maxW) return t;
  while (t.length > 1 && width(t + "…") > maxW) t = t.slice(0, -1);
  return t.trimEnd() + "…";
}
/** Letter-spaced label (Rubik Medium). Returns its width. */
function spaced(pdf, text, x, y, { size, cs, color = C.beige, align = "left", maxW = 0 }) {
  font(pdf, "Rubik", "bold", size, color);
  const t = maxW ? fit(pdf, text, maxW, cs) : text;
  const w = pdf.getTextWidth(t) + cs * Math.max(0, t.length - 1);
  pdf.text(t, align === "right" ? x - w : x, y, { charSpace: cs });
  return w;
}
/** Text with the reference's soft drop shadow (black copy 0.8pt lower). */
function shadowed(pdf, text, x, y, opts = {}) {
  const color = opts.color || C.white;
  pdf.setGState(new pdf.GState({ opacity: 0.55 }));
  pdf.setTextColor(0, 0, 0);
  pdf.text(text, x, y + 0.8, opts.cs ? { charSpace: opts.cs } : undefined);
  pdf.setGState(new pdf.GState({ opacity: 1 }));
  pdf.setTextColor(...color);
  pdf.text(text, x, y, opts.cs ? { charSpace: opts.cs } : undefined);
}

/* ---------------- room captions ---------------- */
const ROOM_LINES = [
  [/living|lounge|salon|sitting|wohn/i, "Space to relax and unwind"],
  [/kitchen|küche|kitchenette/i, "Cook and dine at home"],
  [/dining|esszimmer/i, "Room to gather and dine"],
  [/bedroom|schlaf|master|bed\b/i, "A restful place to sleep"],
  [/bath|shower|wc|toilet|dusche/i, "Bathroom facilities"],
  [/balcony|terrace|terrasse|balkon|loggia/i, "Outdoor space with a view"],
  [/view|aussicht|panorama/i, "The view from the property"],
  [/entrance|hall|corridor|eingang|flur/i, "Welcome and arrival"],
  [/exterior|outside|building|facade|house|chalet|aussen/i, "The property from outside"],
  [/garden|garten/i, "Private outdoor space"],
  [/sauna|spa|wellness|pool/i, "Relax and recharge"],
  [/office|work|study|büro/i, "A quiet place to work"],
];
const roomLine = (label) => (ROOM_LINES.find(([re]) => re.test(label)) || [null, ""])[1];
/** Box label: "1 BEDROOM" / "2 BATHROOMS" like the reference, else the photo label. */
function roomTag(p, label) {
  const n = (v) => (Number(v) > 0 ? Number(v) : 0);
  if (/^\s*(bed\s?room|schlafzimmer)s?\s*$/i.test(label) && n(p.bedrooms))
    return `${n(p.bedrooms)} BEDROOM${n(p.bedrooms) > 1 ? "S" : ""}`;
  if (/^\s*(bath\s?room|badezimmer)s?\s*$/i.test(label) && n(p.bathrooms))
    return `${n(p.bathrooms)} BATHROOM${n(p.bathrooms) > 1 ? "S" : ""}`;
  return up(label);
}
/** Short name for eyebrows: the street ("STOCKENSTRASSE 9"), else the title. */
function streetOf(p, isAdmin) {
  const first = String(displayAddress(p.address || "", isAdmin) || "").split(",")[0].trim();
  return up(first && !/^\d{4}\b/.test(first) ? first : p.title);
}
const titleCase = (s) => String(s || "").trim().replace(/\s+/g, " ").replace(/\b([a-zà-ÿ])/g, (m) => m.toUpperCase());

/* ---------------- page pieces ---------------- */
function pageBg(pdf) {
  pdf.setFillColor(...C.page);
  pdf.rect(0, 0, W, H, "F");
}
function footer(pdf, n, total, qr) {
  pdf.setFillColor(...C.foot);
  pdf.rect(0, PH, W, H - PH, "F");
  font(pdf, "Rubik", "normal", 5.9, C.footText);
  pdf.text(FOOT_TEXT, 22.7, 580.5);
  font(pdf, "Rubik", "bold", 9, C.white);
  pdf.text(`${n} / ${total}`, 769.1, 581.2, { align: "right" });
  if (qr) pdf.addImage(qr, "PNG", 780.8, 564.8, 26.6, 26.6, "qr-" + qr.length, "FAST");
}
function img(pdf, data, x, y, w, h, alias) {
  if (data) pdf.addImage(data, "JPEG", x, y, w, h, alias, "FAST");
}

function coverPage(pdf, p, ph, ctx) {
  pageBg(pdf);
  img(pdf, ph?.cover, 0, 0, W, PH, ph?.coverAlias);
  spaced(pdf, EVENT, 796.7, 47.2, { size: 11, cs: 3.45, align: "right" });

  // title — up to 2 lines, grows upward from the reference baseline
  let size = 46;
  font(pdf, "Cormorant", "bold", size, C.white);
  let lines = pdf.splitTextToSize(p.title || "", 720);
  if (lines.length > 2) { size = 38; pdf.setFontSize(size); lines = pdf.splitTextToSize(p.title || "", 720).slice(0, 2); }
  lines.forEach((ln, i) => shadowed(pdf, ln, 42.5, 368.2 - (lines.length - 1 - i) * size * 1.02, { color: C.white }));

  pdf.setFillColor(...C.white);
  pdf.rect(42.8, 388.5, 90.7, 3, "F");

  font(pdf, "Cormorant", "bold", 28, C.white);
  shadowed(pdf, fit(pdf, p.location || "", 700), 42.5, 424.5, { color: C.white });

  font(pdf, "Cormorant", "italic", 19, C.cream);
  const beds = Number(p.bedrooms) > 0 ? `${p.bedrooms} bedroom${Number(p.bedrooms) === 1 ? "" : "s"}` : p.propertyType || "";
  shadowed(pdf, [beds, EVENT_LINE].filter(Boolean).join(" · "), 42.5, 450, { color: C.cream });

  // 3 stat boxes
  ctx.stats(p).forEach(([value, label], k) => {
    const x = 42.8 + k * 167.2;
    pdf.setGState(new pdf.GState({ opacity: 0.3 }));
    pdf.setFillColor(...C.black);
    pdf.rect(x, 473.2, 153, 62.3, "F");
    pdf.setGState(new pdf.GState({ opacity: 1 }));
    pdf.setDrawColor(...C.white);
    pdf.setLineWidth(0.75);
    pdf.rect(x + 0.4, 473.6, 152.2, 61.5, "S");
    font(pdf, "Cormorant", "bold", 28, C.white);
    shadowed(pdf, fit(pdf, String(value), 125), x + 14.6, 506.2, { color: C.white });
    spaced(pdf, up(label), x + 14.6, 524.2, { size: 8.5, cs: 2.63, maxW: 128 });
  });
}

function glancePage(pdf, p, ph, ctx) {
  pageBg(pdf);
  img(pdf, ph?.glance, 0, 0, 312, PH, ph?.glanceAlias);
  spaced(pdf, `${streetOf(p, ctx.isAdmin)} · ${up(p.location)}`, 354.3, 55.5, { size: 11, cs: 3.45, maxW: 445 });
  font(pdf, "Cormorant", "bold", 42, C.white);
  pdf.text("At a glance", 354.3, 99);

  // big numbers
  let x = 354.3;
  ctx.stats(p).slice(0, 2).forEach(([value, label], k) => {
    font(pdf, "Cormorant", "bold", 54, C.white);
    const v = String(value);
    pdf.text(v, x, 168);
    const nw = pdf.getTextWidth(v);
    const lw = spaced(pdf, up(label), x, 186, { size: 9, cs: 2.62 });
    if (k === 0) x = Math.max(450.7, x + Math.max(nw, lw) + 36);
  });

  // detail rows
  let y = 207.8;
  for (const [label, value] of ctx.rows(p)) {
    if (y > 520) break;
    pdf.setFillColor(...C.line);
    pdf.rect(354, y, 445.5, 0.7, "F");
    spaced(pdf, up(label), 354.3, y + 20.2, { size: 8, cs: 2.63, maxW: 96 });
    font(pdf, "Rubik", "normal", 11.5, C.white);
    pdf.text(fit(pdf, clean(value), 343), 456.4, y + 20.2);
    y += 32.25;
  }
}

function roomFullPage(pdf, p, photo, label, ctx) {
  pageBg(pdf);
  img(pdf, photo.main, 0, 0, W, PH, photo.alias);
  const title = label ? titleCase(label) : "Impressions";
  const sub = label ? roomLine(label) : "";
  const dy = sub ? 0 : 24.7; // no italic line → text block sits lower
  font(pdf, "Rubik", "bold", 10, C.beige);
  const eb = fit(pdf, `${streetOf(p, ctx.isAdmin)} · ${up(label || p.location)}`, 560, 2.5);
  shadowed(pdf, eb, 36.8, 471 + dy, { color: C.beige, cs: 2.5 });
  font(pdf, "Cormorant", "bold", 38, C.white);
  shadowed(pdf, fit(pdf, title, 600), 36.8, 508.5 + dy, { color: C.white });
  if (sub) {
    font(pdf, "Cormorant", "italic", 16, C.cream);
    shadowed(pdf, sub, 36.8, 533.2, { color: C.cream });
  }
  if (label) {
    font(pdf, "Rubik", "bold", 10, C.white);
    const t = fit(pdf, roomTag(p, label), 200, 2.25);
    const tw = pdf.getTextWidth(t) + 2.25 * (t.length - 1);
    const bw = tw + 13.2 + 15.5;
    const bx = 804.8 - bw;
    pdf.setGState(new pdf.GState({ opacity: 0.451 }));
    pdf.setFillColor(...C.black);
    pdf.rect(bx, 508.5, bw, 27, "F");
    pdf.setGState(new pdf.GState({ opacity: 1 }));
    pdf.setDrawColor(...C.white);
    pdf.setLineWidth(0.75);
    pdf.rect(bx + 0.4, 508.9, bw - 0.8, 26.2, "S");
    spaced(pdf, t, bx + 13.2, 525.8, { size: 10, cs: 2.25, color: C.white });
  }
}

function roomSplitPage(pdf, p, photo, label, ctx) {
  pageBg(pdf);
  img(pdf, photo.bg, 0, 0, W, PH, photo.alias + "-bg");
  img(pdf, photo.main, 0, 0, 420.7, PH, photo.alias);
  const title = label ? titleCase(label) : "Impressions";
  const sub = label ? roomLine(label) : "";
  const X = 463.5;
  const maxW = W - X - 34;
  spaced(pdf, `${streetOf(p, ctx.isAdmin)} · ${up(label || p.location)}`, X, 184.5, { size: 11, cs: 3.0, maxW });
  font(pdf, "Cormorant", "bold", 52, C.white);
  const tl = pdf.splitTextToSize(title, maxW).slice(0, 2);
  tl.forEach((ln, i) => pdf.text(ln, X, 243.8 + i * 52));
  let dy = (tl.length - 1) * 52;
  pdf.setFillColor(...C.white);
  pdf.rect(X, 273.8 + dy, 90.7, 3, "F");
  if (sub) {
    font(pdf, "Cormorant", "italic", 21, C.cream);
    pdf.text(fit(pdf, sub, maxW), X, 316.5 + dy);
  } else dy -= 42.7;
  if (label) {
    font(pdf, "Rubik", "bold", 12, C.white);
    const t = fit(pdf, roomTag(p, label), maxW - 40, 2.23);
    const tw = pdf.getTextWidth(t) + 2.23 * (t.length - 1);
    pdf.setDrawColor(...C.white);
    pdf.setLineWidth(0.75);
    pdf.rect(X + 0.4, 354.4 + dy, tw + 17.3 + 20, 32.2, "S");
    spaced(pdf, t, X + 17.7, 375 + dy, { size: 12, cs: 2.23, color: C.white });
  }
}

function locationPage(pdf, p, ph, ctx) {
  pageBg(pdf);
  img(pdf, ph?.loc, 297.8, 0, W - 297.8, PH, ph?.locAlias);
  spaced(pdf, "LOCATION", 34, 153, { size: 11, cs: 2.48 });
  font(pdf, "Cormorant", "bold", 36, C.white);
  pdf.text(fit(pdf, p.location || "", 240), 34, 198.8);

  const addr = displayAddress(p.address || "", ctx.isAdmin) || "";
  const parts = addr.split(",").map((s) => s.trim()).filter(Boolean);
  const l1 = parts.length > 1 ? parts.slice(0, -1).join(", ") : parts[0] || p.title || "";
  const l2 = parts.length > 1 ? parts[parts.length - 1] : "";
  font(pdf, "Rubik", "normal", 13, C.cream);
  pdf.text(fit(pdf, l1, 235), 34, 240);
  if (l2) pdf.text(fit(pdf, l2, 235), 34, 260.2);

  const km = nearbyDistance(p.nearbyPlaces, "congress") || p.distanceFromCityCenter;
  const tr = congressTravel(km);
  const mins = (s) => String(s || "").replace(/[^\d]/g, "");
  const items = [
    ["BY CAR · CONGRESS CENTRE", tr ? `Approx. ${mins(tr.drive)} minutes` : "—"],
    ["ON FOOT · CONGRESS CENTRE", tr ? `${mins(tr.walk)} min · ${clean(km)}` : km ? clean(km) : "—"],
  ];
  const prom = nearbyDistance(p.nearbyPlaces, "promenade");
  if (prom) items.push(["PROMENADE", clean(prom)]);
  let y = 291.8;
  items.forEach(([label, value]) => {
    pdf.setFillColor(...C.line);
    pdf.rect(33.8, y, 230.2, 0.7, "F");
    spaced(pdf, label, 34, y + 21.7, { size: 9, cs: 2.6, maxW: 232 });
    font(pdf, "Cormorant", "bold", 19, C.white);
    pdf.text(fit(pdf, value, 232), 34, y + 45);
    y += 63.7;
  });
}

function collectionCover(pdf, title, count, ph) {
  pageBg(pdf);
  img(pdf, ph?.cover, 0, 0, W, PH, ph?.coverAlias);
  spaced(pdf, EVENT, 796.7, 47.2, { size: 11, cs: 3.45, align: "right" });
  font(pdf, "Cormorant", "bold", 46, C.white);
  const lines = pdf.splitTextToSize(title, 720).slice(0, 2);
  lines.forEach((ln, i) => shadowed(pdf, ln, 42.5, 368.2 - (lines.length - 1 - i) * 47, { color: C.white }));
  pdf.setFillColor(...C.white);
  pdf.rect(42.8, 388.5, 90.7, 3, "F");
  font(pdf, "Cormorant", "bold", 28, C.white);
  shadowed(pdf, `${count} ${count === 1 ? "property" : "properties"}`, 42.5, 424.5, { color: C.white });
  font(pdf, "Cormorant", "italic", 19, C.cream);
  shadowed(pdf, `Stay ${DATES}`, 42.5, 450, { color: C.cream });
}

/* ---------------- data for stat boxes / rows ---------------- */
const COMMERCIAL = ["Commercial", "Office", "Event Space", "Restaurant", "Shop", "Spa"];
function makeCtx({ isAdmin, showPrice }) {
  return {
    isAdmin,
    stats(p) {
      const n = (v) => (Number(v) > 0 ? Number(v) : null);
      if (COMMERCIAL.includes(p.propertyType)) {
        const park = String(p.parking || "").trim();
        return [
          [n(p.maxGuests) ? `Max. ${p.maxGuests}` : "—", "Capacity"],
          [p.size || "—", "Size"],
          park && park.length <= 9 ? [park, "Parking"] : null,
        ].filter(Boolean);
      }
      return [
        [n(p.bedrooms) ?? "—", n(p.bedrooms) === 1 ? "Bedroom" : "Bedrooms"],
        [n(p.bathrooms) ?? "—", n(p.bathrooms) === 1 ? "Bathroom" : "Bathrooms"],
        [n(p.maxGuests) ? `Max. ${p.maxGuests}` : "—", "Persons"],
      ];
    },
    rows(p) {
      const km = nearbyDistance(p.nearbyPlaces, "congress") || p.distanceFromCityCenter;
      const tr = congressTravel(km);
      const desc = String(p.shortDescription || "").split(/(?<=[.!?])\s/)[0];
      const rows = [
        ["Address", displayAddress(p.address || "", isAdmin)],
        [p.propertyType || "Property", desc || p.propertyType],
        ["Capacity", Number(p.maxGuests) > 0 ? `Maximum ${p.maxGuests} persons` : ""],
        ["Size", p.size],
        ["Parking", p.parking],
        ["Congress", km ? `${clean(km)}${tr ? ` · drive ${clean(tr.drive)} · walk ${clean(tr.walk)}` : ""}` : ""],
        ["Promenade", nearbyDistance(p.nearbyPlaces, "promenade")],
        ["Dates", DATES],
      ];
      if (showPrice && p.price) rows.push(["Price", /on request/i.test(p.price) ? "On request" : p.price]);
      return rows.filter(([, v]) => v && String(v).trim());
    },
  };
}

/* ---------------- preparing photos (canvas) ---------------- */
async function qrFor(p, isAdmin) {
  try {
    const QR = await import("qrcode");
    const q = displayAddress(p.address || "", isAdmin) || `${p.title}, ${p.location}`;
    return await (QR.default || QR).toDataURL(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`,
      { margin: 1, width: 200, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } }
    );
  } catch {
    return null;
  }
}

/** Load + prepare every image a property needs. */
async function preparePhotos(p, gallery, scale, tick) {
  const id = String(p.id || p.slug || Math.random()).slice(0, 12);
  const out = { rooms: [] };
  const list = gallery.length ? gallery : [];
  const loaded = [];
  // load with small concurrency
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(4, list.length) }, async () => {
      while (next < list.length) {
        const i = next++;
        loaded[i] = await loadImg(imgUrl(list[i], 1600));
        tick();
      }
    })
  );
  const S = scale;
  const first = loaded[0];
  out.cover = jpg(coverCanvas(first, W * S, PH * S, shadeCover));
  out.coverAlias = `c-${id}`;
  const g = loaded[1] || first;
  out.glance = jpg(coverCanvas(g, 312 * S, PH * S));
  out.glanceAlias = `g-${id}`;
  for (let i = 2; i < list.length; i++) {
    const im = loaded[i]; // null if it failed to load → page still kept (dark), so numbering stays right
    const label = (typeof list[i] === "object" && list[i]?.label) || "";
    const portrait = im ? im.naturalWidth / im.naturalHeight < 1.2 : false;
    out.rooms.push(
      portrait
        ? { kind: "split", label, alias: `r-${id}-${i}`, main: jpg(coverCanvas(im, 420.7 * S, PH * S)), bg: jpg(blurredCanvas(im, W * 0.6, PH * 0.6), 0.8) }
        : { kind: "full", label, alias: `r-${id}-${i}`, main: jpg(coverCanvas(im, W * S, PH * S, shadeBottom)) }
    );
  }
  // location page photo: an outside / view shot if labelled, else the cover photo
  const li = list.findIndex((x) => /exterior|outside|building|view|house|chalet|facade|aussen/i.test(x?.label || ""));
  const locImg = loaded[li >= 0 ? li : 0] || first;
  out.loc = jpg(coverCanvas(locImg, (W - 297.8) * S, PH * S));
  out.locAlias = `l-${id}`;
  return out;
}

const pagesFor = (gallery) => 2 + Math.max(0, gallery.length - 2) + 1;

function drawProperty(pdf, p, ph, ctx, state) {
  const add = () => { if (state.n > 0) pdf.addPage([W, H], "landscape"); state.n++; };
  add(); coverPage(pdf, p, ph, ctx); footer(pdf, state.n, state.total, ph.qr);
  add(); glancePage(pdf, p, ph, ctx); footer(pdf, state.n, state.total, ph.qr);
  for (const r of ph.rooms) {
    add();
    if (r.kind === "split") roomSplitPage(pdf, p, r, r.label, ctx);
    else roomFullPage(pdf, p, r, r.label, ctx);
    footer(pdf, state.n, state.total, ph.qr);
  }
  add(); locationPage(pdf, p, ph, ctx); footer(pdf, state.n, state.total, ph.qr);
}

async function newPdf() {
  const [{ jsPDF }, fonts] = await Promise.all([import("jspdf"), loadFonts()]);
  const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: [W, H], compress: true });
  registerFonts(pdf, fonts);
  return pdf;
}

/* ================= public API ================= */

/** One property → its brochure. */
export async function downloadBrochure(property, { isAdmin = false, showPrice = false, onProgress = () => {} } = {}) {
  const pdf = await newPdf();
  const all = await fetchAllPhotos([property.id]);
  const gallery = all[property.id]?.length ? all[property.id] : property.gallery || [];
  let done = 0;
  onProgress(0, gallery.length || 1);
  const ph = await preparePhotos(property, gallery, 2, () => onProgress(++done, gallery.length || 1));
  ph.qr = await qrFor(property, isAdmin);
  const state = { n: 0, total: pagesFor(gallery) };
  drawProperty(pdf, property, ph, makeCtx({ isAdmin, showPrice }), state);
  const name = `${property.title || "property"} ${property.location || ""} WEF 2027`.replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, " ").trim();
  pdf.save(`${name}.pdf`);
}

/** Many properties → one catalogue (collection cover + each property's brochure pages). */
export async function downloadCatalogue(properties, {
  title = "Property catalogue",
  filename = "rebook-catalogue.pdf",
  showPrice = true,
  isAdmin = false,
  onProgress = () => {},
} = {}) {
  const pdf = await newPdf();
  const all = await fetchAllPhotos(properties.map((p) => p.id));
  const galleries = properties.map((p) => (all[p.id]?.length ? all[p.id] : p.gallery || []));
  const totalImgs = galleries.reduce((s, g) => s + g.length, 0) || 1;
  let done = 0;
  onProgress(0, totalImgs);
  const ctx = makeCtx({ isAdmin, showPrice });
  const scale = properties.length > 15 ? 1.3 : 1.6; // keep big catalogues light
  const state = { n: 0, total: 1 + galleries.reduce((s, g) => s + pagesFor(g), 0) };

  // collection cover uses the first property's cover photo
  const firstPh = await preparePhotos(properties[0], galleries[0].slice(0, 1), scale, () => {});
  state.n = 1;
  collectionCover(pdf, title, properties.length, firstPh);
  footer(pdf, 1, state.total, null);

  for (let i = 0; i < properties.length; i++) {
    const p = properties[i];
    const ph = await preparePhotos(p, galleries[i], scale, () => onProgress(++done, totalImgs));
    ph.qr = await qrFor(p, isAdmin);
    drawProperty(pdf, p, ph, ctx, state);
  }
  pdf.save(filename);
}
