/** POST /api/ai/extract — { name, type, data (base64) } → { ok, properties }. Admin only. The file is not stored. */
import { open } from "../../server/ai/http.js";
import { TEXT } from "../../server/ai/chat.js";
import { checkFile, extractProperties } from "../../server/ai/extract.js";
import { aiConfig } from "../../server/ai/provider.js";

export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  const o = await open(req, res);
  if (!o) return undefined;
  const no = (code, message) => res.status(code).json({ ok: false, message }), key = process.env.WORKER_SECRET.trim(), { sb } = o;
  const bad = checkFile(req.body); if (bad) return no(400, bad);
  const name = String(req.body.name || "file").replace(/[^\p{L}\p{N} ._-]+/gu, "").slice(0, 80);
  const { data: s, error } = await sb.rpc("ai_begin", { p_key: key, p_conversation: null, p_text: `Document read: ${name}`, p_direct: false, p_module: "extraction" });
  if (error) { const k = Object.keys(TEXT).find((x) => error.message.includes(x)); if (!k) console.error("[ai] extract:", error.message); return no(k === "NOT_ALLOWED" ? 403 : 429, k ? TEXT[k] : TEXT.ERROR); }
  if (!aiConfig(process.env, s.config, s.modules.extraction).length) return no(503, "Reading documents needs an AI key, which is not set up yet.");
  let code = "";
  const list = await extractProperties(req.body, { env: process.env, conf: s.config, moduleModel: s.modules.extraction, conversation: s.conversation, onError: (c) => { code = c; }, log: async (x) => { const r = await sb.rpc("ai_log_usage", { p_key: key, p: x }); if (r.error) console.error("[ai] usage:", r.error.message); } });
  await sb.rpc("ai_finish", { p_key: key, p_conversation: s.conversation, p_text: list ? `${list.length} ${list.length === 1 ? "property" : "properties"} read from the document. The values were shown for checking.` : `Not read (${code || "error"}).`, p_status: list ? "ok" : "failed" });
  return list ? res.status(200).json({ ok: true, properties: list }) : no(502, "The document could not be read. Please try again or fill in the form by hand.");
}
