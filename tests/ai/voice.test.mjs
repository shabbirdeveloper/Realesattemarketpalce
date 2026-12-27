import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
// the pure parts of voice.js, without React
const src = fs.readFileSync(new URL("../../src/components/ai/voice.js", import.meta.url), "utf8").replace(/import .*react.*\n/, "").replace(/export function use[\s\S]*?\n}\n/g, "");
const { spoken, pieces } = await import(`data:text/javascript,${encodeURIComponent(src)}`);
test("what is read aloud: no Markdown, links or tables, amounts in words; short pieces, nothing lost", () => {
  const t = spoken("**412 homes** are free\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n- [Haus 2](/property/x) costs CHF 17'700\n- Price CHF 8'000 → CHF 9'000"); assert.equal(t, "412 homes are free. The table is on the screen. Haus 2 costs 17,700 francs. Price 8,000 francs to 9,000 francs.");
  const long = "This is a sentence about a home. ".repeat(30).trim(), p = pieces(long); assert.ok(p.every((x) => x.length <= 200)); assert.equal(p.join(" "), long); assert.deepEqual(pieces("It costs 3.5 francs. Yes"), ["It costs 3.5 francs. Yes"]); assert.deepEqual(pieces(""), []);
});
