/* A small stand-in for the Supabase client, and AI services that answer with real event streams. */
const val = (r, k) => r[k];
export function fakeSb(tables, rpcs = {}) {
  const writes = [], calls = [];
  const from = (t) => {
    let rows = [...(tables[t] || [])], head = false, one = false, ins = null; const q = {
      or: (f) => { const w = f.split(",").map((x) => x.split("%")[1]); rows = rows.filter((r) => w.some((k) => r.content.toLowerCase().includes(k))); return q; }, ilike: (k, v) => { const w = v.replace(/%/g, "").toLowerCase(); rows = rows.filter((r) => r[k].toLowerCase().includes(w)); return q; },
      select: (_, o) => { head = !!o?.head; return q; }, eq: (k, v) => { rows = rows.filter((r) => val(r, k) === v); return q; }, neq: (k, v) => { rows = rows.filter((r) => val(r, k) !== v); return q; }, in: (k, v) => { rows = rows.filter((r) => v.includes(val(r, k))); return q; },
      lt: (k, v) => { rows = rows.filter((r) => val(r, k) < v); return q; }, gte: (k, v) => { rows = rows.filter((r) => val(r, k) >= v); return q; }, order: () => q, range: (a, b) => { rows = rows.slice(a, b + 1); return q; }, limit: (n) => { rows = rows.slice(0, n); return q; },
      update: (r) => { writes.push([t, r]); return q; }, upsert: (r) => { writes.push([t, r]); return q; },
      insert: (r) => { ins = { id: `new-${writes.length}`, ...r }; writes.push([t, r]); return q; }, single: () => { one = true; return q; },
      then: (ok) => ok(ins ? { data: one ? ins : [ins], error: null } : head ? { count: rows.length, error: null } : { data: one ? rows[0] : rows, error: null }),
    }; return q;
  };
  return { writes, calls, from, rpc: async (name, args) => { calls.push([name, args]); const f = rpcs[name]; try { return { data: typeof f === "function" ? await f(args) : f ?? null, error: null }; } catch (e) { return { data: null, error: { message: e.message } }; } } };
}
const sse = (events) => ({ ok: true, body: (async function* () { const s = events.map((e) => `event: ${e.type || "x"}\r\ndata: ${JSON.stringify(e)}\r\n\r\n`).join(""), b = Buffer.from(s); for (let i = 0; i < b.length; i += 37) yield b.subarray(i, i + 37); })() }); // cut in the middle of events and letters
/** round: { think, text, calls: [[name, args]] } */
export const anthropic = (r) => {
  const ev = [{ type: "message_start", message: { usage: { input_tokens: 100, output_tokens: 1 } } }]; let i = 0;
  const block = (b, ds) => { ev.push({ type: "content_block_start", index: i, content_block: b }, ...ds.map((delta) => ({ type: "content_block_delta", index: i, delta })), { type: "content_block_stop", index: i }); i++; };
  if (r.think) block({ type: "thinking", thinking: "", signature: "" }, [{ type: "thinking_delta", thinking: r.think }, { type: "signature_delta", signature: "SIG" }]);
  if (r.text) block({ type: "text", text: "" }, r.text.match(/[\s\S]{1,5}/gu).map((text) => ({ type: "text_delta", text })));
  (r.calls || []).forEach(([name, args], n) => block({ type: "tool_use", id: `t${n}`, name, input: {} }, (typeof args === "string" ? args : JSON.stringify(args)).match(/.{1,7}/g).map((partial_json) => ({ type: "input_json_delta", partial_json }))));
  if (!r.broken) ev.push({ type: "message_delta", delta: { stop_reason: r.stop || (r.calls ? "tool_use" : "end_turn") }, usage: { output_tokens: 50 } }, { type: "message_stop" });
  return sse(ev);
};
export const openai = (r) => sse([...(r.text ? [{ choices: [{ delta: { content: r.text } }] }] : []), ...(r.calls || []).flatMap(([name, args], n) => [{ choices: [{ delta: { tool_calls: [{ index: n, id: `o${n}`, function: { name, arguments: "" } }] } }] }, { choices: [{ delta: { tool_calls: [{ index: n, function: { arguments: JSON.stringify(args) } }] } }] }]), { choices: [{ delta: {}, finish_reason: r.calls ? "tool_calls" : "stop" }] }, { choices: [], usage: { prompt_tokens: 7, completion_tokens: 3 } }]);
/** answers one after the other; keeps what was sent */
export const script = (...rounds) => { const f = async (url, o) => { f.sent.push({ url, headers: o.headers, body: JSON.parse(o.body) }); const r = rounds[Math.min(f.sent.length - 1, rounds.length - 1)]; if (r.status) return { ok: false, status: r.status, text: async () => r.body || "" }; if (r.hang) return new Promise((_, no) => o.signal.addEventListener("abort", () => no(new Error("aborted")))); return /openai/.test(url) ? openai(r) : anthropic(r); }; f.sent = []; return f; };
