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
  computeCrisisQuestMultiplier,
  computeDiplomacyPerk,
  computeDumpPriceImpact,
  decayDumpMemory,
  evaluateRivalMove,
  getCityEconProfile,
  getEmpireTier,
  rollWorldEconEvent,
  stepTradeNetwork,
} from "./economy.ts";
import { ENC_CHAIN, ENC_LAND, ENC_SEA, pickContextualEncounter } from "./loreData.ts";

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

test("dump price impact depresses price sharply and recovers through stepTradeNetwork", () => {
  const light = computeDumpPriceImpact({ prevDr: 1.0, qty: 1, maxStock: 18, baseImpact: 0.02 });
  const heavy = computeDumpPriceImpact({ prevDr: 1.0, qty: 6, maxStock: 18, baseImpact: 0.02 });
  assert.equal(light.pressureAdded, 0, "small sale should not add dump memory");
  assert.ok(heavy.pressureAdded > 0, "heavy dump should record dump memory");
  assert.ok(heavy.nextDr < light.nextDr, "heavy dump should depress local price more sharply");
  assert.ok(heavy.nextDr >= 0.55, "price ratio must respect 0.55 floor");

  const floorRes = computeDumpPriceImpact({ prevDr: 0.58, qty: 20, maxStock: 10, baseImpact: 0.05 });
  assert.equal(floorRes.nextDr, 0.55, "dump floor must clamp cleanly at 0.55");

  const dr = C.map(() => G.map(() => 1));
  const stock = C.map(() => G.map(() => 10));
  dr[0][0] = 0.60;
  const dumpMem: Record<string, number> = { "0-0": heavy.pressureAdded };
  const beforeDr = dr[0][0];
  const beforeMem = dumpMem["0-0"];
  stepTradeNetwork({
    stock,
    dr,
    maxStockFn: () => 18,
    activeEvents: [],
    portsSet: PORTS_SET,
    cursor: 0,
    batchSize: 1,
    dumpPressure: dumpMem,
  });
  assert.ok(dr[0][0] > beforeDr, "stepTradeNetwork must recover depressed dump price");
  assert.ok((dumpMem["0-0"] ?? 0) < beforeMem, "dump memory must decay each tick");

  // Full decay removes key cleanly
  for (let i = 0; i < 15; i++) decayDumpMemory(dumpMem, dr);
  assert.equal("0-0" in dumpMem, false, "fully decayed dump key should be pruned");
  assert.ok(dr[0][0] <= 1.0, "dump recovery must not overshoot 1.0");
});

test("crisis quest multipliers scale rewards under world events and scarcity with upper cap", () => {
  assert.equal(computeCrisisQuestMultiplier({ hasWorldEvent: false, scarcityRatio: 1.0 }), 1);
  assert.equal(computeCrisisQuestMultiplier({ hasWorldEvent: false, scarcityRatio: 1.15 }), 1.15);
  assert.equal(computeCrisisQuestMultiplier({ hasWorldEvent: true, scarcityRatio: 1.0 }), 1.35);
  assert.equal(computeCrisisQuestMultiplier({ hasWorldEvent: true, scarcityRatio: 1.35 }), 1.65);
});

test("diplomacy perks translate state reputation and war into concrete trade modifiers", () => {
  const tense = computeDiplomacyPerk(0, false);
  assert.equal(tense.tier, -1);
  assert.equal(tense.tone, "bad");
  assert.ok(tense.taxDiscount < 0, "hostile state should impose customs surcharge");
  assert.ok(tense.riskMult > 1, "hostile state should raise transit risk");

  const neutral = computeDiplomacyPerk(15, false);
  assert.equal(neutral.tier, 0);
  assert.equal(neutral.taxDiscount, 0);
  assert.equal(neutral.riskMult, 1);

  const ally = computeDiplomacyPerk(60, false);
  assert.equal(ally.tier, 2);
  assert.ok(ally.taxDiscount >= 0.03);
  assert.ok(ally.riskMult < 0.9);
  assert.ok(ally.profitMult > 1);

  const brotherWar = computeDiplomacyPerk(95, true);
  assert.equal(brotherWar.tier, 3);
  assert.equal(brotherWar.tone, "bad");
  assert.ok(brotherWar.label.includes("Savaş"));
  assert.ok(brotherWar.scarceBonus >= 0.1, "active war should boost scarcity premium");
  assert.ok(brotherWar.riskMult > computeDiplomacyPerk(95, false).riskMult);
});

test("evaluateRivalMove covers fair visits, undercutting, expansion responses, and trade", () => {
  const fair = evaluateRivalMove({
    rivalName: "İbn Kemal",
    rivalEmoji: "🐫",
    targetCityIdx: 0,
    targetCityName: "Konya",
    goodName: "İpek",
    goodIdx: 1,
    playerCityIdx: 2,
    fairCityIdx: 5,
    playerAssetCount: 0,
    rivalWealth: 500,
    playerNetWorth: 1000,
    rng: () => 0.1,
  });
  assert.equal(fair.kind, "fair_visit");
  assert.equal(fair.destCityOverride, 5);
  assert.ok(fair.logText?.includes("panayıra"));

  const undercut = evaluateRivalMove({
    rivalName: "İbn Kemal",
    rivalEmoji: "🐫",
    targetCityIdx: 2,
    targetCityName: "Sivas",
    goodName: "Bakır",
    goodIdx: 8,
    playerCityIdx: 2,
    fairCityIdx: null,
    playerAssetCount: 0,
    rivalWealth: 500,
    playerNetWorth: 1000,
    rng: () => 0.2,
  });
  assert.equal(undercut.kind, "undercut");
  assert.equal(undercut.tone, "warn");
  assert.ok(undercut.drDelta < -0.05);

  const expand = evaluateRivalMove({
    rivalName: "İbn Kemal",
    rivalEmoji: "🐫",
    targetCityIdx: 4,
    targetCityName: "Sinop",
    goodName: "Kereste",
    goodIdx: 3,
    playerCityIdx: 2,
    fairCityIdx: null,
    playerAssetCount: 3,
    rivalWealth: 1200,
    playerNetWorth: 1500,
    rng: () => 0.2,
  });
  assert.equal(expand.kind, "expand_response");
  assert.ok(expand.logText?.includes("yatırımlarına"));

  const quiet = evaluateRivalMove({
    rivalName: "İbn Kemal",
    rivalEmoji: "🐫",
    targetCityIdx: 4,
    targetCityName: "Sinop",
    goodName: "Tuz",
    goodIdx: 4,
    playerCityIdx: 2,
    fairCityIdx: null,
    playerAssetCount: 0,
    rivalWealth: 500,
    playerNetWorth: 1000,
    rng: () => 0.9,
  });
  assert.equal(quiet.kind, "trade");
  assert.equal(quiet.logText, null);
});

test("contextual encounters favor seasonal/regional hazards and link valid chain follow-ups", () => {
  for (const ev of [...ENC_LAND, ...ENC_SEA]) {
    if (ev.chainKey) {
      assert.ok(
        Object.prototype.hasOwnProperty.call(ENC_CHAIN, ev.chainKey),
        `missing ENC_CHAIN entry for "${ev.chainKey}"`
      );
      const follow = ENC_CHAIN[ev.chainKey];
      assert.ok(follow.t && follow.d && follow.a && follow.b);
    }
  }

  let winterPassHits = 0;
  let summerDesertHits = 0;
  let blackSeaHits = 0;
  const N = 100;
  for (let i = 0; i < N; i++) {
    const r = () => (i + 0.5) / N;
    if (pickContextualEncounter({ hasSea: false, seasonIdx: 3, hasPass: true, rng: r }) === 9) winterPassHits++;
    if (pickContextualEncounter({ hasSea: false, seasonIdx: 1, isDesert: true, rng: r }) === 10) summerDesertHits++;
    if (pickContextualEncounter({ hasSea: true, seasonIdx: 0, isBlackSea: true, rng: r }) === 6) blackSeaHits++;
  }
  assert.ok(winterPassHits > 15, `expected winter blizzard weighting, got ${winterPassHits}/${N}`);
  assert.ok(summerDesertHits > 15, `expected summer desert weighting, got ${summerDesertHits}/${N}`);
  assert.ok(blackSeaHits > 15, `expected Black Sea squall weighting, got ${blackSeaHits}/${N}`);
});

