/**
 * One door to the AI services (Anthropic, OpenAI). Server only. Nothing else in the project talks to them.
 *
 * Keys: environment variables ANTHROPIC_API_KEY, OPENAI_API_KEY. AI_ENABLED=off switches every call off.
 * Provider order, models, output length and time limit: AI Center (table ai_settings); without it the
 * variables AI_PRIMARY_PROVIDER, AI_FALLBACK_PROVIDER, ANTHROPIC_MODEL, OPENAI_MODEL.
 * A Claude Max / ChatGPT subscription is not an API key: the API is billed separately.
 *
 * askAI       one answer that follows a JSON schema (reading mails, documents, summaries)
 * streamAI    one round of a conversation with tools, text arrives piece by piece
 */
const clean = (v) => String(v ?? "").trim().replace(/^(["'])([\s\S]*)\1$/, "$2").trim();
const familyOf = (model) => (/^claude/i.test(model) ? "anthropic" : "openai");

/** → [{ name, key, model }] in the order to try. conf: ai_settings.config, moduleModel: model of one module */
export function aiConfig(env, conf = null, moduleModel = "") {
  if (/^(off|false|0|no)$/i.test(clean(env.AI_ENABLED))) return [];
  const own = clean(moduleModel), pick = (name, fromDb, fromEnv, std) => (own && familyOf(own) === name ? own : clean(fromDb) || clean(fromEnv) || std);
  const all = {
    anthropic: { name: "anthropic", key: clean(env.ANTHROPIC_API_KEY), model: pick("anthropic", conf?.models?.anthropic, env.ANTHROPIC_MODEL, "claude-haiku-5-5") },
    openai: { name: "openai", key: clean(env.OPENAI_API_KEY), model: pick("openai", conf?.models?.openai, env.OPENAI_MODEL, "") }, // no default: choose one your account may use
  };
  const first = clean(conf?.primary).toLowerCase() || clean(env.AI_PRIMARY_PROVIDER).toLowerCase() || "anthropic";
  const second = conf ? clean(conf.fallback).toLowerCase() : clean(env.AI_FALLBACK_PROVIDER).toLowerCase() || (first === "anthropic" ? "openai" : "anthropic");
  return [...new Set([own ? familyOf(own) : first, first, second])].map((n) => all[n]).filter((p) => p?.key && p.model);
}

export class AIError extends Error { constructor(code) { super(code); this.code = code; } }
/** The body of an error can repeat the request, so only a short code leaves this function. */
async function failure(r) {
  let text = ""; try { text = (await r.text()).slice(0, 2000); } catch { /* no body */ }
  if (/credit balance|insufficient_quota|billing/i.test(text) || r.status === 402) return new AIError("NO_CREDIT");
  if (r.status === 401 || r.status === 403) return new AIError("BAD_KEY");
  if (r.status === 404) return new AIError("BAD_MODEL");
  if (r.status === 429) return new AIError("RATE_LIMIT");
  if (r.status >= 500) return new AIError("OVERLOADED");
  return new AIError(`HTTP_${r.status}`);
}
const headers = (p) => (p.name === "anthropic"
  ? { "Content-Type": "application/json", "x-api-key": p.key, "anthropic-version": "2026-10-21" }
  : { "Content-Type": "application/json", Authorization: `Bearer ${p.key}` });
const URLS = { anthropic: "https://api.anthropic.com/v1/messages", openai: "https://api.openai.com/v1/chat/completions" };

/** One request with a time limit and one retry for a busy service. */
async function post(p, body, { fetch, signal, timeoutMs, wait = 800 }) {
  for (let n = 0; ; n++) {
    let r;
    try { r = await fetch(URLS[p.name], { method: "POST", headers: headers(p), body: JSON.stringify(body), signal }); }
    catch (e) { throw signal?.aborted ? new AIError("TIMEOUT") : new AIError("NETWORK"); }
    if (r.ok) return r;
    const e = await failure(r);
    if (n >= 1 || !["RATE_LIMIT", "OVERLOADED"].includes(e.code) || timeoutMs < 3000) throw e;
    await new Promise((ok) => setTimeout(ok, wait));
  }
}
/** Our own time limit plus the "stop" of the person. */
function clock(ms, outer) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms), on = () => c.abort();
  if (outer?.aborted) c.abort(); else outer?.addEventListener("abort", on, { once: true });
  return { signal: c.signal, done: () => { clearTimeout(t); outer?.removeEventListener("abort", on); } };
}

/* ---------- one structured answer ---------- */
function structured(p, { system, user, schema, name, maxTokens, file }) {
  if (p.name === "anthropic") {
    const f = file && { type: /^image\//.test(file.type) ? "image" : "document", source: { type: "base64", media_type: file.type, data: file.data } };
    return { model: p.model, max_tokens: maxTokens, system, messages: [{ role: "user", content: f ? [f, { type: "text", text: user }] : user }], output_config: { effort: "low", format: { type: "json_schema", schema } } };
  }
  const url = file && `data:${file.type};base64,${file.data}`, f = file && (/^image\//.test(file.type) ? { type: "image_url", image_url: { url } } : { type: "file", file: { filename: "document.pdf", file_data: url } });
  return { model: p.model, max_completion_tokens: maxTokens, messages: [{ role: "system", content: system }, { role: "user", content: f ? [f, { type: "text", text: user }] : user }], response_format: { type: "json_schema", json_schema: { name, schema, strict: true } } };
}
function readStructured(p, j) {
  const cut = p.name === "anthropic" ? j.stop_reason && j.stop_reason !== "end_turn" : j.choices?.[0]?.finish_reason && j.choices[0].finish_reason !== "stop";
  const text = p.name === "anthropic" ? (j.content || []).filter((c) => c.type === "text").map((c) => c.text).join("") : j.choices?.[0]?.message?.content;
  let data = null; try { data = JSON.parse(text); } catch { /* not JSON */ }
  if (cut || !data || typeof data !== "object") throw new AIError("BAD_ANSWER");
  return data;
}
const usageOf = (p, j) => (p.name === "anthropic"
  ? { in: (j.usage?.input_tokens || 0) + (j.usage?.cache_read_input_tokens || 0) + (j.usage?.cache_creation_input_tokens || 0), out: j.usage?.output_tokens || 0 }
  : { in: j.usage?.prompt_tokens || 0, out: j.usage?.completion_tokens || 0 });

/**
 * → { data, provider, model } or null (no provider, or all failed; the caller then goes on without AI).
 * log(entry) is called for every try.
 */
export async function askAI(task, { env, conf = null, moduleModel = "", fetch = globalThis.fetch, log = async () => {}, timeoutMs = 25000, signal, onError }) {
  for (const p of aiConfig(env, conf, moduleModel)) {
    const t = Date.now(), c = clock(timeoutMs, signal), base = { module: task.module, provider: p.name, model: p.model, entity: task.entity || "", conversation: task.conversation || "" };
    let use = { in: 0, out: 0 };
    try {
      const j = await (await post(p, structured(p, { maxTokens: 3000, ...task }), { fetch, signal: c.signal, timeoutMs })).json();
      use = usageOf(p, j);
      const data = readStructured(p, j);
      await log({ ...base, ok: true, ...use, ms: Date.now() - t });
      return { data, provider: p.name, model: p.model };
    } catch (e) {
      const code = c.signal.aborted ? "TIMEOUT" : e?.code || "ERROR";
      onError?.(code);
      await log({ ...base, ok: false, ...use, ms: Date.now() - t, error: code });
    } finally { c.done(); }
  }
  return null;
}

/* ---------- conversation with tools ---------- */
/* Neutral form: { role: "user", content } · { role: "assistant", text, calls: [{ id, name, args }], raw } · { role: "tools", results: [{ id, content, error }] } */
function toAnthropic(messages) {
  return messages.map((m) => {
    if (m.role === "tools") return { role: "user", content: m.results.map((r) => ({ type: "tool_result", tool_use_id: r.id, content: r.content, ...(r.error ? { is_error: true } : {}) })) };
    if (m.role === "assistant") return { role: "assistant", content: m.raw?.anthropic || [...(m.text ? [{ type: "text", text: m.text }] : []), ...(m.calls || []).map((c) => ({ type: "tool_use", id: c.id, name: c.name, input: c.args }))] };
    return { role: "user", content: m.content };
  }).filter((m) => m.content.length);
}
function toOpenAI(system, messages) {
  return [{ role: "system", content: system }, ...messages.flatMap((m) => {
    if (m.role === "tools") return m.results.map((r) => ({ role: "tool", tool_call_id: r.id, content: r.content }));
    if (m.role === "assistant") return [{ role: "assistant", content: m.text || null, ...(m.calls?.length ? { tool_calls: m.calls.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: JSON.stringify(c.args) } })) } : {}) }];
    return [{ role: "user", content: m.content }];
  })];
}
/** Server-sent events → objects */
export async function* readSSE(body) {
  const dec = new TextDecoder(); let buf = "";
  for await (const chunk of body) {
    buf += typeof chunk === "string" ? chunk : dec.decode(chunk, { stream: true });
    const parts = buf.split(/\r?\n\r?\n/); buf = parts.pop();
    for (const part of parts) {
      const data = part.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trimStart()).join("\n");
      if (data && data !== "[DONE]") { try { yield JSON.parse(data); } catch { /* half an event */ } }
    }
  }
}
const args = (s) => { try { const o = JSON.parse(s || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : null; } catch { return null; } };

async function anthropicRound(p, t, d) {
  const r = await post(p, { model: p.model, max_tokens: t.maxTokens, stream: true, system: t.system, messages: toAnthropic(t.messages), ...(t.tools.length ? { tools: t.tools.map((x) => ({ name: x.name, description: x.description, input_schema: x.schema })) } : {}), output_config: { effort: "low" } }, d);
  const blocks = [], json = {}; let use = { in: 0, out: 0 }, stop = "";
  for await (const e of readSSE(r.body)) {
    if (e.type === "message_start") use = usageOf(p, e.message);
    else if (e.type === "content_block_start") { blocks[e.index] = { ...e.content_block }; if (e.content_block.type === "tool_use") json[e.index] = ""; }
    else if (e.type === "content_block_delta") {
      const b = blocks[e.index], x = e.delta;
      if (x.type === "text_delta") { b.text = (b.text || "") + x.text; d.onText(x.text); }
      else if (x.type === "input_json_delta") json[e.index] += x.partial_json;
      else if (x.type === "thinking_delta") b.thinking = (b.thinking || "") + x.thinking;
      else if (x.type === "signature_delta") b.signature = (b.signature || "") + x.signature;
    } else if (e.type === "message_delta") { use.out = e.usage?.output_tokens ?? use.out; stop = e.delta?.stop_reason || stop; }
    else if (e.type === "error") throw Object.assign(new AIError(e.error?.type === "overloaded_error" ? "OVERLOADED" : "STREAM"), { use });
  }
  if (!stop) throw Object.assign(new AIError("STREAM"), { use }); // the connection ended too early
  const calls = [];
  blocks.forEach((b, i) => { if (b?.type === "tool_use") { const a = args(json[i]); b.input = a || {}; calls.push({ id: b.id, name: b.name, args: a }); } });
  return { text: blocks.filter((b) => b?.type === "text").map((b) => b.text).join(""), calls: stop === "tool_use" ? calls : [], raw: { anthropic: blocks.filter((b) => b && !(b.type === "text" && !b.text)) }, use, stop };
}
async function openaiRound(p, t, d) {
  const r = await post(p, { model: p.model, max_completion_tokens: t.maxTokens, stream: true, stream_options: { include_usage: true }, messages: toOpenAI(t.system, t.messages), ...(t.tools.length ? { tools: t.tools.map((x) => ({ type: "function", function: { name: x.name, description: x.description, parameters: x.schema } })) } : {}) }, d);
  let text = "", use = { in: 0, out: 0 }, stop = ""; const calls = [];
  for await (const e of readSSE(r.body)) {
    if (e.error) throw Object.assign(new AIError("STREAM"), { use });
    if (e.usage) use = usageOf(p, e);
    const c = e.choices?.[0]; if (!c) continue;
    if (c.delta?.content) { text += c.delta.content; d.onText(c.delta.content); }
    for (const x of c.delta?.tool_calls || []) { const k = (calls[x.index] ||= { id: "", name: "", s: "" }); if (x.id) k.id = x.id; if (x.function?.name) k.name += x.function.name; k.s += x.function?.arguments || ""; }
    stop = c.finish_reason || stop;
  }
  if (!stop) throw Object.assign(new AIError("STREAM"), { use });
  return { text, calls: stop === "tool_calls" ? calls.filter(Boolean).map((k) => ({ id: k.id, name: k.name, args: args(k.s) })) : [], raw: null, use, stop };
}

/**
 * One round: → { text, calls, raw, provider, model, stop }. Throws AIError when every provider failed.
 * The other provider is used only as long as the person has not seen any text of this round.
 */
export async function streamAI(task, { env, conf = null, moduleModel = "", fetch = globalThis.fetch, log = async () => {}, timeoutMs = 40000, signal, onText = () => {} }) {
  const list = aiConfig(env, conf, moduleModel);
  if (!list.length) throw new AIError("NO_PROVIDER");
  let last;
  for (const p of list) {
    const t = Date.now(), c = clock(timeoutMs, signal), base = { module: task.module, provider: p.name, model: p.model, conversation: task.conversation || "" };
    let seen = false;
    try {
      const r = await (p.name === "anthropic" ? anthropicRound : openaiRound)(p, { maxTokens: 3000, tools: [], ...task }, { fetch, signal: c.signal, timeoutMs, onText: (x) => { seen = true; onText(x); } });
      await log({ ...base, ok: true, ...r.use, ms: Date.now() - t });
      return { ...r, provider: p.name, model: p.model };
    } catch (e) {
      const stopped = !!signal?.aborted, code = stopped ? "STOPPED" : c.signal.aborted ? "TIMEOUT" : e?.code || "ERROR";
      await log({ ...base, ok: stopped, ...(e?.use || {}), ms: Date.now() - t, error: code });
      last = new AIError(code);
      if (stopped || seen) throw last;
    } finally { c.done(); }
  }
  throw last;
}
