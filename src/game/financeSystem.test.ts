import assert from "node:assert/strict";
import test from "node:test";
import { createFinanceSystem } from "./financeSystem.ts";
import { TY } from "./worldData.ts";
import type { City, FinanceDependencies, GameState, Good, StateInfo, TaxInfo } from "./types.ts";

function makeFinanceHarness(startDay = 1) {
  let curDay = startDay;
  const cities: City[] = [
    { n: "Konya", st: "seljuk", m: [1, 1] },
    { n: "Nikosia", st: "cyprus", m: [1, 1] },
    { n: "Kandiye", st: "venice", m: [1, 1] },
  ];
  const goods: Good[] = [
    ["Buğday", "🌾", 30, 0],
    ["İpek", "🧵", 200, 0],
  ];
  const states: Record<string, StateInfo> = {
    seljuk: { n: "Anadolu Selçuklu", sn: "Selçuklu" },
    cyprus: { n: "Kıbrıs Krallığı", sn: "Kıbrıs" },
    venice: { n: "Venedik", sn: "Venedik" },
  };
  const taxs: Record<string, TaxInfo> = {
    seljuk: { n: "Bac-ı Pazar", r: 0.08, lx: 0 },
    cyprus: { n: "Commerciarium", r: 0.06, lx: 0 },
    venice: { n: "Dazio", r: 0.07, lx: 0.02 },
  };
  const state: GameState = {
    gold: 2000,
    at: 0,
    inv: [5, 0],
    avg: [30, 0],
    dr: [[1, 1], [1, 1], [1, 1]],
    stock: [[10, 10], [10, 10], [10, 10]],
    iqta: {},
    vol: {},
    ks: [0, 0, 0],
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
    rep: 40,
  };
  const logs: Array<{ msg: string; tone?: string }> = [];

  const deps: FinanceDependencies = {
    getState: () => state,
    C: cities,
    G: goods,
    STATES: states,
    TAXS: taxs,
    ctDg: () => 0,
    taxSt: (k) => taxs[k].r,
    rl: () => 1,
    beep: () => {},
    save: () => {},
    render: () => {},
    setLog: (msg, tone) => { logs.push({ msg, tone }); },
    day: () => curDay,
    nw: () => state.gold + 1000,
    TY,
    rnd: () => 0,
  };

  return {
    state,
    logs,
    sys: createFinanceSystem(deps),
    setDay: (d: number) => { curDay = d; },
  };
}

test("loanTake, loanPay, and overdue foreclosure handle mudarabah vs faiz rules without negative gold", () => {
  const { state, logs, sys, setDay } = makeFinanceHarness(1);

  // Konya (seljuk) uses mudarabah (+15% partnership markup)
  assert.equal(sys.loanType(0), "mud");
  assert.equal(sys.loanType(1), "faiz");

  sys.loanTake(500);
  assert.equal(state.gold, 2500);
  assert.equal(state.loan?.t, "mud");
  assert.equal(state.loan?.a, 575);

  // Switching to Christian city cannot mix faiz into active mud loan
  state.at = 1;
  sys.loanTake(200);
  assert.equal(state.loan?.a, 575);
  assert.ok(logs.at(-1)?.msg.includes("kapat"));

  // Partial and full pay
  sys.loanPay(275);
  assert.equal(state.loan?.a, 300);
  sys.loanPay(-1);
  assert.equal(state.loan, null);
  assert.equal(state.loanPaid, 1);

  // Overdue foreclosure triggers at day > due + 16 and blocks new credit for 16 days
  sys.loanTake(400);
  const currentLoan = (): { a: number; due: number; t: string } | null | undefined => state.loan;
  const activeLoan = currentLoan();
  assert.ok(activeLoan);
  state.gold = 50; // less than loan balance, forces inventory seizure too
  setDay(activeLoan.due + 17);
  sys.loanDay();
  assert.equal(currentLoan(), null);
  assert.equal(state.gold, 0);
  assert.ok(state.inv[0] < 5);
  assert.ok(state.noLoan > state.gold);

  // Attempt to borrow during noLoan ban is blocked
  const gBefore = state.gold;
  sys.loanTake(300);
  assert.equal(state.gold, gBefore);
  assert.ok(logs.at(-1)?.msg.includes("kredi vermiyor"));
});

test("diplomacy gifts, waqf construction, smuggling risk, and tefeci lifecycle work reliably", () => {
  const { state, logs, sys, setDay } = makeFinanceHarness(1);

  // Diplomacy tier increments from 0 -> 1 after 3 gifts (36 >= 30)
  assert.equal(sys.dipTier("seljuk"), 0);
  sys.dipGift("seljuk");
  sys.dipGift("seljuk");
  sys.dipGift("seljuk");
  assert.equal(sys.dipV("seljuk"), 36);
  assert.equal(sys.dipTier("seljuk"), 1);

  // SmugNet reduces smuggling risk by 40% while respecting >= 0.03 floor
  const baseRisk = sys.smugRisk(2);
  sys.buySmugNet();
  assert.equal(state.smugNet, 1);
  assert.ok(sys.smugRisk(2) < baseRisk);

  // Waqf builds once per city & type and increases diplomacy/rep
  state.gold = 5000;
  sys.vkBuild(0);
  assert.equal(state.vk.length, 1);
  sys.vkBuild(0); // duplicate rejected
  assert.equal(state.vk.length, 1);
  assert.ok(logs.at(-1)?.msg.includes("zaten"));

  // Tefeci borrow + raid on overdue > 4 days
  sys.tefTake(500);
  assert.ok(state.tef && state.tef.a === 575);
  setDay(state.tef.due + 5);
  sys.tefDay();
  assert.equal(state.tef, null);
  assert.ok(state.gold >= 0);

  // Tefeci lend & collect (mock random < 0.20 busted vs >= 0.20 paid cleanly via deterministic Math.random stub)
  state.gold = 2000;
  const origRandom = Math.random;
  try {
    Math.random = () => 0.5;
    sys.tefLend(1000);
    assert.equal(state.tefOut.length, 1);
    setDay(state.tefOut[0].due);
    sys.tefDay();
    assert.equal(state.tefOut[0].done, 1);
    assert.equal(state.tefOut[0].busted, 0);
    const goldBeforeCollect = state.gold;
    sys.tefCollect(0);
    assert.equal(state.tefOut.length, 0);
    assert.ok(state.gold > goldBeforeCollect);
  } finally {
    Math.random = origRandom;
  }
});

test("dipPerk reflects reputation tiers and active war in Turkish modifier text", () => {
  const { state, sys } = makeFinanceHarness(1);

  state.dip.seljuk = 0;
  const hostile = sys.dipPerk("seljuk", false);
  assert.equal(hostile.tier, -1);
  assert.equal(hostile.tone, "bad");
  assert.ok(hostile.perkText.includes("Gümrük +%"));
  assert.ok(hostile.perkText.includes("Risk +%"));

  state.dip.seljuk = 20;
  const neutral = sys.dipPerk("seljuk", false);
  assert.equal(neutral.tier, 0);
  assert.equal(neutral.taxDiscount, 0);

  state.dip.seljuk = 36;
  const friend = sys.dipPerk("seljuk", false);
  assert.equal(friend.tier, 1);
  assert.ok(friend.perkText.includes("Gümrük -%"));

  state.dip.seljuk = 60;
  const ally = sys.dipPerk("seljuk", false);
  assert.equal(ally.tier, 2);
  assert.ok(ally.taxDiscount >= 0.03);
  assert.ok(ally.profitMult > 1);

  state.dip.seljuk = 92;
  const brotherWar = sys.dipPerk("seljuk", true);
  assert.equal(brotherWar.tier, 3);
  assert.equal(brotherWar.tone, "bad");
  assert.ok(brotherWar.label.includes("Savaş"));
  assert.ok(brotherWar.perkText.includes("kıtlık primi"));
});

