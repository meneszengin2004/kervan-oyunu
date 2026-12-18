import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCargoManifest,
  computeDynastyGrade,
  computeSmartCargoPlan,
  evaluateCityArbitrage,
  SHIP_TYPES,
  portConcessionCost,
  portConcessionDaily,
  portRepairDiscount,
  portTaxDiscount,
  shipBuildCost,
  shipRepairCost,
  computeShipEffectiveCap,
  computeShipSpeedMult,
  PROPERTY_TYPES,
  warehouseCost,
  warehouseCap,
  warehouseDailyUpkeep,
  computePropertyDailyRent,
  isCaravanseraiCorridorEdge,
  countCorridorEdges,
  computeGameDate,
  isInvestmentUnlocked,
  rankQuickDispatchTargets,
  computePortConcessionSavings,
  CARAVAN_PRESETS,
  resolveCaravanPreset,
} from './mechanics.ts';
import { computePerishableSpoilageRisk } from './goods.ts';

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

test('computeSmartCargoPlan respects free capacity 0, insufficient gold, or zero stock', () => {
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

  // freeCap > 0 and stock > 0, but gold cannot afford even 1 unit of cheapest good
  assert.equal(
    computeSmartCargoPlan({
      at: 0,
      gold: 49,
      freeCap: 5,
      cityCount: 2,
      goodCount: 2,
      buyPrices: [50, 120],
      stock: [10, 10],
      seen: { '1-0': { p: 120, b: 100, t: 1 }, '1-1': { p: 250, b: 220, t: 1 } },
      baseMults: [
        [1, 1],
        [1.4, 1.4],
      ],
      basePrices: [50, 120],
    }),
    null,
  );

  // Profitable goods have 0 stock -> must return null instead of qty: 0
  assert.equal(
    computeSmartCargoPlan({
      at: 0,
      gold: 5000,
      freeCap: 5,
      cityCount: 2,
      goodCount: 1,
      buyPrices: [50],
      stock: [0],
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
  assert.equal(starter.title, 'Yolcu Tüccar');
});

test('computeSmartCargoPlan handles empty seen estimation, gold-capped partial buys, and unprofitable markets', () => {
  // Empty seen uses baseMults (>= 1.18) and basePrices estimation
  const speculative = computeSmartCargoPlan({
    at: 0,
    gold: 1000,
    freeCap: 5,
    cityCount: 2,
    goodCount: 1,
    buyPrices: [100],
    stock: [10],
    seen: {},
    baseMults: [[1], [1.4]],
    basePrices: [100],
  });
  assert.ok(speculative);
  assert.equal(speculative.goodIdx, 0);
  assert.equal(speculative.targetCityIdx, 1);
  assert.equal(speculative.qty, 5);
  assert.equal(speculative.unitSell, 118); // floor(100 * 1.4 * 0.92 * 0.92)
  assert.equal(speculative.estProfit, 90);

  // Budget caps qty below both freeCap and stock
  const partial = computeSmartCargoPlan({
    at: 0,
    gold: 350,
    freeCap: 10,
    cityCount: 2,
    goodCount: 1,
    buyPrices: [100],
    stock: [10],
    seen: { '1-0': { p: 140, b: 130, t: 1 } },
    baseMults: [[1], [1]],
    basePrices: [100],
  });
  assert.ok(partial);
  assert.equal(partial.qty, 3);
  assert.equal(partial.totalCost, 300);
  assert.equal(partial.estProfit, 120);

  // All options unprofitable -> null
  const lossOnly = computeSmartCargoPlan({
    at: 0,
    gold: 1000,
    freeCap: 5,
    cityCount: 2,
    goodCount: 1,
    buyPrices: [100],
    stock: [10],
    seen: { '1-0': { p: 90, b: 85, t: 1 } },
    baseMults: [[1], [1.1]],
    basePrices: [100],
  });
  assert.equal(lossOnly, null);
});

test('evaluateCityArbitrage handles missing seen data and unprofitable target prices', () => {
  const noSeen = evaluateCityArbitrage({
    fromCityIdx: 0,
    targetCityIdx: 1,
    inv: [4, 2],
    avg: [80, 120],
    gold: 1000,
    freeCap: 5,
    fromBuyPrices: [70, 110],
    fromStock: [10, 10],
    seen: { '2-0': { p: 200, b: 180, t: 1 } },
  });
  assert.equal(noSeen.totalHoldProfit, 0);
  assert.deepEqual(noSeen.sellLeads, []);
  assert.equal(noSeen.bestBuyLead, null);

  const unprofitable = evaluateCityArbitrage({
    fromCityIdx: 0,
    targetCityIdx: 1,
    inv: [4],
    avg: [150],
    gold: 1000,
    freeCap: 5,
    fromBuyPrices: [100],
    fromStock: [10],
    seen: { '1-0': { p: 95, b: 90, t: 1 } },
  });
  assert.equal(unprofitable.totalHoldProfit, 0);
  assert.deepEqual(unprofitable.sellLeads, []);
  assert.equal(unprofitable.bestBuyLead, null);
});

test('buildCargoManifest handles empty inventory, local best price, and loss-only cargo', () => {
  const empty = buildCargoManifest({
    at: 0,
    inv: [0, 0, 0],
    avg: [100, 50, 80],
    localSellPrices: [120, 60, 90],
    cityCount: 3,
    seen: { '1-0': { p: 150, b: 140, t: 1 } },
  });
  assert.deepEqual(empty, []);

  const localBestAndLoss = buildCargoManifest({
    at: 0,
    inv: [4, 3],
    avg: [100, 200],
    localSellPrices: [150, 160],
    cityCount: 3,
    seen: {
      '1-0': { p: 130, b: 120, t: 1 },
      '2-0': { p: 140, b: 130, t: 1 },
      '1-1': { p: 155, b: 145, t: 1 },
      '2-1': { p: 150, b: 140, t: 1 },
    },
  });
  assert.equal(localBestAndLoss.length, 2);
  assert.equal(localBestAndLoss[0].goodIdx, 0);
  assert.equal(localBestAndLoss[0].bestCityIdx, null);
  assert.equal(localBestAndLoss[0].bestSell, 150);
  assert.equal(localBestAndLoss[0].bestUnitGain, 50);

  assert.equal(localBestAndLoss[1].goodIdx, 1);
  assert.equal(localBestAndLoss[1].bestCityIdx, null);
  assert.equal(localBestAndLoss[1].localDiff, -40);
  assert.equal(localBestAndLoss[1].bestUnitGain, -40);
});

test('computeDynastyGrade covers all intermediate tiers and exact score thresholds', () => {
  const gradeAt = (score: number) =>
    computeDynastyGrade({
      netWorth: score * 120,
      profit: 0,
      trips: 0,
      seenCities: 0,
      legacyPoints: 0,
      waqfCount: 0,
    });

  const cases: Array<[number, 'D' | 'C' | 'B' | 'A' | 'S', string]> = [
    [159, 'D', 'Yolcu Tüccar'],
    [160, 'C', 'Kervan Başı'],
    [419, 'C', 'Kervan Başı'],
    [420, 'B', 'Usta Ahi'],
    [849, 'B', 'Usta Ahi'],
    [850, 'A', 'Sultanî Hâce'],
    [1599, 'A', 'Sultanî Hâce'],
    [1600, 'S', 'Baş Bezîrgân'],
  ];

  for (const [score, tier, title] of cases) {
    const res = gradeAt(score);
    assert.equal(res.score, score);
    assert.equal(res.tier, tier, `score ${score} should be tier ${tier}`);
    assert.equal(res.title, title, `score ${score} should have title ${title}`);
  }
});

test('port concession costs, daily harbor income, and discounts scale cleanly', () => {
  assert.ok(portConcessionCost(true, 0) > portConcessionCost(false, 0));
  assert.ok(portConcessionCost(false, 2) > portConcessionCost(false, 1));
  assert.equal(portConcessionDaily(true, 0), 0);
  assert.ok(portConcessionDaily(true, 3) > portConcessionDaily(false, 3));
  assert.equal(portRepairDiscount(0), 0);
  assert.equal(portRepairDiscount(3), 0.75);
  assert.equal(portTaxDiscount(0), 0);
  assert.equal(portTaxDiscount(3), 0.1);
});

test('shipyard build/repair costs and hull-based fleet capacity/speed behave deterministically', () => {
  assert.equal(SHIP_TYPES.length, 3);
  assert.ok(shipBuildCost(1, 3) < shipBuildCost(1, 0));
  assert.equal(shipRepairCost(0, 100, 100, 0), 0);
  assert.ok(shipRepairCost(1, 50, 140, 3) < shipRepairCost(1, 50, 140, 0));

  assert.equal(computeShipEffectiveCap(1, 100), 110);
  assert.equal(computeShipEffectiveCap(1, 30), 88);
  assert.equal(computeShipEffectiveCap(1, 0), 55);

  const healthyFast = computeShipSpeedMult(1, 120, false);
  const damagedSlow = computeShipSpeedMult(1, 30, false);
  const tersaneFast = computeShipSpeedMult(1, 120, true);
  assert.ok(damagedSlow > healthyFast);
  assert.ok(tersaneFast < healthyFast);
});

test('warehouse levels and property dynamic rents respond to city capacity and world events', () => {
  assert.equal(warehouseCost(0), 750);
  assert.equal(warehouseCost(3), 0);
  assert.equal(warehouseCap(2), 90);
  assert.equal(warehouseDailyUpkeep(3), 45);
  assert.equal(PROPERTY_TYPES.length, 3);

  const normalRent = computePropertyDailyRent({
    typeIdx: 0,
    cityProdCap: 1.0,
    hasGoodEvent: false,
    hasBadEvent: false,
    isWar: false,
    seasonIdx: 0,
  });
  const festivalRent = computePropertyDailyRent({
    typeIdx: 0,
    cityProdCap: 1.25,
    hasGoodEvent: true,
    hasBadEvent: false,
    isWar: false,
    seasonIdx: 1,
  });
  const siegeRent = computePropertyDailyRent({
    typeIdx: 0,
    cityProdCap: 1.0,
    hasGoodEvent: false,
    hasBadEvent: true,
    isWar: true,
    seasonIdx: 0,
  });
  const farmWinterRent = computePropertyDailyRent({
    typeIdx: 2,
    cityProdCap: 1.0,
    hasGoodEvent: false,
    hasBadEvent: false,
    isWar: true,
    seasonIdx: 3,
  });

  assert.ok(festivalRent > normalRent);
  assert.ok(siegeRent < normalRent);
  assert.ok(farmWinterRent > 140);
});

test('caravanserai corridor edges require consecutive inns along a route', () => {
  assert.equal(isCaravanseraiCorridorEdge(1, 1), true);
  assert.equal(isCaravanseraiCorridorEdge(2, 0), false);
  const hanLevels = [1, 2, 0, 1, 1];
  assert.equal(countCorridorEdges([0, 1, 2, 3, 4], hanLevels), 2);
});

test('computeGameDate formats day, month, year and seasons at 360 days/year pace', () => {
  const d1 = computeGameDate(1, 1229);
  assert.equal(d1.formatted, '1 Mart 1229');
  assert.equal(d1.seasonIdx, 0);

  const d31 = computeGameDate(31, 1229);
  assert.equal(d31.formatted, '1 Nisan 1229');
  assert.equal(d31.seasonIdx, 0);

  const d91 = computeGameDate(91, 1229);
  assert.equal(d91.formatted, '1 Haziran 1229');
  assert.equal(d91.seasonIdx, 1);

  const d301 = computeGameDate(301, 1229);
  assert.equal(d301.formatted, '1 Ocak 1230');
  assert.equal(d301.seasonIdx, 3);
});

test('rankQuickDispatchTargets prioritizes reachable profitable cities and respects alcohol bans', () => {
  const routes: Record<number, { path: number[]; secs: number; risk: number; hasSea: boolean }> = {
    1: { path: [0, 1], secs: 15, risk: 0.08, hasSea: false },
    2: { path: [0, 2], secs: 45, risk: 0.25, hasSea: false },
    3: { path: [0, 3], secs: 12, risk: 0.05, hasSea: false },
  };
  const targets = rankQuickDispatchTargets({
    fromCityIdx: 0,
    cityCount: 4,
    inv: [0, 5, 4], // good 1 = non-alcohol, good 2 = alcohol
    avg: [0, 100, 80],
    basePrices: [50, 100, 80],
    baseMults: [
      [1, 1, 1],
      [1, 1.35, 0.9],
      [1, 1.5, 1.4],
      [1, 0.8, 1.6],
    ],
    seen: {
      '1-1': { p: 145, b: 130, t: 1 }, // +225 in 15s (low risk)
      '2-1': { p: 150, b: 140, t: 1 }, // +250 in 45s (higher risk & slower)
    },
    alc: [false, false, true],
    mus: [true, false, true, true],
    findRoute: (_from, to) => routes[to],
    maxTargets: 3,
  });

  assert.equal(targets.length, 3);
  // City 1 beats City 2 due to better profit/time/risk ratio even though City 2 has slightly higher gross profit
  assert.equal(targets[0].cityIdx, 1);
  assert.equal(targets[0].known, true);
  assert.ok(targets[0].estProfit > 0);
  // City 3 is Muslim so alcohol good 2 is excluded from profit calculation (only good 1 counts, losing money)
  const city3 = targets.find((t) => t.cityIdx === 3);
  assert.ok(city3);
  assert.ok(city3.estProfit < 0);
});

test('isInvestmentUnlocked enforces level milestones while preserving existing saves with owned assets', () => {
  assert.equal(isInvestmentUnlocked(1, 1, 0), true);
  assert.equal(isInvestmentUnlocked(3, 1, 0), false);
  assert.equal(isInvestmentUnlocked(3, 2, 0), false);
  assert.equal(isInvestmentUnlocked(3, 3, 0), true);
  assert.equal(isInvestmentUnlocked(5, 4, 0), false);
  assert.equal(isInvestmentUnlocked(5, 5, 0), true);
  // Existing saves that already own items remain accessible even at lower levels
  assert.equal(isInvestmentUnlocked(5, 1, 1), true);
  assert.equal(isInvestmentUnlocked(3, 2, 2), true);
});

test('SHIP_TYPES expose Turkish role labels and computePortConcessionSavings reflects concession tiers', () => {
  assert.equal(SHIP_TYPES.length, 3);
  for (const st of SHIP_TYPES) {
    assert.ok(st.role && st.role.length > 0);
  }
  assert.equal(SHIP_TYPES[0].role, 'Hızlı Kurye');
  assert.equal(SHIP_TYPES[1].role, 'Muhafızlı Ticaret');
  assert.equal(SHIP_TYPES[2].role, 'Ağır Yük Kalyonu');

  const lv0 = computePortConcessionSavings(0, 1000, 0, 40, 100);
  assert.equal(lv0.taxDiscountPct, 0);
  assert.equal(lv0.repairDiscountPct, 0);
  assert.equal(lv0.buildDiscountPct, 0);
  assert.equal(lv0.estTaxSavings, 0);

  const lv2 = computePortConcessionSavings(2, 1000, 0, 40, 100);
  const lv3 = computePortConcessionSavings(3, 1000, 0, 40, 100);
  assert.ok(lv2.taxDiscountPct > 0 && lv3.taxDiscountPct > lv2.taxDiscountPct);
  assert.ok(lv2.repairDiscountPct > 0 && lv3.repairDiscountPct > lv2.repairDiscountPct);
  assert.ok(lv2.buildDiscountPct > 0 && lv3.buildDiscountPct > lv2.buildDiscountPct);
  assert.ok(lv3.estTaxSavings > lv2.estTaxSavings);
  assert.ok(lv3.estRepairSavings > 0);
  assert.ok(lv3.estBuildSavings > 0);
});

test('CARAVAN_PRESETS and resolveCaravanPreset map all 4 presets and pick closest port', () => {
  assert.equal(CARAVAN_PRESETS.length, 4);
  const dist = (a: number, b: number) => Math.abs(a - b) * 100;

  const safeFood = resolveCaravanPreset('safe_food', 0, [2, 5, 9], dist);
  assert.equal(safeFood.strat, 2);
  assert.equal(safeFood.targetPortIdx, null);

  const silkSpice = resolveCaravanPreset('silk_spice', 0, [2, 5, 9], dist);
  assert.equal(silkSpice.strat, 1);

  const nearPorts = resolveCaravanPreset('near_ports', 4, [1, 5, 9], dist);
  assert.equal(nearPorts.strat, 0);
  assert.equal(nearPorts.targetPortIdx, 5);

  // Skips origin port itself
  const skipOrigin = resolveCaravanPreset('near_ports', 5, [5, 8], dist);
  assert.equal(skipOrigin.targetPortIdx, 8);

  const fallback = resolveCaravanPreset('unknown_id', 0, [1], dist);
  assert.equal(fallback.preset.id, 'balanced');
});

test('computePerishableSpoilageRisk scales by duration, season, salt, and warehouse level', () => {
  const shortTrip = computePerishableSpoilageRisk({ tripSecs: 10, seasonIdx: 1, hasSalt: false });
  assert.equal(shortTrip.chance, 0);
  assert.equal(shortTrip.pct, 0);
  assert.equal(shortTrip.level, 'none');

  const summerLong = computePerishableSpoilageRisk({ tripSecs: 60, seasonIdx: 1, hasSalt: false });
  const springLong = computePerishableSpoilageRisk({ tripSecs: 60, seasonIdx: 0, hasSalt: false });
  const winterLong = computePerishableSpoilageRisk({ tripSecs: 60, seasonIdx: 3, hasSalt: false });
  assert.ok(summerLong.chance > springLong.chance);
  assert.ok(springLong.chance > winterLong.chance);

  const withSalt = computePerishableSpoilageRisk({ tripSecs: 60, seasonIdx: 1, hasSalt: true });
  assert.ok(withSalt.chance < summerLong.chance);

  const remoteWh = computePerishableSpoilageRisk({
    tripSecs: 60,
    seasonIdx: 1,
    hasSalt: false,
    destWarehouseLv: 0,
    ownedWarehouseMaxLv: 2,
  });
  const destWh = computePerishableSpoilageRisk({
    tripSecs: 60,
    seasonIdx: 1,
    hasSalt: false,
    destWarehouseLv: 2,
    ownedWarehouseMaxLv: 2,
  });
  assert.equal(remoteWh.warehouseProtected, false);
  assert.equal(destWh.warehouseProtected, true);
  assert.ok(remoteWh.chance < summerLong.chance);
  assert.ok(destWh.chance < remoteWh.chance);
});


