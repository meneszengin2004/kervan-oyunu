import assert from "node:assert/strict";
import { isSaveEnvelope, migrateSaveSchema, sanitizeSeenPrices } from "./saveValidation.ts";

const validSave = { inv: [0, 4], dr: [[1, 1], [0.8, 1.2]], cv: [], ev: [] };

assert.equal(isSaveEnvelope(validSave, 2, 2), true);
assert.equal(isSaveEnvelope({ ...validSave, inv: [0, -1] }, 2, 2), false);
assert.equal(isSaveEnvelope({ ...validSave, cv: ["not a caravan"] }, 2, 2), false);
assert.equal(migrateSaveSchema(validSave)?.schemaVersion, 1);
assert.equal(migrateSaveSchema({ ...validSave, schemaVersion: 999 }), null);

const history = Array.from({ length: 12 }, (_, d) => ({ d, p: d * 2 }));
const sanitized = sanitizeSeenPrices({
  "0-0": { p: 12, b: 10, t: 100, hist: history },
  "1-1": 1,
  "999-0": { p: 1, b: 1, t: 1 },
  "0-1": { p: "<img src=x>", b: 1, t: 1 },
  __proto__: { p: 1, b: 1, t: 1 },
}, 2, 2);

assert.deepEqual(Object.keys(sanitized).sort(), ["0-0", "1-1"]);
assert.equal(sanitized["0-0"] === 1 ? 0 : sanitized["0-0"].hist.length, 10);
assert.equal(sanitized["1-1"], 1);

console.log("Save validation checks passed");
