import assert from "node:assert/strict";
import test from "node:test";
import { createMarketSimulation } from "./marketSimulation.ts";
import { C as REAL_C, G as REAL_G } from "./geoData.ts";
import { ALCOHOL_SET as REAL_ALCOHOL_SET, isAlcohol as realIsAlcohol, isMuslimCity as realIsMuslimCity } from "./goods.ts";
import { PORTS as REAL_PORTS, PORTS_SET as REAL_PORTS_SET } from "./worldData.ts";
import type { City, CityEconomyProfile, GameState, Good, MarketSimulationDependencies } from "./types.ts";

function makeBaseState(cityCount: number, goodCount: number): GameState {
  return {
    gold: 1000,
    at: 0,
    inv: Array<number>(goodCount).fill(0),
    avg: Array<number>(goodCount).fill(0),
    dr: Array.from({ length: cityCount }, () => Array<number>(goodCount).fill(1)),
    stock: [],
    iqta: {},
    vol: {},
    ks: Array<number>(cityCount).fill(0),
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
    t0: 1000,
    ld: 1000,
    tr: [],
    hist: [],
    ws: [],
    ev: [],
    worldEv: [],
    agents: [],
    wh: {},
    econDay: 1,
    stepCur: 0,
    netCur: 0,
    cap: 30,
  };
}

function makeDeps(opts?: {
  state?: GameState;
  buyPrices?: number[][];
  sellPrices?: number[][];
  muslimCities?: number[];
  primaryGoods?: Record<number, number[]>;
  nowDay?: number;
}): {
  deps: MarketSimulationDependencies;
  logs: Array<{ msg: string; tone?: string }>;
  recorded: number[];
} {
  const goods: Good[] = [
    ["Buğday", "🌾", 40, 0],
    ["İpek", "🧵", 200, 0],
    ["Şarap", "🍷", 160, 1],
  ];
  // Use index 20? Not needed; we control ALCOHOL_SET directly, or test Cyprus wine separately
  const cities: City[] = [
    { n: "Konya", st: "seljuk", m: [0.8, 1.2, 1.0] },
    { n: "Venedik", st: "venice", m: [1.3, 0.85, 0.8] },
    { n: "Nikosia", st: "cyprus", m: [1.0, 1.0, 0.7] },
  ];
  const state = opts?.state ?? makeBaseState(cities.length, goods.length);
  const muslimSet = new Set(opts?.muslimCities ?? [0]);
  const alcoholSet = new Set([2]);
  const logs: Array<{ msg: string; tone?: string }> = [];
  const recorded: number[] = [];

  const deps: MarketSimulationDependencies = {
    getState: () => state,
    C: cities,
    G: goods,
    PORTS: [1, 2],
    PORTS_SET: new Set([1, 2]),
    ADJ: [[{ to: 1 }], [{ to: 0 }, { to: 2 }], [{ to: 1 }]],
    isAlcohol: (g) => alcoholSet.has(g),
    isMuslimCity: (c) => muslimSet.has(c),
    ALCOHOL_SET: alcoholSet,
    cityProdCap: () => 1,
    cityProfile: (ci): CityEconomyProfile => ({
      primaryGoods: opts?.primaryGoods?.[ci] ?? [0],
      prodCap: 1,
      popDemandFactor: 1,
    }),
    pr: (ci, gi) => opts?.buyPrices?.[ci]?.[gi] ?? Math.round(goods[gi][2] * cities[ci].m[gi]),
    sp: (ci, gi) => opts?.sellPrices?.[ci]?.[gi] ?? Math.round(goods[gi][2] * cities[ci].m[gi] * 0.92),
    L: () => state.inv.reduce((a, b) => a + b, 0),
    totalCap: () => state.cap || 30,
    day: () => opts?.nowDay ?? 2,
    rnd: (n) => Math.min(n - 1, 0),
    recAt: (ci) => { recorded.push(ci); },
    setLog: (msg, tone) => { logs.push({ msg, tone }); },
    warAt: () => undefined,
  };

  return { deps, logs, recorded };
}

test("ensureStock initializes stock cleanly, enforces alcohol bans, and caps Cyprus wine", () => {
  const goods: Good[] = Array.from({ length: 22 }, (_, i) =>
    i === 20 ? (["Kıbrıs Şarabı", "🍷", 460, 1] as const) : ([`Mal ${i}`, "📦", 100, 0] as const),
  );
  const cities: City[] = [
    { n: "Konya", st: "seljuk", m: Array(22).fill(1) },
    { n: "Nikosia", st: "cyprus", m: Array(22).fill(1) },
    { n: "Konstantinopolis", st: "latin", m: Array(22).fill(1) },
    { n: "Belgrad", st: "serbia", m: Array(22).fill(1) },
  ];
  const state = makeBaseState(cities.length, goods.length);
  state.stock = [
    Array(22).fill(50),
    Array(22).fill(50),
    Array(22).fill(50),
    Array(22).fill(50),
  ];

  const alcoholSet = new Set([20]);
  const sim = createMarketSimulation({
    getState: () => state,
    C: cities,
    G: goods,
    PORTS: [1, 2],
    PORTS_SET: new Set([1, 2]),
    ADJ: cities.map(() => []),
    isAlcohol: (g) => alcoholSet.has(g),
    isMuslimCity: (ci) => ci === 0,
    ALCOHOL_SET: alcoholSet,
    cityProdCap: () => 1,
    cityProfile: () => ({ primaryGoods: [0], prodCap: 1, popDemandFactor: 1 }),
    pr: () => 100,
    sp: () => 90,
    L: () => 0,
    totalCap: () => 30,
    day: () => 1,
    rnd: () => 0,
    recAt: () => {},
    setLog: () => {},
    warAt: () => undefined,
  });

  sim.ensureStock();

  // Muslim city Konya has 0 alcohol stock
  assert.equal(state.stock[0][20], 0);
  // Cyprus capped at 2, Latin capped at 1, Serbia capped at 0
  assert.equal(state.stock[1][20], 2);
  assert.equal(state.stock[2][20], 1);
  assert.equal(state.stock[3][20], 0);
});

test("step keeps demand ratios bounded [0.58, 1.50] and advances economy day + cursor", () => {
  const state = makeBaseState(REAL_C.length, REAL_G.length);
  state.dr[0][0] = 0.2;
  state.dr[0][1] = 2.5;
  const sim = createMarketSimulation({
    getState: () => state,
    C: REAL_C,
    G: REAL_G,
    PORTS: REAL_PORTS,
    PORTS_SET: REAL_PORTS_SET,
    ADJ: REAL_C.map(() => []),
    isAlcohol: realIsAlcohol,
    isMuslimCity: realIsMuslimCity,
    ALCOHOL_SET: REAL_ALCOHOL_SET,
    cityProdCap: () => 1,
    cityProfile: () => ({ primaryGoods: [0], prodCap: 1, popDemandFactor: 1 }),
    pr: (_ci, gi) => REAL_G[gi][2],
    sp: (_ci, gi) => Math.round(REAL_G[gi][2] * 0.92),
    L: () => 0,
    totalCap: () => 30,
    day: () => 5,
    rnd: (n) => (n > 0 ? 0 : 0),
    recAt: () => {},
    setLog: () => {},
    warAt: () => undefined,
  });
  sim.ensureStock();

  for (let i = 0; i < 6; i++) sim.step();

  for (const row of state.dr) {
    for (const ratio of row) {
      assert.ok(ratio >= 0.58 && ratio <= 1.5, `ratio ${ratio} out of bounds`);
      assert.ok(Number.isFinite(ratio));
    }
  }
  assert.equal(state.econDay, 5);
  assert.ok((state.stepCur ?? 0) >= 0 && (state.stepCur ?? 0) < REAL_C.length);
});

test("agentDailyTick respects auto=0 intelligence-only mode, warehouse auto-sell, cargo auto-sell, and bargain auto-buy boundaries", () => {
  const state = makeBaseState(3, 3);
  state.gold = 200;
  state.cap = 10;
  state.stock = [
    [10, 10, 0],
    [10, 10, 10],
    [10, 10, 10],
  ];
  state.inv = [0, 4, 2]; // 4 silk avg 100, 2 wine avg 100
  state.avg = [0, 100, 100];
  state.wh = {
    1: { lv: 1, inv: { 0: 3 }, avg: { 0: 40 } },
  };
  state.agents = [
    { c: 0, auto: 0 }, // intelligence only: should NOT buy/sell even if cheap
    { c: 1, auto: 1 }, // warehouse wheat sp=50 (>= 40*1.18=47.2), silk sp=130 (>= 100*1.22=122), buy wheat pr=30 (<= 40*0.78=31.2)
  ];

  const { deps, recorded } = makeDeps({
    state,
    buyPrices: [
      [20, 150, 0],
      [30, 140, 100],
      [40, 200, 110],
    ],
    sellPrices: [
      [25, 180, 0],
      [50, 130, 90], // wine 90 < 122 so wine won't sell; silk 130 >= 122 sells max 3; wheat warehouse 50 >= 47.2 sells 3
      [35, 190, 150],
    ],
    primaryGoods: { 0: [0], 1: [0] },
  });

  const sim = createMarketSimulation(deps);
  sim.agentDailyTick();

  assert.deepEqual(recorded, [0, 1]);
  // Agent 0 had auto=0 -> no trades at city 0; Agent 1 at city 1:
  // Sold 3 warehouse wheat @ 50 (+150, profit +30), warehouse key deleted
  assert.equal(state.wh![1]!.inv[0], undefined);
  // Sold max 3 of 4 carried silk @ 130 (+390, profit +90)
  assert.equal(state.inv[1], 1);
  // Wine untouched (below 1.22 threshold)
  assert.equal(state.inv[2], 2);
  // Free cap before auto-buy: 10 - (1 silk + 2 wine) = 7 -> auto-buy capped at 2 units of wheat @ 30 (-60)
  assert.equal(state.inv[0], 2);
  assert.equal(state.gold, 200 + 150 + 390 - 60);
  assert.equal(state.profit, 30 + 90);
  assert.equal(state.agents![1].bought, 2);
  assert.equal(state.agents![1].earned, 150 + 390);
});
