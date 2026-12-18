import assert from "node:assert/strict";
import test from "node:test";
import { createFleetSimulation } from "./fleetSimulation.ts";
import { computeShipEffectiveCap, computeShipSpeedMult, SHIP_TYPES } from "./mechanics.ts";
import type { City, FleetShip, FleetSimulationDependencies, GameState, Good } from "./types.ts";

function makeHarness() {
  const cities: City[] = [
    { n: "Konya", st: "seljuk", m: [1, 1, 1] },          // 0: inland
    { n: "Antalya", st: "seljuk", m: [0.7, 1.1, 1.0] },   // 1: port (Muslim)
    { n: "Nikosia", st: "cyprus", m: [1.4, 0.8, 0.7] },   // 2: port (non-Muslim)
    { n: "İskenderiye", st: "ayyubid", m: [1.2, 1.5, 1.2] }, // 3: port (Muslim)
    { n: "Halep", st: "ayyubid", m: [1.0, 1.0, 1.0] },    // 4: inland
  ];
  const goods: Good[] = [
    ["Kereste", "🌲", 50, 0],
    ["Zeytinyağı", "🌿", 100, 0],
    ["Şarap", "🍷", 400, 1],
  ];
  const ports = [1, 2, 3];
  const adj = [
    [{ to: 1, sea: false }],                                     // 0 Konya -> Antalya (land)
    [{ to: 0, sea: false }, { to: 2, sea: true }, { to: 4, sea: false }], // 1 Antalya
    [{ to: 1, sea: true }, { to: 3, sea: true }],                // 2 Nikosia
    [{ to: 2, sea: true }, { to: 4, sea: false }],               // 3 Alexandria
    [{ to: 1, sea: false }, { to: 3, sea: false }],              // 4 Aleppo
  ];

  const state: GameState = {
    gold: 10000,
    at: 1,
    inv: [0, 0, 0],
    avg: [0, 0, 0],
    dr: cities.map(() => [1, 1, 1]),
    stock: cities.map(() => [10, 10, 10]),
    iqta: {},
    vol: {},
    ks: [0, 0, 0, 0, 0],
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
    fleet: [],
    ports: {},
    cvRes: 0,
  };

  const ui = { shipA: 1, shipB: 2, shipRen: -1 };
  const logs: Array<{ msg: string; tone?: string }> = [];
  let selectedCity: number | null = null;
  let currentTab = "k";

  const deps: FleetSimulationDependencies = {
    ui,
    getState: () => state,
    C: cities,
    G: goods,
    PORTS: ports,
    PORTS_SET: new Set(ports),
    ADJ: adj,
    CF: { spread: 0.92, impact: 0.012 },
    SHIP_TYPES,
    FLEET_MAX: 4,
    edgeSecs: () => 12,
    edgeRisk: () => 0,
    isAlcohol: (g) => g === 2,
    isMuslimCity: (ci) => cities[ci].st === "seljuk" || cities[ci].st === "ayyubid",
    computeShipEffectiveCap,
    computeShipSpeedMult,
    pr: (ci, gi) => Math.round(goods[gi][2] * cities[ci].m[gi] * state.dr[ci][gi]),
    sp: (ci, gi) => Math.round(goods[gi][2] * cities[ci].m[gi] * state.dr[ci][gi] * 0.92),
    hasAnyTersane: () => false,
    activeFlagship: () => state.fleet?.find((s) => s.mode === "flagship") || null,
    worldEvFor: () => [],
    setLog: (msg, tone) => { logs.push({ msg, tone }); },
    render: () => {},
    beep: () => {},
    save: () => {},
    fleetDayUpkeep: () => 25,
    MapEng: { flyTo: () => {}, sync: () => {} },
    XY: (ci) => [ci * 10, ci * 20],
    setSel: (v) => { selectedCity = v; },
    setSelRoad: () => {},
    setTab: (t) => { currentTab = t; },
    getMapZoom: () => 2,
  };

  const sim = createFleetSimulation(deps);
  return { state, deps, ui, logs, sim, getTab: () => currentTab, getSel: () => selectedCity };
}

test("findSeaPath routes strictly via sea edges and rejects inland cities", () => {
  const { sim } = makeHarness();

  const seaRoute = sim.findSeaPath(1, 3);
  assert.ok(seaRoute);
  assert.deepEqual(seaRoute.path, [1, 2, 3]);
  assert.equal(seaRoute.secs, 24);

  // Konya (0) is landlocked
  assert.equal(sim.findSeaPath(0, 3), null);
});

test("shipPlan, shipArrive, and shipStep plan legal cargo, execute trade runs, and pause disconnected ships", () => {
  const { state, sim } = makeHarness();
  const sh: FleetShip = {
    y: 0,
    a: 1, // Antalya (Muslim port)
    b: 2, // Nikosia
    at: 1,
    to: 2,
    start: 0,
    end: 0,
    paused: 0,
    mode: "trade",
    cargo: [-1, 0],
    cost: 0,
    earned: 0,
    runs: 0,
    hull: SHIP_TYPES[0].maxHull,
  };

  const t0 = 10_000;
  sim.shipPlan(sh, t0);
  // Alcohol (idx 2) banned because origin is Muslim; best spread 1->2 is Kereste (idx 0: 0.7 -> 1.4)
  assert.equal(sh.cargo[0], 0);
  assert.ok(sh.cargo[1] > 0);
  assert.equal(sh.to, 2);
  assert.ok(sh.end > t0);

  // Simulate arrival with risk=0
  const goldBefore = state.gold;
  sim.shipArrive(sh);
  assert.equal(sh.at, 2);
  assert.equal(sh.runs, 1);
  assert.ok(sh.earned > 0);
  assert.ok(state.gold > goldBefore);
  assert.ok(state.profit > 0);

  // Disconnected/invalid port fallback pauses safely when no sea path exists (forced via disconnected graph)
  const badShip: FleetShip = {
    ...sh,
    a: 0,
    b: 4,
    at: 0,
    cargo: [-1, 0],
  };
  sim.shipPlan(badShip, t0);
  assert.ok(badShip.at === 1 || badShip.paused === 1);

  // shipStep loops completed journeys up to cap
  state.fleet!.push(sh);
  sh.end = Date.now() - 500;
  const stepped = sim.shipStep();
  assert.equal(stepped, 1);
  assert.equal(sh.runs, 2);
});

test("buyShip, setFlagship, shipLaunchTrade, and sellShip enforce port rules and update fleet state", () => {
  const { state, ui, logs, sim } = makeHarness();

  // Inland buy rejected
  state.at = 0;
  sim.buyShip(0);
  assert.equal(state.fleet!.length, 0);
  assert.ok(logs.at(-1)?.msg.includes("liman"));

  // Port buy creates flagship first, then trade ship
  state.at = 1;
  sim.buyShip(0);
  assert.equal(state.fleet!.length, 1);
  assert.equal(state.fleet![0].mode, "flagship");

  sim.buyShip(1);
  assert.equal(state.fleet!.length, 2);
  assert.equal(state.fleet![1].mode, "trade");

  // Same-port launch rejected
  ui.shipA = 1;
  ui.shipB = 1;
  sim.shipLaunchTrade(1);
  assert.ok(logs.at(-1)?.msg.includes("farklı"));

  // Valid trade route reassignment
  ui.shipA = 1;
  ui.shipB = 3;
  sim.shipLaunchTrade(1);
  assert.equal(state.fleet![1].a, 1);
  assert.equal(state.fleet![1].b, 3);
  assert.deepEqual(state.fleet![1].path, [1, 2, 3]);

  // Flagship switch & sell
  sim.setFlagship(1);
  assert.equal(state.fleet![1].mode, "flagship");
  assert.equal(state.fleet![0].mode, "trade");

  const goldBeforeSell = state.gold;
  sim.sellShip(1);
  assert.equal(state.fleet!.length, 1);
  assert.ok(state.gold > goldBeforeSell);
});

test("fleetTab surfaces ship role labels and port concession discount savings", () => {
  const { state, sim } = makeHarness();
  state.at = 1; // Antalya port
  state.ports = { 1: 2 };
  sim.buyShip(0);
  // Damage hull so repair button & savings appear
  state.fleet![0].hull = 60;

  const html = sim.fleetTab();
  assert.ok(html.includes("Hızlı Kurye"), "Expected flagship role label");
  assert.ok(html.includes("Muhafızlı Ticaret"), "Expected shipyard role label");
  assert.ok(html.includes("Ağır Yük Kalyonu"), "Expected galleon role label");
  assert.ok(html.includes("port-sav-bar"), "Expected port savings banner");
  assert.ok(html.includes("Vergi -%"), "Expected tax discount badge");
  assert.ok(html.includes("Onarım -%"), "Expected repair discount badge");
  assert.ok(html.includes("İmtiyaz tasarrufu"), "Expected repair button savings tooltip");
  assert.ok(html.includes("Liman vergi indirimi"), "Expected route preview tax discount note");
});

