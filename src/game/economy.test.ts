import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { C, G, STATES } from "./geoData.ts";
import {
  EMPIRE_TIERS,
  HISTORICAL_POP,
  MUSLIM_STATES,
  computeCityProdCap,
  getCityEconProfile,
  getEmpireTier,
  rollWorldEconEvent,
  stepTradeNetwork,
} from "./economy.ts";

const CAPS = new Set(["Konya", "Konstantinopolis", "Kahire", "Bağdat", "Şam", "Tebriz", "Nikaia", "Trabzon", "Tûnus"]);
const PORTS = [3, 4, 5, 12, 15, 18, 21, 23, 25, 26, 28, 36, 40, 42, 43, 44];
const PORTS_SET = new Set(PORTS);
const CTR: Record<string, string[]> = {
  Konya: ["pazar", "medrese", "elci"],
  Kayseri: ["pazar", "medrese"],
  Sivas: ["pazar", "medrese"],
  Tebriz: ["pazar", "medrese", "zanaat", "elci"],
};
const MOCK_WS = [
  { g: 0, in: [59, 3, 2] },
  { g: 1, in: [68, 2, 2] },
  { g: 70, in: [24, 2, 2] },
  { g: 82, in: [3, 2, 2] },
  { g: 63, in: [59, 2, 2] },
  { g: 68, in: [59, 2, 3] },
  { g: 64, in: [44, 2, 2] },
  { g: 60, in: [7, 2, 2] },
];

test("city production capacities vary realistically across cities", () => {
  const vals = C.map((_, ci) => computeCityProdCap(ci, CAPS, PORTS_SET, CTR));
  const unique = new Set(vals);
  assert.ok(unique.size >= 30, `expected >= 30 distinct capacities, got ${unique.size}`);
  for (const v of vals) {
    assert.ok(v >= 0.70 && v <= 1.60, `capacity out of bounds: ${v}`);
  }
  const konyaCap = computeCityProdCap(0, CAPS, PORTS_SET, CTR);
  assert.ok(konyaCap > 1.0, `Konya (capital) capacity should exceed 1.0, got ${konyaCap}`);
});

test("city economic profiles reflect historical specialization and local needs", () => {
  const konya = getCityEconProfile(0, CAPS, PORTS_SET, CTR, MOCK_WS);
  assert.equal(konya.name, "Konya");
  assert.ok(konya.primaryGoods.length === 3);
  assert.ok(konya.consumptionNeeds.length >= 3);
  assert.ok(konya.population >= 50000);
  assert.equal(konya.isEstimate, false);
});

test("workshop production chains halt when raw materials are depleted", () => {
  // Simulate wsTick logic for a chained workshop (in: [59, 2, 2])
  const runTick = (inStock: number, ratePerSec: number, dt: number, cap: number, curOut: number) => {
    const inN = 2, outN = 2;
    const p = Math.max(0, Math.min(ratePerSec * dt, (inStock / inN) * outN, cap - curOut));
    return { produced: p, remainingIn: inStock - (p / outN) * inN };
  };
  const emptyRes = runTick(0, 0.1, 10, 30, 0);
  assert.equal(emptyRes.produced, 0, "production must stop when raw material is 0");

  const activeRes = runTick(10, 0.1, 10, 30, 0);
  assert.equal(activeRes.produced, 1);
  assert.equal(activeRes.remainingIn, 9);
});

test("inter-city trade network moves surplus to deficit and spills scarcity", () => {
  const stock = C.map(() => G.map(() => 10));
  const dr = C.map(() => G.map(() => 1));
  // Create surplus in city 0 (Konya) and deficit in neighbor city 1 (Kayseri)
  for (let ci = 1; ci < C.length; ci++) {
    for (let gi = 0; gi < G.length; gi++) stock[ci][gi] = 2;
  }
  for (let gi = 0; gi < G.length; gi++) stock[0][gi] = 32;
  const maxStockFn = () => 18;
  const res = stepTradeNetwork({
    stock,
    dr,
    maxStockFn,
    activeEvents: [],
    portsSet: PORTS_SET,
    cursor: 0,
    batchSize: 1,
  });
  assert.ok(res.flows > 0, "surplus should flow to neighboring deficit city");
  assert.ok(stock.slice(1).some((row) => row.some((q) => q > 2)), "neighbor stock should increase from trade flow");
});

test("world economic events and empire tiers behave deterministically", () => {
  const ev = rollWorldEconEvent(12, PORTS, [], () => 0.5);
  assert.ok(ev && ev.untilDay > 12);
  assert.equal(getEmpireTier(0, 1).title, EMPIRE_TIERS[0].title);
  assert.equal(getEmpireTier(250000, 90).title, EMPIRE_TIERS[5].title);
});

test("save backward compatibility, rival fields, and Android landscape CSS are intact", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const rtSrc = fs.readFileSync(path.join(root, "src/game/runtime.ts"), "utf8");
  const stylesDir = path.join(root, "src/styles");
  const cssParts = [fs.readFileSync(path.join(root, "src/index.css"), "utf8")];
  if (fs.existsSync(stylesDir)) {
    for (const f of fs.readdirSync(stylesDir).filter((n) => n.endsWith(".css"))) {
      cssParts.push(fs.readFileSync(path.join(stylesDir, f), "utf8"));
    }
  }
  const cssSrc = cssParts.join("\n");
  assert.ok(rtSrc.includes("s.v=13"), "save version should be 13");
  assert.ok(rtSrc.includes("s.worldEv=Array.isArray(s.worldEv)"), "old saves must migrate worldEv");
  assert.ok(rtSrc.includes("s.agents=Array.isArray(s.agents)"), "old saves must migrate agents");
  assert.ok(rtSrc.includes("bankrupt"), "rival bankruptcy state must be tracked");
  assert.ok(cssSrc.includes("max-height:540px") || cssSrc.includes("orientation:landscape") || cssSrc.includes("min-width:900px"), "landscape responsive layout rules must remain intact");
});

test("cross-reference integrity between economy tables and geoData", () => {
  const cityNames = new Set(C.map((c) => c.n));

  for (const name of Object.keys(HISTORICAL_POP)) {
    assert.ok(cityNames.has(name), `HISTORICAL_POP city "${name}" must exist in geoData C`);
  }

  for (const name of CAPS) {
    assert.ok(cityNames.has(name), `CAPS city "${name}" must exist in geoData C`);
  }

  for (const st of MUSLIM_STATES) {
    assert.ok(Object.prototype.hasOwnProperty.call(STATES, st), `MUSLIM_STATES key "${st}" must exist in geoData STATES`);
  }

  for (const city of C) {
    assert.ok(Object.prototype.hasOwnProperty.call(STATES, city.st), `city "${city.n}" state "${city.st}" must exist in geoData STATES`);
  }

  const nikaiaIdx = C.findIndex((c) => c.n === "Nikaia");
  assert.ok(nikaiaIdx >= 0, "Nikaia must exist in geoData C");
  const nikaia = getCityEconProfile(nikaiaIdx, CAPS, PORTS_SET, CTR, MOCK_WS);
  assert.equal(nikaia.name, "Nikaia");
  assert.equal(nikaia.isEstimate, false);
  assert.equal(nikaia.population, HISTORICAL_POP.Nikaia.pop);
  assert.equal(nikaia.specialtyLabel, HISTORICAL_POP.Nikaia.spec);

  const nikaiaCapWithBonus = computeCityProdCap(nikaiaIdx, CAPS, PORTS_SET, CTR);
  const nikaiaCapWithoutBonus = computeCityProdCap(nikaiaIdx, new Set(), PORTS_SET, CTR);
  assert.ok(nikaiaCapWithBonus > nikaiaCapWithoutBonus, "Nikaia should receive capital production capacity bonus");
});
