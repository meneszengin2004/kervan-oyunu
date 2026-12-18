import { C, G, LAND_E, MAJOR_HUBS, SEA_E, STATES } from "./geoData";

export interface CityEconProfile {
  cityIdx: number;
  name: string;
  population: number;
  popDemandFactor: number;
  prodCap: number;
  primaryGoods: number[];
  secondaryGoods: number[];
  consumptionNeeds: number[];
  importDeps: number[];
  specialtyLabel: string;
  workshopAffinities: number[];
  historicalNote: string;
  isEstimate: boolean;
}

export interface EmpireTier {
  level: number;
  title: string;
  minNetWorth: number;
  minCities: number;
  maxAgents: number;
  taxDiscount: number;
}

export const EMPIRE_TIERS: EmpireTier[] = [
  { level: 1, title: "Küçük Tüccar", minNetWorth: 0, minCities: 1, maxAgents: 1, taxDiscount: 0 },
  { level: 2, title: "Kervan Sahibi", minNetWorth: 3500, minCities: 4, maxAgents: 2, taxDiscount: 0.005 },
  { level: 3, title: "Bezîrgân", minNetWorth: 12000, minCities: 10, maxAgents: 3, taxDiscount: 0.01 },
  { level: 4, title: "Büyük Tüccar", minNetWorth: 35000, minCities: 22, maxAgents: 5, taxDiscount: 0.015 },
  { level: 5, title: "Ticaret Hanedanı", minNetWorth: 90000, minCities: 45, maxAgents: 7, taxDiscount: 0.02 },
  { level: 6, title: "Uluslararası Ticaret Gücü", minNetWorth: 220000, minCities: 80, maxAgents: 10, taxDiscount: 0.03 },
];

export function getEmpireTier(netWorth: number, visitedCities: number): EmpireTier {
  let cur = EMPIRE_TIERS[0];
  for (const t of EMPIRE_TIERS) {
    if (netWorth >= t.minNetWorth && visitedCities >= t.minCities) {
      cur = t;
    }
  }
  return cur;
}

export const HISTORICAL_POP: Record<string, { pop: number; spec: string; note: string }> = {
  Konstantinopolis: { pop: 180000, spec: "İmparatorluk Limanı & İpek", note: "1229 Latin dönemi deniz ve transit merkezi (tarihsel tahmin)." },
  Kahire: { pop: 165000, spec: "Baharat, Şeker & Nil Ticareti", note: "Eyyubi başkenti; Hint-Akdeniz aktarma üssü (tarihsel tahmin)." },
  Bağdat: { pop: 150000, spec: "İlim, Kâğıt & Doğu Lüksü", note: "Abbasi hilafet merkezi; Dicle ticaret odağı (tarihsel tahmin)." },
  Şam: { pop: 95000, spec: "Tekstil, Cam & Çelik İşçiliği", note: "Eyyubi Suriyesi; Şam çeliği ve dokuması (tarihsel kaynak)." },
  Tebriz: { pop: 90000, spec: "İpek, Halı & Lüks Mallar", note: "Azerbaycan'ın en işlek İpek Yolu pazarı (tarihsel kaynak)." },
  Halep: { pop: 78000, spec: "Baharat, Sabun & Transit Ticaret", note: "Kuzey Suriye kervan kavşağı (tarihsel kaynak)." },
  Konya: { pop: 72000, spec: "Tahıl, Hayvancılık & Halı", note: "Anadolu Selçuklu başkenti; tarım ve dokuma merkezi (tarihsel kaynak)." },
  Kayseri: { pop: 52000, spec: "Deri, Tekstil & Zanaat", note: "Yabanlu Pazarı ve Ahi zanaatlarının merkezi (tarihsel kaynak)." },
  Sivas: { pop: 48000, spec: "Hayvancılık, Maden & Transit", note: "Doğu-batı Anadolu kervan kapısı (tarihsel kaynak)." },
  Trabzon: { pop: 42000, spec: "Karadeniz Limanı & İpek Aktarımı", note: "Tebriz-Karadeniz transit iskelesi (tarihsel kaynak)." },
  Nikaia: { pop: 40000, spec: "Çini, Seramik & Saray İhtiyaçları", note: "İznik İmparatorluğu başkenti ve çini ocağı (tarihsel kaynak)." },
  Prusa: { pop: 38000, spec: "İpek Dokuma & Kumaş", note: "Marmara havzası ipek ve tekstil odağı (tarihsel tahmin)." },
  Antalya: { pop: 36000, spec: "Akdeniz Limanı & Kereste", note: "Selçuklu güney tersane ve deniz kapısı (tarihsel kaynak)." },
  Akka: { pop: 45000, spec: "Haçlı Limanı & Şeker/Baharat", note: "Doğu Akdeniz'in en yoğun İtalyan koloni limanı (tarihsel kaynak)." },
  Ankara: { pop: 34000, spec: "Sof Kumaşı & Tiftik Yünü", note: "Sof dokumacılığı ve bozkır hayvancılığı (tarihsel kaynak)." },
};

const ALCOHOL_SET = new Set([20, 87, 88, 89, 90, 91]);
export const MUSLIM_STATES = new Set([
  "seljuk", "ayyubid", "abbasid", "khwarazm", "artuqid", "almohad",
  "hafsid", "rasulid", "uyunid", "arab", "delhi", "kipchak",
  "kilwa", "oman",
]);

function isMuslimState(st: string): boolean {
  return MUSLIM_STATES.has(st);
}

const _profileCache: Map<string, CityEconProfile> = new Map();

export function computeCityProdCap(
  ci: number,
  capsSet: ReadonlySet<string>,
  portsSet: ReadonlySet<number>,
  ctrMap: Record<string, string[]>
): number {
  const c = C[ci];
  if (!c) return 1;
  let k = 0.80;
  if ((c as { cap?: boolean }).cap || capsSet.has(c.n)) k += 0.18;
  if (MAJOR_HUBS.has(c.n)) k += 0.10;
  if (portsSet.has(ci)) k += 0.08;
  const tr = ctrMap[c.n] ? ctrMap[c.n].length : 0;
  k += Math.min(0.08, tr * 0.04);
  const specCnt = (c.m || []).filter((x: number) => x <= 0.85).length;
  k += Math.min(0.10, specCnt * 0.02);
  const h = ((ci * 29 + c.n.charCodeAt(0) * 11 + (c.n.charCodeAt(1) || 7) * 5) % 17 - 8) * 0.01;
  k += h;
  return Math.round(Math.min(1.60, Math.max(0.70, k)) * 100) / 100;
}

export function getCityEconProfile(
  ci: number,
  capsSet: ReadonlySet<string>,
  portsSet: ReadonlySet<number>,
  ctrMap: Record<string, string[]>,
  workshopDefs: ReadonlyArray<{ g: number; in?: readonly number[] }>
): CityEconProfile {
  const c = C[ci];
  if (!c) {
    return {
      cityIdx: ci,
      name: "Bilinmeyen Şehir",
      population: 15000,
      popDemandFactor: 1,
      prodCap: 1,
      primaryGoods: [0, 1, 2],
      secondaryGoods: [3, 4, 5],
      consumptionNeeds: [6, 7, 8, 9],
      importDeps: [],
      specialtyLabel: "Bilinmeyen Pazar",
      workshopAffinities: [],
      historicalNote: "",
      isEstimate: true,
    };
  }
  const cacheKey = `${ci}-${c.st || ""}`;
  const cached = _profileCache.get(cacheKey);
  if (cached) return cached;

  const prodCap = computeCityProdCap(ci, capsSet, portsSet, ctrMap);
  const hist = HISTORICAL_POP[c.n];
  const isCap = !!(c as { cap?: boolean }).cap || capsSet.has(c.n);
  const isHub = MAJOR_HUBS.has(c.n);
  const isPort = portsSet.has(ci);
  const basePop = hist
    ? hist.pop
    : Math.round(
        (14000 + (isCap ? 26000 : 0) + (isHub ? 14000 : 0) + (isPort ? 9000 : 0) + ((ci * 1733) % 11000)) *
          (0.85 + prodCap * 0.2)
      );
  const popDemandFactor = Math.round(Math.min(1.45, Math.max(0.82, 0.78 + Math.log10(Math.max(10000, basePop)) * 0.12)) * 100) / 100;

  const mus = isMuslimState(c.st);
  const ranked = G.map((_, gi) => ({ gi, m: c.m[gi] ?? 1 }))
    .filter(({ gi }) => !(mus && ALCOHOL_SET.has(gi)))
    .sort((a, b) => a.m - b.m);

  const primaryGoods = ranked.slice(0, 3).map((x) => x.gi);
  const secondaryGoods = ranked.slice(3, 6).map((x) => x.gi);
  const consumptionNeeds = ranked.slice(-4).reverse().map((x) => x.gi);
  const importDeps = ranked
    .filter((x) => x.m >= 1.22)
    .slice(-4)
    .reverse()
    .map((x) => x.gi);

  let specialtyLabel = hist?.spec || "";
  if (!specialtyLabel) {
    const topNames = primaryGoods.slice(0, 2).map((gi) => G[gi][0]);
    specialtyLabel = isPort
      ? `Deniz Ticareti & ${topNames[0]}`
      : isHub
      ? `Kervan Kavşağı & ${topNames[0]}`
      : `${topNames.join(" & ")} Üretimi`;
  }

  // Match workshops that either consume local primary/secondary goods or produce local specialties
  const localRawSet = new Set([...primaryGoods, ...secondaryGoods]);
  const workshopAffinities = workshopDefs
    .map((w, idx) => ({
      idx,
      score: (w.in && localRawSet.has(w.in[0]) ? 2 : 0) + (localRawSet.has(w.g) ? 1 : 0),
    }))
    .filter((x) => x.score > 0 && !(mus && ALCOHOL_SET.has(workshopDefs[x.idx].g)))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((x) => x.idx);

  const profile: CityEconProfile = {
    cityIdx: ci,
    name: c.n,
    population: basePop,
    popDemandFactor,
    prodCap,
    primaryGoods,
    secondaryGoods,
    consumptionNeeds,
    importDeps,
    specialtyLabel,
    workshopAffinities,
    historicalNote: hist
      ? hist.note
      : "1229 dönemi coğrafi konumu ve bölgesel üretim katsayılarına göre oyun dengesi tahmini.",
    isEstimate: !hist,
  };

  _profileCache.set(cacheKey, profile);
  return profile;
}

export interface WorldEconEvent {
  id: string;
  title: string;
  desc: string;
  kind: "route_close" | "tax_hike" | "privilege" | "blockade" | "siege" | "insecurity" | "revival";
  state?: string;
  city?: number;
  untilDay: number;
  taxMod: number;
  riskMod: number;
  portMod: number;
  capMod: number;
}

export function rollWorldEconEvent(
  curDay: number,
  ports: number[],
  activeEvents: WorldEconEvent[],
  rng = Math.random
): WorldEconEvent | null {
  if (activeEvents.length >= 3) return null;
  const stateKeys = Object.keys(STATES);
  const st = stateKeys[Math.floor(rng() * stateKeys.length)] || "seljuk";
  const statesMap = STATES as Record<string, { n: string; sn?: string }>;
  const stName = statesMap[st]?.sn || statesMap[st]?.n || st;
  const portCi = ports[Math.floor(rng() * ports.length)] ?? 3;
  const cityCi = Math.floor(rng() * C.length);

  const roll = rng();
  const dur = 4 + Math.floor(rng() * 5);
  if (roll < 0.15) {
    return {
      id: `wev_${curDay}_rc`,
      title: `${stName} Geçitleri Kapandı`,
      desc: `Sınır gerginliği nedeniyle ${stName} kervan yollarında ulaşım yavaşladı ve gümrük denetimi sıkılaştı.`,
      kind: "route_close",
      state: st,
      untilDay: curDay + dur,
      taxMod: 0.02,
      riskMod: 0.09,
      portMod: 0,
      capMod: -0.12,
    };
  }
  if (roll < 0.30) {
    return {
      id: `wev_${curDay}_tx`,
      title: `${stName} Ek Savaş Vergisi`,
      desc: `${stName} hazinesi sefer masrafları için geçici gümrük artışı ilan etti (+%4).`,
      kind: "tax_hike",
      state: st,
      untilDay: curDay + dur,
      taxMod: 0.04,
      riskMod: 0.02,
      portMod: 0,
      capMod: -0.05,
    };
  }
  if (roll < 0.46) {
    return {
      id: `wev_${curDay}_pr`,
      title: `${stName} Ticaret İmtiyazı`,
      desc: `${stName} ile yapılan yeni ahidnameyle tüccarlara gümrük indirimi (-%3) tanındı.`,
      kind: "privilege",
      state: st,
      untilDay: curDay + dur + 1,
      taxMod: -0.03,
      riskMod: -0.02,
      portMod: 0.05,
      capMod: 0.08,
    };
  }
  if (roll < 0.60) {
    return {
      id: `wev_${curDay}_bl`,
      title: `${C[portCi].n} Liman Ablukası`,
      desc: `Deniz rekabeti yüzünden ${C[portCi].n} iskelesinde gemi giriş-çıkışı daraldı; ithal mallar pahalanıyor.`,
      kind: "blockade",
      city: portCi,
      state: C[portCi].st,
      untilDay: curDay + dur,
      taxMod: 0.02,
      riskMod: 0.07,
      portMod: -0.25,
      capMod: -0.15,
    };
  }
  if (roll < 0.74) {
    return {
      id: `wev_${curDay}_sg`,
      title: `${C[cityCi].n} Kuşatması`,
      desc: `${C[cityCi].n} çevresindeki kuşatma yüzünden üretim düştü ve şehirde kıtlık baş gösterdi.`,
      kind: "siege",
      city: cityCi,
      state: C[cityCi].st,
      untilDay: curDay + dur,
      taxMod: 0.03,
      riskMod: 0.12,
      portMod: 0,
      capMod: -0.28,
    };
  }
  if (roll < 0.87) {
    return {
      id: `wev_${curDay}_in`,
      title: `${stName} Yollarında Haramiler`,
      desc: `Bölgede asayiş zayıfladı; kervan güvenliği düştüğü için ticaret hacmi daralıyor.`,
      kind: "insecurity",
      state: st,
      untilDay: curDay + dur,
      taxMod: 0,
      riskMod: 0.11,
      portMod: 0,
      capMod: -0.06,
    };
  }
  return {
    id: `wev_${curDay}_rv`,
    title: `${C[cityCi].n} Pazarları Canlandı`,
    desc: `Barış ve yeni kervansaray yatırımlarıyla ${C[cityCi].n} ile çevresinde üretim ve ticaret hızlandı.`,
    kind: "revival",
    city: cityCi,
    state: C[cityCi].st,
    untilDay: curDay + dur + 1,
    taxMod: -0.02,
    riskMod: -0.04,
    portMod: 0.10,
    capMod: 0.15,
  };
}

// Build fast adjacency lookup once for network flow
const _adjList: Array<Array<{ to: number; sea: boolean }>> = (() => {
  const arr: Array<Array<{ to: number; sea: boolean }>> = Array.from({ length: C.length }, () => []);
  for (const [a, b] of LAND_E) {
    if (arr[a] && arr[b]) {
      arr[a].push({ to: b, sea: false });
      arr[b].push({ to: a, sea: false });
    }
  }
  for (const [a, b] of SEA_E) {
    if (arr[a] && arr[b]) {
      arr[a].push({ to: b, sea: true });
      arr[b].push({ to: a, sea: true });
    }
  }
  return arr;
})();

export interface NetworkStepParams {
  stock: number[][];
  dr: number[][];
  maxStockFn: (ci: number, gi: number) => number;
  activeEvents: WorldEconEvent[];
  portsSet: ReadonlySet<number>;
  cursor: number;
  batchSize?: number;
  dumpPressure?: Record<string, number>;
}

/**
 * Incremental inter-city trade network flow:
 * Processes only `batchSize` cities per day (plus event-affected cities) to keep CPU O(batchSize).
 * - Surplus goods flow toward connected neighbors with lower stock / higher demand.
 * - Scarcity in a city spills mild price pressure to connected neighbors.
 * - Blockades, wars, and sieges dampen flow.
 */
export function stepTradeNetwork(params: NetworkStepParams): { nextCursor: number; flows: number } {
  const { stock, dr, maxStockFn, activeEvents, portsSet, cursor, batchSize = 24 } = params;
  const blockedCities = new Set<number>();
  const warStates = new Set<string>();
  for (const ev of activeEvents) {
    if (ev.city != null && (ev.kind === "siege" || ev.kind === "blockade")) blockedCities.add(ev.city);
    if (ev.state && (ev.kind === "route_close" || ev.kind === "insecurity")) warStates.add(ev.state);
  }

  let flows = 0;
  const total = C.length;
  const start = ((cursor % total) + total) % total;

  for (let step = 0; step < Math.min(batchSize, total); step++) {
    const ci = (start + step) % total;
    if (blockedCities.has(ci) || !stock[ci] || !dr[ci]) continue;
    const neighbors = _adjList[ci];
    if (!neighbors.length) continue;

    const cityBlocked = warStates.has(C[ci].st);
    const isPort = portsSet.has(ci);

    // Sample top 8 local goods (4 cheapest surplus candidates, 4 scarcest candidates) for speed
    const ranked = G.map((_, gi) => gi);
    // Deterministic slice rotation by day cursor so all 92 goods get network flow over time without 92*187 loops
    const gStart = ((ci * 7 + start) % G.length);
    for (let k = 0; k < 14; k++) {
      const gi = ranked[(gStart + k * 6) % G.length];
      const mxA = maxStockFn(ci, gi);
      const stkA = stock[ci][gi] ?? 0;
      const ratioA = stkA / Math.max(1, mxA);

      if (ratioA > 0.92 && stkA >= 4) {
        // Export surplus to best neighbor
        let bestNb = -1;
        let bestScore = 0;
        for (const nb of neighbors) {
          if (blockedCities.has(nb.to) || !stock[nb.to]) continue;
          if (nb.sea && !isPort) continue;
          if (ALCOHOL_SET.has(gi) && isMuslimState(C[nb.to].st)) continue;
          const mxB = maxStockFn(nb.to, gi);
          const ratioB = (stock[nb.to][gi] ?? 0) / Math.max(1, mxB);
          const gap = ratioA - ratioB;
          if (gap > bestScore) {
            bestScore = gap;
            bestNb = nb.to;
          }
        }
        if (bestNb >= 0 && bestScore > 0.18) {
          const damp = cityBlocked || warStates.has(C[bestNb].st) ? 0.45 : 1;
          const move = Math.max(1, Math.floor(Math.min(3, (stkA - mxA * 0.75) * 0.35) * damp));
          if (move > 0 && stock[ci][gi] > move) {
            stock[ci][gi] -= move;
            stock[bestNb][gi] = Math.min(maxStockFn(bestNb, gi) + 12, (stock[bestNb][gi] ?? 0) + move);
            dr[bestNb][gi] = Math.max(0.60, dr[bestNb][gi] - 0.015 * move);
            flows += move;
          }
        }
      } else if (ratioA < 0.18) {
        // Scarcity spillover raises neighbor demand slightly
        for (const nb of neighbors) {
          if (dr[nb.to] && !ALCOHOL_SET.has(gi)) {
            dr[nb.to][gi] = Math.min(1.48, dr[nb.to][gi] + 0.012);
          }
        }
      }
    }
  }

  decayDumpMemory(params.dumpPressure, dr);
  return { nextCursor: (start + batchSize) % total, flows };
}

export function computeDumpPriceImpact(params: {
  prevDr: number;
  qty: number;
  maxStock: number;
  baseImpact: number;
}): { nextDr: number; pressureAdded: number } {
  const { prevDr, qty, maxStock, baseImpact } = params;
  const safeMax = Math.max(6, maxStock);
  const ratio = Math.max(0, qty) / safeMax;
  const extraDump = qty >= 3 ? Math.min(0.28, ratio * 0.42) : 0;
  const stepDown = Math.max(baseImpact, 0.28 / safeMax) * Math.max(1, qty) + extraDump;
  const nextDr = Math.max(0.55, Math.min(1.50, prevDr - stepDown));
  const pressureAdded = qty >= 3 ? Math.min(3, Math.max(0.4, ratio * 2.5)) : 0;
  return { nextDr, pressureAdded };
}

export function computeCrisisQuestMultiplier(params: {
  hasWorldEvent: boolean;
  scarcityRatio?: number;
}): number {
  const { hasWorldEvent, scarcityRatio = 1 } = params;
  let mult = 1;
  if (hasWorldEvent) mult += 0.35;
  if (scarcityRatio >= 1.25) mult += 0.30;
  else if (scarcityRatio >= 1.12) mult += 0.15;
  return Math.round(Math.min(1.75, mult) * 100) / 100;
}

export interface DiplomacyPerk {
  tier: number;
  label: string;
  taxDiscount: number; // positive = discount, negative = surcharge
  riskMult: number; // <1 safer, >1 riskier
  profitMult: number; // general sale multiplier
  scarceBonus: number; // extra scarcity/war profit premium
  perkText: string;
  tone: "good" | "mid" | "bad";
}

export function computeDiplomacyPerk(rep: number, inWar = false): DiplomacyPerk {
  const v = Number.isFinite(rep) ? Math.max(0, Math.min(100, Math.floor(rep))) : 0;
  let tier = 0;
  let label = "Tanıdık";
  let taxDiscount = 0;
  let riskMult = 1.0;
  let profitMult = 1.0;
  let scarceBonus = 0;
  let tone: "good" | "mid" | "bad" = "mid";

  if (v >= 90) {
    tier = 3; label = "Kardeş Devlet"; taxDiscount = 0.04; riskMult = 0.80; profitMult = 1.04; tone = "good";
  } else if (v >= 60) {
    tier = 2; label = "Müttefik"; taxDiscount = 0.03; riskMult = 0.87; profitMult = 1.02; tone = "good";
  } else if (v >= 30) {
    tier = 1; label = "Dost"; taxDiscount = 0.015; riskMult = 0.94; profitMult = 1.0; tone = "good";
  } else if (v < 10) {
    tier = -1; label = "Gergin"; taxDiscount = -0.02; riskMult = 1.18; profitMult = 1.0; scarceBonus = 0.08; tone = "bad";
  }

  if (inWar) {
    riskMult = Math.round((riskMult + 0.16) * 100) / 100;
    scarceBonus = Math.round((scarceBonus + 0.10) * 100) / 100;
    tone = "bad";
  }

  const parts: string[] = [];
  if (taxDiscount > 0) parts.push(`Gümrük -%${Math.round(taxDiscount * 1000) / 10}`);
  else if (taxDiscount < 0) parts.push(`Gümrük +%${Math.round(Math.abs(taxDiscount) * 100)}`);
  if (riskMult < 1) parts.push(`Risk -%${Math.round((1 - riskMult) * 100)}`);
  else if (riskMult > 1) parts.push(`Risk +%${Math.round((riskMult - 1) * 100)}`);
  if (profitMult > 1) parts.push(`+%${Math.round((profitMult - 1) * 100)} satış`);
  if (scarceBonus > 0) parts.push(`+%${Math.round(scarceBonus * 100)} kıtlık primi`);
  if (!parts.length) parts.push("Standart gümrük ve geçiş");

  return {
    tier,
    label: inWar ? `${label} · Savaş` : label,
    taxDiscount,
    riskMult,
    profitMult,
    scarceBonus,
    perkText: parts.join(" · "),
    tone,
  };
}

export interface RivalMoveInput {
  rivalName: string;
  rivalEmoji: string;
  targetCityIdx: number;
  targetCityName: string;
  goodName: string;
  goodIdx: number;
  playerCityIdx: number;
  fairCityIdx: number | null;
  playerAssetCount: number; // iqta + warehouses owned
  rivalWealth: number;
  playerNetWorth: number;
  rng?: () => number;
}

export interface RivalMoveResult {
  kind: "undercut" | "fair_visit" | "expand_response" | "trade";
  logText: string | null;
  tone: "info" | "warn" | "bad";
  drDelta: number;
  stockDelta: number;
  destCityOverride: number | null;
}

export function evaluateRivalMove(input: RivalMoveInput): RivalMoveResult {
  const {
    rivalName, rivalEmoji, targetCityIdx, targetCityName, goodName,
    playerCityIdx, fairCityIdx, playerAssetCount, rivalWealth, playerNetWorth,
    rng = Math.random,
  } = input;
  const r = rng();

  if (fairCityIdx !== null && fairCityIdx !== targetCityIdx && r < 0.28) {
    return {
      kind: "fair_visit",
      logText: `${rivalEmoji} ${rivalName}, açık panayıra akın etti (${goodName} ticareti).`,
      tone: "info",
      drDelta: -0.06,
      stockDelta: 2,
      destCityOverride: fairCityIdx,
    };
  }

  if (targetCityIdx === playerCityIdx && r < 0.55) {
    return {
      kind: "undercut",
      logText: `${rivalEmoji} ${rivalName}, ${targetCityName} pazarında ${goodName} fiyatını kırdı!`,
      tone: "warn",
      drDelta: -0.09,
      stockDelta: 3,
      destCityOverride: null,
    };
  }

  if (playerAssetCount >= 2 && rivalWealth >= playerNetWorth * 0.65 && r < 0.34) {
    return {
      kind: "expand_response",
      logText: `${rivalEmoji} ${rivalName}, yatırımlarına karşılık ${targetCityName} hattını güçlendirdi.`,
      tone: "info",
      drDelta: -0.04,
      stockDelta: 2,
      destCityOverride: null,
    };
  }

  return {
    kind: "trade",
    logText: targetCityIdx === playerCityIdx ? `${rivalEmoji} ${rivalName} pazara geldi: ${goodName} getirdi.` : null,
    tone: "info",
    drDelta: -0.05,
    stockDelta: 2,
    destCityOverride: null,
  };
}

export function decayDumpMemory(dumpMem: Record<string, number> | undefined, dr: number[][]): void {
  if (!dumpMem) return;
  for (const key of Object.keys(dumpMem)) {
    const rem = dumpMem[key];
    if (!Number.isFinite(rem) || rem <= 0) {
      delete dumpMem[key];
      continue;
    }
    const [ciStr, giStr] = key.split("-");
    const ci = Number(ciStr), gi = Number(giStr);
    if (dr[ci] && typeof dr[ci][gi] === "number" && dr[ci][gi] < 1) {
      dr[ci][gi] = Math.min(1, dr[ci][gi] + Math.min(0.05, 0.03 + rem * 0.01));
    }
    const next = Math.round((rem - 0.35) * 100) / 100;
    if (next <= 0) delete dumpMem[key];
    else dumpMem[key] = next;
  }
}
