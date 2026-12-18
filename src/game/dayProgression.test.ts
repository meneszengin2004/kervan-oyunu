import assert from "node:assert/strict";
import test from "node:test";
import { createDayProgression } from "./dayProgression.ts";
import type { City, DayProgressionDependencies, GameState, Good } from "./types.ts";

function makeState(): GameState {
  return {
    gold: 2000,
    at: 0,
    inv: [10, 0],
    avg: [50, 0],
    dr: [[1, 1], [1, 1]],
    stock: [[10, 10], [10, 10]],
    iqta: {},
    vol: {},
    ks: [0, 0],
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
    props: [],
    zakatYr: 1229,
    propYr: 1229,
    zakatTot: 0,
    rep: 0,
  };
}

function makeDeps(opts?: {
  state?: GameState;
  iqtaDayIncome?: number;
  portDayIncome?: number;
  fleetDayUpkeep?: number;
  propRent?: number;
  whDayUpkeep?: number;
  sellPrice?: number;
  curDay?: number;
  curYear?: number;
}) {
  const state = opts?.state ?? makeState();
  const cities: City[] = [
    { n: "Konya", st: "seljuk", m: [1, 1] },
    { n: "Antalya", st: "seljuk", m: [1, 1] },
  ];
  const goods: Good[] = [
    ["Buğday", "🌾", 30, 0],
    ["İpek", "🧵", 200, 0],
  ];
  const logs: Array<{ msg: string; tone?: string }> = [];

  const deps: DayProgressionDependencies = {
    getState: () => state,
    C: cities,
    G: goods,
    PORTS: [1],
    FAIR_HUBS: [0, 1],
    rumor: () => {},
    loanDay: () => {},
    tefDay: () => {},
    iqtaDayIncome: () => opts?.iqtaDayIncome ?? 0,
    portDayIncome: () => opts?.portDayIncome ?? 0,
    fleetDayUpkeep: () => opts?.fleetDayUpkeep ?? 0,
    propRentInfo: () => ({ rent: opts?.propRent ?? 0 }),
    whDayUpkeep: () => opts?.whDayUpkeep ?? 0,
    sp: () => opts?.sellPrice ?? 50,
    genDeal: () => {},
    rnd: () => 0,
    day: () => opts?.curDay ?? 2,
    yr: () => opts?.curYear ?? 1229,
    isAlcohol: () => false,
    isMuslimCity: () => true,
    setLog: (msg, tone) => { logs.push({ msg, tone }); },
  };

  return { state, deps, logs };
}

test("newDay applies passive income, upkeeps, and annual property maintenance without NaN or negative drift", () => {
  const state = makeState();
  state.gold = 500;
  state.props = [{ c: 0, k: 0, earned: 10 }]; // Bedesten annualUpkeep = 120

  const { deps, logs } = makeDeps({
    state,
    iqtaDayIncome: 150,
    portDayIncome: 80,
    fleetDayUpkeep: 45,
    propRent: 60,
    whDayUpkeep: 20,
    curDay: 361,
    curYear: 1230,
  });

  const prog = createDayProgression(deps);
  prog.newDay();

  // gold = 500 + 150 + 80 - 45 + 60 - 20 - 120 = 605, then zakat check:
  // invVal = 10 * 50 = 500, nisab = 605 + 500 = 1105 >= 1000 -> zakat = round(1105 * 0.025) = 28
  assert.equal(state.props![0].earned, 70);
  assert.equal(state.zakatTot, 28);
  assert.equal(state.rep, 2);
  assert.equal(state.gold, 577);
  assert.equal(state.zakatYr, 1230);
  assert.equal(state.propYr, 1230);
  assert.ok(Number.isFinite(state.gold));
  assert.ok(logs.some((l) => l.msg.includes("Zekâtı")));
});

test("newDay skips zakat when nisab < 1000 and clamps upkeep/zakat to available gold", () => {
  // Case 1: below nisab -> zero zakat
  const poor = makeState();
  poor.gold = 100;
  poor.inv = [2, 0]; // 2 * 50 = 100 -> nisab = 200 < 1000
  const poorRun = makeDeps({ state: poor, curYear: 1230, curDay: 361 });
  createDayProgression(poorRun.deps).newDay();
  assert.equal(poor.zakatTot, 0);
  assert.equal(poor.gold, 100);

  // Case 2: high fleet upkeep & warehouse upkeep exceeding gold never produces negative gold
  const broke = makeState();
  broke.gold = 30;
  broke.inv = [0, 0];
  const brokeRun = makeDeps({
    state: broke,
    fleetDayUpkeep: 500,
    whDayUpkeep: 200,
    curYear: 1229,
  });
  createDayProgression(brokeRun.deps).newDay();
  assert.equal(broke.gold, 0);
  assert.ok(brokeRun.logs.some((l) => l.msg.includes("Filo tayfa maaşı ödenemedi")));

  // Case 3: high inventory (nisab >= 1000) with 0 cash does not drop gold below 0
  const illiquid = makeState();
  illiquid.gold = 10;
  illiquid.inv = [100, 0]; // 5000 invVal
  const illiquidRun = makeDeps({ state: illiquid, curYear: 1230, curDay: 361 });
  createDayProgression(illiquidRun.deps).newDay();
  assert.equal(illiquid.gold, 0);
  assert.equal(illiquid.zakatTot, 10);
});

test("newDay triggers 1243 Kosedag caravan shock once and prunes expired events and fairs", () => {
  const state = makeState();
  state.ev = [
    { c: 0, g: 0, m: 1.4, until: 5 },
    { c: 0, g: 1, m: 0.7, until: 20 },
  ];
  state.fair = { c: 0, until: 9 };
  state.cv = [
    { y: 0, a: 0, b: 1, at: 0, to: 1, end: 1000, cargo: [0, 9], paused: 0, earned: 0, runs: 1 },
  ];
  const run = makeDeps({ state, curDay: 10, curYear: 1243 });
  const prog = createDayProgression(run.deps);
  prog.newDay();

  assert.equal(state.mg, 1);
  assert.equal(state.cv[0].cargo[1], 4); // floor(9 / 2)
  assert.ok(state.ev.every((e) => e.until >= 10));
  assert.ok(!state.fair || state.fair.until >= 10);

  // Calling again does not halve cargo a second time
  prog.newDay();
  assert.equal(state.cv[0].cargo[1], 4);
});
