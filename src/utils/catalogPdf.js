/**
 * One-click "catalogue" PDF: a cover page + ONE page per property
 * (big photo, name, vendor code, key facts, distances, price).
 * Built straight in the browser with jsPDF — no print dialog.
 */
import { imgUrl } from "./media.js";
import { nearbyDistance, congressTravel } from "../components/SpecGrid.jsx";
import { displayAddress, addressExtra } from "./address.js";
import { supabase, isSupabaseConfigured } from "../lib/supabase.js";

/** The list only carries 1 photo per property — fetch ALL photos for these ids. */
async function fetchAllPhotos(ids) {
  const map = {};
  if (!isSupabaseConfigured || !ids.length) return map;
  for (let i = 0; i < ids.length; i += 25) {
    const chunk = ids.slice(i, i + 25);
    const { data } = await supabase
      .from("property_images")
      .select("property_id,url,label,sort_order")
      .in("property_id", chunk)
      .order("sort_order", { ascending: true })
      .limit(1000);
    (data || []).forEach((r) => {
      (map[r.property_id] = map[r.property_id] || []).push({ url: r.url, label: r.label || "" });
    });
  }
  return map;
}

/** Run async jobs with a small concurrency limit. */
async function pool(jobs, limit, onDone) {
  let next = 0;
  const run = async () => {
    while (next < jobs.length) {
      const i = next++;
      await jobs[i]();
      onDone();
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, jobs.length) }, run));
}

const GOLD = [184, 146, 74];
const INK = [26, 26, 26];
const CLOUD = [239, 236, 229];
const W = 297; // A4 landscape, mm
const H = 210;
const PHOTO_W = 172; // left photo area

/** Load a photo and crop it to fill w×h (like CSS object-fit: cover) → JPEG data URL. */
function loadCover(url, wPx, hPx) {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = wPx;
        c.height = hPx;
        const ctx = c.getContext("2d");
        const s = Math.max(wPx / img.naturalWidth, hPx / img.naturalHeight);
        const dw = img.naturalWidth * s;
        const dh = img.naturalHeight * s;
        ctx.drawImage(img, (wPx - dw) / 2, (hPx - dh) / 2, dw, dh);
        resolve(c.toDataURL("image/jpeg", 0.82));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

const isPOR = (price) => !price || /on request/i.test(price);

export async function downloadCatalogue(properties, {
  title = "Property catalogue",
  filename = "rebook-catalogue.pdf",
  showPrice = true,
  isAdmin = false,
  onProgress = () => {},
} = {}) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true });
  const n = properties.length;

  // ---------- cover ----------
  pdf.setFillColor(...INK);
  pdf.rect(0, 0, W, H, "F");
  pdf.setFillColor(...GOLD);
  pdf.rect(0, 0, W, 1.4, "F");
  pdf.setTextColor(...GOLD);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);
  pdf.text("REBOOK  ·  WEF DAVOS 2027", 24, 40, { charSpace: 1.5 });
  pdf.setTextColor(255, 255, 255);
  pdf.setFontSize(42);
  pdf.text(pdf.splitTextToSize(title, 240), 24, 78);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(14);
  pdf.setTextColor(216, 210, 197);
  pdf.text(`${n} ${n === 1 ? "property" : "properties"}  ·  Stay 16 – 23 January 2027`, 24, 120);
  pdf.setFontSize(9);
  pdf.setTextColor(150, 150, 150);
  pdf.text(`Generated ${new Date().toLocaleDateString("en-GB")}  ·  Confidential — not to be shared without consent.`, 24, H - 14);

  // ---------- ALL photos of every property ----------
  const all = await fetchAllPhotos(properties.map((p) => p.id));
  const galleries = properties.map((p) => (all[p.id]?.length ? all[p.id] : p.gallery || []));
  const total = galleries.reduce((s, g) => s + g.length, 0) || 1;
  const covers = new Array(n);
  const tiles = galleries.map((g) => new Array(Math.max(0, g.length - 1)));
  const jobs = [];
  galleries.forEach((g, i) => {
    jobs.push(async () => { covers[i] = await loadCover(g[0] ? imgUrl(g[0], 1400) : "", 1376, 1680); });
    g.slice(1).forEach((ph, k) => {
      jobs.push(async () => { tiles[i][k] = await loadCover(imgUrl(ph, 900), 890, 600); // same shape as the 2×2 tiles });
    });
  });
  let done = 0;
  onProgress(0, total);
  await pool(jobs, 5, () => onProgress(++done, total));
  const photos = covers;

  properties.forEach((p, i) => {
    pdf.addPage("a4", "landscape");
    // photo (left)
    pdf.setFillColor(...CLOUD);
    pdf.rect(0, 0, PHOTO_W, H, "F");
    if (photos[i]) pdf.addImage(photos[i], "JPEG", 0, 0, PHOTO_W, H);

    // info panel (right)
    const x = PHOTO_W + 12;
    const wText = W - x - 12;
    pdf.setFillColor(...INK);
    pdf.rect(PHOTO_W, 0, W - PHOTO_W, H, "F");
    pdf.setFillColor(...GOLD);
    pdf.rect(0, 0, W, 1.2, "F");

    let y = 22;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(...GOLD);
    pdf.text(`${(p.location || "").toUpperCase()}${p.propertyType ? "  ·  " + p.propertyType.toUpperCase() : ""}`, x, y, { charSpace: 0.6 });

    if (p.vendorCode) {
      const code = String(p.vendorCode);
      pdf.setFontSize(8);
      const cw = pdf.getTextWidth(code) + 5;
      pdf.setFillColor(255, 255, 255);
      pdf.roundedRect(W - 12 - cw, y - 4.2, cw, 6, 1.2, 1.2, "F");
      pdf.setTextColor(...INK);
      pdf.text(code, W - 12 - cw + 2.5, y);
    }

    y += 12;
    pdf.setTextColor(255, 255, 255);
    pdf.setFontSize(20);
    const titleLines = pdf.splitTextToSize(p.title || "", wText).slice(0, 3);
    pdf.text(titleLines, x, y);
    y += titleLines.length * 8 + 1;

    const addr = addressExtra(displayAddress(p.address, isAdmin), p.title, p.location);
    if (addr) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9.5);
      pdf.setTextColor(200, 196, 188);
      pdf.text(pdf.splitTextToSize(addr, wText).slice(0, 2), x, y);
      y += 9;
    }

    // big numbers
    y += 6;
    const big = [[p.bedrooms ?? "–", "BEDROOMS"], [p.bathrooms ?? "–", "BATHROOMS"], [p.maxGuests ?? "–", "GUESTS"]];
    big.forEach(([v, t], k) => {
      const bx = x + k * (wText / 3);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(22);
      pdf.setTextColor(255, 255, 255);
      pdf.text(String(v), bx, y + 8);
      pdf.setDrawColor(...GOLD);
      pdf.setLineWidth(0.4);
      pdf.line(bx, y + 11, bx + 16, y + 11);
      pdf.setFontSize(6.5);
      pdf.setTextColor(170, 165, 155);
      pdf.text(t, bx, y + 15.5, { charSpace: 0.5 });
    });
    y += 26;

    // detail rows
    const congress = nearbyDistance(p.nearbyPlaces, "congress") || p.distanceFromCityCenter;
    const travel = congressTravel(congress);
    const rows = [
      ["Congress Center", congress ? `${congress}${travel ? `  ·  drive ${travel.drive}  ·  walk ${travel.walk}` : ""}` : "—"],
      ["Promenade", nearbyDistance(p.nearbyPlaces, "promenade") || "—"],
      ["Size", p.size || "—"],
      ["Parking", p.parking || "—"],
      ["Check-in / out", "16 Jan 2027  –  23 Jan 2027"],
    ];
    if (showPrice) rows.push(["Price", isPOR(p.price) ? "On request" : p.price]);
    rows.forEach(([k, v]) => {
      pdf.setDrawColor(70, 70, 70);
      pdf.setLineWidth(0.2);
      pdf.line(x, y + 3, W - 12, y + 3);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8.5);
      pdf.setTextColor(170, 165, 155);
      pdf.text(k, x, y);
      pdf.setFont("helvetica", "bold");
      pdf.setTextColor(255, 255, 255);
      // "≈" is not in the built-in PDF font → use "~"
      pdf.text(pdf.splitTextToSize(String(v).replace(/≈/g, "~"), wText - 34)[0] || "", W - 12, y, { align: "right" });
      y += 9;
    });

    // footer
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.setTextColor(140, 140, 140);
    pdf.text("Rebook  ·  Confidential", x, H - 10);
    pdf.text(`${i + 1} / ${n}`, W - 12, H - 10, { align: "right" });

    // ---- photo pages: every other photo, 4 per page (2 × 2) ----
    const rest = galleries[i].slice(1);
    for (let s = 0; s < rest.length; s += 4) {
      pdf.addPage("a4", "landscape");
      pdf.setFillColor(...INK);
      pdf.rect(0, 0, W, H, "F");
      pdf.setFillColor(...GOLD);
      pdf.rect(0, 0, W, 1.2, "F");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(9);
      pdf.setTextColor(255, 255, 255);
      pdf.text(`${p.title}${p.vendorCode ? "  ·  " + p.vendorCode : ""}`, 10, 9);
      pdf.setFont("helvetica", "normal");
      pdf.setTextColor(150, 150, 150);
      pdf.text(`Photos ${s + 2}–${Math.min(s + 5, rest.length + 1)} of ${rest.length + 1}`, W - 10, 9, { align: "right" });
      const gw = (W - 30) / 2; // 2 columns, 10mm margins + 10mm gap
      const gh = (H - 30) / 2; // 2 rows under the 14mm header
      rest.slice(s, s + 4).forEach((ph, k) => {
        const tx = 10 + (k % 2) * (gw + 10);
        const ty = 14 + Math.floor(k / 2) * (gh + 4);
        const data = tiles[i][s + k];
        if (data) pdf.addImage(data, "JPEG", tx, ty, gw, gh);
        else { pdf.setFillColor(60, 60, 60); pdf.rect(tx, ty, gw, gh, "F"); }
        if (ph.label) {
          pdf.setFontSize(7.5);
          const lw = pdf.getTextWidth(ph.label) + 4;
          pdf.setFillColor(255, 255, 255);
          pdf.roundedRect(tx + 3, ty + gh - 8, lw, 5.5, 1, 1, "F");
          pdf.setTextColor(...INK);
          pdf.text(ph.label, tx + 5, ty + gh - 4.2);
        }
      });
    }
  });

  pdf.save(filename);
}
