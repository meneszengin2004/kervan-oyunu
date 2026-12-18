export interface SeenEntry {
  p: number;
  b?: number;
  t?: number;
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
  seen: Record<string, SeenEntry | 1 | undefined>;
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
      const snRaw = seen[`${ci}-${gi}`];
      const sn = typeof snRaw === 'object' && snRaw !== null ? snRaw : undefined;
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
  seen: Record<string, SeenEntry | 1 | undefined>;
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
    const snRaw = seen[`${targetCityIdx}-${gi}`];
    const sn = typeof snRaw === 'object' && snRaw !== null ? snRaw : undefined;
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
      const snRaw = seen[`${targetCityIdx}-${gi}`];
      const sn = typeof snRaw === 'object' && snRaw !== null ? snRaw : undefined;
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
  seen: Record<string, SeenEntry | 1 | undefined>;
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
      const snRaw = seen[`${ci}-${gi}`];
      const sn = typeof snRaw === 'object' && snRaw !== null ? snRaw : undefined;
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

export interface ShipTypeDef {
  id: string;
  name: string;
  role: string;
  emoji: string;
  cap: number;
  speedMult: number;
  price: number;
  upkeep: number;
  maxHull: number;
  riskMult: number;
  desc: string;
}

export const SHIP_TYPES: ShipTypeDef[] = [
  {
    id: 'cektiri',
    name: 'Çektiri',
    role: 'Hızlı Kurye',
    emoji: '⛵',
    cap: 55,
    speedMult: 0.85,
    price: 1400,
    upkeep: 18,
    maxHull: 100,
    riskMult: 0.88,
    desc: 'Çevik kıyı ve ada ticaret teknesi',
  },
  {
    id: 'kadirga',
    name: 'Kadırga',
    role: 'Muhafızlı Ticaret',
    emoji: '🚣',
    cap: 110,
    speedMult: 0.76,
    price: 3200,
    upkeep: 38,
    maxHull: 140,
    riskMult: 0.72,
    desc: 'Kürekli ve yelkenli hızlı Akdeniz ticaret gemisi',
  },
  {
    id: 'kalyon',
    name: 'Kalyon',
    role: 'Ağır Yük Kalyonu',
    emoji: '🚢',
    cap: 200,
    speedMult: 0.86,
    price: 6500,
    upkeep: 70,
    maxHull: 200,
    riskMult: 0.58,
    desc: 'Yüksek tonajlı, korsanlara dayanıklı açık deniz gemisi',
  },
];

export const PORT_MAX = 6;
export const FLEET_MAX = 4;
export const PORT_CONCESSION_NAMES = ['', 'İskele & Palamar', 'Antrepo & Fener', 'Büyük Tersane'] as const;

export function portConcessionCost(isHub: boolean, currentLv: number): number {
  const base = isHub ? 4800 : 3200;
  if (currentLv <= 0) return base;
  if (currentLv === 1) return Math.round(base * 1.9);
  return Math.round(base * 3.2);
}

export function portConcessionDaily(isHub: boolean, lv: number): number {
  if (lv <= 0) return 0;
  const hubBonus = isHub ? 1 : 0;
  if (lv === 1) return 140 + hubBonus * 60;
  if (lv === 2) return 340 + hubBonus * 140;
  return 760 + hubBonus * 290;
}

export function portRepairDiscount(portLv: number): number {
  if (portLv >= 3) return 0.75;
  if (portLv === 2) return 0.4;
  if (portLv === 1) return 0.2;
  return 0;
}

export function portTaxDiscount(portLv: number): number {
  if (portLv >= 3) return 0.1;
  if (portLv === 2) return 0.06;
  if (portLv === 1) return 0.03;
  return 0;
}

export function shipBuildCost(shipTypeIdx: number, portLv: number): number {
  const t = SHIP_TYPES[shipTypeIdx] || SHIP_TYPES[0];
  const disc = portLv >= 3 ? 0.15 : portLv === 2 ? 0.06 : 0;
  return Math.round(t.price * (1 - disc));
}

export function shipRepairCost(shipTypeIdx: number, hull: number, maxHull: number, portLv: number): number {
  const missing = Math.max(0, maxHull - Math.max(0, hull));
  if (missing <= 0) return 0;
  const raw = missing * (3 + shipTypeIdx * 2);
  return Math.max(10, Math.round(raw * (1 - portRepairDiscount(portLv))));
}

export interface PortConcessionSavings {
  portLv: number;
  taxDiscountPct: number;
  repairDiscountPct: number;
  buildDiscountPct: number;
  estTaxSavings: number;
  estRepairSavings: number;
  estBuildSavings: number;
}

export function computePortConcessionSavings(
  portLv: number,
  refTradeValue = 1000,
  shipTypeIdx = 0,
  missingHull = 40,
  maxHull = 100,
): PortConcessionSavings {
  const safeLv = Math.max(0, Math.floor(portLv || 0));
  const taxRate = portTaxDiscount(safeLv);
  const repRate = portRepairDiscount(safeLv);
  const buildRate = safeLv >= 3 ? 0.15 : safeLv === 2 ? 0.06 : 0;
  const baseRepair = shipRepairCost(shipTypeIdx, Math.max(0, maxHull - Math.max(0, missingHull)), maxHull, 0);
  const discRepair = shipRepairCost(shipTypeIdx, Math.max(0, maxHull - Math.max(0, missingHull)), maxHull, safeLv);
  const baseBuild = shipBuildCost(shipTypeIdx, 0);
  const discBuild = shipBuildCost(shipTypeIdx, safeLv);
  return {
    portLv: safeLv,
    taxDiscountPct: Math.round(taxRate * 100),
    repairDiscountPct: Math.round(repRate * 100),
    buildDiscountPct: Math.round(buildRate * 100),
    estTaxSavings: Math.round(Math.max(0, refTradeValue) * taxRate),
    estRepairSavings: Math.max(0, baseRepair - discRepair),
    estBuildSavings: Math.max(0, baseBuild - discBuild),
  };
}

export function computeShipEffectiveCap(shipTypeIdx: number, hull = 100): number {
  const t = SHIP_TYPES[shipTypeIdx] || SHIP_TYPES[0];
  if (hull <= 0) return Math.round(t.cap * 0.5);
  if (hull < 40) return Math.round(t.cap * 0.8);
  return t.cap;
}

export function computeShipSpeedMult(shipTypeIdx: number, hull: number | undefined, hasAnyTersane: boolean): number {
  const t = SHIP_TYPES[shipTypeIdx] || SHIP_TYPES[0];
  const h = hull ?? 100;
  const hullPen = h <= 0 ? 1.35 : h < 40 ? 1.15 : 1;
  const tersaneBoost = hasAnyTersane ? 0.9 : 1;
  return Number((t.speedMult * hullPen * tersaneBoost).toFixed(3));
}

export const WAREHOUSE_MAX = 8;
export const WAREHOUSE_NAMES = ['', 'Küçük Ambar', 'Kâgir Depo', 'Büyük Antrepo'] as const;
export const WAREHOUSE_CAPS = [0, 40, 90, 180] as const;
export const WAREHOUSE_COSTS = [750, 1500, 3000] as const;
export const WAREHOUSE_UPKEEPS = [0, 12, 25, 45] as const;

export function warehouseCost(currentLv: number): number {
  if (currentLv < 0 || currentLv >= 3) return 0;
  return WAREHOUSE_COSTS[currentLv];
}

export function warehouseCap(lv: number): number {
  return WAREHOUSE_CAPS[Math.max(0, Math.min(3, Math.floor(lv)))] || 0;
}

export function warehouseDailyUpkeep(lv: number): number {
  return WAREHOUSE_UPKEEPS[Math.max(0, Math.min(3, Math.floor(lv)))] || 0;
}

export interface PropertyTypeDef {
  id: string;
  name: string;
  emoji: string;
  price: number;
  baseRent: number;
  annualUpkeep: number;
  desc: string;
}

export const PROP_MAX = 10;
export const PROPERTY_TYPES: PropertyTypeDef[] = [
  {
    id: 'bedesten',
    name: 'Bedesten Dükkânı',
    emoji: '🏪',
    price: 2400,
    baseRent: 85,
    annualUpkeep: 120,
    desc: 'Kapalı çarşıda perakende dükkân; barış ve şenlikte kirası artar',
  },
  {
    id: 'boyahane',
    name: 'Boyahane & İşlik',
    emoji: '🧶',
    price: 3800,
    baseRent: 135,
    annualUpkeep: 190,
    desc: 'Üretim kapasitesi yüksek şehirlerde yüksek kira getirir',
  },
  {
    id: 'ciftlik',
    name: 'Çiftlik & Bağ',
    emoji: '🌾',
    price: 5200,
    baseRent: 180,
    annualUpkeep: 260,
    desc: 'Kış ve savaş dönemlerinde bile gıda talebiyle dirençli gelir sağlar',
  },
];

export function computePropertyDailyRent(params: {
  typeIdx: number;
  cityProdCap: number;
  hasGoodEvent: boolean;
  hasBadEvent: boolean;
  isWar: boolean;
  seasonIdx: number;
}): number {
  const def = PROPERTY_TYPES[params.typeIdx] || PROPERTY_TYPES[0];
  let mult = Math.max(0.65, Math.min(1.45, params.cityProdCap || 1));
  if (params.hasGoodEvent) mult *= 1.28;
  if (params.hasBadEvent) mult *= params.typeIdx === 2 ? 0.78 : 0.60;
  if (params.isWar) mult *= params.typeIdx === 2 ? 0.85 : 0.65;
  if (params.seasonIdx === 3 && params.typeIdx === 2) mult *= 1.15;
  if (params.seasonIdx === 1 && params.typeIdx === 0) mult *= 1.10;
  return Math.max(15, Math.round(def.baseRent * mult));
}

export function isCaravanseraiCorridorEdge(hanA: number, hanB: number): boolean {
  return hanA > 0 && hanB > 0;
}

export function countCorridorEdges(path: number[], hanLevels: number[]): number {
  let count = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    if (isCaravanseraiCorridorEdge(hanLevels[a] || 0, hanLevels[b] || 0)) {
      count++;
    }
  }
  return count;
}

export const MONTH_NAMES = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
] as const;

export interface GameDateInfo {
  year: number;
  monthIdx: number;
  monthName: string;
  dayOfMonth: number;
  seasonIdx: 0 | 1 | 2 | 3;
  formatted: string;
}

export function computeGameDate(elapsedDays: number, baseYear = 1229): GameDateInfo {
  const safeDays = Math.max(1, Math.floor(elapsedDays || 1));
  // Start at 1 Mart (monthIdx 2 => 60 days offset from 1 Ocak)
  const absDay = safeDays - 1 + 60;
  const year = baseYear + Math.floor(absDay / 360);
  const dayOfYear = absDay % 360;
  const monthIdx = Math.floor(dayOfYear / 30);
  const dayOfMonth = (dayOfYear % 30) + 1;
  const seasonIdx: 0 | 1 | 2 | 3 =
    monthIdx >= 2 && monthIdx <= 4
      ? 0
      : monthIdx >= 5 && monthIdx <= 7
        ? 1
        : monthIdx >= 8 && monthIdx <= 10
          ? 2
          : 3;
  const monthName = MONTH_NAMES[monthIdx];
  return {
    year,
    monthIdx,
    monthName,
    dayOfMonth,
    seasonIdx,
    formatted: `${dayOfMonth} ${monthName} ${year}`,
  };
}

export interface QuickDispatchTarget {
  cityIdx: number;
  secs: number;
  days: number;
  riskPct: number;
  hasSea: boolean;
  hops: number;
  estProfit: number;
  known: boolean;
  topGoodIdx: number;
  topGoodGain: number;
}

export function rankQuickDispatchTargets(params: {
  fromCityIdx: number;
  cityCount: number;
  inv: number[];
  avg: number[];
  basePrices: number[];
  baseMults: number[][];
  seen: Record<string, SeenEntry | 1 | undefined>;
  alc?: boolean[];
  mus?: boolean[];
  findRoute: (from: number, to: number) => { path: number[]; secs: number; risk: number; hasSea: boolean };
  maxTargets?: number;
  maxSecs?: number;
}): QuickDispatchTarget[] {
  const {
    fromCityIdx,
    cityCount,
    inv,
    avg,
    basePrices,
    baseMults,
    seen,
    alc,
    mus,
    findRoute,
    maxTargets = 3,
    maxSecs = 95,
  } = params;

  const heldGoods: number[] = [];
  for (let gi = 0; gi < inv.length; gi++) {
    if ((inv[gi] || 0) > 0) heldGoods.push(gi);
  }
  if (!heldGoods.length) return [];

  const candidates: Array<QuickDispatchTarget & { score: number }> = [];

  for (let ci = 0; ci < cityCount; ci++) {
    if (ci === fromCityIdx) continue;
    const rt = findRoute(fromCityIdx, ci);
    if (!rt || !Number.isFinite(rt.secs) || rt.secs <= 0) continue;

    let estProfit = 0;
    let sellableCount = 0;
    let knownHits = 0;
    let topGoodIdx = heldGoods[0];
    let topGoodGain = -Infinity;

    for (const gi of heldGoods) {
      if (alc && alc[gi] && mus && mus[ci]) continue;
      sellableCount++;
      const snRaw = seen[`${ci}-${gi}`];
      const sn = typeof snRaw === 'object' && snRaw !== null ? snRaw : undefined;
      let unitSell: number;
      if (sn && Number.isFinite(sn.p)) {
        unitSell = sn.p;
        knownHits++;
      } else {
        const mult = baseMults[ci]?.[gi] ?? 1;
        unitSell = Math.round((basePrices[gi] || 0) * mult * 0.90);
      }
      const gain = Math.round((unitSell - (avg[gi] || 0)) * (inv[gi] || 0));
      estProfit += gain;
      if (gain > topGoodGain) {
        topGoodGain = gain;
        topGoodIdx = gi;
      }
    }

    if (sellableCount === 0) continue;
    const riskPct = Math.max(0, Math.round((rt.risk || 0) * 100));
    const hops = Math.max(1, (rt.path?.length || 2) - 1);
    const days = Math.max(0.1, Math.round((rt.secs / 60) * 10) / 10);
    const known = knownHits > 0;
    // Favor reachable nearby cities with solid net profit and manageable risk
    const timePenalty = rt.secs > maxSecs ? 0.35 : 1;
    const riskFactor = Math.max(0.35, 1 - (rt.risk || 0) * 0.9);
    const score = (estProfit * riskFactor * timePenalty) / Math.max(8, Math.pow(rt.secs, 0.72));

    candidates.push({
      cityIdx: ci,
      secs: Math.round(rt.secs),
      days,
      riskPct,
      hasSea: !!rt.hasSea,
      hops,
      estProfit: Math.round(estProfit),
      known,
      topGoodIdx,
      topGoodGain: Number.isFinite(topGoodGain) ? topGoodGain : 0,
      score,
    });
  }

  candidates.sort((a, b) => {
    if (a.estProfit > 0 !== b.estProfit > 0) return a.estProfit > 0 ? -1 : 1;
    return b.score - a.score;
  });

  const nearby = candidates.filter((c) => c.secs <= maxSecs);
  const pool = nearby.length >= maxTargets ? nearby : candidates;
  return pool.slice(0, maxTargets).map(({ score: _score, ...rest }) => rest);
}

export function isInvestmentUnlocked(requiredLevel: number, playerLevel: number, ownedCount = 0): boolean {
  return ownedCount > 0 || playerLevel >= requiredLevel;
}

export type CaravanPresetId = 'safe_food' | 'silk_spice' | 'near_ports' | 'balanced';

export interface CaravanPresetDef {
  id: CaravanPresetId;
  label: string;
  shortLabel: string;
  icon: string;
  strat: 0 | 1 | 2;
  desc: string;
}

export const CARAVAN_PRESETS: readonly CaravanPresetDef[] = [
  {
    id: 'safe_food',
    label: 'Güvenli Gıda Hattı',
    shortLabel: 'Güvenli Gıda',
    icon: '🌾',
    strat: 2,
    desc: 'Düşük riskli, temel gıda ve zaruri erzak ticareti',
  },
  {
    id: 'silk_spice',
    label: 'Yüksek Kârlı İpek/Baharat',
    shortLabel: 'İpek & Baharat',
    icon: '🧵',
    strat: 1,
    desc: 'Yüksek marjlı nadir mallar ve lüks emtia odaklı',
  },
  {
    id: 'near_ports',
    label: 'Yakın Limanlar',
    shortLabel: 'Yakın Limanlar',
    icon: '⚓',
    strat: 0,
    desc: 'Kısa mesafeli, deniz bağlantılı limanlar arası hızlı sefer',
  },
  {
    id: 'balanced',
    label: 'Dengeli',
    shortLabel: 'Dengeli',
    icon: '⚖️',
    strat: 0,
    desc: 'En kârlı fiyat farkını dengeli riskle takip eder',
  },
] as const;

export function getCaravanPresetDef(presetId: string | undefined): CaravanPresetDef | undefined {
  if (!presetId) return undefined;
  return CARAVAN_PRESETS.find((p) => p.id === presetId);
}

export interface ResolvedCaravanPreset {
  preset: CaravanPresetDef;
  strat: 0 | 1 | 2;
  targetPortIdx: number | null;
}

export function resolveCaravanPreset(
  presetId: string,
  originCityIdx: number,
  ports: readonly number[],
  distanceFn: (a: number, b: number) => number,
): ResolvedCaravanPreset {
  const preset = CARAVAN_PRESETS.find((p) => p.id === presetId) ?? CARAVAN_PRESETS[3];
  let targetPortIdx: number | null = null;
  if (preset.id === 'near_ports' && ports.length > 0) {
    let bestDist = Infinity;
    for (const p of ports) {
      if (p === originCityIdx) continue;
      const d = distanceFn(originCityIdx, p);
      if (Number.isFinite(d) && d < bestDist) {
        bestDist = d;
        targetPortIdx = p;
      }
    }
  }
  return { preset, strat: preset.strat, targetPortIdx };
}
