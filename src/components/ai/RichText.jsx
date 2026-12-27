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
    else if (!l.trim()) flush();
    else if (h) { flush(); blocks.push({ h: h[1] }); }
    else if (cells) { if (/^[\s|:-]+$/.test(cells[1])) continue; if (!list || list.n) { flush(); list = { n: false, start: 1, items: [] }; } list.items.push(cells[1].split("|").map((c) => c.trim()).filter(Boolean).join(" · ")); }
    else { if (list) flush(); para.push(l); }
  }
  flush();
  return (
    <div className="space-y-2.5 break-words">
      {blocks.map((b, i) => (b.h ? <p key={i} className="font-bold">{inline(b.h)}</p>
        : b.items ? (b.n ? <ol key={i} start={b.start} className="list-decimal space-y-1 pl-5 marker:text-charcoal/50">{b.items.map((x, j) => <li key={j}>{inline(x)}</li>)}</ol> : <ul key={i} className="list-disc space-y-1 pl-5 marker:text-gold">{b.items.map((x, j) => <li key={j}>{inline(x)}</li>)}</ul>)
          : <p key={i}>{b.p.map((x, j) => [j > 0 && <br key={`b${j}`} />, <span key={j}>{inline(x)}</span>])}</p>))}
    </div>
  );
}
