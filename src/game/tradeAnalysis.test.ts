import assert from "node:assert/strict";
import { analyzeGoodRoute } from "./tradeAnalysis.ts";

const result = analyzeGoodRoute({
  goodIndex: 0,
  originCity: 0,
  buyPrice: 10,
  originStock: 4,
  goods: [["ipek", "🧵", 10]],
  cities: [{ m: [1] }, { m: [2] }, { m: [1.2] }],
  seenPrices: { "2-0": { p: 20 } },
  distanceKm: (_from, to) => (to === 1 ? 100 : 10),
  isForbidden: () => false,
});

assert.equal(result?.city, 2);
assert.equal(result?.unitNet, 10);
assert.equal(result?.knownPrice, true);
assert.equal(analyzeGoodRoute({
  goodIndex: 0,
  originCity: 0,
  buyPrice: 10,
  originStock: 0,
  goods: [["ipek", "🧵", 10]],
  cities: [{ m: [1] }],
  seenPrices: {},
  distanceKm: () => 1,
  isForbidden: () => false,
}), null);

console.log("Trade analysis checks passed");
