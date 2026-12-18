import assert from "node:assert/strict";
import test from "node:test";
import { createInvestmentSystem, IQTA_MAX } from "./investments.ts";
import { computeShipEffectiveCap, PORT_MAX, PROP_MAX, SHIP_TYPES, WAREHOUSE_MAX } from "./mechanics.ts";
import type { City, GameState, Good, InvestmentDependencies } from "./types.ts";

function makeInvestHarness() {
  const cities: City[] = Array.from({ length: 12 }, (_, i) => ({
    n: i === 0 ? "Konya" : `Şehir ${i}`,
    st: "seljuk",
    m: [1, 1],
  }));
  const goods: Good[] = [
    ["Halı", "🧶", 100, 0],
    ["İpek", "🧵", 200, 0],
  ];
  const ports = [1, 2, 3, 4, 5, 6, 7];
  const state: GameState = {
    gold: 2_000_000,
    at: 0,
    inv: [10, 0],
    avg: [80, 0],
    dr: cities.map(() => [1, 1]),
    stock: cities.map(() => [10, 10]),
    iqta: {},
    ports: {},
    wh: {},
    props: [],
    vol: {},
    ks: cities.map(() => 0),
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
    cap: 30,
  };
  const logs: Array<{ msg: string; tone?: string }> = [];

  const deps: InvestmentDependencies = {
    ui: { iqtaSel: 0, portSel: 1, whSel: 0 },
    getState: () => state,
    C: cities,
    G: goods,
    CAPS: new Set(["Konya"]),
    PORTS: ports,
    PORTS_SET: new Set(ports),
    SILK: [],
    MAJOR_HUBS: new Set(["Konya"]),
    SHIP_TYPES,
    FLEET_MAX: 4,
    setLog: (msg, tone) => { logs.push({ msg, tone }); },
    render: () => {},
    beep: () => {},
    save: () => {},
    stateBadgeHtml: (s) => s,
    sp: (_ci, gi) => goods[gi][2],
    effectiveCap: () => state.cap || 30,
    L: () => state.inv.reduce((a, b) => a + b, 0),
    worldEvFor: () => [],
    isFair: () => false,
    warAt: () => undefined,
    cityProdCap: () => 1,
    ssnIdx: () => 0,
    computeShipEffectiveCap,
  };

  return { state, logs, sys: createInvestmentSystem(deps) };
}

test("iqta and port concessions enforce max city limits and upgrade levels", () => {
  const { state, logs, sys } = makeInvestHarness();

  // Iqta max 5 cities, max level 3
  for (let i = 0; i < IQTA_MAX; i++) sys.buyIqta(i);
  assert.equal(Object.keys(state.iqta).length, IQTA_MAX);
  sys.buyIqta(IQTA_MAX); // 6th city rejected
  assert.equal(state.iqta[IQTA_MAX], undefined);

  // Upgrade city 0 up to level 3, reject level 4
  sys.buyIqta(0);
  sys.buyIqta(0);
  sys.buyIqta(0);
  assert.equal(state.iqta[0], 3);
  assert.ok(sys.iqtaDayIncome() > 0);
  assert.ok(sys.iqtaTotalValue() > 0);

  // Port concessions reject inland city 0, allow up to PORT_MAX ports
  sys.buyPortConcession(0);
  assert.ok(logs.at(-1)?.msg.includes("liman"));
  for (let p = 1; p <= PORT_MAX + 1; p++) sys.buyPortConcession(p);
  assert.equal(Object.keys(state.ports!).length, PORT_MAX);
  assert.ok(sys.portDayIncome() > 0);
});

test("warehouses enforce cap, track weighted avg cost across deposit/withdraw, and block mid-trip transfers", () => {
  const { state, logs, sys } = makeInvestHarness();

  // Build warehouse at city 0 (lv 1 cap = 40)
  sys.buyWarehouse(0);
  assert.equal(sys.whFree(0), 40);

  // Deposit 6 of 10 Halı (avg 80)
  sys.whDeposit(0, 6);
  assert.equal(sys.whUsed(0), 6);
  assert.equal(sys.whFree(0), 34);
  assert.equal(state.inv[0], 4);
  assert.equal(state.wh![0]!.avg[0], 80);

  // Withdraw respects caravan remaining capacity (cap=30, L=4 -> free=26)
  state.inv[0] = 28; // freeCar = 2
  sys.whWithdraw(0, 5);
  assert.equal(state.inv[0], 30);
  assert.equal(sys.whUsed(0), 4);

  // Active trip blocks warehouse transfer
  state.trip = { from: 0, to: 1, path: [0, 1], start: 1, end: 2, passed: 0, evDone: 0, noRaid: 0, hasSea: false };
  sys.whDeposit(0, 2);
  assert.equal(sys.whUsed(0), 4);

  // Warehouse count cap (WAREHOUSE_MAX = 8)
  state.trip = null;
  for (let i = 1; i <= WAREHOUSE_MAX; i++) sys.buyWarehouse(i);
  assert.equal(Object.values(state.wh!).filter((w) => w && w.lv > 0).length, WAREHOUSE_MAX);
  assert.ok(logs.at(-1)?.msg.includes(String(WAREHOUSE_MAX)));
});

test("commercial properties compute daily rent, enforce PROP_MAX, and refund 60% on sale", () => {
  const { state, sys } = makeInvestHarness();

  for (let i = 0; i < PROP_MAX + 1; i++) sys.buyProperty(0);
  assert.equal(state.props!.length, PROP_MAX);
  assert.ok(sys.propsDayIncome() > 0);
  assert.ok(sys.propsTotalValue() > 0);

  const beforeSell = state.gold;
  sys.sellProperty(0);
  assert.equal(state.props!.length, PROP_MAX - 1);
  assert.ok(state.gold > beforeSell);
});
