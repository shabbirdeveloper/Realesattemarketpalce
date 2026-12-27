import test from "node:test";
import assert from "node:assert/strict";
import { timeLeft, hoursText, listPrice, requestError, notSetUp } from "../../src/utils/requests.js";
test("countdown text", () => { const s = 1000, h = 36e5; assert.equal(timeLeft(0), ""); assert.equal(timeLeft(-5), ""); assert.equal(timeLeft(249 * s), "4 min 09 s"); assert.equal(timeLeft(3 * h + 5 * 6e4), "3 h 05 min"); assert.equal(timeLeft(28 * h), "1 day 4 h"); });
test("hours, list price, error texts", () => {
  assert.equal(hoursText(24), "24 hours"); assert.equal(hoursText(48), "48 hours"); assert.equal(hoursText(240), "10 days"); assert.equal(hoursText(50), "50 hours");
  assert.equal(listPrice(7000, "2027-01-16", "2027-01-23"), 7000); assert.equal(listPrice(7000, "2027-01-17", "2027-01-20"), 3000); assert.equal(listPrice(0, "2027-01-17", "2027-01-20"), null);
  assert.match(requestError({ message: "TAKEN" }), /just been taken/); assert.match(requestError({ message: "relation x secret" }), /Something went wrong/); assert.ok(notSetUp({ code: "PGRST205" }) && !notSetUp({ code: "42501" }));
});
