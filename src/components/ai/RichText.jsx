import { Link } from "react-router-dom";

/* Simple Markdown → React elements. No HTML is ever inserted, so text from the AI cannot run anything.
   Links: only to our own pages; everything else stays plain text. */
const safe = (href) => (/^\/(?!\/)[A-Za-z0-9/_\-?=&#%.]*$/.test(href) && !href.startsWith("/api") ? href : null);
function inline(s, k = "") {
  const out = [], re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)|`([^`]+)`|(?<![\w*])\*([^*\n]+)\*(?!\w)/g; let at = 0, m;
  while ((m = re.exec(s))) {
    if (m.index > at) out.push(s.slice(at, m.index));
    const key = `${k}${m.index}`;
    if (m[1]) out.push(<b key={key}>{inline(m[1], `${key}b`)}</b>);
    else if (m[2]) { const to = safe(m[3]); out.push(to ? <Link key={key} to={to} className="font-semibold text-[#765920] underline underline-offset-2">{m[2]}</Link> : m[2]); }
    else if (m[4]) out.push(<span key={key} className="font-semibold">{m[4]}</span>);
    else out.push(<em key={key}>{m[5]}</em>);
    at = m.index + m[0].length;
  }
  if (at < s.length) out.push(s.slice(at));
  return out;
}
export default function RichText({ text }) {
  const blocks = []; let list = null, para = [];
  const flush = () => { if (para.length) { blocks.push({ p: para }); para = []; } if (list) { blocks.push(list); list = null; } };
  for (const raw of String(text || "").split("\n")) {
    const l = raw.trimEnd(), b = /^\s*[-*•]\s+(.*)$/.exec(l), n = /^\s*(\d+)[.)]\s+(.*)$/.exec(l), h = /^#{1,6}\s+(.*)$/.exec(l), cells = /^\s*\|(.+)\|\s*$/.exec(l);
    if (b || n) { if (para.length) flush(); if (!list || list.n !== !!n) { flush(); list = { n: !!n, start: n ? +n[1] : 1, items: [] }; } list.items.push(b ? b[1] : n[2]); }
    else if (!l.trim()) { flush(); if (blocks.at(-1)?.rows) blocks.at(-1).closed = true; }
    else if (h) { flush(); blocks.push({ h: h[1] }); }
    else if (cells) {
      const row = cells[1].split("|").map((c) => c.trim()), last = blocks.at(-1);
      if (para.length || list) flush();
      if (/^[\s|:-]+$/.test(cells[1])) { if (last?.rows) last.head = true; } else if (last?.rows && !last.closed) last.rows.push(row); else blocks.push({ rows: [row] });
    }
    else { if (list) flush(); para.push(l); }
  }
  flush();
  return (
    <div className="space-y-2.5 break-words">
      {blocks.map((b, i) => (b.h ? <p key={i} className="font-bold">{inline(b.h)}</p>
        : b.rows ? (
          <div key={i} className="overflow-x-auto rounded-2xl border border-[#e0dbd0] bg-white"><table className="w-full text-left text-sm leading-snug">
            {b.head && <thead><tr className="border-b border-[#e0dbd0] text-charcoal/60">{b.rows[0].map((c, j) => <th key={j} className="px-2.5 py-2 font-semibold sm:px-3">{inline(c)}</th>)}</tr></thead>}
            <tbody className="divide-y divide-[#ece7da]">{b.rows.slice(b.head ? 1 : 0).map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j} className={`px-2.5 py-2 align-top sm:px-3 ${/^(CHF\s)?[\d'’., %]+$/.test(c) ? "whitespace-nowrap tabular-nums" : "min-w-[56px]"}`}>{inline(c)}</td>)}</tr>)}</tbody>
          </table></div>)
        : b.items ? (b.n ? <ol key={i} start={b.start} className="list-decimal space-y-1 pl-5 marker:text-charcoal/50">{b.items.map((x, j) => <li key={j}>{inline(x)}</li>)}</ol> : <ul key={i} className="list-disc space-y-1 pl-5 marker:text-gold">{b.items.map((x, j) => <li key={j}>{inline(x)}</li>)}</ul>)
          : <p key={i}>{b.p.map((x, j) => [j > 0 && <br key={`b${j}`} />, <span key={j}>{inline(x)}</span>])}</p>))}
    </div>
  );
}
