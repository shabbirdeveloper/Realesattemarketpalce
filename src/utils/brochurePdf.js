/**
 * Property brochure PDF — the ONE design used for every PDF on the site
 * (single property download, wishlist, search / vendor catalogues).
 *
 * Landscape (A4) is copied 1:1 from the reference brochure
 * "Lakeview Ob dem Seeweg 4": Cormorant Garamond (titles) + Rubik (labels/body),
 * same positions and font sizes (all numbers below are PDF points).
 *
 * Pages per property:
 *   1. Cover        — photo on top, title + italic line + stat boxes on the dark band
 *   2. At a glance  — photo left, charcoal panel with numbers + detail rows
 *   3… Rooms        — landscape photo: one per page with a caption band;
 *                     upright photos: 2 or 3 side by side, each with its caption
 *   last. Location  — address + travel times left, map right
 * Footer on every page: confidentiality text · vendor code · "n / total" · QR (Google Maps).
 *
 * Portrait (mobile) keeps the "Master Template Davos Properties Mobile" layout.
 */
import { imgUrl } from "./media.js";
import { displayAddress } from "./address.js";
import { nearbyDistance, congressTravel } from "../components/SpecGrid.jsx";
import { supabase, isSupabaseConfigured } from "../lib/supabase.js";
import { priceOf } from "./filterProperties.js";

/** Admin copies only: short price code before the name — CHF 75'000 → "75 Name". */
export function withPriceCode(p) {
  const n = priceOf(p);
  if (!(n >= 1000)) return p; // on request / no price → unchanged
  return { ...p, title: `${Math.round(n / 1000)} ${p.title || ""}`.trim() };
}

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
const DATES_L = "16-23 January 2027"; // written like the landscape reference
const RH = 447.8; // room photos fill the top 447.8pt, the caption band sits below
const COVER_H = 351.8; // cover photo height
const GAP = 2.25; // dark line between photos that share a page
const CONGRESS = [46.7966, 9.8243]; // Davos Congress Centre (lat, lng)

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

/** Map point of each property (public.property_geo) → { id: [lat, lng] }. Missing table / rows → {}. */
async function fetchGeo(ids) {
  const map = {};
  if (!isSupabaseConfigured || !ids.length) return map;
  try {
    for (let i = 0; i < ids.length; i += 100) {
      const { data } = await supabase
        .from("property_geo")
        .select("property_id,lat,lng,status")
        .in("property_id", ids.slice(i, i + 100));
      (data || []).forEach((r) => {
        if (r.status === "ok" && r.lat != null && r.lng != null) map[r.property_id] = [Number(r.lat), Number(r.lng)];
      });
    }
  } catch { /* no map → the location page falls back to the text layout */ }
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
  pdf.text(text, x, y + (opts.off ?? 0.8), opts.cs ? { charSpace: opts.cs } : undefined);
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
function pageNo(pdf, n, total, mobile) {
  font(pdf, "Rubik", "bold", 9, C.white);
  if (mobile) pdf.text(`${n} / ${total}`, 272, 527.2, { align: "right" });
  else pdf.text(`${n} / ${total}`, 769.1, 581.2, { align: "right" });
}
/**
 * "VENDOR  EW-12" in the footer bar, so every page shows whose property it is.
 * align "left": starts at x · align "right": ends at x. maxW cuts a very long code.
 */
function vendorTag(pdf, code, x, y, { label = 5.9, size = 8, maxW = 96, align = "left" } = {}) {
  const c = String(code || "").trim();
  if (!c) return;
  font(pdf, "Rubik", "normal", label, C.footText);
  const labelW = pdf.getTextWidth("VENDOR") + 1.2 * 5;
  const gap = size * 0.6;
  font(pdf, "Rubik", "bold", size, C.white);
  const value = fit(pdf, c.toUpperCase(), maxW - labelW - gap, 0.4);
  const valueW = pdf.getTextWidth(value) + 0.4 * Math.max(0, value.length - 1);
  const left = align === "right" ? x - (labelW + gap + valueW) : x;
  pdf.text(value, left + labelW + gap, y, { charSpace: 0.4 });
  font(pdf, "Rubik", "normal", label, C.footText);
  pdf.text("VENDOR", left, y, { charSpace: 1.2 });
}
function footer(pdf, n, total, qr, code) {
  pdf.setFillColor(...C.foot);
  pdf.rect(0, PH, W, H - PH, "F");
  font(pdf, "Rubik", "normal", 5.9, C.footText);
  pdf.text(FOOT_TEXT, 22.7, 580.5);
  // between the confidentiality text (ends ≈ 607pt) and the page number (starts ≈ 728pt)
  vendorTag(pdf, code, 624, 581);
  if (total) pageNo(pdf, n, total, false);
  if (qr) pdf.addImage(qr, "PNG", 780.8, 564.8, 26.6, 26.6, "qr-" + qr.length, "FAST");
}
function img(pdf, data, x, y, w, h, alias) {
  if (data) pdf.addImage(data, "JPEG", x, y, w, h, alias, "FAST");
}

/* ---------------- landscape pages ("Lakeview Ob dem Seeweg 4") ---------------- */
function coverPage(pdf, p, ph, ctx) {
  pageBg(pdf);
  img(pdf, ph?.cover, 0, 0, W, COVER_H, ph?.coverAlias);

  // title — one line on the dark band (long names get a slightly smaller size)
  let size = 36;
  font(pdf, "Cormorant", "bold", size, C.white);
  while (size > 26 && pdf.getTextWidth(p.title || "") > 762) pdf.setFontSize(--size);
  pdf.text(fit(pdf, p.title || "", 762), 39.7, 392.2);

  // italic line: place - kind of property - stay dates
  font(pdf, "Cormorant", "italic", 15, C.cream);
  const kind = String(p.propertyType || "").toLowerCase();
  pdf.text(fit(pdf, [p.location, kind, DATES_L].filter(Boolean).join(" - "), 762), 39.7, 417.8);

  // outlined stat boxes
  ctx.coverStats(p).slice(0, 5).forEach(([value, label], k) => {
    const x = 40.1 + k * 153;
    pdf.setDrawColor(...C.white);
    pdf.setLineWidth(0.75);
    pdf.rect(x, 440.6, 141, 59.3, "S");
    let s = 26;
    font(pdf, "Cormorant", "bold", s, C.white);
    while (s > 15 && pdf.getTextWidth(String(value)) > 113) pdf.setFontSize(--s);
    pdf.text(fit(pdf, String(value), 113), x + 14.5, 471.8);
    spaced(pdf, up(label), x + 14.5, 488.2, { size: 8, cs: 2.6, maxW: 116 });
  });
}

function glancePage(pdf, p, ph, ctx) {
  pageBg(pdf);
  img(pdf, ph?.glance, 0, 0, 312, PH, ph?.glanceAlias);
  const eyebrow = ph?.glanceLabel ? `PICTURED: ${up(ph.glanceLabel)}` : `${streetOf(p, ctx.isAdmin)} - ${up(p.location)}`;
  spaced(pdf, eyebrow, 354.3, 50.2, { size: 11, cs: 2.57, maxW: 445 });
  font(pdf, "Cormorant", "bold", 42, C.white);
  pdf.text("At a glance", 354.3, 93);

  // big numbers
  let x = 354.3;
  ctx.bigStats(p).forEach(([value, label]) => {
    if (x > 700) return;
    font(pdf, "Cormorant", "bold", 54, C.white);
    const v = fit(pdf, String(value), 799.5 - x);
    pdf.text(v, x, 159);
    const nw = pdf.getTextWidth(v);
    const lw = spaced(pdf, up(label), x, 177, { size: 9, cs: 2.62 });
    x += Math.max(nw, lw) + 36.7;
  });

  // detail rows
  let y = 196.5;
  for (const [label, value] of ctx.rowsL(p)) {
    if (y > 525) break;
    pdf.setFillColor(...C.line);
    pdf.rect(354, y, 445.5, 0.75, "F");
    spaced(pdf, up(label), 354.3, y + 18, { size: 8, cs: 2.63, maxW: 118 });
    font(pdf, "Rubik", "normal", 11.5, C.white);
    pdf.text(fit(pdf, clean(value), 320), 479, y + 18);
    y += 27.75;
  }
}

/** Eyebrow word for a photo: BEDROOM → SLEEPING, BATHROOM → BATHING, else the label. */
function roomCategory(label) {
  const l = String(label || "").trim();
  if (!l) return "";
  if (/bed\s?room|schlaf|master|sleep/i.test(l)) return "SLEEPING";
  if (/bath|shower|dusche|\bwc\b|toilet/i.test(l)) return "BATHING";
  return up(l.replace(/\s*\d+$/, ""));
}
/** Box label: "BEDROOM 3 OF 5" for numbered bedrooms, else like roomTag. */
function roomTagL(p, label) {
  const m = /^\s*(?:bed\s?room|schlafzimmer)\s*(\d+)\s*$/i.exec(label || "");
  const total = Number(p.bedrooms) > 0 ? Number(p.bedrooms) : 0;
  if (m && total >= Number(m[1])) return `BEDROOM ${m[1]} OF ${total}`;
  return roomTag(p, label);
}
/** "LAKEVIEW - SLEEPING": the street, shortened until it fits the column. */
function collageEyebrow(pdf, p, isAdmin, tail, maxW) {
  const full = streetOf(p, isAdmin);
  const names = [full, full.replace(/\s+\d+\s*\w?$/, ""), full.split(/\s+/)[0]];
  font(pdf, "Rubik", "bold", 9, C.beige);
  for (const n of names) {
    const t = tail ? `${n} - ${tail}` : n;
    if (pdf.getTextWidth(t) + 2.62 * (t.length - 1) <= maxW) return t;
  }
  return tail || names[2];
}

/** One landscape photo: photo on top, caption band below, label box bottom right. */
function roomSinglePage(pdf, p, photo, ctx) {
  pageBg(pdf);
  img(pdf, photo.data, 0, 0, W, RH, photo.alias);
  const label = photo.label;
  spaced(pdf, `${streetOf(p, ctx.isAdmin)} - ${roomCategory(label) || up(p.location)}`, 39.7, 474, { size: 10, cs: 2.61, maxW: 620 });
  font(pdf, "Cormorant", "bold", 32, C.white);
  pdf.text(fit(pdf, label ? titleCase(label) : "Impressions", 600), 39.7, 505.5);
  const sub = label ? roomLine(label) : "";
  if (sub) {
    font(pdf, "Cormorant", "italic", 14, C.cream);
    pdf.text(sub, 39.7, 528);
  }
  if (label) {
    font(pdf, "Rubik", "bold", 10, C.white);
    const t = fit(pdf, roomTagL(p, label), 230, 2.25);
    const tw = pdf.getTextWidth(t) + 2.25 * (t.length - 1);
    const bw = tw + 13 + 15.6;
    const bx = 802.1 - bw;
    pdf.setDrawColor(...C.white);
    pdf.setLineWidth(0.75);
    pdf.rect(bx, 527.6, bw, 26.3, "S");
    spaced(pdf, t, bx + 13, 543.8, { size: 10, cs: 2.25, color: C.white });
  }
}

/** 2 or 3 upright photos side by side, each with its own caption underneath. */
function roomCollagePage(pdf, p, photos, ctx) {
  pageBg(pdf);
  const n = photos.length;
  const cw = W / n;
  photos.forEach((photo, k) => img(pdf, photo.data, k * cw, 0, cw, RH, photo.alias));
  pdf.setFillColor(...C.page);
  for (let k = 1; k < n; k++) pdf.rect(k * cw - GAP / 3, 0, GAP, RH, "F");
  photos.forEach((photo, k) => {
    const x = k * cw + 19.8;
    const maxW = cw - 19.8 - 14;
    const label = photo.label;
    spaced(pdf, collageEyebrow(pdf, p, ctx.isAdmin, roomCategory(label) || up(p.location), maxW), x, 473.2, { size: 9, cs: 2.62, maxW });
    font(pdf, "Cormorant", "bold", 26, C.white);
    pdf.text(fit(pdf, label ? titleCase(label) : "Impressions", maxW), x, 500.2);
    const sub = label ? roomLine(label) : "";
    if (sub) {
      font(pdf, "Cormorant", "italic", 12, C.cream);
      pdf.text(fit(pdf, sub, maxW), x, 519.8);
    }
  });
}

function locationPage(pdf, p, ph, ctx) {
  pageBg(pdf);
  const addr = displayAddress(p.address || "", ctx.isAdmin) || "";
  const parts = addr.split(",").map((t) => t.trim()).filter(Boolean);
  const first = parts.length > 1 ? parts.slice(0, -1).join(", ") : parts[0] || "";
  const name = first && !/^\d{4}\b/.test(first) ? first : p.title || "";
  const place = [parts.length > 1 ? parts[parts.length - 1] : p.location, "Switzerland"].filter(Boolean).join(", ");
  const km = nearbyDistance(p.nearbyPlaces, "congress") || p.distanceFromCityCenter;
  const tr = congressTravel(km);
  const mins = (t) => String(t || "").replace(/[^\d]/g, "");
  const prom = nearbyDistance(p.nearbyPlaces, "promenade");

  if (!ph?.map) {
    // no map point for this property → address left, travel times on the light panel
    pdf.setFillColor(241, 235, 223);
    pdf.rect(420.8, 0, W - 420.8, PH, "F");
    spaced(pdf, "LOCATION", 45.4, 229.5, { size: 10.99, cs: 2.48 });
    font(pdf, "Cormorant", "bold", 36, C.white);
    pdf.text(fit(pdf, p.location || "", 340), 45.4, 276);
    font(pdf, "Rubik", "normal", 13, C.cream);
    pdf.text(fit(pdf, name, 340), 45.4, 316.5);
    pdf.text(fit(pdf, place, 340), 45.4, 336.8);
    const GREY = [107, 100, 90], INK = [46, 46, 46], RULE = [185, 176, 156];
    spaced(pdf, tr ? `${mins(tr.drive)} MIN DRIVE \u00b7 CONGRESS CENTRE${km ? " \u00b7 " + up(clean(km)) : ""}` : "CONGRESS CENTRE",
      466.3, 195.8, { size: 10.99, cs: 2.4, color: GREY, maxW: 330 });
    const items = [
      ["BY CAR", tr ? `${mins(tr.drive)} min` : "\u2013"],
      ["ON FOOT", tr ? `${mins(tr.walk)} min` : "\u2013"],
    ];
    if (prom) items.push(["PROMENADE", clean(prom)]);
    let y = 215.2;
    items.forEach(([label, value]) => {
      pdf.setFillColor(...RULE);
      pdf.rect(466.5, y, 330, 0.8, "F");
      spaced(pdf, label, 466.3, y + 53.3, { size: 9, cs: 2.53, color: GREY });
      font(pdf, "Cormorant", "bold", 40, INK);
      pdf.text(fit(pdf, value, 230), 796.5, y + 53.3, { align: "right" });
      y += 81;
    });
    return;
  }

  // light panel with the map
  pdf.setFillColor(241, 235, 223);
  pdf.rect(312, 0, W - 312, PH, "F");
  img(pdf, ph.map, 338.2, 62.2, 477.8, 436.6, ph.mapAlias);

  // dark panel: name, place, travel times
  const rows = [];
  if (tr) rows.push(["DRIVING", `${mins(tr.drive)} min`], ["WALKING", `${mins(tr.walk)} min`]);
  if (prom) rows.push(["PROMENADE", clean(prom)]);
  const park = String(p.parking || "").trim();
  if (park) rows.push(["PARKING", park]);
  font(pdf, "Cormorant", "bold", 30, C.white);
  const lines = pdf.splitTextToSize(name, 232.5).slice(0, 3);
  const shift = (lines.length - 2) * 30; // reference = 2 title lines
  const extra = Math.max(0, rows.length - 2) * 26; // more rows → start higher
  let y = 152.2 - shift / 2 - extra;
  spaced(pdf, "LOCATION", 39.7, y, { size: 11, cs: 2.48 });
  font(pdf, "Cormorant", "bold", 30, C.white);
  lines.forEach((ln, i) => pdf.text(ln, 39.7, y + 42 + i * 30));
  y += 42 + (lines.length - 1) * 30;
  font(pdf, "Rubik", "normal", 13, C.cream);
  pdf.text(fit(pdf, place, 232.5), 39.7, y + 39.8);
  y += 68.3; // first rule
  rows.slice(0, 4).forEach(([label, value]) => {
    pdf.setFillColor(...C.line);
    pdf.rect(39.8, y, 232.4, 0.75, "F");
    const big = String(value).length <= 7;
    const base = y + (big ? 38.3 : 30.7);
    spaced(pdf, label, 39.7, base, { size: 8.5, cs: 2.63 });
    font(pdf, "Cormorant", "bold", big ? 30 : 20, C.white);
    pdf.text(fit(pdf, String(value), 140), 272.2, base, { align: "right" });
    y += big ? 56.3 : 48.7;
  });
  if (tr) {
    font(pdf, "Rubik", "normal", 9.5, [207, 200, 186]);
    pdf.text("To the Congress Centre", 39.7, y + 19.5);
  }
}

/* ---------------- static map (OpenStreetMap tiles → one image) ---------------- */
const _tiles = new Map(); // shared: neighbouring properties reuse the same tiles
function tile(z, x, y) {
  const k = `${z}/${x}/${y}`;
  if (_tiles.size > 600) _tiles.clear();
  if (!_tiles.has(k)) _tiles.set(k, loadImg(`https://tile.openstreetmap.org/${k}.png`));
  return _tiles.get(k);
}
const merc = (lat, lng, z) => {
  const n = 256 * 2 ** z;
  const s = Math.sin((lat * Math.PI) / 180);
  return [((lng + 180) / 360) * n, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n];
};
/** Map showing the property (blue dot) and the Congress Centre. null if the tiles can't be loaded. */
async function mapImage(pt, wPt, hPt) {
  try {
    const K = 1.6; // canvas pixels per PDF point
    const cw = Math.round(wPt * K);
    const ch = Math.round(hPt * K);
    // closest zoom that still shows both points
    let z = 15, a, b;
    for (; z > 10; z--) {
      a = merc(pt[0], pt[1], z);
      b = merc(CONGRESS[0], CONGRESS[1], z);
      if (Math.abs(a[0] - b[0]) < cw * 0.6 && Math.abs(a[1] - b[1]) < ch * 0.6) break;
    }
    a = merc(pt[0], pt[1], z);
    b = merc(CONGRESS[0], CONGRESS[1], z);
    const x0 = (a[0] + b[0]) / 2 - cw / 2;
    const y0 = (a[1] + b[1]) / 2 - ch / 2;
    const c = document.createElement("canvas");
    c.width = cw;
    c.height = ch;
    const g = c.getContext("2d");
    g.fillStyle = "#ece7dc";
    g.fillRect(0, 0, cw, ch);
    const jobs = [];
    for (let tx = Math.floor(x0 / 256); tx <= Math.floor((x0 + cw) / 256); tx++)
      for (let ty = Math.floor(y0 / 256); ty <= Math.floor((y0 + ch) / 256); ty++)
        jobs.push(tile(z, tx, ty).then((im) => ({ im, x: tx * 256 - x0, y: ty * 256 - y0 })));
    const tiles = await Promise.all(jobs);
    if (!tiles.some((t) => t.im)) return null;
    tiles.forEach((t) => t.im && g.drawImage(t.im, Math.round(t.x), Math.round(t.y), 256, 256));
    g.fillStyle = "rgba(255,255,255,0.14)"; // slightly paler, like the reference map
    g.fillRect(0, 0, cw, ch);
    // Congress Centre: small ring + name
    const bx = b[0] - x0, by = b[1] - y0;
    g.beginPath(); g.arc(bx, by, 6, 0, Math.PI * 2);
    g.fillStyle = "#ffffff"; g.fill();
    g.lineWidth = 3; g.strokeStyle = "#2e2e2e"; g.stroke();
    g.font = "600 15px Arial, Helvetica, sans-serif";
    g.textBaseline = "middle";
    const txt = "Congress Centre";
    const tw = g.measureText(txt).width;
    const lx = bx + 12 + tw + 8 > cw ? bx - 12 - tw : bx + 12;
    g.lineWidth = 4; g.strokeStyle = "rgba(255,255,255,0.9)"; g.strokeText(txt, lx, by);
    g.fillStyle = "#2e2e2e"; g.fillText(txt, lx, by);
    // the property: blue dot
    const ax = a[0] - x0, ay = a[1] - y0;
    g.beginPath(); g.arc(ax, ay, 15, 0, Math.PI * 2);
    g.fillStyle = "rgba(47,125,225,0.22)"; g.fill();
    g.beginPath(); g.arc(ax, ay, 9, 0, Math.PI * 2);
    g.fillStyle = "#2f7de1"; g.fill();
    g.lineWidth = 3; g.strokeStyle = "#ffffff"; g.stroke();
    // credit
    g.font = "11px Arial, Helvetica, sans-serif";
    const cr = "\u00a9 OpenStreetMap contributors";
    const crw = g.measureText(cr).width;
    g.fillStyle = "rgba(255,255,255,0.75)";
    g.fillRect(cw - crw - 12, ch - 20, crw + 12, 20);
    g.fillStyle = "#555555";
    g.fillText(cr, cw - crw - 6, ch - 10);
    return jpg(c, 0.86);
  } catch {
    return null;
  }
}

/**
 * Which room photos share a page. A landscape photo gets its own page; upright
 * photos stand 2 or 3 side by side (photos of the same room stay together).
 */
function planRooms(items) {
  const sizes = (n) => {
    const out = [];
    while (n > 4) { out.push(3); n -= 3; }
    if (n === 4) out.push(2, 2);
    else if (n) out.push(n);
    return out;
  };
  const pages = [];
  let i = 0;
  while (i < items.length) {
    if (!items[i].portrait) { pages.push([items[i++]]); continue; }
    let j = i;
    while (j < items.length && items[j].portrait) j++;
    const run = items.slice(i, j);
    // same room 2+ times in a row → its own group; loose photos → mixed groups
    const groups = [];
    let k = 0;
    while (k < run.length) {
      let e = k + 1;
      while (run[k].label && e < run.length && run[e].label === run[k].label) e++;
      if (e - k >= 2) groups.push(run.slice(k, e));
      else {
        const g = groups[groups.length - 1];
        if (g && g.mixed) g.push(run[k]);
        else {
          const ng = [run[k]];
          ng.mixed = true;
          groups.push(ng);
        }
      }
      k = e;
    }
    for (const g of groups) {
      let at = 0;
      for (const n of sizes(g.length)) { pages.push(g.slice(at, at + n)); at += n; }
    }
    i = j;
  }
  // an upright photo alone on a wide page would be cropped hard → put it beside a neighbour
  for (let k = 0; k < pages.length; k++) {
    if (pages[k].length !== 1 || !pages[k][0].portrait) continue;
    const pair = (q) => pages[q] && pages[q].length === 2 && pages[q].every((x) => x.portrait);
    const solo = (q) => pages[q] && pages[q].length === 1;
    if (pair(k + 1)) { pages[k + 1].unshift(pages[k][0]); pages.splice(k, 1); k--; }
    else if (pair(k - 1)) { pages[k - 1].push(pages[k][0]); pages.splice(k, 1); k--; }
    else if (solo(k + 1)) { pages[k].push(pages[k + 1][0]); pages.splice(k + 1, 1); }
    else if (solo(k - 1)) { pages[k - 1].push(pages[k][0]); pages.splice(k, 1); k--; }
  }
  return pages;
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
    // landscape cover boxes: the stats + living space
    coverStats(p) {
      const list = this.stats(p).map(([v, l]) => [v, l === "Persons" ? "Guests" : l]);
      if (COMMERCIAL.includes(p.propertyType)) return list;
      const m = /(\d[\d.,'\u2019]*(?:\s*[-\u2013]\s*\d[\d.,'\u2019]*)?)/.exec(String(p.size || ""));
      if (m) list.push([m[1].replace(/\s*[-\u2013]\s*/, "-"), "m\u00b2 living space"]);
      return list;
    },
    // landscape "At a glance": the three big numbers
    bigStats(p) {
      const n = (v) => (Number(v) > 0 ? Number(v) : null);
      if (COMMERCIAL.includes(p.propertyType)) return this.stats(p).slice(0, 2);
      return [
        [n(p.bedrooms) ?? "\u2014", n(p.bedrooms) === 1 ? "Bedroom" : "Bedrooms"],
        [n(p.bathrooms) ?? "\u2014", n(p.bathrooms) === 1 ? "Bathroom" : "Bathrooms"],
        [n(p.maxGuests) ?? "\u2014", "Max. guests"],
      ];
    },
    // landscape "At a glance" rows (reference order: period first)
    rowsL(p) {
      const km = nearbyDistance(p.nearbyPlaces, "congress") || p.distanceFromCityCenter;
      const tr = congressTravel(km);
      const desc = String(p.shortDescription || "").split(/(?<=[.!?])\s/)[0];
      const n = (v) => (Number(v) > 0 ? Number(v) : 0);
      const count = (v, one) => (n(v) ? `${n(v)} ${one}${n(v) === 1 ? "" : "s"}` : "");
      const rows = [
        ["Period", DATES_L],
        ["Address", displayAddress(p.address || "", isAdmin)],
        [p.propertyType || "Property", desc || p.propertyType],
        ["Living space", p.size],
        ["Bedrooms", count(p.bedrooms, "bedroom")],
        ["Bathrooms", count(p.bathrooms, "bathroom")],
        ["Guests", n(p.maxGuests) ? `Maximum ${p.maxGuests} guests` : ""],
        ["Parking", p.parking],
        ["Congress", km ? `${clean(km)}${tr ? ` \u00b7 drive ${clean(tr.drive)} \u00b7 walk ${clean(tr.walk)}` : ""}` : ""],
        ["Promenade", nearbyDistance(p.nearbyPlaces, "promenade")],
      ];
      if (showPrice && p.price) rows.push(["Price", /on request/i.test(p.price) ? "On request" : p.price]);
      return rows.filter(([, v]) => v && String(v).trim());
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

/* =====================================================================
   PORTRAIT / MOBILE layout — "Master Template Davos Properties Mobile"
   Phone-shaped page 108 × 192 mm (306.96 × 545.04 pt).
   Every photo full width and full page; map/location at the end.
   ===================================================================== */
const MW = 306.96;
const MH = 545.04;
const MPH = 505.5; // photo area (footer bar below)
const FOOT_TEXT_M =
  "Confidential · Subject to NDA and NCA. Receipt of this document implies acceptance; no signature required. Not to be shared without the author's consent. If received in error, please do not forward it, and delete it.";

function mPageBg(pdf) {
  pdf.setFillColor(...C.page);
  pdf.rect(0, 0, MW, MH, "F");
}
function mFooter(pdf, n, total, qr, code) {
  pdf.setFillColor(...C.foot);
  pdf.rect(0, MPH, MW, MH - MPH, "F");
  if (qr) pdf.addImage(qr, "PNG", 23.2, 513.8, 22.6, 22.6, "qr-" + qr.length, "FAST");
  font(pdf, "Rubik", "normal", 4, C.footText);
  pdf.splitTextToSize(FOOT_TEXT_M, 192).slice(0, 3).forEach((ln, i) => pdf.text(ln, 53.2, 521.2 + i * 5.3));
  // above the page number, right-aligned with it
  vendorTag(pdf, code, 272, 515.5, { label: 4, size: 6, maxW: 70, align: "right" });
  if (total) pageNo(pdf, n, total, true);
}

function mStats(p) {
  const n = (v) => (Number(v) > 0 ? Number(v) : null);
  if (COMMERCIAL.includes(p.propertyType)) {
    return [
      [n(p.maxGuests) ? `Max. ${p.maxGuests}` : "—", "Capacity"],
      [p.size || "—", "Surface"],
    ];
  }
  return [
    [n(p.bedrooms) ?? "—", n(p.bedrooms) === 1 ? "Bedroom" : "Bedrooms"],
    [n(p.bathrooms) ?? "—", n(p.bathrooms) === 1 ? "Bathroom" : "Bathrooms"],
    p.size ? [p.size, "Surface"] : [n(p.maxGuests) ? `Max. ${p.maxGuests}` : "—", "Persons"],
  ];
}

function mCoverPage(pdf, p, ph, opts = {}) {
  mPageBg(pdf);
  img(pdf, ph?.cover, 0, 0, MW, MPH, ph?.coverAlias);
  spaced(pdf, EVENT, 290.1, 43.5, { size: 6.49, cs: 2.57, align: "right" });

  // title — up to 3 lines, last line on the reference baseline
  font(pdf, "Cormorant", "bold", 29, C.white);
  const lines = pdf.splitTextToSize(opts.title || p.title || "", 272).slice(0, 3);
  lines.forEach((ln, i) => shadowed(pdf, ln, 17.8, 405.8 - (lines.length - 1 - i) * 29.3, { color: C.white, off: 0.5 }));

  pdf.setFillColor(...C.white);
  pdf.rect(18, 420, 56.2, 2.2, "F");

  font(pdf, "Cormorant", "bold", 17, C.white);
  shadowed(pdf, fit(pdf, opts.line1 ?? p.location ?? "", 272), 17.8, 444, { color: C.white, off: 0.5 });
  font(pdf, "Cormorant", "italic", 11, C.cream);
  const beds = Number(p.bedrooms) > 0 ? `${p.bedrooms} bedroom${Number(p.bedrooms) === 1 ? "" : "s"}` : p.propertyType || "";
  const sub = opts.line2 ?? [beds, p.propertyType && beds !== p.propertyType ? p.propertyType : "", EVENT_LINE].filter(Boolean).join(" · ");
  shadowed(pdf, fit(pdf, sub, 272), 17.8, 459.8, { color: C.cream, off: 0.5 });

  if (opts.noStats) return;
  mStats(p).forEach(([value, label], k) => {
    const x = 18 + k * 92.6;
    pdf.setGState(new pdf.GState({ opacity: 0.3 }));
    pdf.setFillColor(...C.black);
    pdf.rect(x, 474, 87, 36.8, "F");
    pdf.setGState(new pdf.GState({ opacity: 1 }));
    pdf.setDrawColor(...C.white);
    pdf.setLineWidth(0.75);
    pdf.rect(x + 0.4, 474.4, 86.2, 36, "S");
    font(pdf, "Cormorant", "bold", 15, C.white);
    shadowed(pdf, fit(pdf, String(value), 74), x + 7.3, 493.5, { color: C.white, off: 0.5 });
    spaced(pdf, up(label), x + 7.3, 503.2, { size: 4.99, cs: 1.1, maxW: 76 });
  });
}

function mGlancePage(pdf, p, ph, ctx) {
  mPageBg(pdf);
  img(pdf, ph?.glance, 0, 0, MW, 199.5, ph?.glanceAlias);
  spaced(pdf, `${streetOf(p, ctx.isAdmin)} · ${up(p.location)}`, 17.8, 221.2, { size: 6, cs: 1.48, maxW: 272 });
  font(pdf, "Cormorant", "bold", 23, C.white);
  pdf.text("At a glance", 17.8, 243.8);

  let x = 17.8;
  ctx.stats(p).slice(0, 2).forEach(([value, label], k) => {
    font(pdf, "Cormorant", "bold", 30, C.white);
    const v = String(value);
    pdf.text(v, x, 282);
    const nw = pdf.getTextWidth(v);
    const lw = spaced(pdf, up(label), x, 292.5, { size: 5.5, cs: 1.34 });
    if (k === 0) x = Math.max(81.6, x + Math.max(nw, lw) + 20);
  });

  let y = 302.2;
  for (const [label, value] of ctx.rows(p)) {
    if (y > 470) break;
    pdf.setFillColor(...C.line);
    pdf.rect(18, y, 272.2, 0.75, "F");
    spaced(pdf, up(label), 17.8, y + 10.6, { size: 5.2, cs: 1.18, maxW: 272 });
    font(pdf, "Rubik", "normal", 8, C.white);
    pdf.text(fit(pdf, clean(value), 272), 17.8, y + 20.3);
    y += 27.3;
  }
}

function mPhotoPage(pdf, p, photo, ctx) {
  mPageBg(pdf);
  img(pdf, photo.main, 0, 0, MW, MPH, photo.alias);
  const label = photo.label;
  const title = label ? titleCase(label) : "Impressions";
  const sub = label ? roomLine(label) : "";
  const dy = sub ? 0 : 17.3;
  font(pdf, "Rubik", "bold", 6.2, C.beige);
  shadowed(pdf, fit(pdf, `${streetOf(p, ctx.isAdmin)} · ${up(label || p.location)}`, 272, 1.45), 17.8, 438.8 + dy, { color: C.beige, cs: 1.45, off: 0.5 });
  font(pdf, "Cormorant", "bold", 25, C.white);
  shadowed(pdf, fit(pdf, title, 272), 17.8, 463.5 + dy, { color: C.white, off: 0.5 });
  if (sub) {
    font(pdf, "Cormorant", "italic", 10.5, C.cream);
    shadowed(pdf, fit(pdf, sub, 272), 17.8, 480.8, { color: C.cream, off: 0.5 });
  }
  if (label && sub) {
    font(pdf, "Rubik", "bold", 6, C.white);
    const t = fit(pdf, roomTag(p, label), 200, 1.18);
    const tw = pdf.getTextWidth(t) + 1.18 * (t.length - 1);
    const bw = tw + 9 + 10.5;
    pdf.setGState(new pdf.GState({ opacity: 0.451 }));
    pdf.setFillColor(...C.black);
    pdf.rect(18, 493.5, bw, 17.3, "F");
    pdf.setGState(new pdf.GState({ opacity: 1 }));
    pdf.setDrawColor(...C.white);
    pdf.setLineWidth(0.75);
    pdf.rect(18.4, 493.9, bw - 0.8, 16.5, "S");
    spaced(pdf, t, 27, 504, { size: 6, cs: 1.18, color: C.white });
  }
}

function mLocationPage(pdf, p, ph, ctx) {
  mPageBg(pdf);
  img(pdf, ph?.loc, 0, 0, MW, 270, ph?.locAlias);
  spaced(pdf, "LOCATION", 17.8, 292.5, { size: 6, cs: 1.42 });
  font(pdf, "Cormorant", "bold", 23, C.white);
  pdf.text(fit(pdf, p.location || "", 272), 17.8, 326.2);

  const addr = displayAddress(p.address || "", ctx.isAdmin) || "";
  const parts = addr.split(",").map((s) => s.trim()).filter(Boolean);
  const l1 = parts.length > 1 ? parts.slice(0, -1).join(", ") : parts[0] || p.title || "";
  const l2 = parts.length > 1 ? parts[parts.length - 1] : "";
  font(pdf, "Rubik", "normal", 8.5, C.cream);
  pdf.text(fit(pdf, l1, 272), 17.8, 360);
  if (l2) pdf.text(fit(pdf, l2, 272), 17.8, 372.8);

  const km = nearbyDistance(p.nearbyPlaces, "congress") || p.distanceFromCityCenter;
  const tr = congressTravel(km);
  const mins = (s) => String(s || "").replace(/[^\d]/g, "");
  const items = [
    ["BY CAR · CONGRESS CENTRE", tr ? `Approx. ${mins(tr.drive)} minutes` : "—"],
    ["ON FOOT · CONGRESS CENTRE", tr ? `${mins(tr.walk)} min · ${clean(km)}` : km ? clean(km) : "—"],
  ];
  const prom = nearbyDistance(p.nearbyPlaces, "promenade");
  if (prom) items.push(["PROMENADE", clean(prom)]);
  let y = 384.8;
  items.forEach(([label, value]) => {
    pdf.setFillColor(...C.line);
    pdf.rect(18, y, 272.2, 0.75, "F");
    spaced(pdf, label, 17.8, y + 12, { size: 5.5, cs: 1.3, maxW: 272 });
    font(pdf, "Cormorant", "bold", 13, C.white);
    pdf.text(fit(pdf, value, 272), 17.8, y + 27.7);
    y += 38.2;
  });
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

const LOC_RE = /exterior|outside|building|view|house|chalet|facade|aussen/i;

/** Load + prepare every image a property needs (format: "landscape" | "portrait"). */
async function preparePhotos(p, gallery, scale, tick, format = "landscape", geo = null) {
  const id = String(p.id || p.slug || Math.random()).slice(0, 12) + format[0];
  const out = { rooms: [] };
  const list = gallery.length ? gallery : [];
  const loaded = [];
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
  const labelOf = (i) => (typeof list[i] === "object" && list[i]?.label) || "";
  out.coverAlias = `c-${id}`;
  out.glanceAlias = `g-${id}`;
  out.locAlias = `l-${id}`;

  if (format === "portrait") {
    out.cover = jpg(coverCanvas(first, MW * S, MPH * S, shadeCover));
    out.glance = jpg(coverCanvas(loaded[1] || first, MW * S, 199.5 * S));
    for (let i = 2; i < list.length; i++) {
      // every photo full width & full page (never half)
      out.rooms.push({ label: labelOf(i), alias: `r-${id}-${i}`, main: jpg(coverCanvas(loaded[i], MW * S, MPH * S, shadeBottom)) });
    }
    // no image used twice → the location header is a soft, blurred version of the cover
    out.loc = jpg(blurredCanvas(first, MW * 1.2, 270 * 1.2), 0.8);
    return out;
  }

  out.cover = jpg(coverCanvas(first, W * S, COVER_H * S));
  out.glance = jpg(coverCanvas(loaded[1] || first, 312 * S, PH * S));
  out.glanceLabel = labelOf(list.length > 1 ? 1 : 0);
  const items = [];
  for (let i = 2; i < list.length; i++) {
    const im = loaded[i]; // null if it failed to load → page still kept (dark)
    items.push({ i, im, label: labelOf(i), portrait: !!im && im.naturalHeight > im.naturalWidth * 1.05 });
  }
  out.pages = planRooms(items).map((group) =>
    group.map((it) => ({
      label: it.label,
      alias: `r-${id}-${it.i}`,
      data: jpg(coverCanvas(it.im, (W / group.length) * S, RH * S)),
    }))
  );
  if (geo) {
    out.map = await mapImage(geo, 477.8, 436.6);
    out.mapAlias = `m-${id}`;
  }
  return out;
}

/** Pages one prepared property needs (cover + at a glance + rooms + location). */
const pagesOf = (ph, mobile) => 2 + (mobile ? ph.rooms.length : ph.pages.length) + 1;

function drawProperty(pdf, p, ph, ctx, state, format) {
  const mobile = format === "portrait";
  const add = () => {
    if (state.n > 0) pdf.addPage(mobile ? [MW, MH] : [W, H], mobile ? "portrait" : "landscape");
    state.n++;
  };
  const foot = () => (mobile ? mFooter : footer)(pdf, state.n, state.total, ph.qr, p.vendorCode);
  add(); (mobile ? mCoverPage : coverPage)(pdf, p, ph, ctx); foot();
  add(); (mobile ? mGlancePage : glancePage)(pdf, p, ph, ctx); foot();
  if (mobile) {
    for (const r of ph.rooms) { add(); mPhotoPage(pdf, p, r, ctx); foot(); }
  } else {
    for (const group of ph.pages) {
      add();
      if (group.length === 1) roomSinglePage(pdf, p, group[0], ctx);
      else roomCollagePage(pdf, p, group, ctx);
      foot();
    }
  }
  add(); (mobile ? mLocationPage : locationPage)(pdf, p, ph, ctx); foot();
}

async function newPdf(format) {
  const [{ jsPDF }, fonts] = await Promise.all([import("jspdf"), loadFonts()]);
  const mobile = format === "portrait";
  const pdf = new jsPDF({
    orientation: mobile ? "portrait" : "landscape",
    unit: "pt",
    format: mobile ? [MW, MH] : [W, H],
    compress: true,
  });
  registerFonts(pdf, fonts);
  return pdf;
}

/* ---------------- contents page (catalogues) ---------------- */
const IDX = { bg: [241, 235, 221], ink: [46, 46, 46], grey: [107, 100, 90], rule: [201, 192, 174] };
function drawIndexPage(pdf, entries, offset, count, { mobile, page, pages, title = "Property index" }) {
  const PW = mobile ? MW : W;
  const AH = mobile ? MPH : PH;
  pdf.setFillColor(...IDX.bg);
  pdf.rect(0, 0, PW, AH, "F");
  const X = mobile ? 17.8 : 42.5;
  spaced(pdf, `${EVENT} \u00b7 ${count} ${count === 1 ? "PROPERTY" : "PROPERTIES"}${pages > 1 ? ` \u00b7 CONTENTS ${page}/${pages}` : " \u00b7 CONTENTS"}`,
    X, mobile ? 31.5 : 50, { size: mobile ? 6 : 9, cs: mobile ? 1.45 : 2.2, color: IDX.grey });
  font(pdf, "Cormorant", "bold", mobile ? 22 : 30, IDX.ink);
  pdf.text(fit(pdf, page > 1 ? `${title} (continued)` : title, PW - 2 * X), X, mobile ? 55.5 : 84);
  font(pdf, "Rubik", "normal", mobile ? 5.5 : 8, IDX.grey);
  pdf.text("Tap a property to open its pages \u00b7 use your PDF viewer's search (Ctrl + F) to find a name or code.",
    X, mobile ? 67 : 106, { maxWidth: PW - 2 * X });

  const cols = mobile ? 1 : 2;
  const colW = mobile ? PW - 2 * X : (PW - 2 * X - 30) / 2;
  const rowH = mobile ? 24 : 21.5;
  const top = mobile ? 76 : 122;
  const perCol = mobile ? 17 : 19;
  entries.forEach(({ p, page: target }, i) => {
    const col = Math.floor(i / perCol);
    if (col >= cols) return;
    const x = X + col * (colW + 30);
    const y = top + (i % perCol) * rowH;
    const n = String(offset + i + 1);
    const code = p.vendorCode ? String(p.vendorCode) : "";
    const pg = String(target);
    // number
    font(pdf, "Rubik", "bold", mobile ? 5.5 : 7.5, IDX.grey);
    pdf.text(n, x, y + (mobile ? 10 : 13.5));
    // page number (right)
    font(pdf, "Rubik", "bold", mobile ? 7 : 9, IDX.ink);
    pdf.text(pg, x + colW, y + (mobile ? 10 : 13.5), { align: "right" });
    const pgW = pdf.getTextWidth(pg);
    // code chip
    let right = x + colW - pgW - 8;
    if (code) {
      font(pdf, "Rubik", "bold", mobile ? 5 : 6.5, C.white);
      const cw = pdf.getTextWidth(code) + (mobile ? 6 : 8);
      pdf.setFillColor(...IDX.ink);
      pdf.roundedRect(right - cw, y + (mobile ? 4 : 6), cw, mobile ? 8 : 10, 2, 2, "F");
      pdf.text(code, right - cw + (mobile ? 3 : 4), y + (mobile ? 10 : 13));
      right -= cw + 6;
    }
    // title (+ details)
    const tx = x + (mobile ? 16 : 22);
    font(pdf, "Rubik", "bold", mobile ? 7.5 : 9, IDX.ink);
    pdf.text(fit(pdf, p.title || "", right - tx), tx, y + (mobile ? 10 : 13.5));
    const bits = [p.location, Number(p.bedrooms) > 0 ? `${p.bedrooms} bed` : "", Number(p.bathrooms) > 0 ? `${p.bathrooms} bath` : "", Number(p.maxGuests) > 0 ? `${p.maxGuests} guests` : ""].filter(Boolean).join(" \u00b7 ");
    if (mobile) {
      font(pdf, "Rubik", "normal", 5.5, IDX.grey);
      pdf.text(fit(pdf, bits, right - tx), tx, y + 18);
    } else if (bits) {
      font(pdf, "Rubik", "bold", 9, IDX.ink);
      const tw = pdf.getTextWidth(fit(pdf, p.title || "", right - tx));
      font(pdf, "Rubik", "normal", 7.5, IDX.grey);
      const room = right - tx - tw - 8;
      if (room > 40) pdf.text(fit(pdf, bits, room), tx + tw + 8, y + 13.5);
    }
    pdf.setFillColor(...IDX.rule);
    pdf.rect(x, y + rowH - 0.6, colW, 0.6, "F");
    pdf.link(x, y, colW, rowH, { pageNumber: target }); // whole row is clickable
  });
}

/** Map point: the stored one, else lat/lng on the property itself. */
const pointOf = (p, geo) =>
  geo[p.id] || (Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)) && p.lat != null && p.lng != null ? [Number(p.lat), Number(p.lng)] : null);

/* ================= public API ================= */
// format: "landscape" (A4) | "portrait" (mobile, 108 × 192 mm)

/** One property → its brochure. */
export async function downloadBrochure(property, { isAdmin = false, showPrice = false, format = "landscape", priceCode = isAdmin, onProgress = () => {} } = {}) {
  const pdf = await newPdf(format);
  if (priceCode) property = withPriceCode(property);
  const all = await fetchAllPhotos([property.id]);
  const gallery = all[property.id]?.length ? all[property.id] : property.gallery || [];
  let done = 0;
  onProgress(0, gallery.length || 1);
  const scale = format === "portrait" ? 3 : 2;
  const geo = format === "portrait" ? null : pointOf(property, await fetchGeo([property.id]));
  const ph = await preparePhotos(property, gallery, scale, () => onProgress(++done, gallery.length || 1), format, geo);
  ph.qr = await qrFor(property, isAdmin);
  const state = { n: 0, total: pagesOf(ph, format === "portrait") };
  drawProperty(pdf, property, ph, makeCtx({ isAdmin, showPrice }), state, format);
  const name = `${property.title || "property"} ${property.location || ""} WEF 2027${format === "portrait" ? " Mobile" : ""}`
    .replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, " ").trim();
  pdf.save(`${name}.pdf`);
}

/** Many properties → one catalogue (collection cover + each property's brochure pages). */
export async function downloadCatalogue(properties, {
  title = "Property catalogue",
  filename = "rebook-catalogue.pdf",
  showPrice = false, // master template: no prices in property presentations
  isAdmin = false,
  format = "landscape",
  maxPhotos = 0, // 0 = every photo; 2 = short version (cover + at a glance + location)
  priceCode = isAdmin, // admin downloads: "75 Name"
  shouldStop = () => false,
  onProgress = () => {},
} = {}) {
  if (priceCode) properties = properties.map(withPriceCode);
  const mobile = format === "portrait";
  const pdf = await newPdf(format);
  const all = await fetchAllPhotos(properties.map((p) => p.id));
  const galleries = properties
    .map((p) => (all[p.id]?.length ? all[p.id] : p.gallery || []))
    .map((g) => (maxPhotos > 0 ? g.slice(0, maxPhotos) : g));
  const totalImgs = galleries.reduce((s, g) => s + g.length, 0) || 1;
  let done = 0;
  onProgress(0, totalImgs);
  const ctx = makeCtx({ isAdmin, showPrice });
  const big = properties.length > 15; // keep big catalogues light
  const scale = mobile ? (big ? 2 : 2.4) : big ? 1.3 : 1.6;
  const geo = mobile ? {} : await fetchGeo(properties.map((p) => p.id));
  // ---- page plan: page 1.. = vendor / title + contents list · then each property ----
  // (how many pages a property needs is only known once its photos are loaded,
  //  so the contents pages are kept empty first and filled in at the end)
  const perIndex = mobile ? 17 : 38;
  const indexPages = Math.max(1, Math.ceil(properties.length / perIndex));
  const startPage = [];
  const state = { n: 0, total: 0 };
  for (let k = 0; k < indexPages; k++) {
    if (k > 0) pdf.addPage(mobile ? [MW, MH] : [W, H], mobile ? "portrait" : "landscape");
    state.n++;
  }
  try { pdf.outline.add(null, "Contents", { pageNumber: 1 }); } catch { /* outline optional */ }

  for (let i = 0; i < properties.length; i++) {
    if (shouldStop()) throw new Error("cancelled");
    const p = properties[i];
    const ph = await preparePhotos(p, galleries[i], scale, () => onProgress(++done, totalImgs), format, mobile ? null : pointOf(p, geo));
    ph.qr = await qrFor(p, isAdmin);
    startPage[i] = state.n + 1;
    drawProperty(pdf, p, ph, ctx, state, format);
    // "← Contents" link on the property's cover, and a bookmark in the PDF sidebar
    const back = 1 + Math.floor(i / perIndex);
    const last = state.n;
    pdf.setPage(startPage[i]); // the property's cover page
    if (mobile) {
      spaced(pdf, "\u2039 CONTENTS", 17.8, 43.5, { size: 6.49, cs: 1.6 });
      pdf.link(0, 0, 150, 60, { pageNumber: back });
    } else {
      font(pdf, "Rubik", "bold", 11, C.white);
      shadowed(pdf, "\u2039 CONTENTS", 42.5, 47.2, { color: C.white, cs: 2.53 });
      pdf.link(0, 0, 240, 70, { pageNumber: back });
    }
    pdf.setPage(last);
    try { pdf.outline.add(null, `${p.vendorCode ? p.vendorCode + " · " : ""}${p.title}`, { pageNumber: startPage[i] }); } catch { /* ignore */ }
  }

  // ---- contents: every property, clickable → jumps to its pages ----
  const entries = properties.map((p, i) => ({ p, page: startPage[i] }));
  for (let k = 0; k < indexPages; k++) {
    pdf.setPage(k + 1);
    drawIndexPage(pdf, entries.slice(k * perIndex, (k + 1) * perIndex), k * perIndex, properties.length, { mobile, page: k + 1, pages: indexPages, title });
    (mobile ? mFooter : footer)(pdf, k + 1, 0, null);
  }
  // ---- page numbers ("n / total") now that the total is known ----
  for (let n = 1; n <= state.n; n++) {
    pdf.setPage(n);
    pageNo(pdf, n, state.n, mobile);
  }
  pdf.save(mobile ? filename.replace(/\.pdf$/i, "-mobile.pdf") : filename);
}
