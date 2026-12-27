/**
 * POST /api/ai/chat — the assistant (server/ai/chat.js). Answers as a stream of events (text/event-stream).
 * Needs the Supabase login of the person. The AI keys stay on the server.
 * Body: { action: "ask", text, conversation?, page? } · { action: "quick", key } · { action: "confirm", approval } · { action: "test" } (admin: are the AI keys working?)
 */
import { runChat } from "../../server/ai/chat.js";
import { open } from "../../server/ai/http.js";
import { aiConfig, askAI } from "../../server/ai/provider.js";

export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  const o = await open(req, res);
  if (!o) return undefined;
  const { sb, user } = o, body = req.body;

  if (body.action === "test") {
    const { data, error } = await sb.from("ai_settings").select("config").limit(1); // only the admin can read it
    if (error || !data?.[0]) return res.status(403).json({ ok: false, message: "Only for the admin." });
    const out = [];
    for (const name of ["anthropic", "openai"]) {
      const conf = { ...data[0].config, primary: name, fallback: "" }, [p] = aiConfig(process.env, conf);
      if (!p) { out.push({ name, state: process.env[`${name.toUpperCase()}_API_KEY`] ? "NO_MODEL" : "NO_KEY" }); continue; }
      const t = Date.now(); let code = "";
      const r = await askAI({ module: "test", name: "test", system: "Answer in the given form.", user: "Set ok to true.", schema: { type: "object", additionalProperties: false, required: ["ok"], properties: { ok: { type: "boolean" } } }, maxTokens: 1000 }, {
        env: process.env, conf, timeoutMs: 20000, onError: (c) => { code = c; }, log: async (x) => { await sb.rpc("ai_log_usage", { p_key: process.env.WORKER_SECRET.trim(), p: x }); },
      });
      out.push({ name, model: p.model, state: r ? "OK" : code || "ERROR", ms: Date.now() - t });
    }
    return res.status(200).json({ ok: true, providers: out });
  }

  if (!["ask", "quick", "confirm"].includes(body.action)) return res.status(400).json({ ok: false, message: "Invalid request." });
  const stop = new AbortController();
  res.on("close", () => { if (!res.writableEnded) stop.abort(); });
  res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" });
  const send = (event, data) => { if (!res.writableEnded && !res.destroyed) res.write(`data: ${JSON.stringify({ event, ...data })}\n\n`); };
  await runChat(body, { sb, userId: user.id, env: process.env, send, signal: stop.signal, fetch: globalThis.fetch });
  return res.end();
}
