export interface SeenEntry {
  p: number;
  b: number;
  t: number;
}

export interface SmartCargoPlan {
  goodIdx: number;
  targetCityIdx: number;
  qty: number;
  unitBuy: number;
  unitSell: number;
  totalCost: number;
  estProfit: number;
  unitProfit: number;
}

export interface SmartCargoParams {
  at: number;
  gold: number;
  freeCap: number;
  cityCount: number;
  goodCount: number;
  buyPrices: number[];
  stock: number[];
  seen: Record<string, SeenEntry | undefined>;
  baseMults: number[][];
  basePrices: number[];
  taxEstimate?: number;
  alc?: boolean[];
  mus?: boolean[];
}

export function computeSmartCargoPlan(params: SmartCargoParams): SmartCargoPlan | null {
  const {
    at,
    gold,
    freeCap,
    cityCount,
    goodCount,
    buyPrices,
    stock,
    seen,
    baseMults,
    basePrices,
    taxEstimate = 0.08,
    alc: alcArr,
    mus: musArr,
  } = params;

  if (freeCap <= 0 || gold <= 0) return null;

  let best: SmartCargoPlan | null = null;

  for (let gi = 0; gi < goodCount; gi++) {
    const unitBuy = buyPrices[gi] || 0;
    const availStock = stock[gi] ?? freeCap;
    if (unitBuy <= 0 || availStock <= 0) continue;

    const qty = Math.min(freeCap, availStock, Math.floor(gold / unitBuy));
    if (qty <= 0) continue;

    for (let ci = 0; ci < cityCount; ci++) {
      if (ci === at || (alcArr && alcArr[gi] && musArr && musArr[ci])) continue;
      const sn = seen[`${ci}-${gi}`];
      let unitSell = sn ? sn.p : 0;
      let usedEstimate = false;

      if (!sn) {
        const mult = (baseMults[ci] && baseMults[ci][gi]) || 1;
        // Only infer unseen city upside if local buy is clearly cheaper than distant baseline
        if (mult >= 1.18) {
          unitSell = Math.floor((basePrices[gi] || unitBuy) * mult * 0.92 * (1 - taxEstimate));
          usedEstimate = true;
        }
      }

      if (unitSell <= unitBuy) continue;
      const unitProfit = unitSell - unitBuy;
      // Slightly discount speculative unseen city estimates so known markets take priority
      const weightedProfit = unitProfit * qty * (usedEstimate ? 0.72 : 1);
      const rawProfit = unitProfit * qty;

      if (rawProfit < 20) continue;
      if (!best || weightedProfit > best.estProfit * (seen[`${best.targetCityIdx}-${best.goodIdx}`] ? 1 : 0.72)) {
        best = {
          goodIdx: gi,
          targetCityIdx: ci,
          qty,
          unitBuy,
          unitSell,
          totalCost: qty * unitBuy,
          estProfit: Math.round(rawProfit),
          unitProfit: Math.round(unitProfit),
        };
      }
    }
  }

  return best;
}

export interface CityArbitrageLead {
  goodIdx: number;
  qty: number;
  unitProfit: number;
  totalProfit: number;
  targetSell: number;
}

export interface CityArbitrageReport {
  sellLeads: CityArbitrageLead[];
  totalHoldProfit: number;
  bestBuyLead: {
    goodIdx: number;
    qty: number;
    unitBuy: number;
    targetSell: number;
    unitProfit: number;
    totalProfit: number;
  } | null;
}

export function evaluateCityArbitrage(params: {
  fromCityIdx: number;
  targetCityIdx: number;
  inv: number[];
  avg: number[];
  gold: number;
  freeCap: number;
  fromBuyPrices: number[];
  fromStock: number[];
  seen: Record<string, SeenEntry | undefined>;
}): CityArbitrageReport {
  const {
    fromCityIdx,
    targetCityIdx,
    inv,
    avg,
    gold,
    freeCap,
    fromBuyPrices,
    fromStock,
    seen,
  } = params;

  if (fromCityIdx === targetCityIdx) {
    return { sellLeads: [], totalHoldProfit: 0, bestBuyLead: null };
  }

  const sellLeads: CityArbitrageLead[] = [];
  let totalHoldProfit = 0;

  for (let gi = 0; gi < inv.length; gi++) {
    const q = inv[gi] || 0;
    if (q <= 0) continue;
    const sn = seen[`${targetCityIdx}-${gi}`];
    if (!sn) continue;
    const unitProfit = Math.round(sn.p - (avg[gi] || 0));
    if (unitProfit > 0) {
      const totalProfit = Math.round(unitProfit * q);
      totalHoldProfit += totalProfit;
      sellLeads.push({
        goodIdx: gi,
        qty: q,
        unitProfit,
        totalProfit,
        targetSell: sn.p,
      });
    }
  }

  sellLeads.sort((a, b) => b.totalProfit - a.totalProfit);

  let bestBuyLead: CityArbitrageReport['bestBuyLead'] = null;
  if (freeCap > 0 && gold > 0) {
    for (let gi = 0; gi < fromBuyPrices.length; gi++) {
      const unitBuy = fromBuyPrices[gi] || 0;
      const stk = fromStock[gi] ?? freeCap;
      if (unitBuy <= 0 || stk <= 0) continue;
      const qty = Math.min(freeCap, stk, Math.floor(gold / unitBuy));
      if (qty <= 0) continue;
      const sn = seen[`${targetCityIdx}-${gi}`];
      if (!sn) continue;
      const unitProfit = Math.round(sn.p - unitBuy);
      if (unitProfit <= 0) continue;
      const totalProfit = Math.round(unitProfit * qty);
      if (!bestBuyLead || totalProfit > bestBuyLead.totalProfit) {
        bestBuyLead = {
          goodIdx: gi,
          qty,
          unitBuy,
          targetSell: sn.p,
          unitProfit,
          totalProfit,
        };
      }
    }
  }

  return {
    sellLeads,
    totalHoldProfit,
    bestBuyLead,
  };
}

export interface CargoManifestEntry {
  goodIdx: number;
  qty: number;
  avgCost: number;
  localSell: number;
  localDiff: number;
  bestCityIdx: number | null;
  bestSell: number;
  bestUnitGain: number;
}

export function buildCargoManifest(params: {
  at: number;
  inv: number[];
  avg: number[];
  localSellPrices: number[];
  cityCount: number;
  seen: Record<string, SeenEntry | undefined>;
  alc?: boolean[];
  mus?: boolean[];
}): CargoManifestEntry[] {
  const { at, inv, avg, localSellPrices, cityCount, seen, alc: alcArr, mus: musArr } = params;
  const rows: CargoManifestEntry[] = [];

  for (let gi = 0; gi < inv.length; gi++) {
    const qty = inv[gi] || 0;
    if (qty <= 0) continue;
    const avgCost = avg[gi] || 0;
    const localSell = localSellPrices[gi] || 0;
    const localDiff = Math.round(localSell - avgCost);

    let bestCityIdx: number | null = null;
    let bestSell = localSell;
    for (let ci = 0; ci < cityCount; ci++) {
      if (ci === at || (alcArr && alcArr[gi] && musArr && musArr[ci])) continue;
      const sn = seen[`${ci}-${gi}`];
      if (sn && sn.p > bestSell) {
        bestSell = sn.p;
        bestCityIdx = ci;
      }
    }

    rows.push({
      goodIdx: gi,
      qty,
      avgCost: Math.round(avgCost),
      localSell,
      localDiff,
      bestCityIdx,
      bestSell,
      bestUnitGain: Math.round(bestSell - avgCost),
    });
  }

  rows.sort((a, b) => b.qty * b.bestUnitGain - a.qty * a.bestUnitGain);
  return rows;
}

export interface DynastyGrade {
  tier: 'S' | 'A' | 'B' | 'C' | 'D';
  title: string;
  score: number;
}

export function computeDynastyGrade(params: {
  netWorth: number;
  profit: number;
  trips: number;
  seenCities: number;
  legacyPoints: number;
  waqfCount: number;
}): DynastyGrade {
  const score = Math.round(
    Math.max(0, params.netWorth) / 120 +
      Math.max(0, params.profit) / 180 +
      params.trips * 12 +
      params.seenCities * 10 +
      params.legacyPoints * 45 +
      params.waqfCount * 60,
  );

  if (score >= 1600) return { tier: 'S', title: 'Baş Bezîrgân', score };
  if (score >= 850) return { tier: 'A', title: 'Sultanî Hâce', score };
  if (score >= 420) return { tier: 'B', title: 'Usta Ahi', score };
  if (score >= 160) return { tier: 'C', title: 'Kervan Başı', score };
  return { tier: 'D', title: 'Yolcu Tüccar', score };
}
