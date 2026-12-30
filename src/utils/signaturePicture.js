/** Photo of a signature on paper → small PNG (data URL) with the paper made transparent and the ink kept. */
export async function signaturePicture(file) {
  if (!/^image\//.test(file.type || "") || file.size > 25e6) throw new Error("not a picture");
  const url = URL.createObjectURL(file), im = new Image();
  try { im.src = url; await im.decode(); } finally { setTimeout(() => URL.revokeObjectURL(url), 2000); }
  for (let width = 520; width >= 200; width -= 80) {
    const k = Math.min(1, width / im.naturalWidth, width / 2 / im.naturalHeight), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
    const g = c.getContext("2d", { willReadFrequently: true });
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height); inkOnly(d.data); g.putImageData(d, 0, 0);
    const out = c.toDataURL("image/png");
    if (out.length < 390000) return out; // the database takes up to 400,000 characters
  }
  throw new Error("too large");
}
/** Changes RGBA values in place: paper → transparent. */
export function inkOnly(v) {
  const y = (p) => v[p] * 0.3 + v[p + 1] * 0.59 + v[p + 2] * 0.11, lum = [];
  for (let p = 0; p < v.length; p += 40) lum.push(y(p));
  const paper = lum.sort((a, b) => a - b)[Math.floor(lum.length * 0.6)] || 255;
  if (paper <= 90) return; // a dark picture is left as it is
  for (let p = 0; p < v.length; p += 4) { const q = y(p) / paper; v[p + 3] = q > 0.88 ? 0 : Math.round(255 * Math.min(1, (0.88 - q) / 0.3)); }
}
