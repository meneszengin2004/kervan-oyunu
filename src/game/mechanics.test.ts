import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCargoManifest,
  computeDynastyGrade,
  computeSmartCargoPlan,
  evaluateCityArbitrage,
} from './mechanics.ts';

test('computeSmartCargoPlan picks highest guaranteed known arbitrage trade within budget & capacity', () => {
  const plan = computeSmartCargoPlan({
    at: 0,
    gold: 1000,
    freeCap: 8,
    cityCount: 3,
    goodCount: 3,
    buyPrices: [100, 200, 80],
    stock: [10, 4, 15],
    seen: {
      '1-0': { p: 135, b: 120, t: 1000 }, // +35/unit * 8 = +280
      '2-1': { p: 310, b: 280, t: 1000 }, // +110/unit * 4 = +440
      '2-2': { p: 90, b: 85, t: 1000 }, // +10/unit * 8 = +80
    },
    baseMults: [
      [1, 1, 1],
      [1.2, 1, 1],
      [1, 1.3, 1],
    ],
    basePrices: [100, 200, 80],
  });

  assert.ok(plan);
  assert.equal(plan.goodIdx, 1);
  assert.equal(plan.targetCityIdx, 2);
  assert.equal(plan.qty, 4);
  assert.equal(plan.totalCost, 800);
  assert.equal(plan.estProfit, 440);
});

test('computeSmartCargoPlan respects free capacity 0 or insufficient gold', () => {
  assert.equal(
    computeSmartCargoPlan({
      at: 0,
      gold: 5000,
      freeCap: 0,
      cityCount: 2,
      goodCount: 1,
      buyPrices: [50],
      stock: [10],
      seen: { '1-0': { p: 120, b: 100, t: 1 } },
      baseMults: [[1], [1.4]],
      basePrices: [50],
    }),
    null,
  );
});

test('evaluateCityArbitrage computes held inventory sell profit and best buy-to-bring lead', () => {
  const report = evaluateCityArbitrage({
    fromCityIdx: 0,
    targetCityIdx: 2,
    inv: [5, 2, 0],
    avg: [90, 210, 0],
    gold: 600,
    freeCap: 6,
    fromBuyPrices: [95, 190, 50],
    fromStock: [10, 10, 10],
    seen: {
      '2-0': { p: 140, b: 130, t: 1 }, // carried gain: +50 * 5 = +250
      '2-1': { p: 180, b: 170, t: 1 }, // loss vs 210 avg -> skipped
      '2-2': { p: 110, b: 95, t: 1 }, // buy 6 @ 50 = 300, sell @ 110 -> +360
    },
  });

  assert.equal(report.totalHoldProfit, 250);
  assert.equal(report.sellLeads.length, 1);
  assert.equal(report.sellLeads[0].goodIdx, 0);
  assert.ok(report.bestBuyLead);
  assert.equal(report.bestBuyLead.goodIdx, 2);
  assert.equal(report.bestBuyLead.qty, 6);
  assert.equal(report.bestBuyLead.totalProfit, 360);
});

test('buildCargoManifest ranks carried cargo and highlights best known market', () => {
  const manifest = buildCargoManifest({
    at: 0,
    inv: [3, 0, 5],
    avg: [100, 0, 40],
    localSellPrices: [95, 50, 42],
    cityCount: 3,
    seen: {
      '1-0': { p: 150, b: 140, t: 1 },
      '2-2': { p: 75, b: 68, t: 1 },
    },
  });

  assert.equal(manifest.length, 2);
  assert.equal(manifest[0].goodIdx, 2); // 5 * 35 = 175 > 3 * 50 = 150
  assert.equal(manifest[0].bestCityIdx, 2);
  assert.equal(manifest[1].goodIdx, 0);
  assert.equal(manifest[1].bestCityIdx, 1);
});

test('computeDynastyGrade assigns historical Seljuk rank tiers cleanly', () => {
  const top = computeDynastyGrade({
    netWorth: 180000,
    profit: 95000,
    trips: 45,
    seenCities: 65,
    legacyPoints: 10,
    waqfCount: 4,
  });
  assert.equal(top.tier, 'S');
  assert.equal(top.title, 'Baş Bezîrgân');

  const starter = computeDynastyGrade({
    netWorth: 500,
    profit: 0,
    trips: 0,
    seenCities: 1,
    legacyPoints: 0,
    waqfCount: 0,
  });
  assert.equal(starter.tier, 'D');
});
