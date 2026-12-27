/**
 * One door to the AI services (Anthropic, OpenAI). Server only.
 * Keys come from environment variables; without a key every module falls back to its non-AI path.
 *   AI_ENABLED            "off" switches every AI call off
 *   AI_PRIMARY_PROVIDER   anthropic (default) | openai      AI_FALLBACK_PROVIDER   the other one, or empty
 *   ANTHROPIC_API_KEY, ANTHROPIC_MODEL        OPENAI_API_KEY, OPENAI_MODEL
 * A Claude Max / ChatGPT subscription is not an API key: the API is billed separately.
 */
const clean = (v) => String(v ?? "").trim().replace(/^(["'])([\s\S]*)\1$/, "$2").trim();

export function aiConfig(env) {
  const all = {
    anthropic: { name: "anthropic", key: clean(env.ANTHROPIC_API_KEY), model: clean(env.ANTHROPIC_MODEL) || "claude-haiku-5-5" },
    openai: { name: "openai", key: clean(env.OPENAI_API_KEY), model: clean(env.OPENAI_MODEL) }, // no default: set the model your account may use
  };
  if (/^(off|false|0|no)$/i.test(clean(env.AI_ENABLED))) return [];
  const first = clean(env.AI_PRIMARY_PROVIDER).toLowerCase() || "anthropic", second = clean(env.AI_FALLBACK_PROVIDER).toLowerCase() || (first === "anthropic" ? "openai" : "anthropic");
  return [...new Set([first, second])].map((n) => all[n]).filter((p) => p?.key && p.model);
}

async function call(p, { system, user, schema, name, maxTokens }, { fetch, signal }) {
  const post = async (url, headers, body) => {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`); // never the body: it can repeat the request
    return r.json();
  };
  if (p.name === "anthropic") {
    const j = await post("https://api.anthropic.com/v1/messages", { "x-api-key": p.key, "anthropic-version": "2023-06-01" }, {
      model: p.model, max_tokens: maxTokens, system, messages: [{ role: "user", content: user }],
      tools: [{ name, description: "Return the result.", input_schema: schema }], tool_choice: { type: "tool", name },
    });
    const data = (j.content || []).find((c) => c.type === "tool_use")?.input;
    if (!data) throw new Error("No structured answer");
    return { data, in: j.usage?.input_tokens || 0, out: j.usage?.output_tokens || 0 };
  }
  const j = await post("https://api.openai.com/v1/chat/completions", { Authorization: `Bearer ${p.key}` }, {
    model: p.model, max_completion_tokens: maxTokens, messages: [{ role: "system", content: system }, { role: "user", content: user }],
    response_format: { type: "json_schema", json_schema: { name, schema, strict: true } },
  });
  return { data: JSON.parse(j.choices?.[0]?.message?.content || "null") || (() => { throw new Error("No structured answer"); })(), in: j.usage?.prompt_tokens || 0, out: j.usage?.completion_tokens || 0 };
}

/**
 * Structured answer from the first provider that works.
 * → { data, provider, model } or null (no provider, or all failed). log(entry) is called for every try.
 */
export async function askAI(task, { env, fetch = globalThis.fetch, log = async () => {}, timeoutMs = 20000 }) {
  for (const p of aiConfig(env)) {
    const t = Date.now(), stop = new AbortController(), timer = setTimeout(() => stop.abort(), timeoutMs);
    try {
      const r = await call(p, { maxTokens: 700, ...task }, { fetch, signal: stop.signal });
      await log({ module: task.module, provider: p.name, model: p.model, ok: true, in: r.in, out: r.out, ms: Date.now() - t, entity: task.entity || "" });
      return { data: r.data, provider: p.name, model: p.model };
    } catch (e) {
      await log({ module: task.module, provider: p.name, model: p.model, ok: false, ms: Date.now() - t, error: stop.signal.aborted ? "Timeout" : String(e?.message || e).slice(0, 150), entity: task.entity || "" });
    } finally { clearTimeout(timer); }
  }
  return null;
}
