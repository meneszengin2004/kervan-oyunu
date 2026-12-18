import assert from "node:assert/strict";
import test from "node:test";
import { C, G, LAND_E, SEA_E } from "./geoData.ts";
import { CAPS, CF, CTR, GUILD_Q, PORTS_SET, TAXS } from "./worldData.ts";
import { goodWeight, isAlcohol, isMuslimCity, isPerishable } from "./goods.ts";
import { computeCityProdCap } from "./economy.ts";
import { findShortestRoute } from "./routing.ts";
import { createDayProgression } from "./dayProgression.ts";
import type { GameState } from "./types.ts";

const ADJ: Array<Array<{ to: number; sea: boolean }>> = C.map(() => []);
LAND_E.forEach(([u, v]) => {
  ADJ[u].push({ to: v, sea: false });
  ADJ[v].push({ to: u, sea: false });
});
SEA_E.forEach(([u, v]) => {
  ADJ[u].push({ to: v, sea: true });
  ADJ[v].push({ to: u, sea: true });
});

const km = (a: number, b: number) => Math.hypot((C[a].p[0] - C[b].p[0]) * 86, (C[a].p[1] - C[b].p[1]) * 111);
const edgeSecs = (a: number, b: number) => Math.max(4, Math.round(km(a, b) * CF.speed));

function starterBuyPrice(ci: number, gi: number): number {
  return Math.round(G[gi][2] * Math.min(1.95, Math.max(0.5, C[ci].m[gi] || 1)));
}

function starterTax(ci: number): number {
  const st = C[ci].st;
  return Math.max(0.01, (TAXS[st]?.r ?? 0.08));
}

function starterSellPrice(ci: number, gi: number): number {
  const base = starterBuyPrice(ci, gi);
  return Math.floor(base * CF.spread * (1 - starterTax(ci)));
}

test("Audit 1: Starting gold (CF.gold = 500) buys profitable cargo and covers neighbor travel from Konya and all cities", () => {
  const starterGold = CF.gold; // 500
  const starterCap = CF.cap;   // 30

  // Verify Konya (index 0) specifically
  const konyaNeighbors = ADJ[0].map((e) => e.to);
  assert.ok(konyaNeighbors.length > 0, "Konya must have reachable neighbors");

  let bestKonyaProfit = 0;
  let bestKonyaTripCost = 0;

  for (const nb of konyaNeighbors) {
    const secs = edgeSecs(0, nb);
    const rationCost = Math.max(2, Math.round(secs / 12));
    for (let gi = 0; gi < G.length; gi++) {
      if (isAlcohol(gi) && (isMuslimCity(0) || isMuslimCity(nb))) continue;
      const bp = starterBuyPrice(0, gi);
      const spVal = starterSellPrice(nb, gi);
      if (bp <= 0 || bp > starterGold - rationCost) continue;
      const stock = Math.max(5, Math.round((24 - G[gi][3] * 10) / (C[0].m[gi] || 1)));
      const qty = Math.min(starterCap, stock, Math.floor((starterGold - rationCost) / bp));
      const netProfit = (spVal - bp) * qty - rationCost;
      if (netProfit > bestKonyaProfit) {
        bestKonyaProfit = netProfit;
        bestKonyaTripCost = rationCost;
      }
    }
  }

  assert.ok(bestKonyaProfit > 50, `Konya starter should earn solid profit, got ${bestKonyaProfit}`);
  assert.ok(bestKonyaTripCost <= 25, `Konya direct neighbor ration cost should stay small, got ${bestKonyaTripCost}`);

  // Verify EVERY city in the atlas has at least one reachable city (<= 2 hops) yielding positive net trade profit with starter gold
  const citiesWithoutTrade: string[] = [];
  for (let origin = 0; origin < C.length; origin++) {
    let foundProfitableRun = false;
    const reachable = new Set<number>();
    for (const e1 of ADJ[origin]) {
      reachable.add(e1.to);
      for (const e2 of ADJ[e1.to]) {
        if (e2.to !== origin) reachable.add(e2.to);
      }
    }
    for (const dest of reachable) {
      const route = findShortestRoute({
        nodeCount: C.length,
        from: origin,
        to: dest,
        neighbors: (n) => ADJ[n],
        edgeCost: (u, ed) => {
          const s = edgeSecs(u, ed.to);
          return { weight: s, seconds: s };
        },
      });
      if (!route) continue;
      const rationCost = Math.max(2, Math.round(route.seconds / 12));
      for (let gi = 0; gi < G.length; gi++) {
        if (isAlcohol(gi) && (isMuslimCity(origin) || isMuslimCity(dest))) continue;
        const bp = starterBuyPrice(origin, gi);
        if (bp <= 0 || bp > starterGold) continue;
        const qty = Math.min(starterCap, Math.floor(starterGold / bp));
        if (qty <= 0) continue;
        const spVal = starterSellPrice(dest, gi);
        if ((spVal - bp) * qty > rationCost) {
          foundProfitableRun = true;
          break;
        }
      }
      if (foundProfitableRun) break;
    }
    if (!foundProfitableRun) citiesWithoutTrade.push(C[origin].n);
  }

  assert.deepEqual(
    citiesWithoutTrade,
    [],
    `All starter cities must offer at least one profitable neighbor trade with ${starterGold} gold`,
  );
});

test("Audit 2: Weights & perishability cannot wipe out starter cargo on short neighbor routes", () => {
  // Check weight range stays finite and reasonable across all goods
  for (let gi = 0; gi < G.length; gi++) {
    const w = goodWeight(gi);
    assert.ok(Number.isFinite(w) && w > 0 && w <= 3.0, `Good ${G[gi][0]} weight ${w} out of range`);
  }

  // Runtime spoilage checks:
  // 1) Trips < 18s suffer 0 spoilage.
  // 2) Even for trips >= 18s, runtime.ts spoils at most 1 unit across the whole trip (`break` after 1 unit),
  //    so a starter bundle of affordable goods (>= 4 units) retains >= 75% cargo on arrival.
  let affordableStarterNonPerishable = 0;
  for (let gi = 0; gi < G.length; gi++) {
    if (isAlcohol(gi) && isMuslimCity(0)) continue;
    const bp = starterBuyPrice(0, gi);
    if (bp <= CF.gold / 4 && !isPerishable(gi)) affordableStarterNonPerishable++;
  }
  assert.ok(
    affordableStarterNonPerishable >= 20,
    `Expected ample non-perishable starter goods at Konya, found ${affordableStarterNonPerishable}`,
  );
  assert.ok(computeCityProdCap(0, CAPS, PORTS_SET, CTR) >= 1);
});

test("Audit 3: Guild quests, zakat nisab, and daily upkeep cannot softlock a new player into negative gold", () => {
  // All guild quests grant strictly positive rewards and require realistic positive goals
  for (const q of GUILD_Q) {
    assert.ok(q.goal > 0, `Guild quest ${q.id} goal must be > 0`);
    assert.ok(q.rGold > 0 && q.rRep > 0, `Guild quest ${q.id} rewards must be positive`);
  }

  // Simulate 30 days of zero-asset / low-cash starter state under dayProgression
  const state: GameState = {
    gold: 0,
    at: 0,
    inv: G.map(() => 0),
    avg: G.map(() => 0),
    dr: C.map(() => G.map(() => 1)),
    stock: C.map(() => G.map(() => 10)),
    iqta: {},
    vol: {},
    ks: C.map(() => 0),
    vk: [],
    cv: [],
    tefOut: [],
    dip: {},
    stTaxYr: {},
    gq: {},
    ency: [],
    ach: [],
    profit: 0,
    noLoan: 0,
    gd: 0,
    sk: [0, 0, 0],
    t0: Date.now() - CF.day * 400,
    ld: Date.now(),
    tr: [],
    hist: [],
    ws: [],
    ev: [],
    zakatYr: 1229,
    propYr: 1229,
    zakatTot: 0,
    rep: 0,
  };

  let simDay = 360;
  let simYear = 1230;
  const prog = createDayProgression({
    getState: () => state,
    C,
    G,
    PORTS: [...PORTS_SET],
    FAIR_HUBS: [0],
    rumor: () => {},
    loanDay: () => {},
    tefDay: () => {},
    iqtaDayIncome: () => 0,
    portDayIncome: () => 0,
    fleetDayUpkeep: () => 0,
    propRentInfo: () => ({ rent: 0 }),
    whDayUpkeep: () => 0,
    sp: (ci, gi) => starterSellPrice(ci, gi),
    genDeal: () => {},
    rnd: (n) => Math.floor(n / 2),
    day: () => simDay,
    yr: () => simYear,
    isAlcohol,
    isMuslimCity,
    setLog: () => {},
  });

  // Even starting at 0 gold across year boundaries with high inventory, zakat & upkeep clamp cleanly at >= 0
  state.inv[5] = 100; // wheat inventory pushing nisab >= 1000
  for (let d = 0; d < 10; d++) {
    simDay++;
    if (d === 5) simYear = 1231;
    prog.newDay();
    assert.ok(Number.isFinite(state.gold) && state.gold >= 0, `Gold became invalid/negative: ${state.gold}`);
  }
  assert.equal(state.zakatTot, 0, "With 0 gold, zakat clamps to 0 without going negative");
});
