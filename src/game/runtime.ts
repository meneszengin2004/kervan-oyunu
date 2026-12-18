import {
  AEGEAN_ISLS,
  BLACK_SEA,
  C,
  CASPIAN_SEA,
  CYPRUS_POLY,
  DESERT_DUNES,
  G,
  G_CATS,
  HAN_SPOTS,
  lakes,
  LAND_E,
  LAND_MID,
  LAND_POLY,
  MAJOR_HUBS,
  MARMARA_SEA,
  MTN,
  PERSIAN_GULF,
  RIVER_LABELS,
  RIVERS,
  SEA_E,
  SEA_MID,
  SILK,
  SILK_CHAINS,
  STATES,
  TERR,
} from "./geoData.ts";
import {
  EMPIRE_TIERS,
  HISTORICAL_POP,
  getEmpireTier,
  computeCityProdCap,
  getCityEconProfile,
  rollWorldEconEvent,
  stepTradeNetwork,
  computeCrisisQuestMultiplier,
  evaluateRivalMove,
} from "./economy.ts";
import { createMapEngine } from "../map/MapEngine.ts";
import type { LonLat, WorldPoint } from "../map/projection.ts";
import {
  defaultZoomForViewport,
  MAP_H,
  MAP_W,
  XYp,
} from "../map/projection.ts";
import type { RouteMode } from "../map/state.ts";
import { escapeHtml } from "./html.ts";
import { logError } from "./logger.ts";
import { isSaveEnvelope, migrateSaveSchema, sanitizeSeenPrices, SAVE_SCHEMA_VERSION } from "./saveValidation.ts";
import { createSaveScheduler } from "./saveScheduler.ts";
import { analyzeGoodRoute } from "./tradeAnalysis.ts";
import { findShortestRoute, MAX_ROUTE_STOPS } from "./routing.ts";
import type { MapSearchFilter } from "./mapView.ts";
import { createInvestmentSystem, IQTA_MAX } from "./investments.ts";
import { createFleetSimulation } from "./fleetSimulation.ts";
import { createFinanceSystem } from "./financeSystem.ts";
import { createTradeActions } from "./tradeActions.ts";
import { createMarketSimulation } from "./marketSimulation.ts";
import { createDayProgression } from "./dayProgression.ts";
import { createMarketView } from "./marketView.ts";
import { createScreenViews } from "./screenViews.ts";
import { createCaravanView } from "./caravanView.ts";
import { createGuildViews } from "./guildViews.ts";
import { createProfileViews } from "./profileViews.ts";
import { createAnalyticsViews } from "./analyticsViews.ts";
import { createContextViews } from "./contextViews.ts";
import { createMapUI } from "./mapView.ts";
import { CNOTE, ENC_CHAIN, ENC_LAND, ENC_SEA, ENG, ENS, pickContextualEncounter } from "./loreData.ts";
import { advanceFixedSteps } from "./simulationClock.ts";
import { G_META, ALCOHOL_SET, isAlcohol, isMuslimCity, goodWeight, isPerishable, computePerishableSpoilageRisk } from "./goods.ts";
import { createAudioEngine } from "./audio.ts";
import { createSaveIO } from "./saveIO.ts";
import { createSettingsActions } from "./settingsActions.ts";
import {
  CAPS,
  CF,
  CTR,
  EAST_CITIES,
  ERA_ST,
  FAIR_HUBS,
  GDC,
  GUILD_Q,
  INSC,
  KSC,
  LUX_GOODS,
  PASSES,
  PORTS,
  PORTS_SET,
  QD,
  QW,
  RIV,
  RN,
  SK,
  SSN,
  TAXS,
  TR,
  TRAITS,
  TY,
  TZ,
  WARG,
  WARS,
  WS,
  type GuildQuestWithStat,
  type MountainPass,
  type QuestTemplateDef,
  type TerrainZone,
  type TraitDef,
  type WarDef,
} from "./worldData.ts";
import type {
  CaravanState,
  DealState,
  EncounterState,
  GameState,
  NpcUnitState,
  PriceMemory,
  RivalEntityState,
  RoutePlan,
  StateInfo,
  TaxInfo,
  TripState,
  WorkshopState,
} from "./types.ts";
import {
  buildCargoManifest,
  computeDynastyGrade,
  computeShipEffectiveCap,
  computeShipSpeedMult,
  computeSmartCargoPlan,
  evaluateCityArbitrage,
  FLEET_MAX,
  isInvestmentUnlocked,
  SHIP_TYPES,
  WAREHOUSE_MAX,
  PROP_MAX,
  PROPERTY_TYPES,
  PORT_MAX,
  portTaxDiscount,
  isCaravanseraiCorridorEdge,
  countCorridorEdges,
  computeGameDate,
  rankQuickDispatchTargets,
  getCaravanPresetDef,
  resolveCaravanPreset,
} from "./mechanics.ts";

interface DynastySummary {
  gen: number;
  nextGen: number;
  gained: number;
  totalLeg: number;
  netWorth: number;
  profit: number;
  trips: number;
  cities: number;
  grade: { tier: string; title: string };
}

interface LegacyMutableSave extends Partial<Omit<GameState, "enc" | "riv">> {
  enc?: EncounterState | string[] | null;
  riv?: Array<Partial<RivalEntityState> & { w: number }>;
  stk?: number;
  inv: number[];
  dr: number[][];
}

const $ = <T extends HTMLElement = HTMLElement>(s: string): T | null => document.querySelector<T>(s);

const gCatObj = (i: number) => G_CATS.find((c) => c.g && c.g.has(i));
const isCityIndex = (i: unknown): i is number => typeof i === "number" && Number.isInteger(i) && i >= 0 && i < C.length;
const isGoodIndex = (i: unknown): i is number => typeof i === "number" && Number.isInteger(i) && i >= 0 && i < G.length;
const validCargo = (c: unknown): c is [number, number] =>
  Array.isArray(c) &&
  c.length >= 2 &&
  Number.isInteger(c[0]) &&
  (c[0] === -1 || isGoodIndex(c[0])) &&
  typeof c[1] === "number" &&
  Number.isFinite(c[1]) &&
  c[1] >= 0;
let mktCat = "all";

const totalWeight = (): number => S.inv.reduce((a, n, i) => a + (+n || 0) * goodWeight(i), 0);
const maxWeight = (): number => Math.max(10, Math.round(effectiveCap() * 1.15));
const demandLabel = (r: number): string =>
  r >= 1.30
    ? "🔥 Aşırı Kıtlık"
    : r >= 1.16
      ? "⚠️ Kıtlık"
      : r >= 1.06
        ? "📈 Yüksek"
        : r <= 0.74
          ? "🟢 Aşırı Bolluk"
          : r <= 0.88
            ? "📉 Bol"
            : "Normal";
const worldEvFor = (ci: number) => {
  const c = C[ci];
  if (!c || !S || !Array.isArray(S.worldEv)) return [];
  const d = day();
  return S.worldEv.filter((e) => e.untilDay >= d && (e.city === ci || (e.city == null && e.state === c.st)));
};
const worldCapMod = (ci: number): number => {
  const m = worldEvFor(ci).reduce((a, e) => a + (e.capMod || 0), 0);
  return Math.max(0.55, Math.min(1.35, 1 + m));
};
const worldTaxMod = (st: string, ci: number): number => {
  if (!S || !Array.isArray(S.worldEv)) return 0;
  const d = day();
  return S.worldEv
    .filter((e) => e.untilDay >= d && (e.city === ci || (e.city == null && e.state === st)))
    .reduce((a, e) => a + (e.taxMod || 0), 0);
};
const worldRiskMod = (a: number, b: number): number => {
  if (!S || !Array.isArray(S.worldEv)) return 0;
  const d = day();
  const sa = C[a]?.st;
  const sb = C[b]?.st;
  return S.worldEv
    .filter((e) => e.untilDay >= d && (e.city === a || e.city === b || (e.city == null && (e.state === sa || e.state === sb))))
    .reduce((s, e) => s + (e.riskMod || 0), 0);
};
const cityProdCap = (ci: number): number => Math.round(computeCityProdCap(ci, CAPS, PORTS_SET, CTR) * worldCapMod(ci) * 100) / 100;
const cityProfile = (ci: number) => getCityEconProfile(ci, CAPS, PORTS_SET, CTR, WS);
const stockPressure = (ci: number, gi: number): number => {
  const stk = S.stock && S.stock[ci] ? S.stock[ci][gi] : null;
  if (stk === null || stk === undefined) return 1;
  const mx = Math.max(6, cityMaxStock(ci, gi));
  const ratio = stk / mx;
  if (ratio < 0.25) return 1 + (0.25 - ratio) * 1.05;
  if (ratio > 1.0) return Math.max(0.75, 1 - (ratio - 1.0) * 0.45);
  return 1;
};
const routeAnalyzeForGood = (gi: number) =>
  analyzeGoodRoute({
    goodIndex: gi,
    originCity: S.at,
    buyPrice: pr(S.at, gi),
    originStock: S.stock[S.at] ? S.stock[S.at][gi] : 0,
    goods: G,
    cities: C,
    seenPrices: S.seen || {},
    distanceKm: km,
    isForbidden: (ci: number) => isAlcohol(gi) && isMuslimCity(ci),
  });

const isFair = (c: number): boolean => !!(S.fair && S.fair.c === c && S.fair.until >= day());

function genDeal(){
  const rares=G.map((g,i)=>g[3]&&i!==20?i:-1).filter(i=>i>=0);
  const gi=rares[rnd(rares.length)];
  let c=rnd(C.length);
  if(isAlcohol(gi)&&isMuslimCity(c)){const nm=C.map((_,i)=>i).filter(i=>!isMuslimCity(i));c=nm[rnd(nm.length)]}
  const qty=2+rnd(3);
  const price=Math.round(G[gi][2]*0.68);
  S.deal={c,g:gi,qty,price,d:day(),done:0};
}
function buyDeal(){
  const dl=S.deal;if(!dl||dl.done||dl.c!==S.at||S.trip||dl.g==null||dl.qty==null||dl.price==null)return;
  const gi=dl.g,qty=dl.qty,price=dl.price;
  const cost=qty*price;
  if(L()+qty>totalCap()){setLog("Yük yerin yetmiyor ("+qty+" boş yer gerekir).","warn");render();return}
  if(S.gold<cost){setLog("Yetersiz altın: "+cost+" gerekiyor.","warn");render();return}
  S.gold-=cost;
  const o=S.inv[gi];
  S.avg[gi]=(S.avg[gi]*o+cost)/(o+qty);
  S.inv[gi]=o+qty;
  dl.done=1;(S.tg=S.tg||{})[gi]=1;
  setLog("🏺 Fırsatçıdan "+qty+" "+G[gi][0]+" %32 indirimle alındı!","good");
  beep(640,.14);save();render();
}

function pushTripChronicle(t: TripState | null | undefined, txt: string, tone = "info") {
  if (!t) return;
  t.chronicle = Array.isArray(t.chronicle) ? t.chronicle : [];
  t.chronicle.push({ t: Date.now(), txt, tone });
  if (t.chronicle.length > 8) t.chronicle.shift();
}

function boostTrip() {
  const t = S.trip; if (!t || t.boosted || S.enc) return;
  const cost = 120;
  if (S.gold < cost) { setLog("Menzil atı değişimi için 120 altın gerekiyor.", "warn"); playSfx("warn"); render(); return; }
  S.gold -= cost; t.boosted = 1;
  t.fatigue = Math.min(100, (t.fatigue ?? 12) + 12);
  const now = Date.now(), rem = Math.max(1500, t.end - now);
  rescaleTripLegs(t, now, now + Math.round(rem * 0.65));
  pushTripChronicle(t, "Menzil atları değiştirildi: kalan süre %35 kısaldı.", "good");
  setLog("🐎 Menzil Teşkilatı: Taze atlarla kalan yolculuk %35 kısaltıldı!", "good");
  playSfx("depart"); save(); render();
}

function getSpoilageRisk(toCity: number, tripSecs: number) {
  let hasPerish = false;
  for (let gi = 0; gi < G.length; gi++) {
    if ((S.inv[gi] || 0) > 0 && isPerishable(gi)) { hasPerish = true; break; }
  }
  if (!hasPerish) return computePerishableSpoilageRisk({ tripSecs: 0, seasonIdx: ssnIdx(), hasSalt: false });
  const whMap = S.wh || {};
  const destWarehouseLv = whMap[toCity]?.lv || 0;
  let ownedWarehouseMaxLv = 0;
  for (const k in whMap) {
    const wLv = whMap[k]?.lv || 0;
    if (wLv > ownedWarehouseMaxLv) ownedWarehouseMaxLv = wLv;
  }
  return computePerishableSpoilageRisk({
    tripSecs,
    seasonIdx: ssnIdx(),
    hasSalt: (S.inv[4] || 0) > 0,
    destWarehouseLv,
    ownedWarehouseMaxLv,
  });
}

function nearHanSpot(t: TripState): boolean {
  const path = t.path || [t.from, t.to];
  const passed = t.passed || 0;
  const curNode = path[passed] ?? t.from;
  const nextNode = path[Math.min(path.length - 1, passed + 1)] ?? t.to;
  if (S.ks && (S.ks[curNode] > 0 || S.ks[nextNode] > 0)) return true;
  return HAN_SPOTS.some(([a, b]) => (a === curNode && b === nextNode) || (a === nextNode && b === curNode));
}

function restOnTrip() {
  const t = S.trip; if (!t || t.molaUsed || S.enc) return;
  const curNode = t.path && t.path[t.passed || 0] != null ? t.path[t.passed || 0] : t.from;
  const hasHan = (S.ks && S.ks[curNode] > 0) || 0;
  const isDiscounted = !hasHan && nearHanSpot(t);
  const cost = hasHan ? 0 : (isDiscounted ? 18 : 35);
  if (S.gold < cost) { setLog(`Kervansarayda mola için ${cost} altın gerekiyor.`, "warn"); playSfx("warn"); render(); return; }
  if (cost > 0) S.gold -= cost;
  t.molaUsed = 1;
  if (isDiscounted) t.hanDiscountUsed = 1;
  t.morale = Math.min(100, (t.morale ?? 84) + 22);
  t.fatigue = Math.max(0, (t.fatigue ?? 15) - 35);
  t.noRaid = 1;
  const now = Date.now(), rem = Math.max(1500, t.end - now);
  rescaleTripLegs(t, now, now + rem + 3000);
  const costNote = hasHan ? "Ücretsiz Han" : (isDiscounted ? `${cost} 🪙 · Han indirimi` : `${cost} 🪙`);
  pushTripChronicle(t, `Kervansarayda mola verildi (${costNote}): moral +22, yol riski azaldı.`, "good");
  setLog(`🕌 Kervansaray Molası: Moral yükseldi, yorgunluk azaldı (${costNote}).`, "good");
  playSfx("rest"); save(); render();
}

function hireTripEscort() {
  const t = S.trip; if (!t || t.escortUsed || t.noRaid || S.enc) return;
  const cost = 75;
  if (S.gold < cost) { setLog("Geçici muhafız tutmak için 75 altın gerekiyor.", "warn"); playSfx("warn"); render(); return; }
  S.gold -= cost;
  t.escortUsed = 1;
  const oldRisk = t.riskPct ?? 12;
  t.riskPct = Math.max(2, Math.round(oldRisk * 0.5));
  t.morale = Math.min(100, (t.morale ?? 84) + 8);
  pushTripChronicle(t, `Geçici muhafız tutuldu (-${cost} 🪙): risk %${oldRisk} → %${t.riskPct}, moral +8.`, "good");
  setLog(`🛡️ Geçici Muhafız: Baskın riski %${oldRisk} → %${t.riskPct} düştü (-${cost} 🪙).`, "good");
  playSfx("depart"); save(); render();
}

function detourTripPass() {
  const t = S.trip; if (!t || t.detourUsed || S.enc) return;
  t.detourUsed = 1;
  const oldRisk = t.riskPct ?? 12;
  t.riskPct = Math.max(2, oldRisk - 12);
  t.fatigue = Math.min(100, (t.fatigue ?? 12) + 5);
  const now = Date.now(), rem = Math.max(1500, t.end - now);
  rescaleTripLegs(t, now, now + rem + 5000);
  pushTripChronicle(t, `Güvenli çevre yolu seçildi (+5 sn): risk %${oldRisk} → %${t.riskPct}.`, "info");
  setLog(`↩️ Güvenli Çevre Yolu: Süre +5 sn uzadı, baskın riski %${oldRisk} → %${t.riskPct} düştü.`, "good");
  playSfx("rest"); save(); render();
}

function activeWars(): WarDef[] { const y = yr(); return WARS.filter((w) => y >= w.y1 && y <= w.y2); }
function isWarEdge(u: number, v: number): boolean {
  const su = C[u].st, sv = C[v].st;
  if (su === sv) return false;
  return activeWars().some((w) => (w.a === su && w.b === sv) || (w.a === sv && w.b === su));
}

const isSeaEdge = (u: number, v: number): boolean => SEA_E.some(([a, b]) => (a === u && b === v) || (a === v && b === u));
const ADJ: Array<Array<{ to: number; sea: boolean }>> = C.map(() => []);
LAND_E.forEach(([u, v]) => { ADJ[u].push({ to: v, sea: false }); ADJ[v].push({ to: u, sea: false }); });
SEA_E.forEach(([u, v]) => { ADJ[u].push({ to: v, sea: true }); ADJ[v].push({ to: u, sea: true }); });

const KEY = "kervan_selcuklu_v8";

let S!: GameState;
let tab = "m", cvSub = "land", rs = 0, hc = 0, sel: number | null = null, dd = 0, mapGood = -1, hanOpen = 0, mktFilter = "all", mktInStock = false, mktQuery = "", mktSort = "def", mktOpen = -1, mktQty = 1, mapLegend = false, isPaused = false, _pauseAt = 0;
let cfT: ReturnType<typeof setTimeout> | undefined;
let dynastySummary: DynastySummary | null = null;
const cityDisplayName = (name: string): string => name === "Nikaia" ? "Nikaia (İznik)" : name;
function seenFreshnessInfo(ci: number) {
  if (S && ci === S.at) return { known: true, ageDays: 0, label: "Canlı piyasa", cls: "live" };
  const seen = (S && S.seen) || {};
  let maxT = 0;
  const prefix = ci + "-";
  for (const k in seen) {
    const entry = seen[k];
    if (k.startsWith(prefix) && typeof entry === "object" && entry && typeof entry.t === "number" && entry.t > maxT) {
      maxT = entry.t;
    }
  }
  if (!maxT) return { known: false, ageDays: 999, label: "Piyasa bilinmiyor", cls: "" };
  const ageDays = Math.max(0, Math.floor((Date.now() - maxT) / CF.day));
  if (ageDays === 0) return { known: true, ageDays: 0, label: "Bugün güncellendi", cls: "live" };
  if (ageDays <= 3) return { known: true, ageDays, label: ageDays + " gün önce", cls: "live" };
  return { known: true, ageDays, label: ageDays + " gün önce (eski)", cls: "stale" };
}

function worldEventsStripHtml() { return contextViews.worldEventsStripHtml(); }

const seljukStarSvg = (col = "#d4a22c") => `<svg class="slj-orn" viewBox="0 0 40 40" aria-hidden="true"><g fill="none" stroke="${col}" stroke-width="1.3"><rect x="10" y="10" width="20" height="20" rx="1"/><rect x="10" y="10" width="20" height="20" rx="1" transform="rotate(45 20 20)"/><circle cx="20" cy="20" r="4.2"/></g></svg>`;
let mapFull = false, mapZoom = 2.65, mapCenter: WorldPoint = [1400, 980], mapInited = false;

const day = (st: Partial<GameState> = S): number => Math.max(1, Math.floor((Date.now() - ((st && st.t0) || Date.now())) / CF.day) + 1);
const rnd = (n: number): number => Math.floor(Math.random() * n);

const gameDate = (st: Partial<GameState> = S) => computeGameDate(day(st), (st && st.y0) || 1229);
const gameDateStr = (st: Partial<GameState> = S): string => gameDate(st).formatted;
const yr = (st: Partial<GameState> = S): number => gameDate(st).year;
const era = (): number => yr() >= 1243 ? 1 : 0;
const ssnIdx = (): number => gameDate().seasonIdx;
const ssn = () => SSN[ssnIdx()];
const ssnMult = (g: number): number => {
  const s = ssnIdx();
  if (s === 0 && (g === 6 || g === 13 || g === 11 || g === 14)) return 0.85;
  if (s === 1 && (g === 4 || g === 9 || g === 17)) return 0.85;
  if (s === 2 && (g === 5 || g === 9 || g === 7 || g === 0 || g === 21 || g === 36)) return 0.85;
  if (s === 3 && (g === 3 || g === 0 || g === 7 || g === 2 || g === 16)) return 1.22;
  return 1;
};

const hasPerk = (id: string): boolean => (S.gqClaimed || []).includes(id);
const gqCapBonus = (): number => (hasPerk("q1") ? 2 : 0) + (hasPerk("q4") ? 4 : 0) + (hasPerk("q7") ? 6 : 0);
const gqTaxBonus = (): number => (hasPerk("q2") ? 0.01 : 0) + (hasPerk("q8") ? 0.02 : 0);
const gqSaleBonus = (c: number): number => (hasPerk("q6") ? 0.03 : 0) + (hasPerk("q8") ? 0.04 : 0) + (hasPerk("q5") && EAST_CITIES.includes(c) ? 0.04 : 0);
const totalCap = (): number => (S.cap || 30) + gqCapBonus();
const activeFlagship = () => (S && Array.isArray(S.fleet) ? S.fleet.find((s) => s && s.mode === "flagship") || null : null);
const hasAnyTersane = (): boolean => Object.values((S && S.ports) || {}).some((lv) => lv >= 3);
const flagshipCapBonus = (): number => { const fl = activeFlagship(); if (!fl) return 0; return computeShipEffectiveCap(fl.y, fl.hull); };
const effectiveCap = (): number => totalCap() + (((S && S.trip) ? S.trip.hasSea : PORTS_SET.has(S ? S.at : 0)) ? flagshipCapBonus() : 0);
const gqVal = (q: { stat?: string }): number => q.stat === "hans" ? (S.ks || []).reduce((a, b) => a + b, 0) : ((S.gq || {})[q.stat || ""] || 0);
const readyQuests = (): number => GUILD_Q.filter((q) => !hasPerk(q.id) && gqVal(q) >= q.goal).length;

function claimQuest(id: string) {
  const q: GuildQuestWithStat | undefined = GUILD_Q.find((x) => x.id === id);
  if (!q || hasPerk(id) || gqVal(q) < q.goal) return;
  S.gqClaimed = S.gqClaimed || [];
  S.gqClaimed.push(id);
  S.gold += q.rGold;
  S.rep = (S.rep || 0) + q.rRep;
  S.xp = (S.xp || 0) + 25;
  beep(740, 0.2);
  setLog(`Lonca kontratı tamamlandı: ${q.t} (+${q.rGold} altın, ${q.perk}).`, "good");
  save(); render();
}

const wx = (): number => S.wx && S.wx.until >= day() ? S.wx.m : 1;
const km = (a: number, b: number): number => Math.hypot((C[a].p[0] - C[b].p[0]) * 86, (C[a].p[1] - C[b].p[1]) * 111);
// ---- v44: Arazi, geçit ve mevsim etkileri ----
const _tzC = new Map<number, { z: TerrainZone | null; pass: MountainPass | null }>();
function terrainOf(a: number, b: number) {
  const k = a * 1000 + b;
  let r = _tzC.get(k);
  if (r !== undefined) return r;
  r = { z: null, pass: null };
  if (!isSeaEdge(a, b)) {
    const lo = (C[a].p[0] + C[b].p[0]) / 2, la = (C[a].p[1] + C[b].p[1]) / 2;
    r.z = TZ.find((z) => lo >= z[1] && lo <= z[2] && la >= z[3] && la <= z[4]) || null;
    r.pass = PASSES.find((p) => Math.hypot(lo - p[1], la - p[2]) < 1.1) || null;
  }
  _tzC.set(k, r); _tzC.set(b * 1000 + a, r);
  return r;
}
function terrSpd(a: number, b: number): number {
  if (isSeaEdge(a, b)) { const w = ssnIdx(); return w === 3 ? 1.10 : w === 2 ? 1.04 : 1; }
  const z = terrainOf(a, b).z; if (!z) return 1;
  let m = z[5]; const w = ssnIdx();
  if (z[7] === "mtn" && w === 3) m *= 1.12;
  if (z[7] === "des" && w === 1) m *= 1.06;
  if (z[7] === "plain" && w === 0) m *= 1.05;
  return m;
}
function terrRisk(a: number, b: number): number {
  if (isSeaEdge(a, b)) { const w = ssnIdx(); return w === 3 ? 0.03 : w === 2 ? 0.015 : 0; }
  const t = terrainOf(a, b); if (!t.z && !t.pass) return 0;
  let r = (t.z ? t.z[6] : 0) + (t.pass ? t.pass[3] : 0); const w = ssnIdx();
  if (t.z && t.z[7] === "mtn" && w === 3) r += 0.02;
  if (t.pass && w === 3) r += t.pass[3] * 0.6;
  if (t.z && t.z[7] === "des" && w === 1) r += 0.02;
  return r;
}
const edgeSecs = (a: number, b: number, useRest?: boolean): number => {
  const sea = isSeaEdge(a, b);
  const sSp = ssnIdx() === 3 && hasPerk("q3") ? 1.12 : ssn().sp;
  const restM = (useRest && S.rested) ? 0.85 : 1;
  const fl = sea ? activeFlagship() : null;
  const seaM = sea ? (fl ? computeShipSpeedMult(fl.y, fl.hull, hasAnyTersane()) : 0.82) : 1;
  const wLoad = Math.max(0, totalWeight() / maxWeight() - 0.75);
  const corM = (!sea && isCaravanseraiCorridorEdge((S.ks && S.ks[a]) || 0, (S.ks && S.ks[b]) || 0)) ? 0.80 : 1;
  const sk1 = (S.sk && S.sk[1]) || 0;
  return Math.max(4, Math.round(km(a, b) * CF.speed * wx() * sSp * restM * seaM * corM * terrSpd(a, b) * (1 + Math.min(0.22, wLoad * 0.65)) * (1 - 0.03 * ((S.ks[a] || 0) + (S.ks[b] || 0))) * (1 - 0.04 * sk1)));
};
const edgeRisk = (a: number, b: number): number => {
  const sea = isSeaEdge(a, b);
  const fl = sea ? activeFlagship() : null;
  const warB = isWarEdge(a, b) ? 0.12 : 0;
  const base = (sea ? (0.17 * (fl ? (SHIP_TYPES[fl.y] || SHIP_TYPES[0]).riskMult : 1)) : 0.21) + warB;
  const corR = (!sea && isCaravanseraiCorridorEdge((S.ks && S.ks[a]) || 0, (S.ks && S.ks[b]) || 0)) ? 0.25 : 1;
  const dpA = dipPerk(C[a].st, isWarEdge(a, b));
  const dpB = dipPerk(C[b].st, isWarEdge(a, b));
  const dipRM = Math.max(0.75, Math.min(1.45, (dpA.riskMult + dpB.riskMult) / 2));
  return Math.max(0.01, Math.max(0.02, base - 0.04 * ((S.ks[a] || 0) + (S.ks[b] || 0))) * (1 - 0.2 * (S.gd || 0)) * (S.fm ? 0.8 : 1) * (era() ? 1.2 : 1) * ssn().rk * dipRM * corR + terrRisk(a, b) * corR + Math.max(-0.05, worldRiskMod(a, b)));
};

const edgeToll = (a: number, b: number): number => {
  const sea = isSeaEdge(a, b);
  const t = terrainOf(a, b);
  const passFee = t.pass ? Math.round((t.pass[3] || 0) * 180) : 0;
  const taxFee = Math.round(tax(b) * 80);
  const ownedPort = sea && ((S.ports && S.ports[a] > 0) || (S.ports && S.ports[b] > 0));
  const seaFee = sea ? (ownedPort ? 10 : 28) : 0;
  return passFee + taxFee + seaFee;
};

// Dijkstra En Kısa Kara + Deniz Yolu (En Hızlı / En Güvenli / En Ucuz)
let routeMode: RouteMode = "fast";
let findPath = function (a: number, b: number, useRest?: boolean, mode?: string): RoutePlan {
  if (a === b) return { path: [a], secs: 0, risk: 0, hasSea: false };
  const safe = mode === "safe";
  const cheap = mode === "cheap";
  const route = findShortestRoute({
    nodeCount: C.length,
    from: a,
    to: b,
    neighbors: (node) => ADJ[node],
    edgeCost: (u, ed) => {
      const secs = edgeSecs(u, ed.to, useRest), rk = edgeRisk(u, ed.to);
      if (safe) return { seconds: secs, weight: secs * (1 + rk * 7) + (ed.sea ? 8 : 0) - (S.ks[ed.to] || 0) * 3 };
      if (cheap) return { seconds: secs, weight: secs * 0.4 + edgeToll(u, ed.to) * 0.85 };
      return { seconds: secs, weight: secs };
    },
  });
  if (!route) return { path: [a], secs: Infinity, risk: 0.65, hasSea: false };
  const { path } = route;
  let rSum = 0, hasSea = false;
  for (let i = 0; i < path.length - 1; i++) {
    rSum += edgeRisk(path[i], path[i + 1]);
    if (isSeaEdge(path[i], path[i + 1])) hasSea = true;
  }
  const avgR = rSum / Math.max(1, path.length - 1);
  const hanBonus = path.slice(1, -1).reduce((acc, m) => acc + 0.025 * (S.ks[m] || 0), 0);
  const totalR = Math.min(0.65, Math.max(0.02, avgR * (1 + (path.length - 2) * 0.10) - hanBonus));
  return { path, secs: route.seconds, risk: totalR, hasSea };
};

const settingsActions = createSettingsActions({
  getState: () => S,
  setTab: (t) => { tab = t; },
  getPaused: () => isPaused,
  setPaused: (v) => { isPaused = v; },
  hasDynastySummary: () => !!dynastySummary,
  clearDynastySummary: () => { dynastySummary = null; },
  setFull: (b) => setFull(b),
  setMapZoom: (z) => { mapZoom = z; },
  setMapInited: (v) => { mapInited = v; },
  clearConfirmFlags: () => { rs = 0; hc = 0; },
  beep: (f, d) => beep(f, d),
  save: () => save(),
  render: () => render(),
});
const {
  applyTheme,
  cycTheme,
  setVol,
  setFx,
  setDefZoom,
  openSettings,
  openTutorial,
  togglePause,
  resumeGame,
  goTitleScreen,
  closeDynastyModal,
} = settingsActions;

function armConfirm(type: "rs" | "hc") {
  clearTimeout(cfT);
  if (type === "rs") { rs = 1; hc = 0; } else { hc = 1; rs = 0; }
  cfT = setTimeout(() => { rs = 0; hc = 0; render(); }, 5000);
}
function stateBadgeHtml(stKey: string): string {
  const st = (STATES as Record<string, { sn: string; c: string }>)[stKey] || STATES.seljuk;
  return `<span class="st-badge"><i class="st-dot" style="background:${st.c}"></i>${st.sn}</span>`;
}

// Kervansaray Konaklama
const lodgeKey = (): string => day() + "-" + S.at;
const lodgeDone = (): boolean => S.lodgeKey === lodgeKey();
const sofraBonus = (c: number): number => (S.sofra && S.sofra.c === c && S.sofra.until >= day()) ? 0.04 : 0;

function stayHan(opt: number) {
  if (S.trip || lodgeDone()) return;
  const hanLv = S.ks[S.at] || 0;
  const cost = hanLv >= 2 ? 0 : Math.max(15, 35 - hanLv * 10);
  if (S.gold < cost) { setLog("Konaklama için " + cost + " altın gerekiyor.", "warn"); save(); render(); return; }
  S.gold -= cost;
  S.lodgeKey = lodgeKey();
  if (opt === 0) {
    for (let k = 0; k < 4; k++) recAt(rnd(C.length));
    S.xp = (S.xp || 0) + 3;
    setLog("Kervansarayda tüccarlarla sohbet ettin: 4 şehrin güncel pazar fiyatları öğrenildi.", "good");
  } else if (opt === 1) {
    S.rested = 1;
    S.xp = (S.xp || 0) + 3;
    setLog("Hayvanlar dinlendi ve teçhizat onarıldı: bir sonraki seferin %15 daha hızlı olacak.", "good");
  } else {
    S.sofra = { c: S.at, until: day() + 1 };
    S.rep = (S.rep || 0) + 4;
    S.xp = (S.xp || 0) + 4;
    setLog(C[S.at].n + " Ahi sofrasına katıldın: +4 itibar ve bu şehirde satışlara +%4.", "good");
  }
  hanOpen = 0; beep(580, 0.12); save(); render();
}

function hanCardHtml(): string {
  const hanLv = S.ks[S.at] || 0, done = lodgeDone();
  const cost = hanLv >= 2 ? 0 : Math.max(15, 35 - hanLv * 10);
  const costTxt = cost === 0 ? "Ücretsiz (Han Sv." + hanLv + ")" : cost + " altın";
  if (done) {
    return `<div class="card tq-b slj-card">${seljukStarSvg("#0b7a84")}<h4><span>🕌 ${C[S.at].n} Kervansarayı</span><small>Bugün konaklandı ✓</small></h4><div class="qdesc">${S.rested ? "Kervan dinç (sonraki yolculuk %15 hızlı). " : ""}${sofraBonus(S.at) > 0 ? "Ahi sofrası bereketi aktif (+%4 satış). " : ""}Yarın veya başka bir şehirde yeniden konaklayabilirsin.</div></div>`;
  }
  if (!hanOpen) {
    return `<div class="card gold-b slj-card" style="display:flex;justify-content:space-between;align-items:center;gap:10px">${seljukStarSvg("#d4a22c")}<div><b>🕌 ${C[S.at].n} Kervansarayı</b><small style="display:block;color:var(--mut);font-size:13px">Konakla: istihbarat, dinç kervan veya Ahi itibarı (${costTxt})</small></div><button data-action="openHan">Konakla</button></div>`;
  }
  return `<div class="card gold-b slj-card">${seljukStarSvg("#d4a22c")}
    <h4><span>🕌 ${C[S.at].n} Kervansarayı</span><small>Ücret: ${costTxt}</small></h4>
    <div class="qdesc">Yol yorgunluğunu at ve kervansaray imkânlarından birini seç:</div>
    <div class="bt">
      <button data-action="stayHan" data-arg="0">📜 İstihbarat (4 şehir)</button>
      <button data-action="stayHan" data-arg="1">🐎 Kervan Bakımı (+%15 hız)</button>
      <button data-action="stayHan" data-arg="2">🍲 Ahi Sofrası (+4 itibar)</button>
    </div>
  </div>`;
}

function raidP(path: number[], noRaid: number, hasSea: boolean, overrideRiskPct?: number) {
  if (noRaid || !L()) return;
  const rk = typeof overrideRiskPct === "number" ? Math.max(0, Math.min(0.95, overrideRiskPct / 100)) : findPath(path[0], path[path.length - 1], false).risk;
  if (Math.random() >= rk) return;
  const f = 0.26 + Math.random() * 0.26;
  let v = 0, n = 0;
  S.inv.forEach((q, i) => { const l = Math.ceil(q * f); if (l) { S.inv[i] -= l; n += l; v += l * S.avg[i]; if (!S.inv[i]) S.avg[i] = 0; } });
  if (S.ins) S.gold += Math.round(v / 2);
  beep(260, 0.2);
  setLog((hasSea ? "Deniz korsanları" : "Haydutlar") + " kervanını bastı: " + n + " mal kaybettin" + (S.ins ? ", sigorta " + Math.round(v / 2) + " altın ödedi." : "."), "bad");
}

function up(k: string, i: number) {
  let c: number;
  if (k === "ks") { if (S.ks[i] >= 3) return; c = KSC[S.ks[i]]; }
  else if (k === "gd") { if ((S.gd || 0) >= 3) return; c = GDC[S.gd || 0]; }
  else { if (S.ins) return; c = INSC; }
  if (S.gold < c) setLog("Yetersiz altın: " + c + " gerekiyor.", "warn");
  else {
    S.gold -= c;
    if (k === "ks") { S.ks[i]++; setLog(C[i].n + " hanı gelişti.", "good"); }
    else if (k === "gd") { S.gd = (S.gd || 0) + 1; setLog("Muhafız birliği güçlendi.", "good"); }
    else { S.ins = 1; setLog("Sigorta yapıldı.", "good"); }
    beep(580, 0.1);
  }
  save(); render();
}


// Investment management is initialized after city/economy data is ready.
// Fleet simulation is initialized with the other runtime services below.
// Fleet actions and panel rendering live in fleetSimulation.ts.
function setCvSub(v: string) { cvSub = v === "sea" ? "sea" : "land"; render(); }

let invSub = "all";
function setInvSub(v: string) { invSub = ["all", "trade", "estate", "finance", "diplo"].includes(v) ? v : "all"; render(); }
const accOpen: Record<string, boolean> = {};
function accSet(k: string, o: boolean) { accOpen[k] = o; }
function accW(k: string, t: string | null, html: string, meta?: string) {
  html = String(html);
  if (t == null) {
    const m = html.match(/^\s*<h3>([\s\S]*?)<\/h3>/);
    if (m) { t = m[1]; html = html.slice(m[0].length); } else t = "Bölüm";
  }
  return `<details class="acc"${accOpen[k] ? " open" : ""} data-action="accSet" data-arg="${k}"><summary><span>${t}</span><span class="am">${meta || ""}</span></summary><div class="accb">${html}</div></details>`;
}
function corridorEdgeTotal() {
  let n = 0; const ks = (S && S.ks) || [];
  LAND_E.forEach(([u, v]) => { if (isCaravanseraiCorridorEdge(ks[u] || 0, ks[v] || 0)) n++; });
  return n;
}
function invPanelHtml({ key, title, html, meta, reqLv, curLv, ownedCount, hint }: { key: string; title: string; html: string; meta: string; reqLv: number; curLv: number; ownedCount: number; hint: string }) {
  const unlocked = isInvestmentUnlocked(reqLv, curLv, ownedCount);
  const badge = `<span class="tag inv-lvl${unlocked ? " ok" : " lock"}">${unlocked ? `Sv ${reqLv}` : `🔒 Sv ${reqLv}`}</span>`;
  if (!unlocked) {
    return `<div class="inv-locked"><div><b>${title}</b>${badge}<small>${hint} • Seviye ${reqLv}’de açılır (şu an Sv ${curLv})</small></div><span class="px">Kilitli</span></div>`;
  }
  return accW(key, `${title} ${badge}`, html, meta);
}
function hanTab(){
  const curLv=lvl();
  const corTot=corridorEdgeTotal();
  let h=`<p class="key">Han, kara ve deniz kervanlarına konaklama ve güvenlik sağlar (Sv.2+ ücretsiz). Ardışık iki şehirde han kurduğunda <b>Kervansaray Koridoru</b> oluşur: o hatta <b>+%20 hız</b> ve <b>-%75 baskın riski</b>! Aktif koridor hattı: <b>${corTot}</b>.</p>`;
  C.forEach((c,i)=>{
    const l=S.ks[i]||0;
    h+=`<div class="row"><div class="nm"><b>${c.n}</b> hanı ${stateBadgeHtml(c.st)}<small>Seviye ${l}/3</small></div>${l<3?`<button data-action="up" data-arg="ks" data-arg2="${i}">${KSC[l]} altın</button>`:`<span class="px">Tam</span>`}</div>`;
  });
  const sHan=h;h="";
  h+=`<div class="row"><div class="nm"><b>Muhafız birliği</b><small>Seviye ${S.gd}/3, kara ve deniz riski azalır</small></div>${S.gd<3?`<button data-action="up" data-arg="gd" data-arg2="0">${GDC[S.gd]} altın</button>`:`<span class="px">Tam</span>`}</div>`;
  h+=`<div class="row"><div class="nm"><b>Sigorta</b><small>Haydut ve korsan kaybının yarısını öder</small></div>${S.ins?`<span class="px">Var</span>`:`<button data-action="up" data-arg="ins" data-arg2="0">${INSC} altın</button>`}</div>`;
  const sGd=h;h="";
  h+=`<p class="key">Ahi itibarın: ${RN[rl()]}. Gümrük vergisi %${Math.round(tax()*100)}.</p>`;
  h+=`<div class="row"><div class="nm"><b>Sultan fermanı</b><small>Usta itibarı gerekir. Gümrük %3 düşer, baskın riski azalır</small></div>${S.fm?`<span class="px">Var</span>`:`<button data-action="dl" data-arg="fm" data-arg2="0">2500 altın</button>`}</div>`;
  TR.forEach((t,i)=>{h+=`<div class="row"><div class="nm"><b>${t.n} anlaşması</b><small>Kalfa itibarı gerekir. ${t.c.map(j=>C[j].n).join(", ")} şehirlerinde lüks mallar +%8</small></div>${S.tr[i]?`<span class="px">Var</span>`:`<button data-action="dl" data-arg="tr" data-arg2="${i}">1200 altın</button>`}</div>`});
  const sImt=h;h="";
  const stripH3 = (x: string) => String(x).replace(/^\s*<h3>[\s\S]*?<\/h3>/, "");
  const sDip=stripH3(dipHtml()),sLoan=stripH3(loanHtml()),sVk=stripH3(vkHtml());
  h+=`<p class="key">Atölyelerin üretim hızı ve depo kapasitesi <b>işçi sayısına</b>, <b>zamana</b> ve <b>şehrin üretim kapasitesine</b> bağlıdır. İşleme atölyelerine hammadde yükledikçe mamul üretilir ve ek ücret ödemeden alınır; Tuzla ve madenlerde ise stoğu alırken temel fiyatın %40’ını ödersin. İpek atölyen varsa Halı atölyesi %30 hızlanır. Bulunduğun şehir: ${C[S.at].n}.</p><div class="row"><div class="bt bws">${WS.map((t,k)=>{const ban=isAlcohol(t.g)&&isMuslimCity(S.at);return `<button${ban?" disabled title=\"Müslüman şehirlerde yasak\"":""} data-action="wsBuild" data-arg="${k}">${t.e} ${t.bn||t.n.split(" ")[0]} (${t.c})</button>`;}).join("")}</div></div>`;
  const localWs=S.ws.filter(w=>w.c===S.at&&Math.floor(w.s)>0).length;if(localWs>1)h+=`<div class="row"><div class="nm"><b>${C[S.at].n} Atölyeleri</b><small>${localWs} atölyede alınacak stok hazır</small></div><button data-action="wsTakeAll">📦 Tümünü Al</button></div>`;
  S.ws.forEach((w,i)=>{const t=WS[w.k],cap=wsCap(w),stTxt=w.s>=cap?"Depo dolu":(S.gold<1?"Altın yetersiz":(t.in&&(w.in||0)<0.1?"Hammadde bekliyor":"Üretiyor"));h+=`<div class="row"><div class="nm">${t.e} <b>${t.n}</b> ${C[w.c].n} <small>(${stTxt})</small><small>Stok <span data-ws="${i}">${Math.floor(w.s)}</span>/${cap} • Kapasite %${Math.round(cityProdCap(w.c)*100)} • İşçi ${w.w}/5 • Gider ${(wsOpexPerSec(w)*10).toFixed(1)}🪙${t.in?` • Hammadde <span data-wi="${i}">${Math.floor(w.in||0)}</span>/60 (${t.in[1]} ${G[t.in[0]][0]} → ${t.in[2]} ${G[t.g][0]})`:""}</small></div><div class="bt">${t.in?`<button data-action="wsLoad" data-arg="${i}">${G[t.in[0]][1]} Yükle</button>`:""}<button data-action="wsHire" data-arg="${i}">İşçi 300</button><button data-action="wsTake" data-arg="${i}">Stoğu al</button><button data-action="wsSellLocal" data-arg="${i}">Pazara Sat</button></div></div>`});
  const sTef=tefHtml(),sIqta=iqtaHtml(),sPorts=portsHtml(),sWh=whHtml(),sProps=propsHtml(),sAg=agentsHtml();
  const iqCnt=Object.keys(S.iqta||{}).length,ptCnt=Object.keys(S.ports||{}).length,whCnt=Object.values(S.wh||{}).filter(x=>x&&x.lv>0).length;
  const hanOwned=(S.ks||[]).filter(v=>v>0).length,trOwned=(S.tr||[]).filter(Boolean).length;
  const passiveIn=iqtaDayIncome()+portDayIncome()+propsDayIncome(),passiveOut=whDayUpkeep();

  const groups=[
    {
      id:"trade",
      label:"Ticaret & Depo",
      items:[
        {key:"han",title:"Hanlar",html:sHan,meta:hanOwned+" han • "+(S.ks||[]).reduce((a,v)=>a+(v||0),0)+"/"+C.length*3,reqLv:1,ownedCount:hanOwned,hint:"Şehirlerde konaklama, indirim ve kervansaray koridoru kur"},
        {key:"ws",title:"Atölyeler (En fazla 6)",html:h,meta:S.ws.length+"/6",reqLv:1,ownedCount:S.ws.length,hint:"Hammaddeden mamul mal üreten sabit atölyeler"},
        {key:"wh",title:"Şehir Ambarları (Depo)",html:sWh,meta:whCnt+"/"+WAREHOUSE_MAX+" • -"+whDayUpkeep()+" 🪙/gün",reqLv:3,ownedCount:whCnt,hint:"Ucuzken aldığın malları ambarlarda bekletip kârla sat"},
        {key:"agents",title:"Ticaret Temsilcileri",html:sAg,meta:(S.agents||[]).length+"/"+curEmpireTier().maxAgents,reqLv:5,ownedCount:(S.agents||[]).length,hint:"Şehirlerde otomatik fiyat takibi ve temsilci ağı kur"},
      ]
    },
    {
      id:"estate",
      label:"Mülk & İkta",
      items:[
        {key:"props",title:"Ticari Mülkler (En fazla "+PROP_MAX+")",html:sProps,meta:(S.props||[]).length+"/"+PROP_MAX+" • +"+propsDayIncome()+" 🪙/gün",reqLv:3,ownedCount:(S.props||[]).length,hint:"Dükkân, bedesten ve han mülklerinden günlük kira geliri"},
        {key:"ports",title:"Liman İmtiyazları & Tersane (En fazla "+PORT_MAX+")",html:sPorts,meta:ptCnt+"/"+PORT_MAX+" • +"+portDayIncome()+" 🪙/gün",reqLv:3,ownedCount:ptCnt,hint:"Liman harcı geliri, gümrük indirimi ve tersane"},
        {key:"iqta",title:"İktalar (En fazla 5)",html:sIqta,meta:iqCnt+"/5 • +"+iqtaDayIncome()+" 🪙/gün",reqLv:5,ownedCount:iqCnt,hint:"Yüksek öşür geliri ve vergi ayrıcalığı sağlayan devlet iktaları"},
      ]
    },
    {
      id:"finance",
      label:"Finans & Lonca/Vakıf",
      items:[
        {key:"loan",title:"Sarraf & Kredi",html:sLoan,meta:S.loan?"Borç "+S.loan.a+" 🪙":"Temiz",reqLv:1,ownedCount:S.loan?1:0,hint:"Sarraftan sermaye kredisi kullan"},
        {key:"tef",title:"Tefeci & Vadeli Borç",html:sTef,meta:S.tef?"Borç "+S.tef.a+" 🪙":((S.tefOut||[]).length?(S.tefOut.length+" aktif tefe"):"Temiz"),reqLv:3,ownedCount:(S.tef?1:0)+((S.tefOut||[]).length),hint:"Yüksek faizli kısa vade borç al veya tüccara borç ver"},
        {key:"vk",title:"Vakıflar",html:sVk,meta:(S.vk||[]).length+" vakıf",reqLv:3,ownedCount:(S.vk||[]).length,hint:"Hanedan mirası ve vergi avantajı kazandıran hayır vakıfları"},
      ]
    },
    {
      id:"diplo",
      label:"Diplomasi & Güvenlik",
      items:[
        {key:"gd",title:"Muhafız ve Sigorta",html:sGd,meta:"Sv "+S.gd+"/3 • "+(S.ins?"Sigortalı":"Sigorta yok"),reqLv:1,ownedCount:(S.gd||0)+(S.ins?1:0),hint:"Baskın riskini düşür ve yük sigortası yaptır"},
        {key:"dip",title:"Diplomasi",html:sDip,meta:"İtibar "+RN[rl()],reqLv:1,ownedCount:1,hint:"Devletlerle elçilik ve hediye ile gümrük vergisi düşür"},
        {key:"imt",title:"İmtiyaz ve Anlaşmalar",html:sImt,meta:(S.fm?"Ferman var":"Ferman yok")+" • "+trOwned+"/"+TR.length,reqLv:3,ownedCount:(S.fm?1:0)+trOwned,hint:"Sultan fermanı ve bölge ticaret ayrıcalıkları"},
      ]
    }
  ];

  const tabs=[{id:"all",l:"Tümü"},...groups.map(g=>({id:g.id,l:g.label}))];
  let out=`<div class="inv-summary"><div><b>Sv ${curLv}</b> · ${curEmpireTier().title}<small>Günlük pasif net: <span class="${passiveIn-passiveOut>=0?"pos":"neg"}">${passiveIn-passiveOut>=0?"+":""}${fmt(passiveIn-passiveOut)} 🪙/gün</span></small></div><div class="inv-tier-hint">Kademe: <span class="tag inv-lvl ok">Sv 1</span> <span class="tag inv-lvl${curLv>=3?" ok":" lock"}">Sv 3</span> <span class="tag inv-lvl${curLv>=5?" ok":" lock"}">Sv 5</span></div></div>`;
  out+=`<div class="filter-bar sub" role="tablist" aria-label="Yatırım kategorileri">${tabs.map(t=>`<button role="tab" aria-selected="${invSub===t.id?"true":"false"}" class="${invSub===t.id?"on":""}" data-action="setInvSub" data-arg="${t.id}">${t.l}</button>`).join("")}</div>`;

  const visibleGroups=invSub==="all"?groups:groups.filter(g=>g.id===invSub);
  for(const grp of visibleGroups){
    const openCount=grp.items.filter(it=>isInvestmentUnlocked(it.reqLv,curLv,it.ownedCount)).length;
    out+=`<h3 class="inv-sec"><span>${grp.label}</span><small>${openCount}/${grp.items.length} açık</small></h3>`;
    out+=grp.items.map(it=>invPanelHtml({...it,curLv})).join("");
  }
  return out;
}

const nw = (): number => S.gold + S.inv.reduce((a, n, i) => a + n * sp(S.at, i), 0) + S.cv.length * 700 + S.ws.length * 900 + iqtaTotalValue() + portsTotalValue() + fleetTotalValue() + whTotalValue() + propsTotalValue() - (S.loan ? S.loan.a : 0) - (S.tef ? S.tef.a : 0);
const gain = (): number => Math.floor(nw() / 1500) + (S.vk || []).reduce((a, v) => a + (v.k ? 0 : (VK[v.t] || { p: 0 }).p), 0);

function heir() {
  const g = gain();
  const netWorthNow = nw();
  if (netWorthNow < 1500 || g < 1) { S.log = "Devretmek için varlığın en az 1500 olmalı."; hc = 0; save(); render(); return; }
  if (!hc) { armConfirm("hc"); S.log = "Emin misin? Devretmek için 5 sn içinde bir kez daha dokun."; render(); return; }
  hc = 0; const o = S, n = def();
  const citiesDiscovered = seenCities();
  const grade = computeDynastyGrade({
    netWorth: netWorthNow,
    profit: o.profit || 0,
    trips: o.trips || 0,
    seenCities: citiesDiscovered,
    legacyPoints: (o.leg || 0) + g,
    waqfCount: (o.vk || []).length,
  });
  n.leg = (o.leg || 0) + g; n.gen = (o.gen || 1) + 1; n.playerName = o.playerName; n.sk = o.sk; n.xp = o.xp; n.cap = o.cap; n.mg = o.mg;
  n.snd = o.snd; n.mus = o.mus; n.fx = o.fx; n.hap = o.hap; n.sv = o.sv; n.mv = o.mv; n.theme = o.theme; n.defZoom = o.defZoom; n.gq = o.gq; n.gqClaimed = o.gqClaimed;
  (o.vk || []).forEach((v) => { v.k = 1; }); n.vk = o.vk || []; n.ach = o.ach || []; n.chief = o.chief || 0; n.chainN = o.chainN || 0; n.loanPaid = o.loanPaid || 0; n.hist = o.hist || []; n.ency = o.ency || []; n.tg = o.tg || {}; n.vs = o.vs || {}; n.dq = o.dq; n.wq = o.wq;
  n.nSell = o.nSell || 0; n.nBuy = o.nBuy || 0; n.nCv = o.nCv || 0; n.nGift = o.nGift || 0; n.nWs = o.nWs || 0; n.qDone = o.qDone || 0;
  if (o.loan) n.loan = Object.assign({}, o.loan, { due: 1 + Math.max(0, o.loan.due - day()) }); n.noLoan = (o.noLoan || 0) > day() ? 1 + (o.noLoan - day()) : 0;
  n.y0 = yr(); n.gold = CF.gold + 150 * Math.min(n.leg, 20);
  n.log = "Yeni nesil başlıyor. Miras puanın: " + n.leg + ".";
  dynastySummary={
    gen:o.gen||1,
    nextGen:n.gen,
    gained:g,
    totalLeg:n.leg,
    netWorth:Math.round(netWorthNow),
    profit:Math.round(o.profit||0),
    trips:o.trips||0,
    cities:citiesDiscovered,
    grade
  };
  S=n;tab="m";dd=0;mapInited=false;isPaused=false;save();render();
}

function agentHire(){
  if(S.trip)return;
  S.agents=S.agents||[];
  const tier=curEmpireTier(),cost=1200+S.agents.length*800;
  if(S.agents.length>=tier.maxAgents){setLog(`Temsilci limiti (${tier.maxAgents}) doldu. İmparatorluk kademeni yükselt.`,"warn");return;}
  if(S.agents.some(a=>a.c===S.at)){setLog("Bu şehirde zaten temsilcin var.","warn");return;}
  if(S.gold<cost){setLog("Temsilci atamak için "+cost+" altın gerekiyor.","warn");return;}
  S.gold-=cost;
  S.agents.push({c:S.at,auto:1,bought:0,earned:0,since:day()});
  recAt(S.at);
  setLog("🏛️ "+C[S.at].n+" şehrine ticaret temsilcisi atandı.","good");beep(560,.1);save();render();
}
function agentDismiss(i: number) {
  if (!S.agents || !S.agents[i]) return;
  const cName = C[S.agents[i].c].n;
  S.agents.splice(i, 1);
  setLog(cName + " temsilcisi geri çağrıldı.", "info"); save(); render();
}
function agentToggleAuto(i: number) {
  if (!S.agents || !S.agents[i]) return;
  S.agents[i].auto = S.agents[i].auto ? 0 : 1;
  save(); render();
}
function agentsHtml(){
  S.agents=S.agents||[];
  const tier=curEmpireTier(),cost=1200+S.agents.length*800;
  let h=`<p class="key"><b>${tier.title}</b> kademesinde en fazla <b>${tier.maxAgents}</b> temsilci atayabilirsin. Temsilciler her gün fiyatları günceller, fırsatları bildirir ve otomatik al-sat yapabilir.</p>`;
  h+=`<div class="row"><div class="nm"><b>${C[S.at].n} Temsilciliği</b><small>Şehirdeki fiyatları her gün takip eder ve fırsatları yakalar.</small></div><button data-action="agentHire">Ata (${cost} 🪙)</button></div>`;
  S.agents.forEach((ag,i)=>{
    const prof=cityProfile(ag.c),bestG=prof.primaryGoods[0],bp=pr(ag.c,bestG);
    h+=`<div class="row"><div class="nm">🏛️ <b>${C[ag.c].n}</b> <small>(${ag.auto?"Otomatik Al-Sat Açık":"Yalnızca İstihbarat"})</small><small>En ucuz: ${G[bestG][1]} ${G[bestG][0]} (${bp} 🪙) • Alım: ${ag.bought||0} • Kazanç: ${Math.round(ag.earned||0)} 🪙</small></div><div class="bt"><button data-action="agentToggleAuto" data-arg="${i}">${ag.auto?"Durdur":"Oto Aç"}</button><button data-action="agentDismiss" data-arg="${i}">Çağır</button></div></div>`;
  });
  return h;
}

const profileViews=createProfileViews(()=>({curEmpireTier,EMPIRE_TIERS,S,nw,seenCities,computeDynastyGrade,C,fmt,yr,era,escapeHtml,gain,volRow,hapOn,day,G,rs,ACH}));
function dynHtml(){return profileViews.dynHtml()}
function settingsTab(){return profileViews.settingsTab()}
function achHtml(){return profileViews.achHtml()}

const volRow = (k: "sv" | "mv", t: string) => `<div class="row"><div class="nm"><b>${t}</b></div><div class="px"><select aria-label="${t}" data-action="setVol" data-arg="${k}">${["Düşük", "Orta", "Yüksek"].map((n, i) => `<option value="${i}"${(S[k] === undefined ? 1 : S[k]) === i ? " selected" : ""}>${n}</option>`).join("")}</select></div></div>`;

function initTutForm() {
  const nmEl = $<HTMLInputElement>("#startName"), ctEl = $<HTMLSelectElement>("#startCity");
  if (nmEl && !nmEl.dataset.inited) { nmEl.value = S.playerName || ""; nmEl.dataset.inited = "1"; }
  if (ctEl && !ctEl.options.length) {
    const sorted = C.map((c, i) => ({ i, n: c.n, st: (STATES[c.st as keyof typeof STATES] || { sn: c.st }).sn })).sort((a, b) => a.n.localeCompare(b.n, "tr"));
    ctEl.innerHTML = sorted.map((o) => `<option value="${o.i}"${o.i === S.at ? " selected" : ""}>${escapeHtml(o.n)} (${escapeHtml(o.st)})</option>`).join("");
    ctEl.dispatchEvent(new Event("change", { bubbles: true }));
  }
}

function tutOk(skip = false) {
  const nmEl = $<HTMLInputElement>("#startName"), ctEl = $<HTMLSelectElement>("#startCity");
  const isInitialStart = !S.trips && !S.nSell && !S.nBuy;
  const fallbackName = S.playerName || "Selçuklu Tüccarı";
  const nm = ((nmEl && nmEl.value.trim()) || fallbackName).slice(0, 40);
  S.playerName = nm;
  if (ctEl && isInitialStart) {
    const ci = +ctEl.value;
    if (!Number.isNaN(ci) && C[ci]) {
      S.at = ci; S.seen = S.seen || {}; S.seen[ci + "-0"] = 1; mapInited = false;
    }
  }
  isPaused = false;
  dynastySummary = null;
  qtyGood = -1;
  mktOpen = -1;
  S.tut = 1;
  if (isInitialStart) {
    setLog(
      skip
        ? "Rehber atlandı, " + C[S.at].n + " şehrinde ticaret başlıyor."
        : "Hoş geldin " + nm + "! " + C[S.at].n + " şehrinden ticaret yolculuğun başlıyor.",
      skip ? "info" : "good",
    );
  }
  saveFlush(); render();
}

const audioEngine = createAudioEngine({
  getState: () => S,
  C,
  getMuslimStates: () => MUSL,
});
const { hapOn, playTone, playSfx, beep, muStep, musSync, initAutoplayGuard } = audioEngine;

const lvl = (): number => Math.floor(Math.sqrt((S.xp || 0) / 40)) + 1;
const sps = (): number => lvl() - 1 - (S.sk || []).reduce((a, b) => a + b, 0);
const xpPct = (): number => { const l = lvl(), cur = 40 * (l - 1) * (l - 1), nxt = 40 * l * l; return Math.min(100, Math.max(0, ((S.xp || 0) - cur) / (nxt - cur) * 100)); };
function skUp(i: number) {
  if (!S.sk) S.sk = [0, 0, 0];
  if (sps() <= 0) setLog("Beceri puanın yok.", "warn");
  else if (S.sk[i] >= 6) setLog("Bu beceri tam.", "warn");
  else { S.sk[i]++; if (i === 2) S.cap = (S.cap || CF.cap) + 3; setLog(SK[i][0] + " yükseldi.", "good"); }
  save(); render();
}
function skHtml() { return `<h3>Beceriler</h3><p class="key">Seviye ${lvl()}, beceri puanı: ${sps()}. Satıştan kâr ettikçe deneyim kazanırsın.</p><div class="key"><div class="pb sm"><i style="width:${xpPct()}%"></i></div></div>` + SK.map((s, i) => `<div class="row"><div class="nm"><b>${s[0]}</b> ${(S.sk || [])[i] || 0}/6<small>${s[1]}</small></div>${((S.sk || [])[i] || 0) < 6 ? `<button data-action="skUp" data-arg="${i}">+1</button>` : `<span class="px">Tam</span>`}</div>`).join(""); }

function npcPlan(n: NpcUnitState, t: number) {
  const idx = Number.isFinite(+n.i) ? Math.abs(Math.floor(+n.i)) % RIV.length : 0;
  n.i = idx;
  const R = RIV[idx] || RIV[0], a = typeof n.b === "number" && n.b >= 0 && n.b < C.length ? n.b : rnd(C.length);
  const blocked = new Set((S.worldEv || []).filter((e) => e.untilDay >= day() && e.city != null && (e.kind === "siege" || e.kind === "blockade")).map((e) => e.city));
  let o = [...C.keys()].filter((i) => i !== a && (R.k === "risk" || !blocked.has(i)));
  if (!o.length) o = [...C.keys()].filter((i) => i !== a);
  if (R.k === "sea") { const q = o.filter((i) => PORTS.includes(i)); if (q.length) o = q; }
  else if (R.k === "east") { const q = o.filter((i) => EAST_CITIES.includes(i)); if (q.length) o = q; }
  let b = o[rnd(o.length)], rt = findPath(a, b, false);
  if (R.k === "short") for (let q = 0; q < 3; q++) { const b2 = o[rnd(o.length)], r2 = findPath(a, b2, false); if (r2.secs < rt.secs) { b = b2; rt = r2; } }
  const gs = R.k === "sea" ? LUX_GOODS : G.map((_, i) => i); let g = gs[0], bestSc = -1e9;
  gs.forEach((i) => {
    if (isAlcohol(i) && (isMuslimCity(a) || isMuslimCity(b))) return;
    const sc = (((C[b] && C[b].m && C[b].m[i]) || 1) * (S.dr[b] ? S.dr[b][i] : 1)) - (((C[a] && C[a].m && C[a].m[i]) || 1) * (S.dr[a] ? S.dr[a][i] : 1));
    if (sc > bestSc) { bestSc = sc; g = i; }
  });
  n.a = a; n.b = b; n.g = g; n.path = rt.path; n.start = t; n.end = t + Math.max(15, rt.secs) * 1450;
}
function npcStep() {
  S.riv = S.riv || [];
  S.npc = Array.isArray(S.npc) ? S.npc.filter((n) => n && typeof n === "object") : [];
  while (S.riv.length < RIV.length) S.riv.push({ w: Math.max(800, Math.round(nw() * (0.6 + Math.random() * 0.5))), ws: 1, cv: 1, bankrupt: 0, lastGain: 0 });
  S.riv.forEach((rv) => { if (rv.ws == null) rv.ws = 1; if (rv.cv == null) rv.cv = 1; if (rv.bankrupt == null) rv.bankrupt = 0; });
  while (S.npc.length < RIV.length) { const n: NpcUnitState = { i: S.npc.length, a: 0, b: rnd(C.length), g: 0, start: 0, end: 0 }; npcPlan(n, Date.now()); S.npc.push(n); }
  let k = 0;
  S.npc.forEach((n, ni) => {
    const idx = Number.isFinite(+n.i) ? Math.abs(Math.floor(+n.i)) % RIV.length : (ni % RIV.length);
    n.i = idx;
    if (!(typeof n.a === "number" && n.a >= 0 && n.a < C.length && typeof n.b === "number" && n.b >= 0 && n.b < C.length && typeof n.g === "number" && n.g >= 0 && n.g < G.length && Number.isFinite(n.end))) {
      npcPlan(n, Date.now());
      return;
    }
    let i = 0;
    while (n.end <= Date.now() && i++ < 4) {
      const e = n.end, d = S.dr, R = RIV[idx] || RIV[0], rv = S.riv![idx] || S.riv![0], me = nw();
      if (!R || !rv) { npcPlan(n, Date.now()); break; }
      if (rv.bankrupt) {
        if (Math.random() < 0.25) { rv.bankrupt = 0; rv.w = 900; rv.cv = 1; rv.ws = 0; rv.lastGain = 0; }
        npcPlan(n, e); continue;
      }
      const mu = (R.m || 1) * (rv.w < me * 0.5 ? 1.35 : rv.w > me * 1.8 ? 0.75 : 1);
      const qty = Math.min(12, 2 + rv.cv * 2);
      const bm = (C[n.b] && C[n.b].m && C[n.b].m[n.g]) || 1, am = (C[n.a] && C[n.a].m && C[n.a].m[n.g]) || 1;
      const spread = Math.max(-0.25, (bm - am) * 0.8);
      let gainVal = Math.round((45 + rv.w * 0.011 * mu + rv.ws * 24 + spread * 120 * qty) * (0.8 + Math.random() * 0.4));
      if (R.k === "risk" && Math.random() < 0.22) gainVal = -Math.round(rv.w * 0.09 + 120);
      if (worldEvFor(n.b).some((ev) => ev.kind === "siege" || ev.kind === "blockade")) gainVal = Math.round(gainVal * 0.45 - 40);
      rv.w = Math.round(rv.w + gainVal); rv.lastGain = gainVal;
      if (rv.w < 220) { rv.bankrupt = 1; rv.cv = 0; rv.ws = 0; if (!S.trip) setLog("📉 " + R.n + " hanedanı iflas etti!", "warn"); }
      else {
        if (rv.w > 4500 && rv.cv < 4 && Math.random() < 0.18) { rv.w -= 900; rv.cv++; }
        if (rv.w > 6500 && rv.ws < 4 && Math.random() < 0.14) { rv.w -= 1400; rv.ws++; }
      }
      if (S.stock && S.stock[n.a] && S.stock[n.a][n.g] > 1) S.stock[n.a][n.g] = Math.max(1, S.stock[n.a][n.g] - Math.min(3, qty));
      const fairCityIdx = S.fair && S.fair.until >= day() ? S.fair.c : null;
      const assetCnt = Object.keys(S.iqta || {}).length + Object.keys(S.wh || {}).length;
      const rMove = !rv.bankrupt ? evaluateRivalMove({
        rivalName: R.n,
        rivalEmoji: R.e,
        targetCityIdx: n.b,
        targetCityName: C[n.b].n,
        goodName: G[n.g][0],
        goodIdx: n.g,
        playerCityIdx: S.at,
        fairCityIdx,
        playerAssetCount: assetCnt,
        rivalWealth: rv.w,
        playerNetWorth: me,
      }) : null;
      const effDest = rMove && rMove.destCityOverride !== null ? rMove.destCityOverride : n.b;
      if (S.stock && S.stock[effDest]) S.stock[effDest][n.g] = Math.min(cityMaxStock(effDest, n.g) + 10, (S.stock[effDest][n.g] || 0) + (rMove ? rMove.stockDelta : Math.min(3, qty)));
      if (d[effDest]) d[effDest][n.g] = Math.max(0.58, d[effDest][n.g] + (rMove ? rMove.drDelta : -0.05));
      if (d[n.a]) d[n.a][n.g] = Math.min(1.42, d[n.a][n.g] + 0.03);
      if (S.ports && S.ports[n.b] >= 2 && PORTS_SET.has(n.b) && !rv.bankrupt) { S.gold += 35; }
      if (rMove && rMove.logText) {
        S.rivFeed = Array.isArray(S.rivFeed) ? S.rivFeed : [];
        S.rivFeed.push({ t: Date.now(), txt: rMove.logText, tone: rMove.tone });
        if (S.rivFeed.length > 6) S.rivFeed.shift();
        if (!S.trip && (rMove.kind === "undercut" || rMove.kind === "fair_visit" || effDest === S.at)) {
          setLog(rMove.logText, rMove.tone);
          k = 1;
        }
      }
      npcPlan(n, e);
    }
  });
  return k;
}
function rkCheck() {
  const y = yr(); if (S.rkY == null || y < S.rkY) { S.rkY = y; return 0; }
  if (y === S.rkY) return 0;
  S.rkY = y; const me = nw(), rank = 1 + (S.riv || []).filter((r) => r.w > me).length, rw = [0, 500, 200, 100][rank] || 0;
  if (rank === 1) S.chief = (S.chief || 0) + 1;
  S.gold += rw;
  setLog(rank === 1 ? "👑 " + y + ": Tüccar Loncası başkanı sensin! +" + rw + " altın." : "📊 " + y + " lonca sıralaman: " + rank + "/" + (RIV.length + 1) + (rw ? " (+" + rw + " altın)" : ""), rank === 1 ? "good" : "info");
  return 1;
}

function rivHtml(){return contextViews.rivHtml()}

const wsCap = (w: WorkshopState) => Math.round(30 * cityProdCap(w.c));
const wsSupplyMod = (w: WorkshopState) => { const T = WS[w.k]; if (!T || !T.in || !S.stock || !S.stock[w.c]) return 1; const ig = T.in[0], r = (S.stock[w.c][ig] || 0) / Math.max(1, cityMaxStock(w.c, ig)); return r >= 0.6 ? 1.15 : r < 0.2 ? 0.85 : 1; };
const wsOpexPerSec = (w: WorkshopState) => w.w * 0.09;
const wsRate = (w: WorkshopState) => w.w / WS[w.k].t * cityProdCap(w.c) * wsSupplyMod(w) * (w.k === 0 && S.ws.some((x) => x.k === 1 || x.k === 13) ? 1.3 : 1) * (1 + ctWs(w.c));
function wsTick() {
  const n = Date.now();
  S.ws.forEach((w) => {
    const dt = Math.min(30, (n - (w.at || n)) / 1000), T = WS[w.k], cap = wsCap(w); w.at = n;
    if (dt <= 0) return;
    const opex = wsOpexPerSec(w) * dt;
    if (T.in) {
      const [, inN, outN] = T.in, p = Math.max(0, Math.min(wsRate(w) * dt, (w.in || 0) / inN * outN, cap - w.s));
      if (p > 0 && S.gold >= 1) { w.opexAcc = (w.opexAcc || 0) + opex; const pay = Math.min(S.gold, Math.floor(w.opexAcc)); if (pay > 0) { S.gold -= pay; w.opexAcc -= pay; w.opex = (w.opex || 0) + pay; } const uc = inN / outN * (w.ia || 0); w.u = ((w.u || 0) * w.s + uc * p) / (w.s + p); w.in = (w.in || 0) - p / outN * inN; w.s += p; }
    } else if (w.s < cap && S.gold >= 1) {
      const p = Math.min(cap - w.s, wsRate(w) * dt);
      if (p > 0) { w.opexAcc = (w.opexAcc || 0) + opex; const pay = Math.min(S.gold, Math.floor(w.opexAcc)); if (pay > 0) { S.gold -= pay; w.opexAcc -= pay; w.opex = (w.opex || 0) + pay; } w.s += p; }
    }
  });
}
function wsSellLocal(i: number) {
  const w = S.ws[i]; if (!w || S.trip || S.at !== w.c) { setLog(C[w?.c || 0].n + " şehrinde olmalısın.", "warn"); return; }
  const T = WS[w.k], qty = Math.floor(w.s); if (qty <= 0) { setLog("Pazara sunulacak stok yok.", "warn"); return; }
  ensureStock();
  const unitP = sp(w.c, T.g), rawFee = T.in ? 0 : Math.round(G[T.g][2] * 0.4), net = Math.max(0, qty * (unitP - rawFee));
  if (net <= 0) { setLog("Bu şehirde satış kârlı değil; yükleyip başka şehre götür.", "warn"); return; }
  const costBasis = T.in ? (w.u || 0) : rawFee;
  S.gold += net; S.profit = (S.profit || 0) + Math.round(qty * (unitP - costBasis)); w.s -= qty;
  S.stock[w.c][T.g] = Math.min(cityMaxStock(w.c, T.g) + 18, (S.stock[w.c][T.g] || 0) + qty);
  S.dr[w.c][T.g] = Math.max(0.58, (S.dr[w.c][T.g] || 1) - 0.02 * qty);
  S.nWs = (S.nWs || 0) + 1; if (T.in) S.chainN = (S.chainN || 0) + qty;
  setLog(qty + " " + G[T.g][0] + " yerel pazara sunuldu: +" + net + " altın.", "good"); beep(520, 0.08); save(); render();
}
function wsBuild(k: number) {
  const T = WS[k]; if (S.trip) return;
  if (S.ws.length >= 6) setLog("En fazla 6 atölyen olabilir.", "warn");
  else if (isAlcohol(T.g) && isMuslimCity(S.at)) { setLog("Müslüman ülkelerde Şaraphane kurulamaz.", "bad"); beep(260, 0.15); return; }
  else if (S.ws.some((x) => x.k === k && x.c === S.at)) setLog("Bu şehirde bu atölye zaten var.", "warn");
  else if (S.gold < T.c) setLog("Yetersiz altın: " + T.c + " gerekiyor.", "warn");
  else { S.gold -= T.c; S.ws.push({ k, c: S.at, w: 1, s: 0, at: Date.now(), in: 0, ia: 0, u: 0 }); setLog(T.n + " kuruldu: " + C[S.at].n + ".", "good"); beep(580, 0.1); }
  save(); render();
}
function wsHire(i: number) { const w = S.ws[i]; if (!w) return; if (w.w >= 5) S.log = "En fazla 5 işçi."; else if (S.gold < 300) S.log = "İşçi için 300 altın gerekiyor."; else { S.gold -= 300; w.w++; S.log = "İşçi alındı."; } save(); render(); }
function wsTake(i: number) {
  const w = S.ws[i]; if (!w) return; const T = WS[w.k], g = T.g, u = T.in ? (w.u || 0) : G[g][2] * 0.4;
  if (S.trip || S.at !== w.c) setLog(C[w.c].n + " şehrinde olmalısın.", "warn");
  else {
    const n = Math.min(Math.floor(w.s), effectiveCap() - L(), T.in ? Infinity : Math.floor(S.gold / u));
    if (n <= 0) setLog(T.in ? "Stok ya da yer yok." : "Stok, yer ya da hammadde parası yetmiyor.", "warn");
    else { const o = S.inv[g]; if (!T.in) S.gold -= Math.round(n * u); S.avg[g] = (S.avg[g] * o + u * n) / (o + n); S.inv[g] = o + n; w.s -= n; S.nWs = (S.nWs || 0) + 1; if (T.in) S.chainN = (S.chainN || 0) + n; setLog(n + " " + G[g][0] + " atölyeden alındı" + (T.in ? " (mamul, ek ücret yok)" : "") + ".", "good"); beep(480, 0.08); }
  }
  save(); render();
}
function wsLoad(i: number) {
  const w = S.ws[i]; if (!w) return; const T = WS[w.k]; if (!T.in) return; const ig = T.in[0];
  if (S.trip || S.at !== w.c) setLog(C[w.c].n + " şehrinde olmalısın.", "warn");
  else {
    const n = Math.min(S.inv[ig], 60 - Math.floor(w.in || 0));
    if (n <= 0) setLog(S.inv[ig] ? "Atölyenin deposu dolu." : "Yanında " + G[ig][0] + " yok.", "warn");
    else { w.ia = ((w.ia || 0) * (w.in || 0) + S.avg[ig] * n) / ((w.in || 0) + n); w.in = (w.in || 0) + n; S.inv[ig] -= n; if (!S.inv[ig]) S.avg[ig] = 0; setLog(n + " " + G[ig][0] + " atölyeye yüklendi.", "good"); beep(500, 0.08); }
  }
  save(); render();
}

const best = (i: number) => {
  let b: { j: number; p: number; t: number } | null = null;
  C.forEach((_, j) => {
    const s = (S.seen || {})[j + "-" + i];
    if (j !== S.at && typeof s === "object" && s && (!b || s.p > b.p)) b = { j, p: s.p, t: s.t || Date.now() };
  });
  return b ? `, en iyi: ${C[(b as { j: number; p: number; t: number }).j].n} ${(b as { j: number; p: number; t: number }).p} (${Math.max(1, Math.round((Date.now() - (b as { j: number; p: number; t: number }).t) / 60000))} dk)` : "";
};
const recAt = (c: number) => G.forEach((_, i) => {
  S.seen = S.seen || {};
  const k = c + "-" + i, o = S.seen[k], p = sp(c, i), d = day(), h = (typeof o === "object" && o && Array.isArray(o.hist)) ? o.hist : [];
  if (h.length && h[h.length - 1].d === d) h[h.length - 1].p = p; else h.push({ d, p });
  while (h.length > 10) h.shift();
  S.seen[k] = { p, b: pr(c, i), t: Date.now(), hist: h };
});
function toast(msg: string, type?: string) {
  const box = document.getElementById("toasts"); if (!box || !msg) return;
  while (box.children.length >= 2 && box.firstChild) box.firstChild.remove();
  const d = document.createElement("div"); d.className = "toast " + (type || "info"); d.textContent = msg; box.appendChild(d);
  setTimeout(() => { d.classList.add("out"); setTimeout(() => d.remove(), 320); }, 2800);
}
function setLog(msg: string, type?: string) { S.log = msg; toast(msg, type); }
function sparkSvg(c: number, g: number, w?: number, h?: number, x?: number, y?: number) {
  const e = (S.seen || {})[c + "-" + g], a = typeof e === "object" && e ? e.hist : undefined;
  if (!a || a.length < 2) return "";
  w = w || 44; h = h || 16;
  const ps = a.map((v) => v.p), mn = Math.min(...ps), mx = Math.max(...ps), rg = Math.max(1, mx - mn);
  const pts = ps.map((p, i) => (1 + i * (w! - 2) / (ps.length - 1)).toFixed(1) + "," + (h! - 1.5 - (p - mn) / rg * (h! - 3)).toFixed(1)).join(" ");
  const pos = (x !== undefined && y !== undefined) ? ` x="${x.toFixed(1)}" y="${y.toFixed(1)}"` : "";
  return `<svg class="spk ${ps[ps.length - 1] >= ps[0] ? "up" : "dn"}"${pos} width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" data-action="showHist" data-arg="${c}" data-arg2="${g}" data-stop-prop="1" role="button" tabindex="0" aria-label="Fiyat geçmişi"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}
function showHist(c: number, g: number) {
  const e = (S.seen || {})[c + "-" + g], a = typeof e === "object" && e ? e.hist : undefined; if (!a || !a.length) return;
  const ps = a.map((v) => v.p);
  toast(C[c].n + " • " + G[g][0] + " satış fiyatı (son " + ps.length + " gün): en düşük " + Math.min(...ps) + ", en yüksek " + Math.max(...ps) + ", ort. " + Math.round(ps.reduce((x, y) => x + y, 0) / ps.length), "info");
}
const rec = () => recAt(S.at);

function loncaTab() { return guildViews.loncaTab(); }

function rumor() {
  if (S.rm && S.rm.d <= day()) { if (Math.random() < 0.7) S.ev.push({ c: S.rm.c, g: S.rm.g, m: S.rm.up ? 1.4 : 0.7, until: day() + 2 + rnd(3) }); S.rm = null; }
  if (!S.rm && Math.random() < 0.5) S.rm = { c: rnd(C.length), g: rnd(G.length), up: Math.random() < 0.5, d: day() + 1 };
}
function orders() {
  const l: Array<{ g: number; n: number; r: number; done: number; crisisMult?: number }> = [], u = new Set<number>();
  const hasEv = worldEvFor(S.at).length > 0 || (S.ev || []).some((e) => e.c === S.at && e.until >= day() && e.m > 1);
  while (l.length < 3) {
    const g = rnd(G.length); if (u.has(g)) continue; u.add(g);
    const n = Math.max(2, Math.round(340 / G[g][2]));
    const scRatio = (S.dr[S.at] && S.dr[S.at][g]) || 1;
    const cm = computeCrisisQuestMultiplier({ hasWorldEvent: hasEv, scarcityRatio: scRatio });
    l.push({ g, n, r: Math.round(G[g][2] * n * 1.75 * cm), done: 0, crisisMult: cm > 1 ? cm : undefined });
  }
  S.od = { d: day(), l };
}
function weekly() {
  const g = rnd(G.length), c = rnd(C.length), n = Math.max(3, Math.round(680 / G[g][2]));
  const hasEv = worldEvFor(c).length > 0 || (S.ev || []).some((e) => e.c === c && e.until >= day() && e.m > 1);
  const cm = computeCrisisQuestMultiplier({ hasWorldEvent: hasEv, scarcityRatio: (S.dr[c] && S.dr[c][g]) || 1 });
  S.wk = { d: day(), c, g, n, r: Math.round(G[g][2] * n * 2.5 * cm), done: 0, crisisMult: cm > 1 ? cm : undefined };
}
function take(g: number, n: number, r: number) { S.inv[g] -= n; if (!S.inv[g]) S.avg[g] = 0; S.gold += r; }
function fill(i: number) { const o = S.od?.l[i]; if (!o) return; if (o.done || S.inv[o.g] < o.n) setLog("Yeterli malın yok.", "warn"); else { take(o.g, o.n, o.r); o.done = 1; S.rep = (S.rep || 0) + 3; beep(680, 0.15); setLog("Sipariş teslim edildi: +" + o.r + " altın.", "good"); } save(); render(); }
function wkDo() { const w = S.wk; if (!w) return; if (S.trip || S.at !== w.c || S.inv[w.g] < w.n) setLog("Malı al ve " + C[w.c].n + " pazarına var.", "warn"); else { take(w.g, w.n, w.r); w.done = 1; S.rep = (S.rep || 0) + 8; beep(720, 0.2); setLog("Haftalık sefer tamam: +" + w.r + " altın.", "good"); } save(); render(); }

const localKey = (t: Date) => t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
function loginBonus() { const t = new Date(), k = localKey(t); if (S.lg === k) return; const y = localKey(new Date(t.getTime() - 864e5)); S.stk = S.lg === y ? Math.min(7, (S.stk || 0) + 1) : 1; S.lg = k; const g = 100 + 50 * S.stk; S.gold += g; S.log = "Günlük hediye: " + g + " altın, " + S.stk + ". gün üst üste."; save(); }
function dl(k: string, i: number) {
  const c = k === "fm" ? 2500 : 1200, n = k === "fm" ? 2 : 1;
  if (rl() < n) setLog("İtibarın yetmiyor: en az " + RN[n] + " olmalısın.", "warn");
  else if (S.gold < c) setLog("Yetersiz altın: " + c + " gerekiyor.", "warn");
  else { S.gold -= c; if (k === "fm") { S.fm = 1; setLog("Sultan fermanı alındı.", "good"); } else { S.tr = S.tr || TR.map(() => 0); S.tr[i] = 1; setLog(TR[i].n + " ile anlaşma imzalandı.", "good"); } beep(620, 0.14); }
  save(); render();
}

let hA = 0, hB = 3;
const opts = (s: number) => C.map((c, i) => `<option value="${i}"${i === s ? " selected" : ""}>${c.n}</option>`).join("");
function plan(c: CaravanState, t: number) {
  if (!(typeof c.a === "number" && c.a >= 0 && c.a < C.length)) c.a = 0;
  if (!(typeof c.b === "number" && c.b >= 0 && c.b < C.length)) c.b = Math.min(1, C.length - 1);
  if (!(typeof c.at === "number" && c.at >= 0 && c.at < C.length)) c.at = c.a;
  const x = c.at, y = c.at === c.a ? c.b : c.a, T = TY[c.y] || TY[0], res = S.cvRes || 0, rt = findPath(x, y, false);
  c.path = rt.path;
  if (c.paused) { c.cargo = [-1, 0]; c.cost = 0; c.to = y; c.start = t; c.end = t + 10000; return; }
  let bestIdx = -1, bm = 0;
  const stg = c.strat || 0;
  G.forEach((g, i) => {
    if (stg === 1 && !g[3]) return;
    if (stg === 2 && (g[3] || isAlcohol(i) || isPerishable(i))) return;
    const m = g[2] * (((C[y] && C[y].m && C[y].m[i]) || 1) * CF.spread - ((C[x] && C[x].m && C[x].m[i]) || 1));
    if (m > bm) { bm = m; bestIdx = i; }
  });
  if (bestIdx < 0 && stg === 2) {
    G.forEach((g, i) => {
      if (g[3] || isAlcohol(i)) return;
      const m = g[2] * (((C[y] && C[y].m && C[y].m[i]) || 1) * CF.spread - ((C[x] && C[x].m && C[x].m[i]) || 1));
      if (m > bm) { bm = m; bestIdx = i; }
    });
  }
  if (bestIdx < 0 && (stg === 1 || stg === 2)) {
    G.forEach((g, i) => {
      const m = g[2] * (((C[y] && C[y].m && C[y].m[i]) || 1) * CF.spread - ((C[x] && C[x].m && C[x].m[i]) || 1));
      if (m > bm) { bm = m; bestIdx = i; }
    });
  }
  c.cargo = [bestIdx, 0]; c.cost = 0;
  if (bestIdx >= 0) {
    const d = S.dr[x]; let n = 0; const capMax = T.cap + (c.upCap ? 5 : 0);
    while (n < capMax && S.gold - res >= pr(x, bestIdx)) {
      const p = pr(x, bestIdx); S.gold -= p; c.cost += p; n++; d[bestIdx] = Math.min(1.35, d[bestIdx] + CF.impact);
    }
    c.cargo[1] = n;
  }
  c.to = y; c.start = t; c.end = t + Math.max(8, rt.secs) * T.sp * 1000;
}
function arrive(c: CaravanState) {
  if (c.paused) return;
  if (!(typeof c.at === "number" && c.at >= 0 && c.at < C.length)) c.at = 0;
  const y = (typeof c.to === "number" && c.to >= 0 && c.to < C.length) ? c.to : c.at, rt = findPath(c.at, y, false); let r = 0;
  const costVal = c.cost || 0;
  const rk = c.upEsc ? rt.risk * 0.5 : rt.risk;
  if (c.cargo[1] > 0 && Math.random() < rk) {
    const o = c.cargo[1], l = Math.ceil(o * (0.3 + Math.random() * 0.3));
    c.cargo[1] = o - l;
    if (S.ins) S.gold += Math.round(costVal / o * l / 2);
    setLog("Haydutlar bir kervanı bastı: " + l + " " + G[c.cargo[0]][0] + " kayıp.", "bad");
  }
  const [g, n] = c.cargo;
  if (g >= 0 && n > 0) {
    const d = S.dr[y];
    for (let k = 0; k < n; k++) {
      const p = sp(y, g); S.vol[y] = (S.vol[y] || 0) + 1; S.rep = (S.rep || 0) + 0.05; S.gold += p; r += p; d[g] = Math.max(0.7, d[g] - CF.impact);
    }
  }
  const f = r - costVal;
  if (S.loan && S.loan.t === "mud" && f > 0) {
    const sh = Math.min(S.loan.a, Math.round(f * 0.3)); S.gold -= sh; S.loan.a -= sh;
    if (S.loan.a <= 0) { S.loan = null; S.loanPaid = (S.loanPaid || 0) + 1; }
  }
  c.earned += f; S.profit += f; S.xp = (S.xp || 0) + Math.max(0, f) * 0.05; c.runs++; S.nCv = (S.nCv || 0) + 1; c.at = y;
}
function cvStep() { let k = 0; S.cv.forEach((c) => { let i = 0; while (c.end <= Date.now() && i++ < 30) { const e = c.end; arrive(c); plan(c, e); k = 1; } }); return k; }
let lastPreset = "";
function applyCaravanPreset(presetId: string) {
  if (!S.cv.length) return;
  const pDef = getCaravanPresetDef(presetId);
  if (!pDef) return;
  lastPreset = pDef.id;
  let portReassigned = 0;
  S.cv.forEach((c) => {
    const resolved = resolveCaravanPreset(pDef.id, c.a, PORTS, km);
    c.preset = resolved.preset.id;
    c.strat = resolved.strat;
    if (resolved.targetPortIdx !== null && resolved.targetPortIdx !== c.a && resolved.targetPortIdx !== c.b) {
      c.b = resolved.targetPortIdx;
      portReassigned++;
    }
  });
  setLog(`${pDef.icon} Şablon uygulandı (${S.cv.length} kervan): ${pDef.label}${portReassigned ? ` · ${portReassigned} kervan yakın limana yönlendirildi` : ""}.`, "good");
  beep(560, 0.1);
  save();
  render();
}
function cvStrat(i: number) { const c = S.cv[i]; if (!c) return; c.strat = ((c.strat || 0) + 1) % 3; delete c.preset; S.log = "Kervan stratejisi: " + ["Dengeli", "İpek/Nadir", "Güvenli Gıda"][c.strat]; save(); render(); }
function cvUp(i: number, kind: string) {
  const c = S.cv[i]; if (!c) return;
  const cost = kind === "cap" ? 600 : 800;
  if (kind === "cap" && c.upCap) return;
  if (kind === "esc" && c.upEsc) return;
  if (S.gold < cost) { setLog("Yükseltme için " + cost + " altın gerekiyor.", "warn"); save(); render(); return; }
  S.gold -= cost;
  if (kind === "cap") { c.upCap = 1; setLog("Kervana yük arabası eklendi (+5 kapasite).", "good"); }
  else { c.upEsc = 1; setLog("Kervana silahlı eskort eklendi (risk %50 azaldı).", "good"); }
  beep(580, 0.1); save(); render();
}
function cvToggleAll() {
  if (!S.cv.length) return;
  const anyRun = S.cv.some((c) => !c.paused);
  S.cv.forEach((c) => { c.paused = anyRun ? 1 : 0; if (!c.paused) plan(c, Date.now()); });
  setLog(anyRun ? "Tüm kervanlar beklemeye alındı." : "Tüm kervanlar tekrar yola çıktı.", "info");
  save(); render();
}
function wsTakeAll() {
  if (S.trip) return;
  let took = 0;
  S.ws.forEach((w) => {
    if (w.c !== S.at) return;
    const T = WS[w.k], g = T.g, u = T.in ? (w.u || 0) : G[g][2] * 0.4;
    const n = Math.min(Math.floor(w.s), totalCap() - L(), T.in ? Infinity : Math.floor(S.gold / u));
    if (n > 0) {
      const o = S.inv[g]; if (!T.in) S.gold -= Math.round(n * u);
      S.avg[g] = (S.avg[g] * o + u * n) / (o + n); S.inv[g] = o + n; w.s -= n;
      S.nWs = (S.nWs || 0) + 1; if (T.in) S.chainN = (S.chainN || 0) + n;
      took += n;
    }
  });
  if (took > 0) { beep(520, 0.1); setLog("Bu şehirdeki atölyelerden toplam " + took + " mal alındı.", "good"); }
  else setLog("Bu şehirde alınacak stok veya yük yerin yok.", "warn");
  save(); render();
}
function cvToggle(i: number) { const c = S.cv[i]; if (!c) return; c.paused = c.paused ? 0 : 1; if (!c.paused) plan(c, Date.now()); S.log = c.paused ? "Kervan beklemeye alındı." : "Kervan tekrar yola çıktı."; save(); render(); }
let ren = -1;
function cvName(i: number, v: string) { if (ren !== i) return; const c = S.cv[i]; if (!c) return; v = String(v || "").trim().slice(0, 22); if (v) c.name = v; else delete c.name; ren = -1; save(); render(); }
function cvShow(i: number) { const c = S.cv[i]; if (!c) return; sel = null; selRoad = null; tab = "t"; render(); try { MapEng.flyTo(...XY(c.at), Math.max(mapZoom, 3.2), 420); } catch {} }
function cvSell(i: number) { const c = S.cv[i], ref = Math.round((TY[c.y] || TY[0]).pr * 0.5); S.gold += ref; S.cv.splice(i, 1); setLog((TY[c.y] || TY[0]).n + " kervanı " + ref + " altına devredildi.", "info"); save(); render(); }
function setCvRes(v: string | number) { S.cvRes = Math.max(0, +v || 0); save(); render(); }
function hire(y: number) {
  const T = TY[y];
  if (hA === hB) setLog("Başlangıç ve varış şehri farklı olmalı.", "warn");
  else if (S.cv.length >= 6) setLog("En fazla 6 kervanın olabilir.", "warn");
  else if (S.gold < T.pr) setLog("Yetersiz altın: " + T.n + " " + T.pr + " altın.", "warn");
  else { S.gold -= T.pr; const c: CaravanState = { y, a: hA, b: hB, at: hA, to: 0, start: 0, end: 0, path: [hA], cargo: [-1, 0], cost: 0, earned: 0, runs: 0, paused: 0 }; plan(c, Date.now()); S.cv.push(c); setLog(T.n + " kervanı yola çıktı.", "good"); beep(520, 0.1); }
  save(); render();
}
const caravanView = createCaravanView(() => ({ cvSub, S, FLEET_MAX, fleetTab, TY, ren, escapeHtml, C, G, render, opts, hA, hB, lastPreset }));
function cvTab() { return caravanView(); }

const warAt = (c: number) => WARS.find((w) => { const y = yr(); return y >= w.y1 && y <= w.y2 && (C[c].st === w.a || C[c].st === w.b); });
const evm = (c: number, g: number) => (S.ev || []).filter((e) => e.c === c && e.g === g && e.until >= day()).reduce((a, e) => a * e.m, 1) * (warAt(c) && WARG.includes(G[g][0]) ? 1.25 : 1);
const openOrd = () => S.od ? S.od.l.filter((x) => !x.done).length : 0;
const news = () => `<p class="key news">${ssn().e} <b>${ssn().n}:</b> ${ssn().tip}.</p>` + (era() ? `<p class="key news">Moğol dönemi: Anadolu, Doğu ve Gürcü topraklarında gümrük +%3, baskın riski +%20, ticaret anlaşmaları iki kat.</p>` : "") + (S.rm ? `<p class="key news">Söylenti: ${C[S.rm.c].n} pazarında ${G[S.rm.g][0]} ${S.rm.up ? "kıtlığı" : "bolluğu"} bekleniyor, kesin değil.</p>` : "") + (S.wk && !S.wk.done ? `<p class="key news">Haftalık sefer: ${C[S.wk.c].n} pazarına ${S.wk.n} ${G[S.wk.g][0]} götür, ödül ${S.wk.r} altın.${S.at === S.wk.c && !S.trip ? ` <button data-action="wkDo">Teslim et</button>` : ""}</p>` : "") + (openOrd() ? `<p class="key news">${openOrd()} açık lonca siparişi var, Lonca sekmesine bak.</p>` : "") + (S.tef && day() > S.tef.due ? `<p class="key news" style="border-left-color:var(--brick)">🩸 Tefeci borcunun vadesi geçti (${S.tef.a} altın)! 4 gün gecikmede tahsilat baskını gelir.</p>` : "") + (S.fair && S.fair.until >= day() ? `<p class="key news" style="border-left-color:var(--tq)">🎪 <b>${C[S.fair.c].n} Panayırı:</b> Gümrük yarıya indi, satışlar +%8 (${S.fair.until - day() + 1} gün daha).</p>` : "") + (activeWars().length ? `<p class="key news" style="border-left-color:var(--brick)">⚔️ <b>${activeWars()[0].n}:</b> Savaşan devlet sınırlarında baskın riski +%12 arttı.</p>` : "") + (wx() > 1 ? `<p class="key news">Hava: kar ve fırtına, yolculuklar %30 uzun sürüyor.</p>` : "") + (S.ev || []).filter((e) => e.until >= day()).map((e) => `<p class="key news">${C[e.c].n}: ${G[e.g][0]} ${e.m > 1 ? "kıtlığı" : "bolluğu"}, ${e.until - day() + 1} gün daha.</p>`).join("");

const seenCities = () => new Set(Object.keys(S.seen || {}).map((k) => k.split("-")[0])).size;
const ACH=[
 {id:"a1",e:"🛤️",n:"İlk Adım",d:"1 sefer tamamla",v:()=>S.trips||0,g:1,r:100},
 {id:"a2",e:"🧭",n:"Gezgin",d:"25 sefer tamamla",v:()=>S.trips||0,g:25,r:500},
 {id:"a3",e:"💰",n:"Kâr Avcısı",d:"Toplam 5.000 kâr",v:()=>S.profit,g:5000,r:400},
 {id:"a4",e:"🏦",n:"Servet",d:"Net varlık 20.000",v:()=>nw(),g:20000,r:1000},
 {id:"a5",e:"🎯",n:"Büyük Vurgun",d:"Tek satışta 800 kâr",v:()=>S.best||0,g:800,r:600},
 {id:"a6",e:"🐪",n:"Kervan Sahibi",d:"3 kervanın olsun",v:()=>S.cv.length,g:3,r:500},
 {id:"a7",e:"🏭",n:"Atölye Ustası",d:"2 atölye kur",v:()=>S.ws.length,g:2,r:500},
 {id:"a8",e:"🗺️",n:"Haritacı",d:"20 şehrin pazarını öğren",v:seenCities,g:20,r:700},
 {id:"a9",e:"⭐",n:"Usta Tüccar",d:"Seviye 8'e ulaş",v:()=>lvl(),g:8,r:800},
 {id:"a10",e:"🤝",n:"Ahi",d:"Ahi itibarına ulaş",v:()=>rl(),g:3,r:900},
 {id:"a11",e:"🕊️",n:"Elçi",d:"Bir devletle ilişkiyi 60'a çıkar",v:()=>Math.max(0,...Object.values(S.dip||{})),g:60,r:600},
 {id:"a12",e:"👑",n:"Lonca Başkanı",d:"Yıl sonunda sıralamada 1. ol",v:()=>S.chief||0,g:1,r:800},
 {id:"a13",e:"⚙️",n:"Zincir Ustası",d:"İşleme atölyelerinden 30 mamul al",v:()=>S.chainN||0,g:30,r:700},
 {id:"a14",e:"📜",n:"Güvenilir Müşteri",d:"3 krediyi tamamen öde",v:()=>S.loanPaid||0,g:3,r:600},
 {id:"a15",e:"🕌",n:"Hayırsever",d:"3 vakıf eseri yaptır",v:()=>(S.vk||[]).length,g:3,r:700},
 {id:"a16",e:"📖",n:"Ansiklopedist",d:"Ansiklopedide 25 madde aç",v:()=>(S.ency||[]).length,g:25,r:900},
 {id:"a18",e:"🧳",n:"Büyük Seyyah",d:"60 şehrin pazarını öğren",v:seenCities,g:60,r:1200},
 {id:"a17",e:"📋",n:"Düzenli Müşteri",d:"20 günlük/haftalık görev tamamla",v:()=>S.qDone||0,g:20,r:800},
 {id:"a19",e:"💰",n:"Altın Baronu",d:"Net varlık 100.000 altına ulaşsın",v:()=>nw(),g:100000,r:2500},
 {id:"a20",e:"🕶️",n:"Yeraltı Ağı",d:"Gizli Mahzen kur",v:()=>S.smugNet||0,g:1,r:500},
 {id:"a21",e:"👑",n:"İleri Sanayici",d:"Kraliyet Darphanesi veya Tunç Dökümhanesi kur",v:()=>S.ws.some(w=>w.k===11||w.k===12)?1:0,g:1,r:900}
];
function achCheck(){
  S.ach=S.ach||[];let k=0;
  ACH.forEach(a=>{if(!S.ach.includes(a.id)&&a.v()>=a.g){S.ach.push(a.id);S.gold+=a.r;k=1;setLog("🏅 Başarım: "+a.n+" (+"+a.r+" altın)","good");beep(780,.25)}});
  return k;
}



const analyticsViews=createAnalyticsViews(()=>({ensureStock,C,cityProfile,S,cityMaxStock,G,isAlcohol,isMuslimCity,sp,day,STATES,seljukStarSvg,nw,RN,rl,IQTA_MAX,ecoReportHtml,dynHtml,skHtml,rivHtml,taxHtml,histHtml,achHtml,encHtml}));
function ecoReportHtml(){return analyticsViews.ecoReportHtml()}
function stats(){return analyticsViews.stats()}

// Kara ve Deniz Yol Karşılaşmaları
function rescaleTripLegs(t: TripState, now: number, newEnd: number) {
  if (!t.legs || !t.legs.length) { t.end = Math.max(now + 1000, newEnd); return; }
  const oldRem = Math.max(1, t.end - now), newRem = Math.max(1000, newEnd - now), ratio = newRem / oldRem;
  for (let i = 0; i < t.legs.length; i++) {
    if (t.legs[i] > now) t.legs[i] = now + Math.round((t.legs[i] - now) * ratio);
  }
  t.end = t.legs[t.legs.length - 1];
}

function encAct(ch: number) {
  const e = S.enc, t = S.trip; if (!e || !t) { S.enc = null; render(); return; }
  const now = Date.now();
  let cNote = "", cTone = "info", sfxKind = "alert";
  const addMorale = (d: number) => { t.morale = Math.max(15, Math.min(100, (t.morale ?? 84) + d)); };
  const addFatigue = (d: number) => { t.fatigue = Math.max(0, Math.min(100, (t.fatigue ?? 12) + d)); };
  if (e.chainStep === 1 && e.chainKey) {
    const rem = Math.max(1000, t.end - now);
    if (e.chainKey === "secret_pass") {
      if (ch === 0) {
        if (S.gold < 60) { cNote = "Bahşiş için 60 🪙 yetmedi; ana yola çıkıldı."; cTone = "warn"; sfxKind = "warn"; setLog("60 altının olmadığı için kestirme kullanılamadı.", "warn"); }
        else { S.gold -= 60; rescaleTripLegs(t, now, now + Math.round(rem * 0.65)); S.xp = (S.xp || 0) + 10; addMorale(6); cNote = "Gizli geçitten devriyeye yakalanmadan geçildi (-60 🪙, %35 hızlan)."; cTone = "good"; sfxKind = "depart"; setLog("Gizli geçitten hızla geçildi!", "good"); }
      } else { addMorale(6); cNote = "Kılavuzla yollar ayrıldı, ana yoldan güvenle devam edildi."; sfxKind = "rest"; setLog("Güvenle ana yola bağlandın.", "info"); }
    } else if (e.chainKey === "sealed_chest") {
      if (ch === 0) {
        S.gold += 180; S.rep = Math.max(0, (S.rep || 0) - 6); addMorale(4);
        cNote = "Mühürlü sandık açıldı: +180 🪙 değerinde ganimet (-6 itibar)."; cTone = "warn"; sfxKind = "coin";
        setLog("Sandıktan kıymetli safran çıktı (+180 🪙, -6 itibar).", "warn");
      } else {
        const st = C[t.to]?.st || "seljuk";
        S.gold += 100; S.rep = (S.rep || 0) + 16; S.dip[st] = Math.min(100, (S.dip[st] || 0) + 8); addMorale(8);
        cNote = "Senetler devlete teslim edildi (+100 🪙, +16 itibar, +8 ilişki)."; cTone = "good"; sfxKind = "milestone";
        setLog("Subaşı dürüstlüğünü ödüllendirdi: +100 🪙, +16 itibar!", "good");
      }
    } else if (e.chainKey === "sunken_galley") {
      if (ch === 0) {
        const spFree = totalCap() - L();
        if (spFree >= 2 && Math.random() < 0.7) {
          const g = 1; const o = S.inv[g]; S.avg[g] = (S.avg[g] * o) / (o + 2); S.inv[g] = o + 2;
          S.xp = (S.xp || 0) + 12; addFatigue(8); cNote = "Batıktan 2 ıslanmamış İpek kurtarıldı!"; cTone = "good"; sfxKind = "milestone";
          setLog("Dalgıç batıktan 2 ipek sandığı çıkardı!", "good");
        } else { addFatigue(14); addMorale(-4); rescaleTripLegs(t, now, now + Math.round(rem * 1.15)); cNote = "Kabaran dalgalar kurtarmayı zorlaştırdı (+yorgunluk)."; cTone = "bad"; sfxKind = "warn"; setLog("Dalgalar yüzünden sandık kurtarılamadı.", "bad"); }
      } else { S.gold += 40; addMorale(8); cNote = "Halat kesildi; güvenli dönüş ve küçük buluntu (+40 🪙)."; cTone = "good"; sfxKind = "rest"; setLog("Güvenle dönüldü (+40 🪙 buluntu).", "info"); }
    }
    if (cNote) pushTripChronicle(t, cNote, cTone);
    S.enc = null; playSfx(sfxKind); save(); render(); return;
  }
  if(e.sea){
    if(e.type===0){
      if(ch===0){
        const rem=Math.max(1000,t.end-now);
        if(Math.random()<.65){rescaleTripLegs(t,now,now+Math.round(rem*.55));S.xp=(S.xp||0)+5;addMorale(6);cNote="Poyraz rüzgârı yelkeni doldurdu: rota %45 kısaldı.";cTone="good";sfxKind="depart";setLog("Poyraz rüzgârıyla gemi hızlandı! Kalan süre yarıya indi.","good")}
        else{rescaleTripLegs(t,now,now+Math.round(rem*1.2));addMorale(-6);addFatigue(8);cNote="Sert dalgalar gemiyi yordu; rota uzadı.";cTone="bad";sfxKind="warn";setLog("Sert dalgalar rotayı uzattı.","bad")}
      }else{addMorale(4);cNote="Kıyı hattından güvenle seyredildi.";setLog("Kıyı hattından güvenli seyredildi.","info")}
    }else if(e.type===1){
      t.noRaid=1;
      if(ch===0){
        if(Math.random()<.45+.15*(S.gd||0)){S.rep=(S.rep||0)+14;S.xp=(S.xp||0)+15;addMorale(8);cNote="Korsanlar püskürtüldü (+14 itibar).";cTone="good";sfxKind="milestone";setLog("Korsanlar püskürtüldü! +14 itibar kazandın.","good")}
        else{let n=0;S.inv.forEach((q,i)=>{const l=Math.ceil(q*.15);if(l){S.inv[i]-=l;n+=l;if(!S.inv[i])S.avg[i]=0}});addMorale(-10);cNote=`Çatışmada ${n} yük kaybedildi.`;cTone="bad";sfxKind="warn";setLog("Çatışmada "+n+" mal denize döküldü ama gemi kurtuldu.","bad")}
      }else if(ch===1){const pay=Math.min(S.gold,110);S.gold-=pay;addMorale(-4);cNote=pay>0?`Korsanlara ${pay} 🪙 haraç ödendi.`:"Altınsız gemiyi bıraktılar.";cTone="warn";sfxKind="warn";setLog(pay>0?"Korsanlara "+pay+" altın verildi.":"Altının olmadığı için korsanlar gemiyi bıraktı.","bad")}
      else{
        if(S.fm||((S.rep||0)>=40&&Math.random()<.65)){S.xp=(S.xp||0)+12;addMorale(6);cNote="Sultanlık sancağıyla korsanlar geri çekildi.";cTone="good";sfxKind="milestone";setLog("Sultanlık sancağını ve itibarını gören korsanlar geri çekildi!","good")}
        else{const pay=Math.min(S.gold,70);S.gold-=pay;addMorale(-5);cNote=`Blöf tutmadı (-${pay} 🪙).`;cTone="bad";sfxKind="warn";setLog("Blöf tutmadı; "+pay+" altın verip uzaklaştın.","bad")}
      }
    }else if(e.type===2){
      if(ch===0){PORTS.forEach(p=>recAt(p));cNote="Venedik kaptanından tüm liman fiyatları öğrenildi.";cTone="good";sfxKind="coin";setLog("Venedik kaptanından tüm liman şehirlerinin fiyatları öğrenildi.","good")}
      else{
        const g=Math.random()<.5?20:2,spFree=totalCap()-L();
        if(S.gold<130||spFree<2){cNote="Kelepir yük için altın veya yer yetmedi.";cTone="warn";sfxKind="warn";setLog("Altın (130) veya yük yerin (2) yetmedi.","warn")}
        else{const o=S.inv[g];S.gold-=130;S.avg[g]=(S.avg[g]*o+130)/(o+2);S.inv[g]=o+2;cNote=`Venedik gemisinden 2 ${G[g][0]} alındı.`;cTone="good";sfxKind="buy";setLog("Gemiden 2 "+G[g][0]+" kelepir fiyata alındı.","good")}
      }
    }else if(e.type===3){
      if(ch===0){
        if(S.gold<65){const rem=Math.max(1000,t.end-now);rescaleTripLegs(t,now,now+Math.round(rem*1.2));addFatigue(8);cNote="Fener ücreti çıkmadı; siste yavaş ilerlendi.";cTone="warn";sfxKind="warn";setLog("Altın yetmedi, sis içinde yavaş seyredildi.","warn")}
        else{S.gold-=65;S.xp=(S.xp||0)+6;cNote="Kılavuz fenerci gemiyi resiften güvenle geçirdi.";cTone="good";sfxKind="rest";setLog("Kılavuz fenerci gemiyi resiflerden güvenle geçirdi.","good")}
      }else{const rem=Math.max(1000,t.end-now);rescaleTripLegs(t,now,now+Math.round(rem*1.25));cNote="İskandil ile sığlıktan güvenle geçildi (+%25 süre).";setLog("İskandil atarak sığlıktan güvenle geçildi.","info")}
    }else if(e.type===4){
      if(ch===0){
        const g=Math.random()<.5?1:2,spFree=totalCap()-L();
        if(S.gold<145||spFree<2){cNote="Ceneviz takası için altın/yer yetmedi.";cTone="warn";sfxKind="warn";setLog("Altın (145) veya yük yerin (2) yetmedi.","warn")}
        else{const o=S.inv[g];S.gold-=145;S.avg[g]=(S.avg[g]*o+145)/(o+2);S.inv[g]=o+2;cNote=`Ceneviz kalyonundan 2 ${G[g][0]} alındı.`;cTone="good";sfxKind="buy";setLog("Ceneviz kalyonundan 2 "+G[g][0]+" uygun fiyata alındı.","good")}
      }else{for(let k=0;k<4;k++)recAt(PORTS[rnd(PORTS.length)]);S.xp=(S.xp||0)+5;addMorale(4);cNote="Ceneviz kaptanından 4 liman fiyatı alındı.";cTone="good";sfxKind="rest";setLog("Ceneviz kaptanından 4 limanın güncel fiyatları öğrenildi.","good")}
    }else if(e.type===5){
      const rem=Math.max(1000,t.end-now);
      if(ch===0){
        if(Math.random()<.62){rescaleTripLegs(t,now,now+Math.round(rem*.75));S.xp=(S.xp||0)+8;addMorale(6);cNote="Fırtına rüzgârıyla bora hızla aşıldı.";cTone="good";sfxKind="depart";setLog("Kaptan rüzgârı arkasına aldı, gemi fırtınayı aştı!","good")}
        else{rescaleTripLegs(t,now,now+Math.round(rem*1.2));addMorale(-6);addFatigue(10);cNote="Bora yelkeni zorladı, rota uzadı.";cTone="bad";sfxKind="warn";setLog("Bora yelkeni zorladı, rota biraz uzadı.","bad")}
      }else{rescaleTripLegs(t,now,now+Math.round(rem*1.2));addMorale(5);addFatigue(-8);cNote="Koyda bora dinlenerek atlatıldı.";sfxKind="rest";setLog("Koyda fırtına beklenip güvenle yola çıkıldı.","info")}
    }else if(e.type===6){
      const rem=Math.max(1000,t.end-now);
      if(ch===0){
        if(Math.random()<.55){rescaleTripLegs(t,now,now+Math.round(rem*.72));S.xp=(S.xp||0)+10;addMorale(6);cNote="Karadeniz sağanağı aşıldı (%28 erken varış).";cTone="good";sfxKind="depart";setLog("Kaptan kuzey sağanağını ustaca yardı!","good")}
        else{rescaleTripLegs(t,now,now+Math.round(rem*1.24));addFatigue(12);addMorale(-6);cNote="Sağanak güverteyi hırpaladı (+%24 süre).";cTone="bad";sfxKind="warn";setLog("Karadeniz sağanağı gemiyi yavaşlattı.","bad")}
      }else{rescaleTripLegs(t,now,now+Math.round(rem*1.22));addMorale(6);cNote="Sakin koya çekilip sağanak beklendi.";sfxKind="rest";setLog("Koyda güvenli beklendi.","info")}
    }else if(e.type===7){
      const rem=Math.max(1000,t.end-now);
      if(ch===0){
        if(Math.random()<.60){rescaleTripLegs(t,now,now+Math.round(rem*.78));S.xp=(S.xp||0)+8;t.noRaid=1;cNote="Açık denizde meltemle korsanlardan kurtulundu.";cTone="good";sfxKind="depart";setLog("Meltem gemiyi korsan izinden hızla uzaklaştırdı!","good")}
        else{const pay=Math.min(S.gold,80);S.gold-=pay;addMorale(-6);cNote=`Korsan devriyesinden kurtulmak için ${pay} 🪙 harcandı.`;cTone="bad";sfxKind="warn";setLog("Çatışmadan sıyrılmak pahalıya patladı.","bad")}
      }else{rescaleTripLegs(t,now,now+Math.round(rem*1.15));t.noRaid=1;addMorale(4);cNote="Kıyı kulesine sığınıldı (güvenli geçiş).";sfxKind="rest";setLog("Kıyı kulesi koruması altında seyredildi.","info")}
    }else if(e.type===8){
      if(ch===0){
        pushTripChronicle(t,"Batık kadırga ambarına dalgıç gönderildi...","info");
        S.enc={type:e.type,sea:1,at:Date.now(),chainStep:1,chainKey:"sunken_galley"};
        playSfx("alert");save();render();return;
      }else{S.gold+=65;S.rep=(S.rep||0)+6;addMorale(5);cNote="Batık konumu liman reisine bildirildi (+65 🪙, +6 itibar).";cTone="good";sfxKind="coin";setLog("Liman reisi haber için 65 altın verdi (+6 itibar).","good")}
    }
  }else{
    if(e.type===0){
      if(ch===0){for(let k=0;k<3;k++)recAt(rnd(C.length));S.xp=(S.xp||0)+2;cNote="Gezgin tüccardan 3 şehrin fiyatları öğrenildi.";cTone="good";sfxKind="rest";setLog("Gezgin tüccardan 3 şehrin güncel pazar fiyatları öğrenildi.","good")}
      else{
        const g=rnd(G.length),spFree=totalCap()-L();
        if(S.gold<120||spFree<2){cNote="Kelepir yük için altın veya yer yetmedi.";cTone="warn";sfxKind="warn";setLog("Altın (120) veya yük yerin (2) yetmedi.","warn")}
        else{const o=S.inv[g];S.gold-=120;S.avg[g]=(S.avg[g]*o+120)/(o+2);S.inv[g]=o+2;cNote=`Yolda 2 ${G[g][0]} kelepir alındı.`;cTone="good";sfxKind="buy";setLog("Kafilenin elinden 2 "+G[g][0]+" kelepir fiyata alındı.","good")}
      }
    }else if(e.type===1){
      if(ch===0){
        const rem=Math.max(1000,t.end-now);
        if(Math.random()<.55+.06*(S.sk[1]||0)){rescaleTripLegs(t,now,now+Math.round(rem*.55));S.xp=(S.xp||0)+4;addMorale(6);cNote="Sarp geçit yolu yarıya indirdi.";cTone="good";sfxKind="depart";setLog("Dağ geçidi yolu kısalttı! Kalan süre yarıya indi.","good")}
        else{rescaleTripLegs(t,now,now+Math.round(rem*1.25));addMorale(-6);addFatigue(10);cNote="Geçitte kaya kayması yolu uzattı.";cTone="bad";sfxKind="warn";setLog("Geçitte kaya kayması yolu uzattı.","bad")}
      }else{addMorale(5);cNote="Ana kervan yolundan güvenle ilerlendi.";sfxKind="rest";setLog("Güvenli ana kervan yolundan devam edildi.","info")}
    }else if(e.type===2){
      t.noRaid=1;
      if(ch===0){
        if(Math.random()<.45+.15*(S.gd||0)+(S.fm?.15:0)){S.rep=(S.rep||0)+12;S.xp=(S.xp||0)+15;addMorale(10);cNote="Haramiler püskürtüldü (+12 Ahi itibarı).";cTone="good";sfxKind="milestone";setLog("Muhafızların haramileri püskürttü! +12 Ahi itibarı kazandın.","good")}
        else{let n=0;S.inv.forEach((q,i)=>{const l=Math.ceil(q*.15);if(l){S.inv[i]-=l;n+=l;if(!S.inv[i])S.avg[i]=0}});addMorale(-10);cNote=`Pusu çatışmasında ${n} yük kaybedildi.`;cTone="bad";sfxKind="warn";setLog("Çatışmada "+n+" mal kaybettin ama kervanı kurtardın.","bad")}
      }else if(ch===1){const pay=Math.min(S.gold,90);S.gold-=pay;addMorale(-4);cNote=pay>0?`Derbentte ${pay} 🪙 geçiş akçesi ödendi.`:"Akçe ödemeden geçildi.";cTone="warn";sfxKind="warn";setLog(pay>0?"Haramilere "+pay+" altın geçiş akçesi verildi.":"Altının olmadığı için haramiler kervanı bıraktı.","bad")}
      else{
        if(S.fm||(S.rep||0)>=35){S.xp=(S.xp||0)+10;addMorale(6);cNote="Ferman ile harami pususu aşıldı.";cTone="good";sfxKind="milestone";setLog("Ferman ve Ahi itibarın sayesinde haramiler yolunu açtı!","good")}
        else{const pay=Math.min(S.gold,65);S.gold-=pay;addMorale(-5);cNote=`İtibar yetmedi (-${pay} 🪙).`;cTone="bad";sfxKind="warn";setLog("İtibarın yetmedi; "+pay+" altın ödeyip geçtin.","bad")}
      }
    }else if(e.type===3){
      if(ch===0){
        if(S.gold<75){cNote="Ahi kafilesine yardım için 75 🪙 yetmedi.";cTone="warn";sfxKind="warn";setLog("75 altının olmadığı için yardım edemedin.","warn")}
        else{S.gold-=75;S.rep=(S.rep||0)+15;S.xp=(S.xp||0)+10;addMorale(10);cNote="Ahi ustasına yardım edildi (+15 itibar, +10 moral).";cTone="good";sfxKind="milestone";setLog("Ahi ustasına yardım ettin: +15 Ahi itibarı kazandın.","good")}
      }else{cNote="Vakit kaybetmeden yola devam edildi.";setLog("Vakit kaybetmeden yoluna devam ettin.","info")}
    }else if(e.type===4){
      t.noRaid=1;
      if(ch===0){S.rep=(S.rep||0)+8;S.xp=(S.xp||0)+8;addMorale(5);cNote="Subaşı mührü onaylandı (+8 itibar, güvenli geçiş).";cTone="good";sfxKind="milestone";setLog("Subaşı mührünü onayladı: +8 itibar ve güvenli geçiş.","good")}
      else if(ch===1){const pay=Math.min(S.gold,60);S.gold-=pay;S.rep=(S.rep||0)+10;addMorale(4);cNote=`Devriyeye ${pay} 🪙 ikram edildi (+10 itibar).`;cTone="good";sfxKind="rest";setLog("Devriye "+pay+" altınlık ikramı memnuniyetle kabul etti (+10 itibar).","good")}
      else{for(let k=0;k<3;k++)recAt(rnd(C.length));cNote="Devriyeden 3 şehrin yol ve pazar bilgisi alındı.";cTone="good";sfxKind="rest";setLog("Subaşı devriyesinden çevre şehirlerin yol ve pazar durumu öğrenildi.","good")}
    }else if(e.type===5){
      if(ch===0){S.rested=1;S.xp=(S.xp||0)+8;addMorale(10);addFatigue(-18);cNote="Ribatta dinlenildi (+10 moral, sonraki sefer %15 hızlı).";cTone="good";sfxKind="rest";setLog("Kervansarayda dinlenildi: bir sonraki sefer %15 daha hızlı!","good")}
      else if(ch===1){for(let k=0;k<3;k++)recAt(rnd(C.length));cNote="Ribat avlusunda 3 şehrin fiyatları duyuldu.";cTone="good";sfxKind="rest";setLog("Ribat avlusunda 3 şehrin güncel fiyatları duyuldu.","good")}
      else{
        if(S.gold<50){cNote="Bağış için 50 🪙 yetmedi.";cTone="warn";sfxKind="warn";setLog("50 altının olmadığı için bağış yapamadın.","warn")}
        else{S.gold-=50;S.rep=(S.rep||0)+12;S.xp=(S.xp||0)+10;addMorale(12);cNote="Ribata 50 🪙 bağışlandı (+12 itibar, +12 moral).";cTone="good";sfxKind="milestone";setLog("Ribata 50 altın bağışladın: +12 Ahi itibarı!","good")}
      }
    }else if(e.type===6){
      if(ch===0){const pay=Math.min(S.gold,85);S.gold-=pay;cNote=`Gümrükte ${pay} 🪙 bac ödendi.`;setLog("Gümrükte "+pay+" altın bac ödendi.","info")}
      else if(ch===1){
        if(Math.random()<.45+Math.min(.4,(S.rep||0)/150)){S.xp=(S.xp||0)+10;addMorale(6);cNote="Gümrük pazarlığı tuttu; bac ödenmedi.";cTone="good";sfxKind="coin";setLog("Pazarlık başarılı! Gümrükçüler ek bac almadan geçirdi.","good")}
        else{const pay=Math.min(S.gold,105);S.gold-=pay;addMorale(-6);cNote=`Pazarlık ters tepti (-${pay} 🪙 ceza).`;cTone="bad";sfxKind="warn";setLog("Pazarlık ters tepti; "+pay+" altın ceza kesildi.","bad")}
      }else{const rem=Math.max(1000,t.end-now);rescaleTripLegs(t,now,now+Math.round(rem*1.25));addFatigue(8);cNote="Yan patikadan dolanıldı (+%25 süre, bac ödenmedi).";setLog("Yan patikadan dolanıldı (+süre, bac ödenmedi).","info")}
    }else if(e.type===7){
      if(ch===0){
        if(S.gold<80){cNote="İksir için 80 🪙 yetmedi.";cTone="warn";sfxKind="warn";setLog("80 altının olmadığı için iksir alamadın.","warn")}
        else{S.gold-=80;const rem=Math.max(1000,t.end-now);rescaleTripLegs(t,now,now+Math.round(rem*.65));S.xp=(S.xp||0)+6;addMorale(8);addFatigue(-18);cNote="Lokman Hekim iksiriyle kervan hızlandı!";cTone="good";sfxKind="rest";setLog("Şifalı otlar hayvanları canlandırdı: kervan hızlandı!","good")}
      }else{cNote="Hekime selam verip yola devam edildi.";setLog("Hekime selam verip yoluna devam ettin.","info")}
    }else if(e.type===8){
      if(ch===0){
        const spFree=totalCap()-L();
        const spiceIdx=Math.random()<.5?11:2;
        if(S.gold<140||spFree<2){cNote="Nadir baharat sandığı için altın/yer yetmedi.";cTone="warn";sfxKind="warn";setLog("140 altın veya 2 boş yük yeri yetmedi.","warn")}
        else{const o=S.inv[spiceIdx];S.gold-=140;S.avg[spiceIdx]=(S.avg[spiceIdx]*o+140)/(o+2);S.inv[spiceIdx]=o+2;cNote=`Seyyardan 2 ${G[spiceIdx][0]} ucuza alındı!`;cTone="good";sfxKind="buy";setLog(`Seyyardan 2 ${G[spiceIdx][0]} (70 🪙/ad.) alındı.`,"good")}
      }else{S.rep=(S.rep||0)+4;addMorale(8);cNote="Seyyarla dostane yol takası yapıldı (+4 itibar, +8 moral).";cTone="good";sfxKind="rest";setLog("Seyyar tüccarla sohbet moral yükseltti (+4 itibar).","good")}
    }else if(e.type===9){
      const rem=Math.max(1000,t.end-now);
      if(ch===0){
        if(Math.random()<.50){rescaleTripLegs(t,now,now+Math.round(rem*.75));S.xp=(S.xp||0)+10;addMorale(5);cNote="Kış tipisi yarıldı, geçit erken aşıldı!";cTone="good";sfxKind="depart";setLog("Kervan tipiyi aşıp vakit kazandı!","good")}
        else{rescaleTripLegs(t,now,now+Math.round(rem*1.25));addFatigue(14);addMorale(-6);cNote="Tipide yükler zorlandı (+yorgunluk, +%25 süre).";cTone="bad";sfxKind="warn";setLog("Kilikya/Zagros tipisi kervanı yavaşlattı.","bad")}
      }else{rescaleTripLegs(t,now,now+Math.round(rem*1.20));addMorale(10);addFatigue(-10);cNote="Kervansaraya sığınıldı (+10 moral).";sfxKind="rest";setLog("Sıcak handa tipi atlatıldı.","info")}
    }else if(e.type===10){
      const rem=Math.max(1000,t.end-now);
      if(ch===0){
        if(Math.random()<.45){rescaleTripLegs(t,now,now+Math.round(rem*.78));addFatigue(-12);addMorale(8);cNote="Gerçek vaha bulundu: taze su ve hızlı yol!";cTone="good";sfxKind="rest";setLog("Vahada dinlenip hızlandınız!","good")}
        else{rescaleTripLegs(t,now,now+Math.round(rem*1.22));addFatigue(14);addMorale(-6);cNote="Vaha serap çıktı (+yorgunluk, gecikme).";cTone="bad";sfxKind="warn";setLog("Çöl serabı kervanı oyaladı.","bad")}
      }else{addFatigue(6);cNote="Mataralar bölüşülüp ana rotada kalındı.";setLog("Su dikkatli kullanılıp yola devam edildi.","info")}
    }else if(e.type===11){
      if(ch===0){
        pushTripChronicle(t,"Gizli geçit kılavuzuyla patikaya sapıldı...","info");
        S.enc={type:e.type,sea:0,at:Date.now(),chainStep:1,chainKey:"secret_pass"};
        playSfx("alert");save();render();return;
      }else{addMorale(4);cNote="Ana yoldan şaşılmadı (+4 moral).";sfxKind="rest";setLog("Güvenli ana yoldan devam edildi.","info")}
    }else if(e.type===12){
      if(ch===0){
        pushTripChronicle(t,"Yol kenarındaki mühürlü sandık inceleniyor...","info");
        S.enc={type:e.type,sea:0,at:Date.now(),chainStep:1,chainKey:"sealed_chest"};
        playSfx("alert");save();render();return;
      }else{S.gold+=50;S.rep=(S.rep||0)+8;addMorale(6);cNote="Mühürlü sandık subaşına bildirildi (+50 🪙, +8 itibar).";cTone="good";sfxKind="milestone";setLog("Subaşı dürüstlüğünü ödüllendirdi (+50 🪙, +8 itibar).","good")}
    }
  }
  if(cNote)pushTripChronicle(t,cNote,cTone);
  S.enc=null;playSfx(sfxKind);save();render();
}



const XY = (i: number) => XYp(C[i].p[0], C[i].p[1]);
/* ---- 21-city-preview.js ---- */
function cityPreview(i: number) {
  const rt = findPath(S.at, i, true);
  const routeNames = rt.path.map((idx) => C[idx].n).join(" → ");
  const evs = (S.ev || []).filter((e) => e.c === i && e.until >= day()).map((e) => `${G[e.g][0]} ${e.m > 1 ? "kıtlığı" : "bolluğu"}`);
  if (S.rm && S.rm.c === i) evs.push(`${G[S.rm.g][0]} ${S.rm.up ? "kıtlığı" : "bolluğu"} söylentisi`);
  if (S.wk && !S.wk.done && S.wk.c === i) evs.push(`Haftalık sefer (${S.wk.n} ${G[S.wk.g][0]})`);
  const hints: string[] = [];
  S.inv.forEach((q, g) => { const s = (S.seen || {})[i + "-" + g]; if (q > 0 && typeof s === "object" && s && s.p > S.avg[g]) hints.push(`${G[g][0]} (+${Math.round(s.p - S.avg[g])}/ad.)`); });
  const modeBadge = rt.hasSea ? `<span class="tag" style="background:var(--sea2);color:#fff">⛵ Deniz &amp; Kara</span>` : `<span class="tag">🐪 Kara Yolu</span>`;
  let out = `${modeBadge} Süre: <b>${rt.secs} sn</b> • Baskın: <b>%${Math.round(rt.risk * 100)}</b> • Han: ${(S.ks || [])[i] || 0}/3${S.rested ? ` • <span class="pos">Dinç</span>` : ""}`;
  if (evs.length) out += `<br>Haber: ${evs.join(" • ")}`;
  if (hints.length) out += `<br>Kârlı satış: ${hints.join(", ")}`;
  return { routeNames, out };
}

function midCtrl(u: number, v: number, T: Record<string, readonly number[]>): WorldPoint | null {
  const m = T[Math.min(u, v) + "-" + Math.max(u, v)]; if (!m) return null;
  const [x1, y1] = XY(u), [x2, y2] = XY(v), [mx, my] = XYp(m[0], m[1]);
  return [2 * mx - (x1 + x2) / 2, 2 * my - (y1 + y2) / 2];
}
const landCtrl = (u: number, v: number) => midCtrl(u, v, LAND_MID);

function seaCurveCtrl(u: number, v: number): WorldPoint {
  const ov = midCtrl(u, v, SEA_MID); if (ov) return ov;
  const a = Math.min(u, v), b = Math.max(u, v);
  const [x1, y1] = XY(a), [x2, y2] = XY(b);
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const dx = x2 - x1, dy = y2 - y1, dist = Math.hypot(dx, dy) || 1;
  let nx = -dy / dist, ny = dx / dist;
  const avgLat = (C[a].p[1] + C[b].p[1]) / 2;
  let bend = Math.min(30, dist * 0.13);
  if (avgLat > 40.6) {
    if (ny > 0) { nx = -nx; ny = -ny; }
  } else if (avgLat < 37.3) {
    if (ny < 0) { nx = -nx; ny = -ny; }
    bend *= 0.85 + ((a + b) % 3) * 0.15;
  } else {
    if ((a + b) % 2) { nx = -nx; ny = -ny; }
    bend *= 0.75;
  }
  return [mx + nx * bend, my + ny * bend];
}

function seaPathD(u: number, v: number) {
  const [x1, y1] = XY(u), [x2, y2] = XY(v), [cx, cy] = seaCurveCtrl(u, v);
  return `M${x1.toFixed(1)} ${y1.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

function quadPoint(x1: number, y1: number, cx: number, cy: number, x2: number, y2: number, t: number): WorldPoint {
  const m = 1 - t;
  return [m * m * x1 + 2 * m * t * cx + t * t * x2, m * m * y1 + 2 * m * t * cy + t * t * y2];
}

// Portolan kerte hatları (2 deniz odak noktasından 16 yön)
function cityRadarInfo(i: number) {
  const hasCargo = L() > 0;
  if (hasCargo) {
    let gainVal = 0, bestG = -1, bestUnit = 0;
    S.inv.forEach((q, g) => {
      if (q <= 0) return;
      const sn = (S.seen || {})[i + "-" + g];
      const p = i === S.at ? sp(i, g) : (typeof sn === "object" && sn ? sn.p : null);
      if (p === null) return;
      const diff = p - S.avg[g];
      if (diff > 0) { gainVal += Math.round(diff * q); if (diff > bestUnit) { bestUnit = diff; bestG = g; } }
    });
    return gainVal > 0 ? { kind: "profit" as const, val: gainVal, txt: `+${gainVal} 🪙`, g: bestG } : null;
  } else {
    let lowG = -1, lowR = 1;
    G.forEach((_, idx) => {
      const r = C[i].m[idx] * (S.dr[i] ? S.dr[i][idx] : 1);
      if (r < lowR) { lowR = r; lowG = idx; }
    });
    return lowR < 0.78 ? { kind: "bargain" as const, val: lowR, txt: `${G[lowG][1]} Ucuz`, g: lowG } : null;
  }
}

// 4) Kavisli posOnPath + Akıcı 60fps Animasyon Döngüsü
function posOnPath(path: number[] | undefined, legs: number[] | undefined, start: number, end: number, now: number): WorldPoint {
  if (!path || path.length < 2) return XY(path && path[0] >= 0 && path[0] < C.length ? path[0] : 0);
  let seg = 0, p = 0;
  if (legs && legs.length === path.length) {
    while (seg < legs.length - 2 && now >= legs[seg + 1]) seg++;
    const span = Math.max(1, legs[seg + 1] - legs[seg]);
    p = Math.min(1, Math.max(0, (now - legs[seg]) / span));
  } else {
    const tp = Math.min(1, Math.max(0, (now - start) / Math.max(1, end - start)));
    const f = tp * (path.length - 1);
    seg = Math.min(path.length - 2, Math.floor(f));
    p = f - seg;
  }
  const u = path[seg], v = path[seg + 1];
  const [x1, y1] = XY(u), [x2, y2] = XY(v);
  if (isSeaEdge(u, v)) {
    const [cx, cy] = seaCurveCtrl(u, v);
    return quadPoint(x1, y1, cx, cy, x2, y2, p);
  }
  return [x1 + (x2 - x1) * p, y1 + (y2 - y1) * p];
}

/* ---- 30-state-save.js ---- */
const def = (): GameState => ({
  v: 13, schemaVersion: SAVE_SCHEMA_VERSION, gz: 1, src: {}, hist: [], riv: [], worldEv: [], agents: [], econDay: 0, netCur: 0, stepCur: 0, chief: 0, chainN: 0, loan: null, noLoan: 0, loanPaid: 0, tef: null, tefOut: [], smugNet: 0, stock: C.map((c, ci) => G.map((g, gi) => Math.max(5, Math.round((24 - g[3] * 10) / (c.m[gi] || 1))))), fair: null, deal: null, vk: [], tg: {}, vs: {}, ency: [], dq: undefined, wq: undefined, nSell: 0, nBuy: 0, nCv: 0, nGift: 0, nWs: 0, qDone: 0, mus: 0, fx: 1, dip: {}, smug: 0, ach: [], gold: CF.gold, cap: CF.cap, at: 0, inv: G.map(() => 0), avg: G.map(() => 0), vol: {}, rep: 0, fm: 0, tr: TR.map(() => 0),
  ws: [], ev: [], seen: {}, sk: [0, 0, 0], xp: 0, npc: [], profit: 0, cv: [], cvRes: 0, ks: C.map(() => 0), iqta: {}, ports: {}, fleet: [], wh: {}, props: [], tenders: [], zakatTot: 0, gd: 0, ins: 0,
  t0: Date.now(), dr: C.map(() => G.map(() => 1)), trip: null, enc: null, ld: Date.now(), theme: "auto", defZoom: 2.65,
  lodgeKey: "", rested: 0, sofra: null, gq: { silk: 0, rare: 0, winter: 0, sea: 0, east: 0 }, gqClaimed: [],
  haggleAt: -1, haggleDay: 0, haggleWin: 0, day1Done: 0,
  stTaxYr: {},
  log: "Konya pazarındasın. Ucuz al, uzakta pahalıya sat.",
});

let saveBlocked = 0, saveWarned = 0;
function keepBroken() {
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY) || localStorage.getItem("kervan_selcuklu_v7"); } catch { return; }
  if (!raw) return;
  try { localStorage.setItem(KEY + "_bozuk_" + Date.now(), raw); setTimeout(() => { if (typeof setLog === "function") setLog("Kaydın okunamadı; eski kayıt yedeklendi, yeni oyun başlatılıyor.", "bad"); }, 300); }
  catch { saveBlocked = 1; setTimeout(() => { if (typeof setLog === "function") setLog("Kaydın okunamadı ve yedeklenemedi; bu oturumda kayıt yapılmayacak.", "bad"); }, 300); }
}
let pendingMigrationToast = false;
function load(): GameState {
  saveBlocked = 0;
  pendingMigrationToast = false;
  try {
    let j = localStorage.getItem(KEY), mig = 0;
    if (!j) { j = localStorage.getItem("kervan_selcuklu_v7"); mig = j ? 1 : 0; }
    if (j) {
      j = j.split("Nikosia").join("Nikosia").split("Hasankeyf").join("Hasankeyf");
      const rawBefore: unknown = JSON.parse(j);
      const rawSchemaVer = rawBefore && typeof rawBefore === "object" && !Array.isArray(rawBefore)
        ? (rawBefore as { schemaVersion?: unknown }).schemaVersion
        : undefined;
      const schemaMigrated = typeof rawSchemaVer !== "number" || !Number.isFinite(rawSchemaVer) || rawSchemaVer < SAVE_SCHEMA_VERSION;
      const raw = migrateSaveSchema(rawBefore);
      if (isSaveEnvelope(raw, C.length, G.length)) {
        const s = raw as unknown as LegacyMutableSave;
        if (!s.gz) {
          const m = (i: number) => i === 19 ? 18 : i > 19 ? i - 1 : i;
          if (Array.isArray(s.dr) && s.dr.length === 47) {
            s.dr.splice(19, 1); if (Array.isArray(s.ks) && s.ks.length >= 20) s.ks.splice(19, 1);
            const rk = (o: Record<string, number> | undefined) => { const r: Record<number, number> = {}; Object.keys(o || {}).forEach((k) => { if (+k !== 19) r[m(+k)] = o![k]; }); return r; };
            s.vol = rk(s.vol as Record<string, number> | undefined);
            const sn: Record<string, PriceMemory | 1 | undefined> = {}; Object.keys(s.seen || {}).forEach((k) => { const [a, b] = k.split("-"); if (+a !== 19 && s.seen) sn[m(+a) + "-" + b] = s.seen[k]; }); s.seen = sn;
            if (typeof s.at === "number") s.at = m(s.at);
            (s.ws || []).forEach((w) => { if (w) w.c = m(w.c); });
            (s.cv || []).forEach((c) => { if (c) { c.a = m(c.a); c.b = m(c.b); c.at = m(c.at); c.to = m(c.to); } });
            (s.ev || []).forEach((e) => { if (e) e.c = m(e.c); });
            if (s.sofra) s.sofra.c = m(s.sofra.c); if (s.wk) s.wk.c = m(s.wk.c); if (s.rm) s.rm.c = m(s.rm.c);
            const T = s.trip;
            if (T) {
              if (T.from === 19 || T.to === 19 || (T.path || []).includes(19)) { s.at = m(T.from); s.trip = null; }
              else { T.from = m(T.from); T.to = m(T.to); if (Array.isArray(T.path)) T.path = T.path.map(m); }
            }
          } else s.mg = 0;
          s.gz = 1;
        }
        s.v=13; s.schemaVersion=SAVE_SCHEMA_VERSION; s.playerName=typeof s.playerName==="string"?s.playerName.slice(0,40):""; s.hist=Array.isArray(s.hist)?s.hist:[]; s.riv=Array.isArray(s.riv)?s.riv.filter((r)=>r&&typeof r.w==="number").map((r)=>Object.assign({ws:1,cv:1,bankrupt:0,lastGain:0},r)):[]; s.worldEv=Array.isArray(s.worldEv)?s.worldEv.filter((e)=>e&&typeof e.untilDay==="number"&&(e.city==null||(e.city>=0&&e.city<C.length))):[]; s.agents=Array.isArray(s.agents)?s.agents.filter((a)=>a&&a.c>=0&&a.c<C.length):[]; s.dumpMem=(s.dumpMem&&typeof s.dumpMem==="object"&&!Array.isArray(s.dumpMem))?s.dumpMem:{}; s.rivFeed=Array.isArray(s.rivFeed)?s.rivFeed.filter((x)=>x&&typeof x.txt==="string").slice(-6):[]; s.econDay=+(s.econDay||0)||0; s.netCur=+(s.netCur||0)||0; s.stepCur=+(s.stepCur||0)||0; s.chief=+(s.chief||0)||0; s.chainN=+(s.chainN||0)||0; s.loan=(s.loan&&typeof s.loan.a==="number"&&s.loan.a>0)?s.loan:null;
        s.tef = (s.tef && typeof s.tef.a === "number" && s.tef.a > 0) ? s.tef : null;
        s.tefOut = Array.isArray(s.tefOut) ? s.tefOut.filter((x) => x && typeof x.a === "number" && x.a > 0) : [];
        s.smugNet = +(s.smugNet || 0) || 0;
        s.t0 = +(s.t0 || 0) || Date.now();
        const dNow = day(s as Partial<GameState>);
        s.fair = (s.fair && isCityIndex(s.fair.c) && Number.isFinite(s.fair.until) && s.fair.until >= dNow) ? s.fair : null;
        s.deal = (s.deal && isCityIndex(s.deal.c) && isGoodIndex(s.deal.g) && Number.isFinite(s.deal.qty) && (s.deal.qty || 0) > 0 && Number.isFinite(s.deal.price) && (s.deal.price || 0) >= 0 && s.deal.d === dNow) ? s.deal : null;
        if (!Array.isArray(s.stock) || s.stock.length !== C.length) {
          s.stock = C.map((c, ci) => G.map((g, gi) => Math.max(5, Math.round((24 - g[3] * 10) / (c.m[gi] || 1)))));
        }
        s.noLoan = +(s.noLoan || 0) || 0; s.loanPaid = +(s.loanPaid || 0) || 0; s.tg = (s.tg && typeof s.tg === "object") ? s.tg : {}; s.vs = (s.vs && typeof s.vs === "object") ? s.vs : {};
        s.ency = Array.isArray(s.ency) ? s.ency : (Array.isArray(s.enc) ? s.enc.filter((x): x is string => typeof x === "string") : []);
        if (Array.isArray(s.enc)) s.enc = null;
        s.dq = (s.dq && Array.isArray(s.dq.l)) ? s.dq : undefined;
        s.wq = (s.wq && Array.isArray(s.wq.l)) ? s.wq : undefined;
        s.nSell = +(s.nSell || 0) || 0; s.nBuy = +(s.nBuy || 0) || 0; s.nCv = +(s.nCv || 0) || 0; s.nGift = +(s.nGift || 0) || 0; s.nWs = +(s.nWs || 0) || 0; s.qDone = +(s.qDone || 0) || 0;
        s.mus = s.mus ? 1 : 0; s.fx = s.fx === 0 ? 0 : 1;
        s.vk = Array.isArray(s.vk) ? s.vk.filter((v) => v && v.t >= 0 && v.t < VK.length && v.c >= 0 && v.c < C.length) : [];
        s.ach = Array.isArray(s.ach) ? s.ach : []; s.dip = (s.dip && typeof s.dip === "object") ? s.dip : {}; s.smug = s.smug ? 1 : 0;
        s.gold = Number.isFinite(+(s.gold ?? NaN)) ? +(s.gold!) : CF.gold;
        s.cap = Number.isFinite(+(s.cap ?? NaN)) ? +(s.cap!) : CF.cap;
        s.at = (typeof s.at === "number" && s.at >= 0 && s.at < C.length) ? s.at : 0;
        s.avg = Array.isArray(s.avg) ? s.avg : [];
        s.profit = Number.isFinite(+(s.profit ?? NaN)) ? +(s.profit!) : 0;
        s.cv = Array.isArray(s.cv) ? s.cv.filter((c) => c && isCityIndex(c.a) && isCityIndex(c.b) && isCityIndex(c.at) && isCityIndex(c.to)) : [];
        s.cv.forEach((c) => { if (!validCargo(c.cargo)) c.cargo = [-1, 0]; if (typeof c.name === "string") c.name = c.name.slice(0, 22); else delete c.name; if (!Number.isFinite(c.end)) c.end = Date.now(); });
        s.cvRes = Number.isFinite(+(s.cvRes ?? NaN)) ? +(s.cvRes!) : 0;
        s.ks = Array.isArray(s.ks) ? s.ks : [];
        while (s.ks.length < C.length) s.ks.push(0);
        while (s.dr.length < C.length) s.dr.push(G.map(() => 1));
        C.forEach((_, i) => {
          s.dr[i] = Array.isArray(s.dr[i]) ? s.dr[i] : G.map(() => 1);
          while (s.dr[i].length < G.length) s.dr[i].push(1);
          s.ks![i] = +(s.ks![i] || 0) || 0;
        });
        while (s.inv.length < G.length) { s.inv.push(0); s.avg.push(0); }
        s.tr = Array.isArray(s.tr) ? s.tr : TR.map(() => 0); while (s.tr.length < TR.length) s.tr.push(0);
        s.vol = s.vol || {}; s.rep = +(s.rep || 0) || 0; s.fm = +(s.fm || 0) || 0;
        s.ws = Array.isArray(s.ws) ? s.ws.filter((w) => w && w.c >= 0 && w.c < C.length && w.k >= 0 && w.k < WS.length) : [];
        s.ports = (s.ports && typeof s.ports === "object" && !Array.isArray(s.ports)) ? s.ports : {};
        s.fleet = Array.isArray(s.fleet) ? s.fleet.filter((sh) => sh && Number.isInteger(sh.y) && sh.y >= 0 && sh.y < SHIP_TYPES.length && isCityIndex(sh.a) && isCityIndex(sh.b) && isCityIndex(sh.at) && isCityIndex(sh.to)) : [];
        s.fleet.forEach((sh) => { if (!validCargo(sh.cargo)) sh.cargo = [-1, 0]; if (typeof sh.name === "string") sh.name = sh.name.slice(0, 22); else delete sh.name; if (!Number.isFinite(sh.end)) sh.end = Date.now() + 10000; if (sh.mode !== "flagship" && sh.mode !== "trade") sh.mode = "trade"; });
        if (s.day1Done === undefined) s.day1Done = (((s.trips || 0) >= 1 && (s.nSell || 0) >= 1 && (s.profit || 0) > 0) || (s.gen || 1) > 1) ? 1 : 0;
        s.wh = (s.wh && typeof s.wh === "object" && !Array.isArray(s.wh)) ? s.wh : {};
        s.props = Array.isArray(s.props) ? s.props.filter((p) => p && p.c >= 0 && p.c < C.length && p.k >= 0 && p.k < PROPERTY_TYPES.length) : [];
        s.tenders = Array.isArray(s.tenders) ? s.tenders.filter((t) => t && t.city >= 0 && t.city < C.length && t.untilDay >= dNow) : [];
        s.seen = sanitizeSeenPrices(s.seen, C.length, G.length);
        if (!Array.isArray(s.sk)) { s.stk = +(s.sk || 0) || 0; s.sk = [0, 0, 0]; }
        s.tut = s.tut || ((s.trips || 0) > 0 ? 1 : 0); s.xp = +(s.xp || 0) || 0; s.npc = [];
        s.leg = +(s.leg || 0) || 0; s.gen = +(s.gen || 1) || 1; s.y0 = +(s.y0 || 1229) || 1229;
        s.theme = s.theme || "auto"; s.sv = [0, 1, 2].includes(s.sv!) ? s.sv : 1; s.mv = [0, 1, 2].includes(s.mv!) ? s.mv : 1; s.defZoom = +(s.defZoom || 2.65) || 2.65; s.src = (s.src && typeof s.src === "object") ? s.src : {}; s.enc = (s.enc as EncounterState | null) || null;
        if (s.trip && (!isCityIndex(s.trip.from) || !isCityIndex(s.trip.to) || !Array.isArray(s.trip.path) || !s.trip.path.every(isCityIndex) || !Array.isArray(s.trip.legs) || !s.trip.legs.every(Number.isFinite) || !Number.isFinite(s.trip.start) || !Number.isFinite(s.trip.end))) s.trip = null;
        s.cv = s.cv.filter((c) => typeof c.at === "number" && c.at >= 0 && c.at < C.length && typeof c.to === "number" && c.to >= 0 && c.to < C.length);
        s.ev = Array.isArray(s.ev) ? s.ev.filter((e) => isCityIndex(e.c) && isGoodIndex(e.g) && Number.isFinite(e.m) && e.m > 0 && Number.isFinite(e.until)) : [];
        s.rm = s.rm && isCityIndex(s.rm.c) && isGoodIndex(s.rm.g) && Number.isFinite(s.rm.d) ? s.rm : null;
        s.wk = s.wk && isCityIndex(s.wk.c) && isGoodIndex(s.wk.g) && Number.isFinite(s.wk.d) && Number.isFinite(s.wk.n) && s.wk.n > 0 && Number.isFinite(s.wk.r) && s.wk.r >= 0 ? s.wk : null;
        s.od = s.od && Number.isFinite(s.od.d) && Array.isArray(s.od.l) && s.od.l.every((x) => x && isGoodIndex(x.g) && Number.isFinite(x.n) && x.n > 0 && Number.isFinite(x.r) && x.r >= 0) ? s.od : undefined;
        s.sofra = s.sofra && isCityIndex(s.sofra.c) && Number.isFinite(s.sofra.until) ? s.sofra : null;
        s.lodgeKey = s.lodgeKey || ""; s.rested = +(s.rested || 0) || 0;
        s.gq = Object.assign({ silk: 0, rare: 0, winter: 0, sea: 0, east: 0 }, s.gq || {});
        s.gqClaimed = Array.isArray(s.gqClaimed) ? s.gqClaimed : [];
        s.haggleAt = typeof s.haggleAt === "number" ? s.haggleAt : -1;
        s.haggleDay = +(s.haggleDay || 0) || 0;
        s.haggleWin = s.haggleWin ? 1 : 0;
        s.gd = +(s.gd || 0) || 0; s.ins = +(s.ins || 0) || 0; s.t0 = Math.min(Date.now(), +(s.t0 || 0) || Date.now()); s.ld = Math.min(Date.now(), +(s.ld || 0) || Date.now());
        s.iqta = (s.iqta && typeof s.iqta === "object") ? s.iqta : {};
        s.dip = s.dip || {};
        s.stTaxYr = (s.stTaxYr && typeof s.stTaxYr === "object") ? s.stTaxYr : {};
        if (mig || schemaMigrated) {
          pendingMigrationToast = true;
          try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
        }
        return s as GameState;
      }
    }
  } catch (e) { logError(e); }
  keepBroken();
  return def();
}
function saveNow() {
  if (saveBlocked) return;
  try { localStorage.setItem(KEY, JSON.stringify(S)); saveWarned = 0; }
  catch { if (!saveWarned) { saveWarned = 1; setTimeout(() => { if (typeof setLog === "function") setLog("Oyun kaydedilemiyor! Depolama dolu olabilir; Ayarlar'dan dışa aktar.", "bad"); }, 50); } }
}
const saveScheduler = createSaveScheduler(saveNow);
/* Kayıt, ardışık işlemlerde (al/sat tıklamaları) tek yazıma indirgenir; sayfa kapanırken/arka plana geçerken hemen yazılır. */
function save() {
  if (saveBlocked) return;
  saveScheduler.schedule();
}
function saveFlush() { saveScheduler.flush(); }

const _basePr = (c: number, g: number) => Math.round(G[g][2] * Math.min(1.95, Math.max(0.50, C[c].m[g] * S.dr[c][g] * stockPressure(c, g) * evm(c, g) * ssnMult(g))));
const isHaggledHere = () => !!(S && S.haggleWin && S.haggleDay === day() && S.haggleAt === S.at);
const pr = (c: number, g: number) => Math.round(_basePr(c, g) * (c === S.at && isHaggledHere() ? 0.9 : 1));
const lv = (c: number) => Math.min(5, Math.floor(((S.vol || {})[c] || 0) / 60));
const rl = () => { const r = S.rep || 0; return r >= 600 ? 4 : r >= 300 ? 3 : r >= 120 ? 2 : r >= 40 ? 1 : 0; };
const financeSystem = createFinanceSystem({ getState: () => S, C, G, STATES, TAXS, ctDg: (c: number) => ctDg(c), taxSt: (k: string, g?: number) => taxSt(k, g), rl: () => rl(), beep: (f: number, d: number) => beep(f, d), save: () => save(), render: () => render(), setLog: (m: string, t?: string) => setLog(m, t), day: () => day(), nw: () => nw(), TY, rnd: (n: number) => rnd(n) });
const { dipV, dipTier, dipPerk, DIPN, dipCost, taxHeat, smugRisk, dipGift, MUSL, loanType, loanRate, loanLimit, loanTake, loanPay, haciz, loanDay, loanHtml, VK, vkN, vkE, vkBuild, tefLimit, tefTake, tefPay, tefRaid, tefDay, tefLend, tefCollect, buySmugNet, tefHtml, vkHtml } = financeSystem;
const dipPerkInfo = (ci: number) => dipPerk(C[ci]?.st || "seljuk", !!warAt(ci));

const ENS_REG: Record<string, readonly string[]> = ENS;
const ENCL=[
 ...ENG.map((t,i)=>({id:"g"+i,c:0,n:G[i][0],e:G[i][1],t,h:"Bu malı al ya da sat.",u:()=>!!(S.tg&&S.tg[i])})),
 ...Object.keys(ENS_REG).map(k=>({id:"s"+k,c:1,n:ENS_REG[k][0],e:"🏛️",t:ENS_REG[k][1],h:k==="hospitaller"?"Hospitalier ile ticaret anlaşması imzala.":k==="byzantine"||k==="ilkhanate"||k==="mongol"?"Tarihî olay gerçekleşince bu devletin bir şehrini ziyaret et.":"Bu devletin bir şehrini ziyaret et.",u:()=>k==="hospitaller"?!!(S.tr&&S.tr[TR.length-1]):!!(S.vs&&S.vs[k])}))
];
let encTab=-1;
function encCheck(){
  S.ency=S.ency||[];S.vs=S.vs||{};S.vs[C[S.at].st]=1;let k=0;
  ENCL.forEach(e=>{if(!S.ency.includes(e.id)&&e.u()){S.ency.push(e.id);S.gold+=20;S.xp=(S.xp||0)+10;k=1;setLog("📖 Ansiklopedi: "+e.n+" (+20 altın)","good")}});
  return k;
}

function encHtml(){return contextViews.encHtml()}

const CNT: Record<string, () => number> = {trips:()=>S.trips||0,profit:()=>S.profit||0,sell:()=>S.nSell||0,buy:()=>S.nBuy||0,cv:()=>S.nCv||0,gift:()=>S.nGift||0,ws:()=>S.nWs||0,vk:()=>(S.vk||[]).length,enc:()=>(S.ency||[]).length};
const qProg = (q: { t: string; n: number; b: number }): number => { const c = CNT[q.t](); if (c < q.b) q.b = c; return Math.min(q.n, Math.max(0, c - q.b)); };
function qNew(D: readonly QuestTemplateDef[]) {
  const m=1+Math.floor(lvl()/4)*.4;
  return [...D].sort(()=>Math.random()-.5).slice(0,3).map(q=>{let n=q.n[0]+rnd(q.n[1]-q.n[0]+1);if(q.sc)n=Math.max(50,Math.round(n*m/50)*50);return{t:q.t,x:q.x,n,r:q.r,b:CNT[q.t](),c:0}});
}
function qCheck(){
  const dk=localKey(new Date()),wk=Math.floor(((Date.now()-new Date().getTimezoneOffset()*6e4)/864e5+3)/7);let k=0;
  if(!S.dq||S.dq.k!==dk){S.dq={k:dk,l:qNew(QD),all:0};k=1}
  if(!S.wq||S.wq.k!==wk){S.wq={k:wk,l:qNew(QW),all:0};k=1}
  return k;
}
function qClaim(w: number, i: number){
  const Q=w?S.wq:S.dq,q=Q&&Q.l[i];if(!q||q.c||qProg(q)<q.n)return;
  q.c=1;S.gold+=q.r;S.xp=(S.xp||0)+q.r/10;S.qDone=(S.qDone||0)+1;
  let m="Görev tamamlandı: +"+q.r+" altın.";
  if(!Q.all&&Q.l.every(x=>x.c)){Q.all=1;const b=w?1500:300;S.gold+=b;m+=" Tüm "+(w?"haftalık":"günlük")+" görevler bitti, bonus +"+b+" altın!"}
  setLog(m,"good");beep(700,.15);save();render();
}

const guildViews=createGuildViews(()=>({S,qCheck,qProg,qHtml,GUILD_Q,hasPerk,gqVal,C,G,day}));
function qHtml(){return guildViews.qHtml()}
const CTC: Record<number, TraitDef[]> = {};
const ctT = (c: number): TraitDef[] => CTC[c] || (CTC[c] = [...(CTR[C[c].n] || []), ...(PORTS.includes(c) && !(CTR[C[c].n] || []).includes("serbest") ? ["liman"] : [])].map((k) => TRAITS[k]));
const ctSp = (c: number, g: number): number => ctT(c).reduce((a, t) => a + (t.sp || 0) + (t.pm && t.pm.includes(g) ? (t.pb || 0) : 0), 0);
const ctTx = (c: number): number => ctT(c).reduce((a, t) => a + (t.tx || 0), 0);
const ctXp = (c: number): number => ctT(c).reduce((a, t) => a + (t.xp || 0), 0);
const ctWs = (c: number): number => ctT(c).reduce((a, t) => a + (t.ws || 0), 0);
const ctDg = (c: number): number => ctT(c).reduce((a, t) => a + (t.dg || 0), 0);
const ctGl = (i: number): string => { const t = ctT(i).filter((x) => x.e !== "⚓"); return t.length ? t[0].e : (PORTS.includes(i) ? "⚓" : ""); };
function cityTraitLine(i: number){
  const T=ctT(i),n=CNOTE[C[i].n];
  return `<p class="key">${T.map(t=>`<span class="tag">${t.e} ${t.n}</span>`).join(" ")}${T.length?" • "+T.map(t=>t.d).join(" • "):""}${n?"<br>"+n:""}</p>`;
}

function cityInfoHtml(i: number){return contextViews.cityInfoHtml(i)}

function dipHtml(){
  const used=[...new Set(C.map(c=>c.st))];
  return `<h3>Diplomasi</h3><p class="key">Elçi ve hediye göndererek 50+ devletle ilişkini geliştir; satış yaptıkça da artar. Yüksek itibar gümrük indirimi, güvenli geçiş ve satış primi sağlar; gergin/savaş halindeki pazarlarda risk artarken kıtlık primi yükselir.</p>`+used.map(k=>{
    const v=dipV(k),t=dipTier(k),st=STATES_REG[k];
    const inW=activeWars().some(w=>w.a===k||w.b===k);
    const dp=dipPerk(k,inW);
    return `<div class="row ach"><div class="nm"><i class="st-dot" style="background:${st.c}"></i> <b>${st.sn}</b> <span class="tag ${dp.tone==="good"?"good":dp.tone==="bad"?"bad":"muted"}">${escapeHtml(dp.label)}</span>${st.r?` <span style="opacity:.82;font-weight:500">• 👑 ${st.r}</span>`:""}<small>${DIPN[t]} • ilişki ${v}/100 • ${escapeHtml(dp.perkText)} • gümrük %${Math.round(taxSt(k)*100)} • gelir ${stateAnnualCustoms(k).toLocaleString("tr-TR")} 🪙/yıl</small></div>${v>=100?`<span class="px">Tam</span>`:`<button data-action="dipGift" data-arg="${k}">🎁 ${dipCost(k)}</button>`}</div>`;
  }).join("");
}
function smugHtml(){
  const T=TAXS_REG[C[S.at].st];
  return `<div class="row"><div class="nm"><b>🕶️ Kaçak satış</b><small>${S.smug?`Açık: ${T.n} ödemezsin ama yakalanma riski %${Math.round(smugRisk(S.at)*100)} (müsadere + ceza)`:`Kapalı: ${T.n} %${Math.round(tax()*100)} ödersin`}</small></div><button data-action="toggleSmug">${S.smug?"Kapat":"Aç"}</button></div>`;
}
const ORIG={cs:C.map(c=>c.st),st:JSON.parse(JSON.stringify(STATES)),tx:JSON.parse(JSON.stringify(TAXS)),tr:TERR.map(t=>t.st)};
const cur = (k: string): string => { const i = ORIG.tr.indexOf(k); return i < 0 ? k : TERR[i].st; };
const setSt = (a: string, b: string): void => { C.forEach(c=>{if(c.st===a)c.st=b});TERR.forEach(t=>{if(t.st===a)t.st=b}) };
interface HistEvent {
  id: string;
  y: number;
  t: string;
  m: string;
  silent?: number;
  tm?: Array<{ k: string[]; d: number; n: number }>;
  perm?: () => void;
}
const STATES_REG: Record<string, StateInfo> = STATES;
const TAXS_REG: Record<string, TaxInfo> = TAXS;
const EV: HistEvent[] = ([
 {id:"ysc",y:1230,t:"Yassıçemen Zaferi",m:"Selçuklu ve Eyyubiler Celaleddin Harzemşah'ı yendi. Doğu yolları güvenli: Selçuklu, Artuklu ve Gürcü gümrükleri 3 yıl %2 düşük.",tm:[{k:["seljuk","artuqid","georgia"],d:-.02,n:3}]},
 {id:"cel",y:1231,t:"Celaleddin Harzemşah'ın Ölümü",m:"Son Harzemşah hükümdarı öldürüldü, devleti dağıldı. Tebriz, Gence ve Hemedan Moğol hâkimiyetine girdi; Moğol tamga vergisi başladı.",perm(){STATES_REG.mongol={n:"Moğol İmparatorluğu",sn:"Moğol",c:"#4a4a6a",r:"Ögeday Han"};TAXS_REG.mongol={n:"Tamga",r:.10,lx:.03,d:"Moğol ticaret damgası vergisi"};setSt("khwarazm","mongol")}},
 {id:"hc7",y:1249,t:"7. Haçlı Seferi",m:"Haçlılar Kıbrıs'tan Mısır'a çıkarma yaptı. Kıbrıs'ta gümrük %2 düştü, Eyyubi topraklarında savaş vergisi %2 arttı; 2 yıl sürer.",tm:[{k:["cyprus"],d:-.02,n:2},{k:["ayyubid"],d:.02,n:2}]},
 {id:"kos",y:1243,t:"Kösedağ Bozgunu",m:"Moğollar Selçuklu ordusunu yendi. Kuzeyde Batu Han'ın Altın Orda Hanlığı yükseldi, doğuda gümrük +%3.",silent:1,perm(){STATES_REG.kipchak={n:"Altın Orda Hanlığı",sn:"Altın Orda",c:"#6c6e3b",r:"Batu Han"};TAXS_REG.kipchak={n:"Altın Orda Tamgası",r:.08,lx:.02,d:"Kıpçak-Azak bozkır tamgası"}}},
 {id:"bag",y:1258,t:"Bağdat'ın Düşüşü",m:"Hülagü Bağdat'ı aldı, Abbasi Halifeliği sona erdi. Bağdat artık İlhanlı toprağı; Moğol tamga vergisi başladı.",perm(){STATES_REG.ilkhanate={n:"İlhanlı Devleti",sn:"İlhanlı",c:"#8c2f39",r:"Hülâgü Han"};TAXS_REG.ilkhanate={n:"Tamga",r:.11,lx:.03,d:"Moğol ticaret damgası vergisi"};setSt("abbasid","ilkhanate");setSt("mongol","ilkhanate");delete STATES_REG.mongol;delete TAXS_REG.mongol}},
 {id:"ayn",y:1260,t:"Ayn Calut Savaşı",m:"Memlükler Moğolları durdurdu. Eyyubi toprakları Memlük Sultanlığı oldu; gümrük adı Mukûs, oranı %10.",perm(){Object.assign(STATES_REG.ayyubid,{n:"Memlük Sultanlığı",sn:"Memlük",c:"#2f7d63",r:"Sultan Baybars"});Object.assign(TAXS_REG.ayyubid,{n:"Mukûs",r:.10,lx:.03,d:"Memlük pazar harcı ve ordu masrafı"})}},
 {id:"con",y:1261,t:"Konstantinopolis Geri Alındı",m:"İznik Latin İmparatorluğu'nu yıktı, Bizans yeniden kuruldu. Atina Dukalığı Frank elinde kaldı.",perm(){STATES_REG.byzantine={n:"Bizans İmparatorluğu",sn:"Bizans",c:"#7d4396",r:"VIII. Mihail Palaiologos"};TAXS_REG.byzantine={n:"Kommerkion",r:.10,lx:.02,d:"Bizans geleneği ticaret resmi"};setSt("latin","byzantine");setSt("nicaea","byzantine")}}
] as HistEvent[]).sort((a,b)=>a.y-b.y);
const histTax = (k: string): number => { const y = yr(); let a = 0; EV.forEach((e) => (e.tm || []).forEach((r) => { if (y >= e.y && y < e.y + r.n && r.k.includes(k)) a += r.d; })); return a; };
let hYr=-1;
let histSync = function(): number {
  const y=yr();if(y===hYr)return 0;hYr=y;
  C.forEach((c,i)=>c.st=ORIG.cs[i]);TERR.forEach((t,i)=>t.st=ORIG.tr[i]);
  Object.keys(STATES_REG).forEach(k=>{if(ORIG.st[k])STATES_REG[k]=Object.assign({},ORIG.st[k]);else delete STATES_REG[k]});
  Object.keys(TAXS_REG).forEach(k=>{if(ORIG.tx[k])TAXS_REG[k]=Object.assign({},ORIG.tx[k]);else delete TAXS_REG[k]});
  EV.forEach(e=>{if(e.y<=y&&e.perm)e.perm()});
  S.hist=S.hist||[];const nw=EV.filter(e=>e.y<=y&&!S.hist.includes(e.id));
  nw.forEach(e=>S.hist.push(e.id));
  const sh=nw.filter(e=>!e.silent);
  if(sh.length)setLog("📜 "+sh[sh.length-1].y+" "+sh[sh.length-1].t+": "+sh[sh.length-1].m,"warn");
  return 1;
};

function histHtml(){return contextViews.histHtml()}

const taxSt = (k: string, g?: number): number => { const T = TAXS[k] || TAXS.seljuk; const dp = dipPerk(k); return Math.max(.01, T.r + (g != null && LUX_GOODS.includes(g) ? T.lx : 0) - 0.015 * rl() - dp.taxDiscount + histTax(k) - (S.fm ? 0.03 : 0) - gqTaxBonus() + (era() && ERA_ST.includes(k) ? 0.03 : 0)); };
const iqtaTaxBonus = (c: number): number => 0.02 * ((S.iqta && S.iqta[c]) || 0);
const iqtaSaleBonus = (c: number): number => { const l = (S.iqta && S.iqta[c]) || 0; return l === 3 ? 0.10 : 0.03 * l; };
const tierNetWorth=()=>S?(S.gold+S.inv.reduce((a,n,i)=>a+n*(G[i]?G[i][2]:0),0)+S.cv.length*700+S.ws.length*900+iqtaTotalValue()+portsTotalValue()+fleetTotalValue()+whTotalValue()+propsTotalValue()-(S.loan?S.loan.a:0)-(S.tef?S.tef.a:0)):0;
const curEmpireTier=()=>S?getEmpireTier(tierNetWorth(),Object.keys(S.vs||{}).length):EMPIRE_TIERS[0];
const tax = (c: number = S.at, g?: number): number => Math.max(.01, (taxSt(C[c].st, g) + ctTx(c) + worldTaxMod(C[c].st, c) - curEmpireTier().taxDiscount - iqtaTaxBonus(c) - portTaxDiscount((S.ports && S.ports[c]) || 0) - 0.01 * (S.vk || []).filter((v) => v.c === c).length - TR.reduce((a, t, i) => a + (S.tr[i] && t.c.includes(c) ? 0.02 : 0), 0)) * (isFair(c) ? .5 : 1));
function syncTaxYear(){
  const y=yr();
  if(S.taxYrKey!==y){
    if(S.taxYrKey!=null)S.stTaxPrev=Object.assign({},S.stTaxYr||{});
    S.stTaxYr={};S.taxYrKey=y;
  }
}
function stateAnnualCustoms(k: string): number {
  syncTaxYear();
  let vol=0;
  for(let i=0;i<C.length;i++){
    if(C[i].st!==k)continue;
    let cv=12500;
    if(PORTS.includes(i))cv+=7500;
    if(SILK.includes(C[i].n))cv+=6500;
    vol+=cv;
  }
  const rate=taxSt(k)*0.7+taxSt(k,0)*0.3;
  const playerYr=(S.stTaxYr&&S.stTaxYr[k])||0;
  return Math.round(vol*rate)+playerYr;
}

function taxHtml(){return contextViews.taxHtml()}

const tb = (c: number, g: number): number => (LUX_GOODS.includes(g) ? TR.reduce((a, t, i) => a + (S.tr[i] && t.c.includes(c) ? 0.08 * (1 + era()) : 0), 0) : 0) + (PORTS.includes(c) ? ssn().port : 0);
const _spRaw = (c: number, g: number): number => {
  const dp = dipPerk(C[c].st, !!warAt(c));
  const scBonus = ((S.dr[c] && S.dr[c][g]) || 1) >= 1.12 || !!warAt(c) ? dp.scarceBonus : 0;
  return Math.floor(_basePr(c, g) * (CF.spread + .01 * (S.sk[0] || 0)) * dp.profitMult * (1 + .02 * lv(c) + tb(c, g) + sofraBonus(c) + iqtaSaleBonus(c) + gqSaleBonus(c) + scBonus + (PORTS_SET.has(c) && activeFlagship() && worldEvFor(c).some((e) => e.kind === "blockade") ? 0.20 : 0) + (isFair(c) ? .08 : 0) + .01 * Math.min(20, S.leg || 0)) * (1 - tax(c, g)) * (1 + ctSp(c, g)));
};
/* Bir malı satın aldığın şehirde aynı malı satarken fiyat, alış fiyatının %97'sini aşamaz:
   aynı pazarda al-sat döngüsü artık kâr getirmez; gerçek ticaret şehirler arasındadır. */
const sp = (c: number, g: number): number => { const v = _spRaw(c, g); return (S.src && S.src[g] === c && S.inv[g] > 0) ? Math.min(v, Math.floor(_basePr(c, g) * .97)) : v; };
const L=()=>S.inv.reduce((a,b)=>a+(+b||0),0);
const investmentUI={iqtaSel:0,portSel:PORTS[0],whSel:0};
const fleetUI={shipA:PORTS[0],shipB:PORTS[3],shipRen:-1};
const investmentSystem=createInvestmentSystem({
  ui:investmentUI,getState:()=>S,C,G,CAPS,PORTS,PORTS_SET,SILK,MAJOR_HUBS,SHIP_TYPES,
  FLEET_MAX,setLog,render,beep,save,stateBadgeHtml,sp,effectiveCap,L,
  worldEvFor,isFair,warAt,cityProdCap,ssnIdx,computeShipEffectiveCap,
});
const {
  iqtaCost,iqtaDaily,iqtaDayIncome,iqtaTotalValue,buyIqta,iqtaHtml,
  isPortHub,portDayIncome,portsTotalValue,fleetTotalValue,fleetDayUpkeep,
  buyPortConcession,portsHtml,getWh,whUsed,whFree,whDayUpkeep,whTotalValue,
  buyWarehouse,whDeposit,whWithdraw,whHtml,propRentInfo,propsDayIncome,
  propsTotalValue,buyProperty,sellProperty,propsHtml,
}=investmentSystem;


const marketSimulation=createMarketSimulation({
  getState:()=>S,C,G,PORTS,PORTS_SET,ADJ,isAlcohol,isMuslimCity,ALCOHOL_SET,
  cityProdCap,cityProfile,pr,sp,L,totalCap,day,rnd,recAt,setLog,warAt,
});
const {initCityStock,ensureStock,cityMaxStock,agentDailyTick,step}=marketSimulation;

const tradeActions=createTradeActions({
  getState:()=>S,C,G,PORTS_SET,CF,EAST_CITIES,setLog,beep,playSfx,save,render,isAlcohol,isMuslimCity,
  ensureStock,effectiveCap,L,pr,cityMaxStock,sp,tax,ssnIdx,ctXp,syncTaxYear,smugRisk,
  findPath,getRouteMode:()=>routeMode,setFull,fpClear,edgeSecs,totalCap,
  setSel:v=>{sel=v},setSelRoad:v=>{selRoad=v},getSpoilageRisk,
});
const {buy,sell,go}=tradeActions;

function reset(){
  if(!rs){armConfirm("rs");S.log="Sıfırlamak için 5 sn içinde bir kez daha dokun.";render();return}
  rs=0;const _o=S;S=def();
  if(_o.snd!==undefined)S.snd=_o.snd;
  if(_o.mus!==undefined)S.mus=_o.mus;
  if(_o.fx!==undefined)S.fx=_o.fx;
  if(_o.hap!==undefined)S.hap=_o.hap;
  if(_o.sv!==undefined)S.sv=_o.sv;
  if(_o.mv!==undefined)S.mv=_o.mv;
  if(_o.theme!==undefined)S.theme=_o.theme;
  if(_o.defZoom!==undefined)S.defZoom=_o.defZoom;
  musSync();applyTheme();tab="m";mapInited=false;setFull(false);save();render();
}


/* ---- 40-tick.js ---- */
let _catchupT: ReturnType<typeof setTimeout> | null = null;
function tick(){
  try{
    const now=Date.now();
    if(!S||!S.tut||isPaused||dynastySummary){
      if(S){
        const dt=_pauseAt?Math.max(0,now-_pauseAt):0;
        _pauseAt=now;
        if(dt>0){
          S.ld+=dt;
          S.t0=Math.min(now,S.t0+dt);
          const t=S.trip;
          if(t){t.start+=dt;t.end+=dt;if(t.legs)for(let i=0;i<t.legs.length;i++)t.legs[i]+=dt}
          if(S.enc&&S.enc.at)S.enc.at+=dt;
          if(Array.isArray(S.cv))S.cv.forEach(c=>{if(c.start)c.start+=dt;if(c.end)c.end+=dt});
          if(Array.isArray(S.fleet))S.fleet.forEach(sh=>{if(sh.start)sh.start+=dt;if(sh.end)sh.end+=dt});
          if(Array.isArray(S.ws))S.ws.forEach(w=>{if(w.at)w.at+=dt});
          if(Array.isArray(S.npc))S.npc.forEach(n=>{if(n.start)n.start+=dt;if(n.end)n.end+=dt});
        }
      }
      return;
    }
    _pauseAt=0;
    const batch=advanceFixedSteps(S.ld,now,20000,40,step);
    let k=batch.steps;
    S.ld=batch.cursorMs;
    if(batch.hasBacklog){
      if(!_catchupT)_catchupT=setTimeout(()=>{_catchupT=null;tick()},0);
      return;
    }
    const t=S.trip;
    if(t){
      if(S.enc){
        if(Date.now()-(S.enc.at||0)>45000){S.enc=null;k=1}
        else{t.start+=1000;t.end+=1000;if(t.legs)for(let i=0;i<t.legs.length;i++)t.legs[i]+=1000}
      }else{
        if(t.path&&t.legs){
          while(t.passed+1<t.path.length-1&&Date.now()>=t.legs[t.passed+1]){
            t.passed++;
            const mid=t.path[t.passed];
            recAt(mid);
            t.morale=Math.max(20,Math.min(100,(t.morale??84)+2));
            t.fatigue=Math.min(100,(t.fatigue??12)+7);
            pushTripChronicle(t,`${C[mid].n} menzilinden geçildi (fiyatlar öğrenildi).`,"info");
            setLog("Güzergâhtaki "+C[mid].n+" şehrinden geçildi (fiyatlar öğrenildi).","info");
            k=1;
          }
        }
        t.fatigue=Math.min(100,(t.fatigue??12)+0.9);
        const p=(Date.now()-t.start)/Math.max(1,t.end-t.start);
        const totalDur=t.end-t.start;
        if(!t.evDone&&p>=.28&&p<=.60){
          t.evDone=1;
          if(Math.random()<.82){
            const curU=(t.path&&t.path[t.passed||0])??t.from,curV=(t.path&&t.path[Math.min(t.path.length-1,(t.passed||0)+1)])??t.to;
            const terr=terrainOf(curU,curV);
            const encIdx=pickContextualEncounter({hasSea:!!t.hasSea,seasonIdx:ssnIdx(),hasPass:!!terr.pass,isDesert:terr.z?.[7]==="des",isBlackSea:C[t.to]?.p[1]>40||C[t.from]?.p[1]>40});
            S.enc={type:encIdx,sea:t.hasSea?1:0,at:Date.now()};
            t.evCount=(t.evCount||0)+1;
            if("mt".includes(tab))playSfx("alert");
            k=1;
          }
        }else if(t.evDone===1&&totalDur>=22000&&(t.evCount||0)<2&&p>=.68&&p<=.88){
          t.evDone=2;
          if(Math.random()<.55){
            const curU=(t.path&&t.path[t.passed||0])??t.from,curV=(t.path&&t.path[Math.min(t.path.length-1,(t.passed||0)+1)])??t.to;
            const terr=terrainOf(curU,curV);
            const encIdx=pickContextualEncounter({hasSea:!!t.hasSea,seasonIdx:ssnIdx(),hasPass:!!terr.pass,isDesert:terr.z?.[7]==="des",isBlackSea:C[t.to]?.p[1]>40||C[t.from]?.p[1]>40});
            S.enc={type:encIdx,sea:t.hasSea?1:0,at:Date.now()};
            t.evCount=(t.evCount||0)+1;
            if("mt".includes(tab))playSfx("alert");
            k=1;
          }
        }
        if(!S.enc&&Date.now()>=t.end){
          S.at=t.to;S.trips=(S.trips||0)+1;S.xp=(S.xp||0)+5+((t.morale??80)>=85?3:0);
          if(t.hasSea){
            S.gq.sea=(S.gq.sea||0)+1;
            const fl=activeFlagship();
            if(fl){
              const T=SHIP_TYPES[fl.y]||SHIP_TYPES[0];
              fl.hull=Math.max(0,(fl.hull??T.maxHull)-3);
            }
          }
          S.trip=null;S.enc=null;
          recAt(S.at);
          if(tab==="t")tab="m";
          const tripSecs=Math.max(1,Math.round((t.end-t.start)/1000)),portDisc=(t.hasSea&&S.ports&&S.ports[t.from]>=2)?0.5:1,rationCost=Math.min(S.gold,Math.max(2,Math.round(tripSecs/12*portDisc)));
          if(rationCost>0)S.gold-=rationCost;
          let spoiledMsg="";
          if(tripSecs>=18){
            const spRisk=getSpoilageRisk(t.to,tripSecs);
            if(spRisk.chance>0){
              for(let gi=0;gi<G.length;gi++){
                if(S.inv[gi]>0&&isPerishable(gi)&&Math.random()<spRisk.chance){
                  S.inv[gi]--;if(!S.inv[gi])S.avg[gi]=0;
                  spoiledMsg=" (1 "+G[gi][0]+" yolda bozuldu)";break;
                }
              }
            }
          }
          playSfx(spoiledMsg?"warn":"arrive");setLog(C[t.to].n+" pazarına vardın (erzak -"+rationCost+" 💰)"+spoiledMsg+".",spoiledMsg?"warn":"good");
          raidP(t.path||[t.from,t.to],t.noRaid,t.hasSea,t.riskPct);k=1;
        }
      }
    }
    wsTick();
    if((npcStep()|cvStep()|shipStep())&&(tab==="k"))k=1;
    if(achCheck())k=1;if(histSync())k=1;if(rkCheck())k=1;if(encCheck())k=1;if(qCheck())k=1;
    if(day()!==dd){if(dd)newDay();dd=day();if(!S.od||dd-S.od.d>=5)orders();if(!S.wk||dd-S.wk.d>=7)weekly();k=1}
    if(k){save();render()}else upd();
  }catch(e){reportError(e,"tick")}
}


/* ---- 50-market-tools.js ---- */
// 8) Pazar Akıllı Toplu Kâr Satışı
function calcMarketProfits(){
  let totalGain=0,totalQty=0;
  const items: number[]=[];
  const sm=!!S.smug;
  G.forEach((_,i)=>{
    if(S.inv[i]<=0||(isAlcohol(i)&&isMuslimCity(S.at)))return;
    const u=sm?Math.floor(sp(S.at,i)/(1-tax(S.at,i))):sp(S.at,i);
    const diff=u-S.avg[i];
    if(diff>0){totalGain+=Math.round(diff*S.inv[i]);totalQty+=S.inv[i];items.push(i)}
  });
  return {totalGain,totalQty,items};
}
function sellAllProfitable(){
  if(S.trip)return;
  const info=calcMarketProfits();
  if(!info.items.length){setLog("Bu pazarda kâr getiren malın yok.","warn");render();return}
  const p0=S.profit,g0=S.gold,wasSmug=!!S.smug;
  let soldTypes=0;
  for(const g of info.items){
    sell(g,-1);
    soldTypes++;
    if(wasSmug&&!S.smug)return; // Kaçakçılıkta yakalanırsa dur
  }
  const dp=Math.round(S.profit-p0),dg=Math.round(S.gold-g0);
  setLog(`Kârlı ${soldTypes} kalem mal satıldı: +${dg} altın (net kâr ${dp>=0?"+":""}${dp}).`,"good");
  save();render();
}

// 9) Şehir Arama Durumu
let mapSearchQ="";

// 10) Kayıt Dışa Aktar / İçe Aktar / Kayıt Kodu I/O
const saveIO = createSaveIO({
  storageKey: KEY,
  getState: () => S,
  setState: (next) => { S = next; },
  cityCount: C.length,
  goodCount: G.length,
  save: () => save(),
  load: () => load(),
  applyTheme: () => applyTheme(),
  musSync: () => musSync(),
  resetMapOnLoad: () => { mapInited = false; sel = null; },
  yr: () => yr(),
  setLog: (msg, tone) => setLog(msg, tone),
  render: () => render(),
});
const { exportSave, exportHtml, importSave, copySaveCode, loadSaveCode } = saveIO;


/* ---- 51-board-tellal.js ---- */
let showBoard=false;
function toggleBoard(){showBoard=!showBoard;render()}
function boardHtml(){
  if(!showBoard)return "";
  const idxs=[22,23,24,25,26,27,1,2,10,11,12,29];
  const rows=idxs.map(gi=>{
    const g=G[gi];
    let lo: { ci: number; p: number } | null = null;
    let hi: { ci: number; p: number } | null = null;
    for(let ci=0;ci<C.length;ci++){
      const sn=(S.seen||{})[ci+"-"+gi];
      const snObj=typeof sn==="object"&&sn?sn:null;
      const bp=ci===S.at?pr(ci,gi):(snObj&&typeof snObj.b==="number"?snObj.b:null);
      const spv=ci===S.at?sp(ci,gi):(snObj?snObj.p:null);
      if(bp!==null&&(!lo||bp<lo.p))lo={ci,p:bp};
      if(spv!==null&&(!hi||spv>hi.p))hi={ci,p:spv};
    }
    const spread=(lo&&hi)?(hi.p-lo.p):0;
    return `<div class="row"><div class="nm">${g[1]} <b>${g[0]}</b><small>${lo?`En ucuz: ${C[lo.ci].n} (${lo.p})`:""}${hi?` • En pahalı: ${C[hi.ci].n} (${hi.p})`:""}</small></div><div class="px"><span class="${spread>0?"pos":""}">${spread>0?"+"+spread+" 🪙":"—"}</span></div></div>`;
  }).join("");
  return `<div class="card gold-b" style="padding:8px 0">
    <h4 style="padding:0 14px 6px;border-bottom:1px solid var(--line)"><span>📊 Emtia &amp; Piyasa Panosu</span><small>Bilinen şehirler arası kâr makası</small></h4>
    ${rows}
  </div>`;
}

type TellalBest =
  | { kind: "sell"; to: number; g: number; gain: number; txt: string }
  | { kind: "buy"; to: number; g: number; qty: number; gain: number; txt: string };

function tellalBest(): TellalBest | null {
  if(S.trip)return null;
  const capFree=totalCap()-L();
  let best: TellalBest | null = null;
  // 1) Elde mal varsa en kârlı satış şehri
  if(L()>0){
    C.forEach((c,ci)=>{
      if(ci===S.at)return;
      let gSum=0,topG=-1,topU=0;
      S.inv.forEach((q,gi)=>{
        if(q<=0||(isAlcohol(gi)&&isMuslimCity(ci)))return;
        const sn=(S.seen||{})[ci+"-"+gi];
        if(!sn||typeof sn!=="object")return;
        const diff=sn.p-S.avg[gi];
        if(diff>0){gSum+=Math.round(diff*q);if(diff>topU){topU=diff;topG=gi}}
      });
      if(gSum>0&&(!best||gSum>best.gain)){
        best={kind:"sell",to:ci,g:topG,gain:gSum,txt:`Elindeki yükü ${c.n} pazarına götür (+${gSum} 🪙 tahmini kâr)`};
      }
    });
  }
  // 2) Boş yer ve nakit varsa buradan ucuz mal alıp bilinen pahalı şehre götürme
  if(capFree>0&&S.gold>=30){
    G.forEach((g,gi)=>{
      if(isAlcohol(gi)&&(isMuslimCity(S.at)||!S.stock[S.at]||S.stock[S.at][gi]<=0))return;
      const buyP=pr(S.at,gi);
      if(buyP>S.gold)return;
      const qty=Math.min(capFree,Math.floor(S.gold/buyP),S.stock[S.at]?S.stock[S.at][gi]:0);
      if(qty<=0)return;
      C.forEach((c,ci)=>{
        if(ci===S.at||(isAlcohol(gi)&&isMuslimCity(ci)))return;
        const sn=(S.seen||{})[ci+"-"+gi];
        if(!sn||typeof sn!=="object")return;
        const est=(sn.p-buyP)*qty;
        if(est>40&&(!best||est>best.gain)){
          best={kind:"buy",to:ci,g:gi,qty,gain:Math.round(est),txt:`Buradan ${qty} ${g[1]} ${g[0]} (${buyP}/ad.) al → ${c.n}'da ~${sn.p}/ad. sat (+${Math.round(est)} 🪙)`};
        }
      });
    });
  }
  return best;
}
function tellalGo(ci: number){tab="t";sel=ci;mapZoom=Math.max(mapZoom,2.8);mapCenter=XY(ci);mapInited=true;render()}
function tellalBuyAndGo(gi: number, qty: number, ci: number){
  if(S.trip)return;
  buy(gi,qty);
  tab="t";sel=ci;mapZoom=Math.max(mapZoom,2.8);mapCenter=XY(ci);mapInited=true;render();
}

function getSmartPlan(){
  if(!S||S.trip)return null;
  ensureStock();
  return computeSmartCargoPlan({
    at:S.at,
    gold:S.gold,
    freeCap:Math.max(0,effectiveCap()-L()),
    cityCount:C.length,
    goodCount:G.length,
    buyPrices:G.map((_,gi)=>pr(S.at,gi)),
    stock:S.stock[S.at]||[],
    seen:S.seen||{},
    baseMults:C.map(c=>c.m),
    basePrices:G.map(g=>g[2]),
    taxEstimate:tax(S.at),
    alc:G.map((_,i)=>isAlcohol(i)),
    mus:C.map((_,i)=>isMuslimCity(i)),
  });
}
function smartBuyBest(){
  if(S.trip)return;
  const plan=getSmartPlan();
  if(!plan){setLog("Akıllı yük için boş kapasite, nakit veya uygun kâr fırsatı bulunamadı.","warn");render();return}
  buy(plan.goodIdx,plan.qty);
  sel=plan.targetCityIdx;
  setLog(`🧭 Akıllı Yük: ${plan.qty} ${G[plan.goodIdx][0]} alındı → ${C[plan.targetCityIdx].n} için tahmini +${fmt(plan.estProfit)} 🪙.`,"good");
  save();render();
}
function haggleMarket(){
  if(S.trip)return;
  if(S.haggleDay===day()&&S.haggleAt===S.at){
    setLog("Bu şehirde bugün pazarlık hakkını zaten kullandın.","warn");render();return;
  }
  const chance=Math.min(.88,.48+(S.sk[0]||0)*.06+Math.min(.20,(S.rep||0)/800));
  const ok=Math.random()<chance;
  S.haggleDay=day();S.haggleAt=S.at;S.haggleWin=ok?1:0;
  if(ok){
    S.xp=(S.xp||0)+6;
    setLog(`🤝 Pazarlık tuttu! Bugün ${C[S.at].n} pazarında alışlar %10 indirimli.`,"good");
    beep(680,.12);
  }else{
    setLog(`🗣️ Esnaf fiyatı kırmadı; bugün ${C[S.at].n} pazarında indirim alamadın.`,"warn");
    beep(320,.1);
  }
  save();render();
}
function buyAndGo(toCity: number, goodIdx: number, qty: number){
  if(S.trip||toCity<0||toCity>=C.length||toCity===S.at)return;
  if(goodIdx>=0&&qty>0){
    ensureStock();
    const buyP=Math.max(1,pr(S.at,goodIdx));
    const maxQ=Math.max(0,Math.min(qty,effectiveCap()-L(),S.stock[S.at][goodIdx]??qty,Math.floor(S.gold/buyP)));
    if(maxQ>0)buy(goodIdx,maxQ);
  }
  go(toCity);
}


/* ---- 52-extras.js ---- */
// Kâr hesaplayıcı
let kcOpen=0,kcGood=0;
function kcHtml(){
  const g=kcGood,buyP=pr(S.at,g),cost=S.inv[g]>0?Math.round(S.avg[g]):buyP;
  const free=Math.max(0,totalCap()-L()),qty=S.inv[g]>0?S.inv[g]:Math.max(0,Math.min(free,Math.floor(S.gold/buyP),((S.stock||[])[S.at]||[])[g]??free));
  const rows=C.map((_,j)=>{
    const o=(S.seen||{})[j+"-"+g];if(j===S.at||!o||typeof o!=="object")return null;
    const path=findPath(S.at,j,true,routeMode).path;let sec=0;
    for(let i=0;i<path.length-1;i++)sec+=edgeSecs(path[i],path[i+1],true);
    return {j,p:o.p,u:o.p-cost,sec:Math.round(sec),age:Math.max(0,Math.round((Date.now()-(o.t||Date.now()))/60000))};
  }).filter((x): x is { j: number; p: number; u: number; sec: number; age: number } => Boolean(x)).sort((a,b)=>b.u-a.u).slice(0,5);
  let h=`<div class="card"><h4>🧮 Kâr Hesaplayıcı</h4><div class="row"><div class="nm"><select aria-label="Mal seç" data-action="setKcGood">${G.map((x,i)=>`<option value="${i}"${i===g?" selected":""}>${x[1]} ${x[0]}${S.inv[i]?" ("+S.inv[i]+")":""}</option>`).join("")}</select><small>${S.inv[g]>0?"Elinde "+qty+", ortalama maliyet "+cost:"Buradan alış "+buyP+", alınabilir "+qty}</small></div></div>`;
  if(!rows.length)h+=`<div class="qdesc">Bu mal için henüz başka şehir fiyatı görmedin. Gezdikçe liste dolar.</div>`;
  rows.forEach(r=>{h+=`<div class="row"><div class="nm"><b>${C[r.j].n}</b><small>Satış ${r.p} • yol ${r.sec<60?r.sec+" sn":Math.round(r.sec/60)+" dk"} • bilgi ${r.age} dk önce</small></div><div class="px" style="color:${r.u>0?"#2e7d32":"#c0392b"}"><b>${r.u>0?"+":""}${r.u}/adet</b><small>≈ ${r.u>0?"+":""}${r.u*qty} toplam</small></div></div>`});
  return h+`<div class="qdesc">Tahmindir: satış vergisi dahil, ama sattıkça fiyat düşer ve piyasa yolda değişebilir.</div></div>`;
}

// Saat koruması, otomatik yedek, hedefler
function clockGuard(){
  const n=Date.now(),d=n-(S.mt||n);
  if(d<-120000){
    const shiftTs = (obj: { start?: number; end?: number; at?: number; t0?: number; ld?: number } | null | undefined) => {
      if (!obj) return;
      if (typeof obj.t0 === "number" && obj.t0 > 0) obj.t0 += d;
      if (typeof obj.ld === "number" && obj.ld > 0) obj.ld += d;
      if (typeof obj.start === "number" && obj.start > 0) obj.start += d;
      if (typeof obj.end === "number" && obj.end > 0) obj.end += d;
      if (typeof obj.at === "number" && obj.at > 0) obj.at += d;
    };
    shiftTs(S);
    shiftTs(S.trip);
    if (S.trip && S.trip.legs) S.trip.legs = S.trip.legs.map((t) => t + d);
    (S.cv || []).forEach((c) => shiftTs(c));
    (S.ws || []).forEach((w) => shiftTs(w));
    (S.npc || []).forEach((x) => shiftTs(x));
    shiftTs(S.enc);
    setLog("Cihaz saati geri alınmış; oyun takvimi yeni saate uyarlandı.","warn");
  }
  S.mt=n;
}
const BK=KEY+"_oto";
interface AutoBackupEntry { t: number; d: string; y: number; g: number }
const bkList = (): AutoBackupEntry[] => { try { const a = JSON.parse(localStorage.getItem(BK) || "[]"); return Array.isArray(a) ? a : []; } catch { return []; } };
function bkPush(){
  if(saveBlocked)return;
  try{localStorage.setItem(BK,JSON.stringify([{t:Date.now(),d:JSON.stringify(S),y:yr(),g:S.gold},...bkList()].slice(0,3)))}catch{}
}
let _bkArm=-1;
function bkRestore(i: number){
  const b=bkList()[i];if(!b)return;
  if(_bkArm!==i){_bkArm=i;setLog("Yedeğe dönmek için butona tekrar bas (mevcut durum da yedeklenir).","bad");return;}
  if(typeof b.d!=="string"||b.d.length>10*1024*1024){_bkArm=-1;setLog("Yedek bozuk veya 10 MB sınırını aşıyor.","bad");return}
  let parsed: unknown;
  try{parsed=migrateSaveSchema(JSON.parse(b.d))}catch{ _bkArm=-1;setLog("Yedek bozuk veya okunamıyor.","bad");return }
  if(!isSaveEnvelope(parsed,C.length,G.length)){_bkArm=-1;setLog("Yedek geçersiz veya bu sürümle uyumsuz.","bad");return}
  _bkArm=-1;
  bkPush();
  try{localStorage.setItem(KEY,b.d)}catch{setLog("Yedek yüklenemedi.","bad");return}
  S=load();applyTheme();musSync();mapInited=false;sel=null;setLog("Yedek yüklendi.","good");save();render();
}
const GOALS: ReadonlyArray<readonly [string, () => number, number, number]> = [
  ["Pazardan ilk malını al",()=>S.nBuy||0,1,50],
  ["Haritadan bir şehir seçip ilk seferini tamamla",()=>S.trips||0,1,75],
  ["İlk satışını yap",()=>S.nSell||0,1,75],
  ["Toplam 300 altın kâr et",()=>S.profit||0,300,150],
  ["5 sefer tamamla",()=>S.trips||0,5,200],
  ["3. seviyeye ulaş",()=>lvl(),3,250],
  ["İlk otomatik kervanını kur",()=>(S.cv||[]).length,1,500]
];
function goalClaim(){const idx=S.goal??0;const q=GOALS[idx];if(!q||q[1]()<q[2])return;S.gold+=q[3];S.goal=idx+1;setLog("Hedef tamamlandı: +"+q[3]+" altın.","good");beep(660,.15);save();render()}
function goalInit(){if(typeof S.goal!=="number")S.goal=((S.trips||0)>=5||(S.gen||1)>1)?GOALS.length:0}



let histVer = 0;

const MapEng = createMapEngine({
  C,
  G,
  STATES,
  TAXS,
  TZ,
  ADJ,
  PORTS,
  RIV,
  CAPS,
  MAJOR_HUBS,
  SILK,
  SILK_CHAINS,
  HAN_SPOTS,
  DESERT_DUNES,
  RIVER_LABELS,
  LAND_E,
  SEA_E,
  BLACK_SEA,
  CASPIAN_SEA,
  MARMARA_SEA,
  PERSIAN_GULF,
  LAND_POLY,
  CYPRUS_POLY,
  AEGEAN_ISLS,
  TERR,
  RIVERS,
  lakes,
  MTN,
  ORIG,
  getState: () => S,
  getSel: () => sel,
  setSel: (v) => { sel = v; },
  getSelRoad: () => selRoad,
  setSelRoad: (v) => { selRoad = v; },
  getMapGood: () => mapGood,
  getMapZoom: () => mapZoom,
  setMapZoom: (v) => { mapZoom = v; },
  getMapCenter: () => mapCenter,
  setMapCenter: (v) => { mapCenter = v; },
  getRouteMode: () => routeMode,
  getRouteWaypoints: () => routeWaypoints,
  setSheetCollapsed: (collapsed) => {
    if (mapSheetCollapsed !== collapsed) {
      mapSheetCollapsed = collapsed;
      mapUI.refresh();
    }
  },
  getHistVer: () => histVer,
  XY,
  cur,
  sp,
  lv,
  ssnIdx,
  day,
  isFair,
  isSeaEdge,
  edgeRisk,
  isWarEdge,
  warAt,
  activeWars,
  taxSt,
  taxHeat,
  landCtrl,
  seaCurveCtrl,
  cityRadarInfo,
  findPath: (a, b, useRest, mode) => findPath(a, b, useRest, mode),
  posOnPath: (path, legs, start, end, now) => posOnPath(path, legs ?? undefined, start, end, now),
  pick: (i) => pick(i),
  beep: (f, d) => beep(f, d),
  refreshMapUI: () => mapUI.refresh(),
  closeSearch: () => toggleMapSearch(false),
  hudTick: () => hudTick(),
  getHoverCityInfo: (ci) => {
    if (!S || ci < 0 || ci >= C.length) return null;
    const disp = cityDisplayName(C[ci].n);
    const stSn = (STATES_REG[C[ci].st] || {}).sn || "";
    const fresh = seenFreshnessInfo(ci);
    if (ci === S.at) {
      return {
        line1: `${disp} · ${stSn} · Bulunduğun şehir`,
        line2: `${fresh.label} · Gümrük %${Math.round(tax(ci) * 100)}`,
      };
    }
    ensureStock();
    const rt = findPath(S.at, ci, true, routeMode);
    const arb = evaluateCityArbitrage({
      fromCityIdx: S.at,
      targetCityIdx: ci,
      inv: S.inv,
      avg: S.avg,
      gold: S.gold,
      freeCap: Math.max(0, totalCap() - L()),
      fromBuyPrices: G.map((_, gi) => pr(S.at, gi)),
      fromStock: S.stock[S.at] || [],
      seen: S.seen || {},
    });
    const routeKind = rt.hasSea ? "Deniz+kara" : "Kara";
    const line1 = `${disp} (${stSn}) · ${rt.secs} sn (${routeKind})`;
    let profitTxt = `Gümrük %${Math.round(tax(ci) * 100)}`;
    if (arb.totalHoldProfit > 0) {
      profitTxt = `Yükten +${fmt(arb.totalHoldProfit)} 🪙`;
    } else if (arb.bestBuyLead) {
      profitTxt = `Fırsat: ${G[arb.bestBuyLead.goodIdx][0]} (+${fmt(arb.bestBuyLead.totalProfit)} 🪙)`;
    }
    const line2 = `${fresh.label} · ${profitTxt}`;
    return { line1, line2 };
  },
  getHoverRoadInfo: (a, b) => {
    if (!S || a < 0 || b < 0 || a >= C.length || b >= C.length) return null;
    const dist = Math.round(km(a, b));
    const secs = edgeSecs(a, b, true);
    const rk = Math.round(edgeRisk(a, b) * 100);
    const sea = isSeaEdge(a, b);
    return {
      line1: `${C[a].n} ⇄ ${C[b].n} · ${dist} km`,
      line2: `${sea ? "Deniz yolu" : "Kara yolu"} · ${secs} sn · %${rk} risk`,
    };
  },
  getHoverUnitInfo: (kind, idx) => {
    if (!S) return null;
    const now = Date.now();
    if (kind === "trip" && S.trip) {
      const T = S.trip;
      const fromName = cityDisplayName(C[T.from]?.n || "");
      const toName = cityDisplayName(C[T.to]?.n || "");
      const rem = Math.max(0, Math.ceil(((T.end || now) - now) / 1000));
      return {
        line1: `${T.hasSea ? "⛵ Deniz Seferin" : "🐪 Kervanın"} · ${fromName} → ${toName}`,
        line2: `Moral %${Math.round(T.morale ?? 84)} · Yük ${L()} br · ${rem} sn`,
      };
    }
    if (kind === "cv" && S.cv?.[idx]) {
      const c = S.cv[idx];
      const ty = TY[c.y] || TY[0];
      const fromName = cityDisplayName(C[c.at]?.n || "");
      const toName = cityDisplayName(C[c.to]?.n || "");
      const cargoTxt =
        c.cargo && c.cargo[1] > 0 && G[c.cargo[0]]
          ? `${c.cargo[1]} ${G[c.cargo[0]][1]} ${G[c.cargo[0]][0]}`
          : "Boş dönüş";
      const rem = Math.max(0, Math.ceil(((c.end || now) - now) / 1000));
      return {
        line1: `${ty.e} ${c.name || ty.n} · ${fromName} → ${toName}`,
        line2: `${cargoTxt} · ${c.paused ? "Beklemede" : `${rem} sn`}`,
      };
    }
    if (kind === "fleet" && S.fleet?.[idx]) {
      const sh = S.fleet[idx];
      const st = SHIP_TYPES[sh.y] || SHIP_TYPES[0];
      const fromName = cityDisplayName(C[sh.at]?.n || "");
      const toName = cityDisplayName(C[sh.to]?.n || "");
      const cargoTxt =
        sh.cargo && sh.cargo[1] > 0 && G[sh.cargo[0]]
          ? `${sh.cargo[1]} ${G[sh.cargo[0]][1]} ${G[sh.cargo[0]][0]}`
          : "Boş seyir";
      const rem = Math.max(0, Math.ceil(((sh.end || now) - now) / 1000));
      return {
        line1: `${st.emoji} ${sh.name || st.name} · ${fromName} → ${toName}`,
        line2: `${cargoTxt} · ${sh.paused ? "Limanda" : `${rem} sn`}`,
      };
    }
    if (kind === "npc" && S.npc?.[idx]) {
      const n = S.npc[idx];
      const R = RIV[(n.i || 0) % RIV.length];
      const fromName = cityDisplayName(C[n.a]?.n || "");
      const toName = cityDisplayName(C[n.b]?.n || "");
      const gd = G[n.g];
      const rem = Math.max(0, Math.ceil(((n.end || now) - now) / 1000));
      return {
        line1: `${R.e} ${R.n} · ${fromName} → ${toName}`,
        line2: `${gd ? `${gd[1]} ${gd[0]}` : "Ticaret malı"} · ${rem} sn`,
      };
    }
    return null;
  },
});

/* ---- 61-map-ui.js ---- */
/* =====================================================================
   HARİTA ARAYÜZÜ — kontroller, arama, şehir kartı, sefer paneli
   Harita sekmesinin DOM'u kalıcıdır: render() onu yeniden kurmaz,
   yalnızca mapUI.show() ile eşitler. Canvas hiçbir zaman yeniden yaratılmaz.
   ===================================================================== */

const contextViews=createContextViews(()=>({S,day,RIV,curEmpireTier,nw,ENCL,encTab,render,C,STATES,ctT,CNOTE,G,CAPS,TAXS,tax,loanType,yr,EV,syncTaxYear,stateAnnualCustoms,taxSt,dipPerkInfo}));

/* ---------- Simge yardımcısı (SVG sprite) ---------- */
const ic = (n: string, c?: string): string => `<svg class="ic${c ? " " + c : ""}" aria-hidden="true"><use href="#i-${n}"/></svg>`;

let showMinimap=true,mapSearchOpen=false,mapToolsOpen=false,mapPillsOpen=false,mapSheetCollapsed=false;
let routeWaypoints: number[] = [];
let mapSearchFilter: MapSearchFilter = "all";
const LAND_MQ=typeof window.matchMedia==="function"?window.matchMedia("(orientation:landscape) and (max-height:600px)"):null;
const isLand=()=>!!(LAND_MQ&&LAND_MQ.matches);
if(LAND_MQ)LAND_MQ.addEventListener("change",()=>{if(typeof tab!=="undefined"&&tab==="t"&&S){MapEng.resize(true);mapUI.refresh();}});

let selRoad: [number, number] | null = null;
const mapUI=createMapUI(()=>({
  S,C,G,STATES,CAPS,ADJ,WS,HISTORICAL_POP,cityProfile,edgeRisk,worldEvFor,
  mapGood,mapFull,showMinimap,mapLegend,mapToolsOpen,mapPillsOpen,mapZoom,mapInited,defaultZoomForViewport,XY,MapEng,
  activeWars,ssn,yr,day,cityDisplayName,sel,selRoad,isSeaEdge,terrainOf,km,edgeSecs,SILK,tax,TAXS,
  ssnIdx,go,ic,ctT,seenFreshnessInfo,stateBadgeHtml,lv,tab,setFull,render,findPath,routeMode,
  routeWaypoints,mapSearchFilter,mapSheetCollapsed,edgeToll,
  ensureStock,evaluateCityArbitrage,totalCap,L,pr,isAlcohol,isMuslimCity,countCorridorEdges,fmt,
  setMapZoom: (v: number) => { mapZoom = v; },
  setMapCenter: (v: WorldPoint) => { mapCenter = v; },
  setMapInited: (v: boolean) => { mapInited = v; },
  getSpoilageRisk,
  dipPerkInfo,
}));
const fleetSimulation=createFleetSimulation({
  getState:()=>S,ui:fleetUI,C,G,PORTS,PORTS_SET,ADJ,CF,SHIP_TYPES,FLEET_MAX,
  render,beep,save,fleetDayUpkeep:()=>investmentSystem.fleetDayUpkeep(),MapEng,XY,
  setSel:v=>{sel=v},setSelRoad:v=>{selRoad=v},setTab:v=>{tab=v},getMapZoom:()=>mapZoom,
  edgeSecs,edgeRisk,isAlcohol,isMuslimCity,computeShipEffectiveCap,
  computeShipSpeedMult,pr,hasAnyTersane,activeFlagship,worldEvFor,sp,setLog,
});
const {findSeaPath,shipPlan,shipArrive,shipStep,buyShip,setFlagship,repairShip,shipToggle,shipStrat,shipName,shipShow,sellShip,shipLaunchTrade,fleetTab}=fleetSimulation;
const dayProgression=createDayProgression({getState:()=>S,C,G,PORTS,FAIR_HUBS,rumor,loanDay,tefDay,iqtaDayIncome,portDayIncome,fleetDayUpkeep,propRentInfo,whDayUpkeep,sp,genDeal,rnd,day,yr,isAlcohol,isMuslimCity,setLog});
const {newDay}=dayProgression;


/* ---------- Genel API (eski çağrılarla uyumlu) ---------- */
function pick(i: number){
  if(i<0||i>=C.length)return;
  const same=sel===i;
  sel=i;selRoad=null;mapSheetCollapsed=false;
  beep(same?330:520,.04);
  if(!same){
    // seçili şehir görünümün dışına çıkmışsa nazikçe getir
    const [x,y]=MapEng.w2s(...XY(i));const E=MapEng.E;
    const pad=70;
    if(x<pad||x>E.W-pad||y<pad+40||y>E.H*0.5)MapEng.flyTo(XY(i)[0],XY(i)[1]+Math.min(220,E.H*.22/MapEng.scale()),Math.max(mapZoom,2.6),420);
  }
  mapUI.refresh();
}
function jumpToCity(i: number){
  toggleMapSearch(false);
  sel=i;selRoad=null;MapEng.flyTo(XY(i)[0],XY(i)[1],Math.max(mapZoom,3.4),520);mapUI.refresh();
}
function setMapGood(v: number | string){mapGood=+v;mapUI.syncHud();MapEng.markDirty();MapEng.sync();mapUI.refresh()}
function toggleLegend(){mapLegend=!mapLegend;mapToolsOpen=false;mapUI.syncHud()}
function toggleMinimap(){showMinimap=!showMinimap;mapToolsOpen=false;mapUI.syncHud();MapEng.request()}
function toggleMapTools(open?: boolean){mapToolsOpen=open===undefined?!mapToolsOpen:!!open;mapUI.syncHud()}
function toggleMapPills(open?: boolean){mapPillsOpen=open===undefined?!mapPillsOpen:!!open;mapUI.syncHud()}
function toggleMapSearch(open?: boolean){
  mapSearchOpen=open===undefined?!mapSearchOpen:!!open;
  if(mapSearchOpen)mapToolsOpen=false;
  const b=document.getElementById("mxSearch"),inp=document.getElementById("mxSearchInp") as HTMLInputElement | null;
  if(b){b.hidden=!mapSearchOpen}
  if(mapSearchOpen&&inp){inp.value="";onMapSearch("");setTimeout(()=>inp.focus(),30)}
  mapUI.syncHud();
}
function zoomMap(d: number){
  if(d===0){MapEng.flyTo(MAP_W/2,MAP_H/2,1,420);return}
  const E=MapEng.E,z0=E.fly?E.fly.z1:mapZoom;
  const z1=Math.max(1,Math.min(9,z0*(d>0?1.6:1/1.6)));
  const c=E.fly?[E.fly.x1,E.fly.y1]:mapCenter;
  MapEng.flyTo(c[0],c[1],z1,260);
}
function focusCity(){
  const T=S.trip;const p=T?(MapEng.E.me||XY(T.from)):XY(S.at);
  MapEng.flyTo(p[0],p[1],Math.max(mapZoom,3.0),420);
}
let _fsPushed=false,_ignorePop=0;
function setFull(b: boolean){
  if(!!b===!!mapFull)return;
  mapFull=!!b;
  document.body.classList.toggle("map-fs",mapFull);
  if(mapFull){try{history.pushState({fs:1},"");_fsPushed=true}catch{}}
  else if(_fsPushed){_fsPushed=false;_ignorePop++;try{history.back()}catch{_ignorePop=0}}
  mapUI.syncHud();
  setTimeout(()=>{MapEng.resize(true);MapEng.request()},30);
}
function toggleFull(){setFull(!mapFull)}
function setRouteMode(m: string){routeMode=m==="safe"||m==="cheap"?m:"fast";mapUI.refresh()}
function addWaypoint(ci: number){
  if(!Number.isInteger(ci)||ci<0||ci>=C.length||ci===S.at)return;
  if(routeWaypoints.includes(ci)||routeWaypoints.length>=MAX_ROUTE_STOPS)return;
  routeWaypoints=[...routeWaypoints,ci];
  beep(560,.04);
  mapUI.refresh();
}
function removeWaypoint(ci: number){
  routeWaypoints=routeWaypoints.filter(w=>w!==ci);
  beep(360,.03);
  mapUI.refresh();
}
function clearWaypoints(){
  routeWaypoints=[];
  mapUI.refresh();
}
function toggleMapSheetCollapsed(val?: boolean){
  mapSheetCollapsed=val===undefined?!mapSheetCollapsed:!!val;
  mapUI.refresh();
}
function setMapSearchFilter(f: string){
  const valid: MapSearchFilter[]=["all","ports","owned","guild","profit"];
  mapSearchFilter=valid.includes(f as MapSearchFilter)?(f as MapSearchFilter):"all";
  mapUI.syncHud();
  onMapSearch(mapSearchQ);
}
function matchesSearchFilter(ci: number): boolean {
  if(mapSearchFilter==="all")return true;
  if(mapSearchFilter==="ports")return PORTS_SET.has(ci);
  if(mapSearchFilter==="owned"){
    return !!((S.wh&&S.wh[ci]&&S.wh[ci].lv>0)||(S.iqta&&S.iqta[ci]>0)||(S.ports&&S.ports[ci]>0)||(S.ks&&S.ks[ci]>0)||(S.props||[]).some(p=>p.c===ci)||(S.ws||[]).some(w=>w.c===ci));
  }
  if(mapSearchFilter==="guild"){
    const hasTender=(S.tenders||[]).some(t=>t.city===ci&&t.untilDay>=day());
    const hasWk=!!(S.wk&&!S.wk.done&&S.wk.c===ci);
    const cityName=C[ci].n;
    const hasDailyOrWeekly=[...(S.dq?.l||[]),...(S.wq?.l||[])].some(q=>!q.c&&typeof q.x==="string"&&q.x.includes(cityName));
    return hasTender||hasWk||hasDailyOrWeekly;
  }
  if(mapSearchFilter==="profit"){
    if(ci===S.at)return false;
    const hasFair=!!(S.fair&&S.fair.c===ci&&S.fair.until>=day());
    const hasShortage=(S.ev||[]).some(e=>e.c===ci&&e.until>=day()&&e.m>1);
    if(hasFair||hasShortage)return true;
    const arb=evaluateCityArbitrage({
      fromCityIdx:S.at,targetCityIdx:ci,inv:S.inv,avg:S.avg,gold:S.gold,
      freeCap:Math.max(0,totalCap()-L()),fromBuyPrices:G.map((_,gi)=>pr(S.at,gi)),
      fromStock:S.stock[S.at]||[],seen:S.seen||{},
    });
    return arb.totalHoldProfit>0||(!!arb.bestBuyLead&&arb.bestBuyLead.totalProfit>0);
  }
  return true;
}

/* arama: eski HTML kimliklerini korur (#mapSearchRes) */
function onMapSearch(val: string){
  mapSearchQ=val;
  const box=document.getElementById("mapSearchRes");if(!box)return;
  const q=(val||"").trim().toLocaleLowerCase("tr-TR");
  const filterNames: Record<MapSearchFilter,string>={all:"Önemli şehirler",ports:"Liman şehirleri",owned:"Ambar & mülklerim",guild:"Lonca görevi hedefleri",profit:"Kârlı pazar fırsatları"};
  const filtered=C.map((c,i)=>({c,i})).filter(x=>matchesSearchFilter(x.i));
  if(!q){
    const list=mapSearchFilter==="all"
      ?filtered.filter(x=>x.i!==S.at&&(CAPS.has(x.c.n)||MAJOR_HUBS.has(x.c.n))).slice(0,8)
      :filtered.slice(0,12);
    box.innerHTML=`<div class="mx-sr-h">${filterNames[mapSearchFilter]}</div>`+(list.length?list.map(searchRow).join(""):`<div class="mx-sr-h">Bu filtreye uygun şehir yok</div>`);return;
  }
  const m=filtered.filter(x=>cityDisplayName(x.c.n).toLocaleLowerCase("tr-TR").includes(q)).slice(0,10);
  box.innerHTML=m.length?m.map(searchRow).join(""):`<div class="mx-sr-h">Eşleşen şehir yok</div>`;
}
function searchRow({c,i}: { c: (typeof C)[number]; i: number }){
  const rt=i===S.at?null:findPath(S.at,i,true,routeMode);
  const tag=PORTS_SET.has(i)?"⚓ ":"";
  return `<button class="mx-sr" data-action="jumpToCity" data-arg="${i}"><span>${tag}<b>${cityDisplayName(c.n)}</b> ${stateBadgeHtml(c.st)}</span><small>${rt?(rt.hasSea?"⛵ ":"🐪 ")+rt.secs+" sn":"Buradasın"}</small></button>`;
}

/* her karede (harita çizim döngüsünden) hafif HUD güncellemesi */
function hudTick(){
  const T=S.trip;if(!T)return;
  const now=Date.now();
  const b=document.getElementById("bar"),l=document.getElementById("left");
  if(b){const p=Math.min(1,(now-T.start)/Math.max(1,T.end-T.start));b.style.width=(p*100).toFixed(1)+"%"}
  if(l){const v=Math.max(0,Math.ceil((T.end-now)/1000))+" sn";if(l.textContent!==v)l.textContent=v}
}

/* ---- 70-render.js ---- */
/* =====================================================================
   TEK, TEMİZ render() — eski sürümlerdeki 6 katmanlı zincirin yerine.
   Sıra: durum → üst bilgi/alt gezinme → gövde (sekme) → bindirmeler.
   ===================================================================== */

let mktInfoOpen=false,mktStripOpen=false,mktAssist=false,_lastApp="",_errN=0,_errT=0;
const simpleUI=()=>!S.fullUI&&(S.gen||1)===1&&(S.trips||0)<3&&lvl()<3;
function toggleMktStrip(){mktStripOpen=!mktStripOpen;render()}
function toggleMktAssist(){mktAssist=!mktAssist;render()}
function getQuickDispatchTargets(maxTargets=3){
  if(!S||S.trip||L()<=0)return [];
  return rankQuickDispatchTargets({
    fromCityIdx:S.at,
    cityCount:C.length,
    inv:S.inv,
    avg:S.avg,
    basePrices:G.map(g=>g[2]),
    baseMults:C.map(c=>c.m),
    seen:S.seen||{},
    alc:G.map((_,gi)=>isAlcohol(gi)),
    mus:C.map((_,ci)=>isMuslimCity(ci)),
    findRoute:(from,to)=>findPath(from,to,true,routeMode),
    maxTargets,
  });
}
function claimDay1Milestone(){
  if(!S||S.day1Done)return;
  const step1=(S.nBuy||0)>=1,step2=(S.trips||0)>=1,step3=(S.nSell||0)>=1&&(S.profit||0)>0;
  if(!step1||!step2||!step3)return;
  S.day1Done=1;
  S.gold+=120;
  S.rep=(S.rep||0)+6;
  S.xp=(S.xp||0)+15;
  S.goal=Math.max(S.goal||0,3);
  playSfx("milestone");
  setLog("İlk sefer çıraklığı tamamlandı! +120 🪙 ve +6 Ahi itibarı kazandın.","good");
  save();render();
}

/* ---------- Hata günlüğü (artık sessizce yutulmaz) ---------- */
function reportError(e: unknown, where: string){
  try{
    logError("[kervan:"+where+"]",e);
    const log=JSON.parse(localStorage.getItem("kervan_errlog")||"[]") as Array<{t:number;w:string;m:string;s:string}>;
    const msg = e instanceof Error ? e.message : String(e);
    const stk = e instanceof Error && e.stack ? e.stack : "";
    log.push({t:Date.now(),w:where,m:msg,s:stk.split("\n").slice(0,4).join(" | ")});
    while(log.length>25)log.shift();
    localStorage.setItem("kervan_errlog",JSON.stringify(log));
  }catch{}
  _errN++;
  const now=Date.now();
  if(now-_errT>20000){_errT=now;if(typeof toast==="function")toast("Beklenmeyen bir sorun oluştu; oyun devam ediyor. (Ayarlar → Hata günlüğü)","bad")}
}
window.addEventListener("error",ev=>reportError(ev.error||ev.message,"window"));
window.addEventListener("unhandledrejection",ev=>reportError(ev.reason,"promise"));

/* ---------- Yol bulma önbelleği (saniyelik) ---------- */
const _fp = new Map<string, RoutePlan>();
const _findPathRaw=findPath;
findPath=function(a: number, b: number, useRest?: boolean, mode?: string): RoutePlan {
  const k=a+">"+b+">"+(useRest?1:0)+">"+(mode||routeMode);
  let v=_fp.get(k);
  if(!v){v=_findPathRaw(a,b,useRest,mode);_fp.set(k,v);if(_fp.size>600)_fp.clear()}
  return v;
};
function fpClear(){_fp.clear()}

/* ---------- DOM yardımcıları ---------- */
function setApp(app: HTMLElement, html: string){
  if(html===_lastApp)return;
  _lastApp=html;
  const y=app.scrollTop,ae=document.activeElement;
  const keep=ae&&ae.id&&app.contains(ae)&&(ae instanceof HTMLInputElement||ae instanceof HTMLSelectElement)
    ?{id:ae.id,s:ae instanceof HTMLInputElement?ae.selectionStart:null,e:ae instanceof HTMLInputElement?ae.selectionEnd:null}
    :null;
  app.innerHTML=html;
  if(keep){const el=document.getElementById(keep.id);if(el instanceof HTMLInputElement||el instanceof HTMLSelectElement){el.focus();if(el instanceof HTMLInputElement){try{el.setSelectionRange(keep.s,keep.e)}catch{}}}}
  app.scrollTop=y;
}
const fmt = (n: number): string => Math.round(n).toLocaleString("tr-TR");

/* ---------- Üst bilgi + alt gezinme ---------- */
function chromeSync(){
  const era_=document.getElementById("eraLbl");if(era_)era_.textContent=gameDateStr();
  document.documentElement.style.setProperty("--ssn-accent",["#2e8b57","#d49b24","#b8542a","#2d6e8c"][Math.floor((day()-1)/30)%4]);
  const sl=document.getElementById("ssnLbl");if(sl)sl.textContent=`${ssn().e} ${ssn().n}`;
  const pb=document.getElementById("pauseBtn");if(pb)pb.classList.toggle("on",!!isPaused);
  const sb=document.getElementById("setBtn");if(sb)sb.classList.toggle("on",tab==="a");
  const cap=totalCap(),cur_=C[S.at];
  const buffs=(S.rested?`<span class="buff">Dinç</span>`:"")+(sofraBonus(S.at)>0?`<span class="buff gold">Sofralı</span>`:"")+(isHaggledHere()?`<span class="buff">-%10 Alış</span>`:"");
  const ld=L(),pct=Math.min(100,ld/cap*100);
  const hudGrade=computeDynastyGrade({netWorth:nw(),profit:S.profit||0,trips:S.trips||0,seenCities:seenCities(),legacyPoints:S.leg||0,waqfCount:(S.vk||[]).length});
  const rankTxt=`${hudGrade.tier} · ${hudGrade.title}`;
  const stEl=document.getElementById("st");
  if(stEl)stEl.innerHTML=`
    <div class="hud-gold">${ic("coin")}<b>${fmt(S.gold)}</b></div>
    <div class="hud-mid"><div class="hud-city">${S.trip?(S.trip.hasSea?ic("ship")+" Denizde":ic("caravan")+" Yolda"):`<b>${cityDisplayName(cur_.n)}</b> ${stateBadgeHtml(cur_.st)}`}${buffs}</div>
      <div class="hud-sub">${S.playerName?escapeHtml(S.playerName)+" • ":""}Sv ${lvl()} • ${rankTxt}</div></div>
    <div class="hud-load${pct>=100?" full":""}" title="Yük"><span>${ic("pack")} ${ld}/${cap}</span><div class="meter"><i style="width:${pct.toFixed(0)}%"></i></div></div>`;
  const rq=readyQuests();
  document.querySelectorAll<HTMLButtonElement>("#tabs button").forEach(b=>{
    const on=b.dataset.t===tab;b.classList.toggle("on",on);b.setAttribute("aria-current",on?"page":"false");
    const dot=b.querySelector(".dot-badge");
    if(b.dataset.t==="l"){if(rq>0&&!dot){const sp=document.createElement("span");sp.className="dot-badge";b.appendChild(sp)}else if(rq===0&&dot)dot.remove()}
    if(b.dataset.t==="k"){const act=S.cv&&S.cv.some(c=>!c.paused);b.classList.toggle("live",!!act)}
  });
  document.body.dataset.tab=tab;
}

/* ---------- Gövde ---------- */
function logHtml(){return S.log?`<p class="log" role="status" aria-live="polite">${escapeHtml(S.log)}</p>`:""}

function deliverTender(id: number){
  if(S.trip)return;
  const idx=(S.tenders||[]).findIndex(t=>t.id===id);
  if(idx<0)return;
  const td=S.tenders![idx];
  if(td.city!==S.at){setLog("Bu ihaleyi teslim etmek için "+C[td.city].n+" şehrinde olmalısın.","warn");render();return}
  if((S.inv[td.good]||0)<td.qty){setLog("Yetersiz stok: "+td.qty+" "+G[td.good][0]+" gerekiyor.","warn");render();return}
  S.inv[td.good]-=td.qty;if(!S.inv[td.good])S.avg[td.good]=0;
  S.gold+=td.reward;S.profit=(S.profit||0)+td.reward;S.rep=(S.rep||0)+td.rep;S.xp=(S.xp||0)+25;
  S.tenders!.splice(idx,1);
  beep(720,.18);
  setLog("📜 Tedarik ihalesi teslim edildi! +"+td.reward.toLocaleString("tr-TR")+" 🪙 ve +"+td.rep+" itibar.","good");
  save();render();
}
function goalCardHtml(){
  if(S&&!S.day1Done){
    const s1=(S.nBuy||0)>=1,s2=(S.trips||0)>=1,s3=(S.nSell||0)>=1&&(S.profit||0)>0;
    const allOk=s1&&s2&&s3;
    const steps=[
      {ok:s1,n:1,t:"Ucuz yerel mal al"},
      {ok:s2,n:2,t:"Yakın şehre sefer yap"},
      {ok:s3,n:3,t:"Kârlı satış yap"},
    ];
    return `<div class="day1-strip${allOk?" ok":""}" aria-label="İlk Gün Hedefi">
      <div class="day1-steps">${steps.map(st=>`<span class="day1-step${st.ok?" done":""}"><i>${st.ok?"✓":st.n}</i><span>${st.t}</span></span>`).join("")}</div>
      ${allOk?`<button class="btn sm gold" data-action="claimDay1Milestone">Ödülü Al +120 🪙</button>`:`<span class="day1-rew">Ödül: +120 🪙 · +6 itibar</span>`}
    </div>`;
  }
  const goalIdx=S.goal??0;
  const q=GOALS[goalIdx];if(!q)return"";
  const v=Math.min(q[2],Math.round(q[1]())),ok=v>=q[2],pc=Math.round(v/q[2]*100);
  return `<div class="card goal${ok?" ok":""}"><div class="goal-h"><b>${ic("target")} Hedef ${goalIdx+1}/${GOALS.length}</b><span>+${q[3]} 🪙</span></div><div class="qdesc">${q[0]} <b>(${v}/${q[2]})</b></div><div class="pb sm"><i style="width:${pc}%"></i></div>${ok?`<button class="btn pri block" data-action="goalClaim">Ödülü al</button>`:""}</div>`;
}


const screenViews=createScreenViews(()=>({
  S,C,G,ic,boostTrip,restOnTrip,hireTripEscort,detourTripPass,nearHanSpot,ssn,ssnIdx,isSeaEdge,terrainOf,tab,render,logHtml,cvTab,hanTab,loncaTab,stats,
  settingsTab,bkList,bkRestore,errLogHtml,tripPanelHtml,marketHtml,
}));
function tripPanelHtml(){return screenViews.tripPanelHtml()}
function bodyHtml(){return screenViews.bodyHtml()}

const marketView=createMarketView(()=>({
  S,C,G,effectiveCap,simpleUI,warAt,calcMarketProfits,ensureStock,logHtml,
  worldEventsStripHtml,ic,goalCardHtml,hanCardHtml,day,fmt,tellalBest,L,sp,
  totalWeight,maxWeight,getSmartPlan,isAlcohol,isMuslimCity,pr,cityProfile,WS,
  cityProdCap,mktQuery,mktSort,mktFilter,mktInStock,mktCat,G_CATS,render,
  stockPressure,evm,ssnMult,routeAnalyzeForGood,gCatObj,demandLabel,goodWeight,
  isPerishable,sparkSvg,buy,sell,openQty,buildCargoManifest,cityDisplayName,
  kcOpen,kcHtml,STATES,TAXS,lv,tax,news,cityTraitLine,smugHtml,showBoard,boardHtml,
  mktInfoOpen,mktStripOpen,mktAssist,getQuickDispatchTargets,toggleBoard,save,getSpoilageRisk,
}));
function marketHtml(){return marketView()}


function errLogHtml(){
  let log: Array<{ t: number; w: string; m: string }> = [];try{log=JSON.parse(localStorage.getItem("kervan_errlog")||"[]")}catch{}
  if(!log.length)return"";
  return `<div class="card"><h4>${ic("warn")} Hata günlüğü</h4><div class="qdesc">${log.slice(-5).reverse().map(e=>`<small>${new Date(e.t).toLocaleTimeString("tr-TR")} • ${escapeHtml(e.w)}: ${escapeHtml(e.m)}</small>`).join("<br>")}</div><button class="btn sm" data-action="clearErrLog">Temizle</button></div>`;
}

/* ---------- Bindirmeler: karşılaşma, miktar seçici, açılış ---------- */
let qtyGood=-1,qtyVal=1,_ovlHtml="";
function openQty(i: number, maxBuy?: number){qtyGood=i;qtyVal=Math.max(1,Math.min(5,maxBuy||S.inv[i]||1));mktOpen=i;mktQty=qtyVal;overlays()}
function closeQty(){qtyGood=-1;mktOpen=-1;overlays()}
function qtyInput(v: number | string){
  qtyVal=mktQty=+v;
  const el=document.getElementById("qtySheet");if(!el)return;
  const i=qtyGood,buyP=pr(S.at,i),sellP=sp(S.at,i),mb=+(el.dataset.mb||0);
  const bq=Math.min(qtyVal,mb),sq=Math.min(qtyVal,S.inv[i]);
  const set=(id: string,t: string | number)=>{const e=document.getElementById(id);if(e)e.textContent=String(t)};
  set("qtyN",qtyVal);set("qtyBuy","Al • "+fmt(bq*buyP)+" 🪙");set("qtySell","Sat • "+fmt(sq*sellP)+" 🪙");
}
function qtySet(v: number){const r=document.getElementById("qtyRange") as HTMLInputElement | null;if(r){r.value=String(Math.max(+r.min,Math.min(+r.max,v)));qtyInput(r.value)}}
function qtyDo(kind: "buy" | "sell" | "buyall" | "sellall"){
  const i=qtyGood,el=document.getElementById("qtySheet"),mb=+(el?.dataset.mb||0);
  closeQty();
  if(kind==="buy")buy(i,Math.min(qtyVal,mb));
  else if(kind==="sell")sell(i,Math.min(qtyVal,S.inv[i]));
  else if(kind==="buyall")buy(i,-1);
  else if(kind==="sellall")sell(i,-1);
}
function overlays(){
  const o=document.getElementById("ovl");if(!o)return;
  let h="";
  // Hanedan devri özeti
  if(dynastySummary&&S.tut){
    const ds=dynastySummary;
    h+=`<div class="scrim"></div><div class="sheet modal-card" role="dialog" aria-label="Hanedan Özeti">
      <h2>👑 Nesil ${ds.gen} Özeti <span class="tag rare">${ds.grade.tier} · ${ds.grade.title}</span></h2>
      <p>${ds.gen}. nesil başarıyla devredildi. Kervan mirası <b>${ds.nextGen}. nesil</b> ile devam ediyor.</p>
      <div class="sh-stats" style="margin-bottom:12px">
        <div class="sh-stat good"><small>Miras</small><b>+${ds.gained}</b></div>
        <div class="sh-stat mid"><small>Varlık</small><b>${fmt(ds.netWorth)}</b></div>
        <div class="sh-stat"><small>Sefer</small><b>${ds.trips}</b></div>
        <div class="sh-stat"><small>Keşif</small><b>${ds.cities} şehir</b></div>
      </div>
      <div class="qdesc">Toplam miras puanı: <b>${ds.totalLeg}</b> (tüm satışlara +%${Math.min(20,ds.totalLeg)}). Toplam ticaret kârı: <b>${fmt(ds.profit)} 🪙</b>.</div>
      <div class="sheet-acts"><button data-start="true" class="btn pri" data-action="closeDynastyModal">Yeni Nesille Devam Et</button></div>
    </div>`;
  }
  // Duraklatma menüsü
  if(!h&&isPaused&&S.tut){
    h+=`<div class="scrim" data-action="resumeGame"></div><div class="sheet modal-card" role="dialog" aria-label="Oyun Duraklatıldı">
      <h2>${ic("pause")} Oyun Duraklatıldı</h2>
      <p>${C[S.at].n} • ${gameDateStr()} ${ssn().e} ${ssn().n} • ${fmt(S.gold)} 🪙</p>
      <div class="sheet-acts">
        <button class="btn pri" data-action="resumeGame">${ic("play")} Devam Et</button>
        <button class="btn" data-action="openSettings">${ic("settings")} Ayarlar</button>
        <button class="btn" data-action="openTutorial">${ic("info")} Oyun Rehberi</button>
        <button class="btn ghost" data-action="goTitleScreen">Başlangıç Ekranına Dön</button>
      </div>
    </div>`;
  }
  // karşılaşma
  if(!h&&S.trip&&S.enc&&S.tut){
    const chainDef=S.enc.chainStep===1&&S.enc.chainKey?ENC_CHAIN[S.enc.chainKey]:null;
    if(chainDef){
      h+=`<div class="scrim"></div><div class="sheet enc" role="alertdialog" aria-label="${escapeHtml(chainDef.t)}"><div class="sheet-grip"></div><h2>${S.enc.sea?ic("ship"):ic("warn")} ${escapeHtml(chainDef.t)}</h2><p>${escapeHtml(chainDef.d)}</p><div class="sheet-acts"><button class="btn pri" data-action="encAct" data-arg="0">${escapeHtml(chainDef.a)}</button><button class="btn" data-action="encAct" data-arg="1">${escapeHtml(chainDef.b)}</button></div></div>`;
    }else{
      const E=S.enc.sea?ENC_SEA[S.enc.type]:ENC_LAND[S.enc.type];
      if(E)h+=`<div class="scrim"></div><div class="sheet enc" role="alertdialog" aria-label="${escapeHtml(E.t)}"><div class="sheet-grip"></div><h2>${S.enc.sea?ic("ship"):ic("warn")} ${escapeHtml(E.t)}</h2><p>${escapeHtml(E.d)}</p><div class="sheet-acts"><button class="btn pri" data-action="encAct" data-arg="0">${escapeHtml(E.a)}</button><button class="btn" data-action="encAct" data-arg="1">${escapeHtml(E.b)}</button>${E.c?`<button class="btn" data-action="encAct" data-arg="2">${escapeHtml(E.c)}</button>`:""}</div></div>`;
    }
  }
  // miktar seçici
  if(!h&&qtyGood>=0&&tab==="m"&&!S.trip){
    const i=qtyGood,g=G[i],buyP=pr(S.at,i),sellP=sp(S.at,i),stQty=S.stock[S.at][i];
    const maxBuy=Math.max(0,Math.min(stQty,totalCap()-L(),Math.floor(S.gold/Math.max(1,buyP))));
    const maxR=Math.max(1,maxBuy,S.inv[i]);
    qtyVal=Math.max(1,Math.min(maxR,qtyVal));
    const bq=Math.min(qtyVal,maxBuy),sq=Math.min(qtyVal,S.inv[i]);
    h+=`<div class="scrim" data-action="closeQty"></div><div class="sheet qty" id="qtySheet" data-mb="${maxBuy}" role="dialog" aria-label="${g[0]} miktarı"><div class="sheet-grip"></div>
      <div class="qty-h"><span class="qty-ico">${g[1]}</span><div><b>${g[0]}</b> <span class="tag">${(G_META[i]||{}).rar||"Yaygın"}</span><small>Al ${buyP} • Sat ${sellP} • Stok ${stQty} • Elde ${S.inv[i]} • ${goodWeight(i)} kg${isPerishable(i)?" • Bozulabilir":""}</small></div><button class="sh-x" data-action="closeQty" aria-label="Kapat">${ic("close")}</button></div>
      <p class="key" style="margin:6px 0 8px;font-size:12px"><b>Üretim:</b> ${(G_META[i]||{}).orig||"-"}<br><b>Talep:</b> ${isAlcohol(i)&&isMuslimCity(S.at)?"Bu şehirde talep yok (yasak)":((G_META[i]||{}).dem||"-")}<br>${ENG[i]||""}</p>
      <div class="qty-n"><button class="btn sm" data-action="qtyDelta" data-arg="-1" aria-label="Adeti azalt">${ic("minus")}</button><b id="qtyN">${qtyVal}</b><span>adet</span><button class="btn sm" data-action="qtyDelta" data-arg="1" aria-label="Adeti artır">${ic("plus")}</button></div>
      <input id="qtyRange" type="range" min="1" max="${maxR}" value="${qtyVal}" data-action="qtyInput" aria-label="Adet">
      <div class="qty-q">${[1,5,10,25].filter(n=>n<=maxR).map(n=>`<button class="btn sm ghost" data-action="qtySet" data-arg="${n}">${n}</button>`).join("")}<button class="btn sm ghost" data-action="qtySet" data-arg="${maxR}">En çok</button></div>
      ${isAlcohol(i)&&isMuslimCity(S.at)?`<p class="key" style="color:var(--bad);margin:4px 0">🚫 Müslüman ülkelerde alkol ve şarap satışı yasaktır.</p>`:""}<div class="sheet-acts"><button class="btn pri"${maxBuy>0?"":" disabled"} id="qtyBuy" data-action="qtyDo" data-arg="buy">Al • ${fmt(bq*buyP)} 🪙</button>${S.inv[i]>0?`<button class="btn gold" id="qtySell"${isAlcohol(i)&&isMuslimCity(S.at)?" disabled":""} data-action="qtyDo" data-arg="sell">Sat • ${fmt(sq*sellP)} 🪙</button>`:""}</div>
      <div class="sheet-acts two"><button class="btn sm ghost"${maxBuy>0?"":" disabled"} data-action="qtyDo" data-arg="buyall">Hepsini al</button>${S.inv[i]>0?`<button class="btn sm ghost"${isAlcohol(i)&&isMuslimCity(S.at)?" disabled":""} data-action="qtyDo" data-arg="sellall">Hepsini sat</button>`:""}</div></div>`;
  }
  if(_ovlHtml!==h){o.innerHTML=h;_ovlHtml=h}
  o.classList.toggle("on",!!h);
}
function tutSync(){
  const t=document.getElementById("tut");if(!t)return;
  t.style.display=S.tut?"none":"flex";
  document.body.dataset.state=!S.tut?"title":dynastySummary?"gameover":isPaused?"paused":"playing";
  if(!S.tut)initTutForm();
}

/* ---------- ANA render ---------- */
function render(){
  if(!S)return;
  fpClear();
  try{
    histSync();goalInit();
    if(sel!==null&&(sel<0||sel>=C.length))sel=null;
    if(!S.trip)rec();
    chromeSync();
    const app=document.getElementById("app");
    if(!app)return;
    const isAtlasDesk=window.innerWidth>=900&&window.innerHeight>=560;
    if(isAtlasDesk){
      let mapHost=document.getElementById("atlasMapHost");
      let drawer=document.getElementById("atlasDrawer");
      if(!mapHost||!drawer){
        app.innerHTML=`<div id="atlasMapHost" class="atlas-map-host"></div><aside id="atlasDrawer" class="atlas-drawer" aria-label="Çalışma paneli"></aside>`;
        mapHost=document.getElementById("atlasMapHost");
        drawer=document.getElementById("atlasDrawer");
        _lastApp="";
      }
      if(!mapHost||!drawer)return;
      app.classList.add("map-mode","atlas-desk");
      mapUI.show(mapHost);
      if(tab==="t"){
        drawer.classList.remove("open");
        drawer.setAttribute("aria-hidden","true");
      }else{
        if(mapFull)setFull(false);
        drawer.classList.add("open");
        drawer.removeAttribute("aria-hidden");
        const tabNames: Record<string, string> = {m:"Piyasa ve Ticaret",k:"Kervan Yönetimi",h:"Yatırım ve Atölyeler",l:"Lonca ve Rakipler",s:"Hanedan Defteri",a:"Ayarlar"};
        const headBar=`<div class="atlas-drawer-head"><b>${tabNames[tab]||"Panel"}</b><button class="btn sm ghost" data-action="goMapTab" title="Haritaya dön (Esc)">Haritaya Dön ×</button></div>`;
        setApp(drawer,headBar+bodyHtml());
      }
    }else{
      app.classList.remove("atlas-desk");
      if(tab==="t"){
        app.classList.add("map-mode");_lastApp="";
        mapUI.show(app);
      }else{
        if(app.classList.contains("map-mode")||document.getElementById("atlasMapHost")){mapUI.unmount();app.classList.remove("map-mode");app.innerHTML="";_lastApp=""}
        if(mapFull)setFull(false);
        setApp(app,bodyHtml());
      }
    }
    overlays();tutSync();
    upd();
  }catch(e){reportError(e,"render")}
}

/* ---------- Saniyelik hafif güncelleme (DOM yeniden kurmadan) ---------- */
function upd(){
  try{
    const now=Date.now();
    if(tab==="h")document.querySelectorAll<HTMLElement>("[data-ws]").forEach(e=>{const w=S.ws[Number(e.dataset.ws)];if(w)e.textContent=String(Math.floor(w.s))});
    if(tab==="h")document.querySelectorAll<HTMLElement>("[data-wi]").forEach(e=>{const w=S.ws[Number(e.dataset.wi)];if(w)e.textContent=String(Math.floor(w.in||0))});
    if(tab==="k")document.querySelectorAll<HTMLElement>("[data-end]").forEach(e=>{e.textContent=Math.max(0,Math.ceil((Number(e.dataset.end||0)-now)/1000))+" sn"});
    const t=S.trip;if(!t)return;
    const b=document.getElementById("bar"),lf=document.getElementById("left");
    if(b){const p=Math.min(1,(now-t.start)/Math.max(1,t.end-t.start));b.style.width=(p*100).toFixed(1)+"%"}
    if(lf)lf.textContent=Math.max(0,Math.ceil((t.end-now)/1000))+" sn";
    const mm=document.getElementById("tripMorale"),mf=document.getElementById("tripFatigue");
    if(mm)mm.textContent=Math.round(t.morale??84)+"%";
    if(mf)mf.textContent=Math.round(t.fatigue??12)+"%";
  }catch(e){reportError(e,"upd")}
}


// Sync histVer cleanly on historical transitions
const _origHistSync = histSync;
histSync = function(): number {
  const prev = hYr;
  const changed = _origHistSync();
  if (hYr !== prev) {
    histVer++;
  }
  return changed;
};

type ActionTarget = HTMLElement | SVGElement;

function getControlValue(el: ActionTarget): string {
  if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) {
    return el.value;
  }
  return "";
}

const clickActionHandlers: Record<string, (el: ActionTarget, ev: Event) => void> = {
  // Caravan & Fleet views
  setCvSub: (el) => setCvSub(el.dataset.arg || "land"),
  cvToggleAll: () => cvToggleAll(),
  cvStartRen: (el) => {
    ren = Number(el.dataset.arg);
    render();
    document.querySelector<HTMLInputElement>("input.cv-nm")?.focus();
  },
  cvShow: (el) => cvShow(Number(el.dataset.arg)),
  cvStrat: (el) => cvStrat(Number(el.dataset.arg)),
  applyCaravanPreset: (el) => applyCaravanPreset(el.dataset.arg || "balanced"),
  cvUp: (el) => cvUp(Number(el.dataset.arg), el.dataset.arg2 || ""),
  cvToggle: (el) => cvToggle(Number(el.dataset.arg)),
  cvSell: (el) => cvSell(Number(el.dataset.arg)),
  hire: (el) => hire(Number(el.dataset.arg)),
  shipStartRen: (el) => {
    fleetUI.shipRen = Number(el.dataset.arg);
    render();
    document.querySelector<HTMLInputElement>("input.cv-nm")?.focus();
  },
  shipShow: (el) => shipShow(Number(el.dataset.arg)),
  setFlagship: (el) => setFlagship(Number(el.dataset.arg)),
  repairShip: (el) => repairShip(Number(el.dataset.arg)),
  shipStrat: (el) => shipStrat(Number(el.dataset.arg)),
  shipToggle: (el) => shipToggle(Number(el.dataset.arg)),
  shipLaunchTrade: (el) => shipLaunchTrade(Number(el.dataset.arg)),
  sellShip: (el) => sellShip(Number(el.dataset.arg)),
  buyShip: (el) => buyShip(Number(el.dataset.arg)),

  // Context & Guild views
  toggleEncTab: (el) => {
    const t = Number(el.dataset.arg);
    encTab = encTab === t ? -1 : t;
    render();
  },
  claimQuest: (el) => claimQuest(el.dataset.arg || ""),
  wkDo: () => wkDo(),
  fillOrder: (el) => fill(Number(el.dataset.arg)),
  qClaim: (el) => qClaim(Number(el.dataset.arg), Number(el.dataset.arg2)),

  // Finance & Investments
  loanPay: (el) => loanPay(Number(el.dataset.arg)),
  loanTake: (el) => loanTake(Number(el.dataset.arg)),
  tefPay: (el) => tefPay(Number(el.dataset.arg)),
  tefTake: (el) => tefTake(Number(el.dataset.arg)),
  tefLend: (el) => tefLend(Number(el.dataset.arg)),
  buySmugNet: () => buySmugNet(),
  tefCollect: (el) => tefCollect(Number(el.dataset.arg)),
  vkBuild: (el) => vkBuild(Number(el.dataset.arg)),
  buyIqta: (el) => buyIqta(Number(el.dataset.arg)),
  buyPortConcession: (el) => buyPortConcession(Number(el.dataset.arg)),
  buyWarehouse: (el) => buyWarehouse(Number(el.dataset.arg)),
  whDeposit: (el) => whDeposit(Number(el.dataset.arg), Number(el.dataset.arg2)),
  whWithdraw: (el) => whWithdraw(Number(el.dataset.arg), Number(el.dataset.arg2)),
  buyProperty: (el) => buyProperty(Number(el.dataset.arg)),
  sellProperty: (el) => sellProperty(Number(el.dataset.arg)),

  // Map view
  setMapGood: (el) => setMapGood(Number(el.dataset.arg)),
  toggleMapSearch: () => toggleMapSearch(),
  closeMapSearch: () => toggleMapSearch(false),
  zoomMap: (el) => zoomMap(Number(el.dataset.arg)),
  focusCity: () => focusCity(),
  toggleMapTools: () => toggleMapTools(),
  toggleFull: () => toggleFull(),
  toggleMinimap: () => toggleMinimap(),
  toggleLegend: () => toggleLegend(),
  toggleMapPills: () => toggleMapPills(),
  restOnTrip: () => restOnTrip(),
  hireTripEscort: () => hireTripEscort(),
  detourTripPass: () => detourTripPass(),
  boostTrip: () => boostTrip(),
  clearSelRoad: () => { selRoad = null; mapUI.refresh(); },
  clearSel: () => { sel = null; mapUI.refresh(); },
  go: (el) => go(Number(el.dataset.arg)),
  goMarketFromMap: () => { tab = "m"; setFull(false); render(); },
  buyAndGo: (el) => buyAndGo(Number(el.dataset.arg), Number(el.dataset.arg2), Number(el.dataset.arg3)),
  setRouteMode: (el) => setRouteMode(el.dataset.arg || "fast"),
  addWaypoint: (el) => addWaypoint(Number(el.dataset.arg)),
  removeWaypoint: (el) => removeWaypoint(Number(el.dataset.arg)),
  clearWaypoints: () => clearWaypoints(),
  setMapSearchFilter: (el) => setMapSearchFilter(el.dataset.arg || "all"),
  toggleMapSheetCollapsed: () => toggleMapSheetCollapsed(),
  flyToCity: (el) => {
    const ci = Number(el.dataset.arg);
    if (C[ci]) MapEng.flyTo(...XY(ci), Math.max(mapZoom, 3.2), 420);
  },
  jumpToCity: (el) => jumpToCity(Number(el.dataset.arg)),

  // Market view
  deliverTender: (el) => deliverTender(Number(el.dataset.arg)),
  tellalGo: (el, ev) => { ev.preventDefault(); tellalGo(Number(el.dataset.arg)); },
  buyDeal: () => buyDeal(),
  tellalBuyAndGo: (el) => tellalBuyAndGo(Number(el.dataset.arg), Number(el.dataset.arg2), Number(el.dataset.arg3)),
  sellAllProfitable: () => sellAllProfitable(),
  haggleMarket: () => haggleMarket(),
  setMktFilter: (el) => { mktFilter = el.dataset.arg || "all"; render(); },
  toggleMktInStock: () => { mktInStock = !mktInStock; render(); },
  setMktCat: (el) => { mktCat = el.dataset.arg || "all"; render(); },
  buy: (el) => buy(Number(el.dataset.arg), Number(el.dataset.arg2)),
  sell: (el) => sell(Number(el.dataset.arg), Number(el.dataset.arg2)),
  openQty: (el) => openQty(Number(el.dataset.arg), Number(el.dataset.arg2)),
  toggleMktAssist: () => toggleMktAssist(),
  smartBuyBest: () => smartBuyBest(),
  toggleKcOpen: () => { kcOpen = kcOpen ? 0 : 1; render(); },
  toggleBoard: () => toggleBoard(),
  enableFullUI: () => { S.fullUI = 1; save(); render(); },

  // Profile, Settings & Screen views
  heir: () => heir(),
  openSettings: () => openSettings(),
  cycTheme: () => cycTheme(),
  toggleHap: () => { S.hap = hapOn() ? 0 : 1; save(); render(); },
  toggleMus: () => { S.mus = S.mus ? 0 : 1; musSync(); save(); render(); },
  toggleSnd: () => { S.snd = S.snd === 0 ? 1 : 0; save(); render(); },
  openTutorial: () => openTutorial(),
  exportSave: () => exportSave(),
  triggerImportSave: () => { document.getElementById("impFile")?.click(); },
  copySaveCode: () => copySaveCode(),
  exportHtml: () => { void exportHtml(); },
  loadSaveCode: () => loadSaveCode(),
  resetGame: () => reset(),
  goMapTab: () => { tab = "t"; setFull(false); render(); },
  bkRestore: (el) => bkRestore(Number(el.dataset.arg)),

  // Runtime internal screens & modals
  openHan: () => { hanOpen = 1; render(); },
  stayHan: (el) => stayHan(Number(el.dataset.arg)),
  up: (el) => up(el.dataset.arg || "", Number(el.dataset.arg2)),
  dl: (el) => dl(el.dataset.arg || "", Number(el.dataset.arg2)),
  wsBuild: (el) => wsBuild(Number(el.dataset.arg)),
  wsTakeAll: () => wsTakeAll(),
  wsLoad: (el) => wsLoad(Number(el.dataset.arg)),
  wsHire: (el) => wsHire(Number(el.dataset.arg)),
  wsTake: (el) => wsTake(Number(el.dataset.arg)),
  wsSellLocal: (el) => wsSellLocal(Number(el.dataset.arg)),
  setInvSub: (el) => setInvSub(el.dataset.arg || "all"),
  agentHire: () => agentHire(),
  agentToggleAuto: (el) => agentToggleAuto(Number(el.dataset.arg)),
  agentDismiss: (el) => agentDismiss(Number(el.dataset.arg)),
  skUp: (el) => skUp(Number(el.dataset.arg)),
  showHist: (el) => showHist(Number(el.dataset.arg), Number(el.dataset.arg2)),
  dipGift: (el) => dipGift(el.dataset.arg || ""),
  toggleSmug: () => { S.smug = S.smug ? 0 : 1; render(); },
  claimDay1Milestone: () => claimDay1Milestone(),
  goalClaim: () => goalClaim(),
  clearErrLog: () => { try { localStorage.removeItem("kervan_errlog"); } catch {} render(); },
  closeDynastyModal: () => closeDynastyModal(),
  resumeGame: () => resumeGame(),
  goTitleScreen: () => goTitleScreen(),
  encAct: (el) => encAct(Number(el.dataset.arg)),
  closeQty: () => closeQty(),
  qtyDelta: (el) => qtySet(qtyVal + Number(el.dataset.arg)),
  qtySet: (el) => qtySet(Number(el.dataset.arg)),
  qtyDo: (el) => {
    const kind = el.dataset.arg;
    if (kind === "buy" || kind === "sell" || kind === "buyall" || kind === "sellall") {
      qtyDo(kind);
    }
  },
};

const changeActionHandlers: Record<string, (el: ActionTarget) => void> = {
  setCvRes: (el) => setCvRes(getControlValue(el)),
  cvName: (el) => cvName(Number(el.dataset.arg), getControlValue(el)),
  setHa: (el) => { hA = Number(getControlValue(el)); render(); },
  setHb: (el) => { hB = Number(getControlValue(el)); render(); },
  shipName: (el) => shipName(Number(el.dataset.arg), getControlValue(el)),
  setShipA: (el) => { fleetUI.shipA = Number(getControlValue(el)); render(); },
  setShipB: (el) => { fleetUI.shipB = Number(getControlValue(el)); render(); },
  setIqtaSel: (el) => { investmentUI.iqtaSel = Number(getControlValue(el)); render(); },
  setPortSel: (el) => { investmentUI.portSel = Number(getControlValue(el)); render(); },
  setWhSel: (el) => { investmentUI.whSel = Number(getControlValue(el)); render(); },
  setMapGood: (el) => setMapGood(Number(getControlValue(el))),
  setMktSort: (el) => { mktSort = getControlValue(el) || "def"; render(); },
  setFx: (el) => setFx(getControlValue(el)),
  setDefZoom: (el) => setDefZoom(getControlValue(el)),
  importSave: (el) => importSave(el instanceof HTMLInputElement ? el : null),
  setVol: (el) => {
    const k = el.dataset.arg;
    if (k === "sv" || k === "mv") setVol(k, getControlValue(el));
  },
  setKcGood: (el) => { kcGood = Number(getControlValue(el)); render(); },
};

const inputActionHandlers: Record<string, (el: ActionTarget) => void> = {
  onMapSearch: (el) => onMapSearch(getControlValue(el)),
  setMktQuery: (el) => { mktQuery = getControlValue(el); render(); },
  qtyInput: (el) => qtyInput(getControlValue(el)),
};

const toggleActionHandlers: Record<string, (el: HTMLDetailsElement) => void> = {
  accSet: (el) => accSet(el.dataset.arg || "", el.open),
  setMktStripOpen: (el) => { mktStripOpen = el.open; },
  setMktInfoOpen: (el) => { mktInfoOpen = el.open; },
};

const blurActionHandlers: Record<string, (el: ActionTarget) => void> = {
  cvName: (el) => cvName(Number(el.dataset.arg), getControlValue(el)),
  shipName: (el) => shipName(Number(el.dataset.arg), getControlValue(el)),
};

function bindDelegatedEvents(): void {
  document.addEventListener("click", (ev) => {
    const rawTarget = ev.target;
    if (!(rawTarget instanceof Element)) return;
    const el = rawTarget.closest<ActionTarget>("[data-action]");
    if (!el) return;
    if (
      el instanceof HTMLSelectElement ||
      el instanceof HTMLInputElement ||
      el instanceof HTMLTextAreaElement ||
      el instanceof HTMLDetailsElement
    ) {
      return;
    }
    if (el.dataset.stopProp === "1") ev.stopPropagation();
    const action = el.dataset.action;
    if (action && Object.prototype.hasOwnProperty.call(clickActionHandlers, action)) {
      clickActionHandlers[action](el, ev);
    }
  });

  document.addEventListener("change", (ev) => {
    const rawTarget = ev.target;
    if (!(rawTarget instanceof Element)) return;
    const el = rawTarget.closest<ActionTarget>("[data-action]");
    if (!el) return;
    const action = el.dataset.action;
    if (action && Object.prototype.hasOwnProperty.call(changeActionHandlers, action)) {
      changeActionHandlers[action](el);
    }
  });

  document.addEventListener("input", (ev) => {
    const rawTarget = ev.target;
    if (!(rawTarget instanceof Element)) return;
    const el = rawTarget.closest<ActionTarget>("[data-action]");
    if (!el) return;
    const action = el.dataset.action;
    if (action && Object.prototype.hasOwnProperty.call(inputActionHandlers, action)) {
      inputActionHandlers[action](el);
    }
  });

  document.addEventListener(
    "toggle",
    (ev) => {
      const target = ev.target;
      if (!(target instanceof HTMLDetailsElement)) return;
      const action = target.dataset.action;
      if (action && Object.prototype.hasOwnProperty.call(toggleActionHandlers, action)) {
        toggleActionHandlers[action](target);
      }
    },
    true,
  );

  document.addEventListener("focusout", (ev) => {
    const rawTarget = ev.target;
    if (!(rawTarget instanceof Element)) return;
    const el = rawTarget.closest<ActionTarget>("[data-blur-action]");
    if (!el) return;
    const action = el.dataset.blurAction;
    if (action && Object.prototype.hasOwnProperty.call(blurActionHandlers, action)) {
      blurActionHandlers[action](el);
    }
  });
}

/** Typed UI actions exported for React bindings (`src/App.tsx`) and direct callers. */
export const actions = {
  togglePause,
  openSettings,
  tutOk,
  resumeGame,
  openTutorial,
  goTitleScreen,
  closeDynastyModal,
  cycTheme,
  setVol,
  setFx,
  setDefZoom,
  exportSave,
  exportHtml,
  importSave,
  copySaveCode,
  loadSaveCode,
  sellAllProfitable,
  toggleBoard,
  tellalGo,
  tellalBuyAndGo,
  onMapSearch,
  click: clickActionHandlers,
  change: changeActionHandlers,
  input: inputActionHandlers,
  toggle: toggleActionHandlers,
} as const;

let _booted = false;
export function bootKervanGame() {
  if (_booted) return;
  _booted = true;
  bindDelegatedEvents();
  initAutoplayGuard();

S=load();
applyTheme();
{
  const g0=S.gold,e0=Date.now()-S.ld;
  tick();
  if(S.cv.length&&S.gold>g0&&e0>30000)setLog("Sen yokken kervanların "+(S.gold-g0)+" altın getirdi.","good");
}
loginBonus();
{
  const n1=document.getElementById("tutN1");
  if(n1)n1.textContent=`Haritadaki ${C.length} şehirde ${G.length} çeşit mal ticareti yap.`;
}
render();
if (pendingMigrationToast) {
  pendingMigrationToast = false;
  setTimeout(() => toast("Kayıt dosyanız yeni sürüme güvenle güncellendi.", "info"), 180);
}
setInterval(tick,1000);

/* alt gezinme */
document.getElementById("tabs")?.addEventListener("click",(e)=>{
  const target = e.target as HTMLElement | null;
  const b=target?.closest<HTMLElement>("button[data-t]");if(!b)return;
  const t=b.dataset.t;if(!t)return;
  if(t==="t"&&tab==="t"){focusCity();return}
  if(t!=="t")setFull(false);
  tab=t;rs=0;hc=0;
  const app=document.getElementById("app");
  render();
  if(t!=="t"&&app)app.scrollTop=0;
});

/* saat koruması + otomatik yedek */
clockGuard();
if(!bkList()[0]||Date.now()-bkList()[0].t>=300000)bkPush();
setInterval(()=>{clockGuard();const b=bkList()[0];if(!b||Date.now()-b.t>=300000)bkPush()},60000);

/* kaydı kaybetme: arka plana geçerken / kapanırken hemen yaz */
const _flush=()=>{try{clockGuard();saveFlush()}catch(e){reportError(e,"flush")}};
window.addEventListener("pagehide",_flush);
document.addEventListener("visibilitychange",()=>{
  if(document.hidden)_flush();
  else{try{tick();MapEng.request()}catch(e){reportError(e,"visible")}}
});

/* yazı tipleri gelince harita etiketlerini yeniden ölç */
if(document.fonts){
  Promise.all([document.fonts.load('600 13px "Fira Sans"'),document.fonts.load('700 13px "Cardo"'),document.fonts.load('italic 400 13px "Cardo"')])
    .then(()=>MapEng.refreshFonts()).catch(()=>{});
}
try{
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change",()=>{if(S.theme==="auto")MapEng.markDirty()});
}catch{}

/* Geri tuşu (Android/TWA): tam ekran → sekme → çıkış onayı */
{
  let lastBack=0;
  try{history.replaceState({base:1},"");history.pushState({app:1},"")}catch(e){}
  window.addEventListener("popstate",()=>{
    if(_ignorePop>0){_ignorePop--;return}
    if(mapFull){_fsPushed=false;setFull(false);return}
    if(qtyGood>=0){closeQty();try{history.pushState({app:1},"")}catch(e){}return}
    if(tab!=="m"){tab="m";render();try{history.pushState({app:1},"")}catch(e){}return}
    const now=Date.now();
    if(now-lastBack<2200){try{history.back()}catch(e){}return}
    lastBack=now;
    toast("Çıkmak için geri tuşuna bir kez daha bas","warn");
    try{history.pushState({app:1},"")}catch(e){}
  });
}

  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("autostart") === "1") {
      if (!S.tut) S.tut = 1;
      const reqTab = params.get("tab");
      if (reqTab) tab = reqTab;
      save();
      render();
    }
  } catch (_) {}

  window.addEventListener("keydown", (e) => {
    const ae = document.activeElement;
    const inInput = ae && (ae.tagName === "INPUT" || ae.tagName === "SELECT" || ae.tagName === "TEXTAREA");
    const tutEl = document.getElementById("tut");
    if (tutEl && tutEl.style.display === "flex" && !S.tut) {
      if (e.key === "Escape") {
        e.preventDefault();
        tutOk(true);
      } else if (e.key === "Enter" || (e.key === " " && !inInput)) {
        e.preventDefault();
        tutOk(false);
      }
      return;
    }
    if (e.key === "Enter" && ae instanceof HTMLInputElement && ae.classList.contains("cv-nm")) {
      e.preventDefault();
      ae.blur();
      return;
    }
    if ((e.key === "Enter" || e.key === " ") && ae instanceof Element && ae.getAttribute("role") === "button" && ae.hasAttribute("data-action")) {
      e.preventDefault();
      const action = ae.getAttribute("data-action");
      if (action && Object.prototype.hasOwnProperty.call(clickActionHandlers, action)) {
        clickActionHandlers[action](ae as ActionTarget, e);
      }
      return;
    }
    if (e.key === "Escape") {
      if (ae instanceof HTMLInputElement && ae.classList.contains("cv-nm")) {
        ren = -1;
        fleetUI.shipRen = -1;
        render();
        return;
      }
      if (dynastySummary) { closeDynastyModal(); return; }
      if (qtyGood >= 0) { closeQty(); return; }
      if (mapSearchOpen) { toggleMapSearch(false); return; }
      if (mapLegend) { toggleLegend(); return; }
      if (mapToolsOpen) { toggleMapTools(false); return; }
      if (tab === "t" && (sel !== null || selRoad !== null)) { sel = null; selRoad = null; mapUI.refresh(); return; }
      if (tab === "t" && mapFull) { setFull(false); return; }
      if (window.innerWidth >= 900 && window.innerHeight >= 560 && tab !== "t" && !isPaused) {
        tab = "t";
        render();
        return;
      }
      if (tab === "a" && !isPaused) {
        tab = "m";
        render();
        return;
      }
      if (S.tut && !dynastySummary) { togglePause(); return; }
    }
    if (inInput) return;
    if ((e.key === "p" || e.key === "P") && S.tut && !dynastySummary) {
      e.preventDefault();
      togglePause();
      return;
    }
    if (!S.tut || isPaused || dynastySummary) return;
    if (S.trip && S.enc) {
      const inChain = S.enc.chainStep === 1 && !!S.enc.chainKey;
      const E = inChain ? null : (S.enc.sea ? ENC_SEA[S.enc.type] : ENC_LAND[S.enc.type]);
      if (e.key === "1") encAct(0);
      else if (e.key === "2") encAct(1);
      else if (e.key === "3" && E && E.c) encAct(2);
      return;
    }
    if (tab === "t") {
      const panStep = 90;
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") { e.preventDefault(); MapEng.panBy(-panStep, 0); }
      else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") { e.preventDefault(); MapEng.panBy(panStep, 0); }
      else if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") { e.preventDefault(); MapEng.panBy(0, -panStep); }
      else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") { e.preventDefault(); MapEng.panBy(0, panStep); }
      else if (e.key === "+" || e.key === "=") { e.preventDefault(); zoomMap(0.6); }
      else if (e.key === "-" || e.key === "_") { e.preventDefault(); zoomMap(-0.6); }
      else if (e.key === "f" || e.key === "F") { e.preventDefault(); focusCity(); }
    }
  });
}
