import type { WeatherParticle } from './cartography.ts';
import type { LakeLabelDef, RealmLabelDef, SeaLabelDef } from './defaults.ts';
import type { ScreenMarker } from './hitTest.ts';
import type { MarkerLayout, PlacedLabel } from './labels.ts';
import type { Bounds, LonLat, WorldPoint } from './projection.ts';
import type { BitmapCache } from './cache.ts';

/** Harita katman modları (negatif değerler özel harita katmanlarını, >=0 ise mal indeksini temsil eder). */
export const MG = {
  NONE: -1,
  TAX: -2,
  RADAR: -3,
  DANGER: -4,
  GEO: -5,
  ECONOMY: -6,
  CLIMATE: -7,
  INVENTORY: -8,
  FLOW: -9,
} as const;

export type MapModeCode = (typeof MG)[keyof typeof MG];

/** Temel altlık haritasını yeniden rasterize etmeye gerek duymayan (standart siyasi altlığı paylaşan) modlar. */
export function isPersistentMode(mg: number): boolean {
  return (
    mg < 0 &&
    mg !== MG.TAX &&
    mg !== MG.DANGER &&
    mg !== MG.GEO &&
    mg !== MG.ECONOMY &&
    mg !== MG.CLIMATE &&
    mg !== MG.FLOW
  );
}

export type MapTheme = 'light' | 'dark';
export type RouteMode = 'safe' | 'fast' | 'cheap' | string;
export type UnitKind = 'trip' | 'cv' | 'fleet' | 'npc';

export interface Palette {
  seaTop: string;
  seaMid: string;
  seaBot: string;
  bathy1: string;
  bathy2: string;
  bathy3: string;
  ripple: string;
  wave: string;
  glow1: string;
  glow2: string;
  landA: string;
  landB: string;
  landC: string;
  coast: string;
  coastStipple: string;
  border: string;
  borderOuter: string;
  river: string;
  riverGlow: string;
  lake: string;
  lakeLine: string;
  roadL: string;
  roadCase: string;
  roadS: string;
  silkAura: string;
  silkCase: string;
  silkGold: string;
  silkBraid: string;
  mtnA: string;
  mtnB: string;
  mtnLine: string;
  mtnShadow: string;
  mtnHachure: string;
  dune: string;
  duneShade: string;
  outerTint: string;
  frameGold: string;
  frameInk: string;
  realmHalo: string;
  seaLbl: string;
  ink: string;
  halo: string;
  realmInk: string;
  tint: number;
}

export const PAL: Record<MapTheme, Palette> = {
  light: {
    seaTop: '#86a5a6',
    seaMid: '#94b0ae',
    seaBot: '#a3bab3',
    bathy1: 'rgba(196,216,204,.24)',
    bathy2: 'rgba(222,230,208,.30)',
    bathy3: 'rgba(244,234,204,.38)',
    ripple: 'rgba(255,250,235,.48)',
    wave: 'rgba(255,250,235,.24)',
    glow1: 'rgba(244,232,200,.28)',
    glow2: 'rgba(250,242,218,.48)',
    landA: '#f5ead0',
    landB: '#ead9b0',
    landC: '#d9c595',
    coast: '#553c24',
    coastStipple: 'rgba(92,64,34,.30)',
    border: 'rgba(84,56,28,.62)',
    borderOuter: 'rgba(246,236,210,.55)',
    river: '#5d8695',
    riverGlow: 'rgba(255,250,235,.48)',
    lake: 'rgba(126,162,172,.90)',
    lakeLine: '#537b88',
    roadL: 'rgba(98,64,30,.50)',
    roadCase: 'rgba(248,238,212,.45)',
    roadS: 'rgba(248,242,224,.76)',
    silkAura: 'rgba(214,162,48,.22)',
    silkCase: 'rgba(84,54,20,.62)',
    silkGold: '#c88d24',
    silkBraid: '#f7dc92',
    mtnA: '#efe2c0',
    mtnB: '#b99b68',
    mtnLine: '#725634',
    mtnShadow: 'rgba(110,82,46,.18)',
    mtnHachure: 'rgba(92,66,38,.52)',
    dune: 'rgba(156,118,62,.30)',
    duneShade: 'rgba(130,94,46,.34)',
    outerTint: 'rgba(42,30,16,.26)',
    frameGold: '#b99a52',
    frameInk: 'rgba(72,48,24,.72)',
    realmHalo: 'rgba(246,236,210,.84)',
    seaLbl: 'rgba(250,243,222,.82)',
    ink: '#362615',
    halo: 'rgba(248,238,212,.95)',
    realmInk: 'rgba(82,54,24,.64)',
    tint: 0.28,
  },
  dark: {
    seaTop: '#132229',
    seaMid: '#182b34',
    seaBot: '#1f3740',
    bathy1: 'rgba(54,94,108,.18)',
    bathy2: 'rgba(72,118,132,.20)',
    bathy3: 'rgba(104,148,158,.22)',
    ripple: 'rgba(148,198,210,.22)',
    wave: 'rgba(150,194,206,.09)',
    glow1: 'rgba(110,150,158,.14)',
    glow2: 'rgba(156,192,190,.16)',
    landA: '#3b362b',
    landB: '#322e24',
    landC: '#29251d',
    coast: '#0a0906',
    coastStipple: 'rgba(10,8,5,.48)',
    border: 'rgba(225,205,160,.44)',
    borderOuter: 'rgba(14,12,8,.55)',
    river: '#5d8d9e',
    riverGlow: 'rgba(96,142,156,.22)',
    lake: 'rgba(48,88,106,.88)',
    lakeLine: '#7cb2c4',
    roadL: 'rgba(225,185,110,.40)',
    roadCase: 'rgba(22,19,14,.50)',
    roadS: 'rgba(156,204,212,.48)',
    silkAura: 'rgba(224,174,64,.16)',
    silkCase: 'rgba(18,14,8,.76)',
    silkGold: '#c99332',
    silkBraid: '#f4d37e',
    mtnA: '#5a544a',
    mtnB: '#2b2822',
    mtnLine: '#9e9378',
    mtnShadow: 'rgba(8,6,4,.30)',
    mtnHachure: 'rgba(170,158,128,.38)',
    dune: 'rgba(204,172,108,.14)',
    duneShade: 'rgba(218,186,120,.20)',
    outerTint: 'rgba(5,7,10,.48)',
    frameGold: '#9c7e3c',
    frameInk: 'rgba(225,205,160,.52)',
    realmHalo: 'rgba(16,20,22,.86)',
    seaLbl: 'rgba(164,196,202,.60)',
    ink: '#efe5ce',
    halo: 'rgba(18,16,12,.90)',
    realmInk: 'rgba(225,205,160,.58)',
    tint: 0.28,
  },
};

export interface MapCity {
  n: string;
  st: string;
  p?: LonLat;
  m?: number[];
  lb?: readonly (string | number)[];
}

export type MapGoodTuple = readonly [string, string, number, number];

export interface MapStateInfo {
  n?: string;
  sn: string;
  c: string;
  r?: string;
}

export interface MapTaxInfo {
  n: string;
  r: number;
  lx?: number;
}

export type MapTerrainZone = readonly [
  name: string,
  lonMin: number,
  lonMax: number,
  latMin: number,
  latMax: number,
  speedMult: number,
  riskAdd: number,
  kind: string,
];

export interface MapAdjEdge {
  to: number;
  sea?: boolean;
}

export interface MapRivalInfo {
  n: string;
  e: string;
  c?: string;
}

export interface MapWarInfo {
  a: string;
  b: string;
}

export interface MapTerritory {
  st: string;
  isl?: number;
  pts: LonLat[];
}

export interface MapTripState {
  from: number;
  to: number;
  path?: number[];
  legs?: number[];
  start: number;
  end: number;
  hasSea?: boolean;
}

export interface MapCaravanUnit {
  at: number;
  to: number;
  start?: number;
  end: number;
  path?: number[];
  paused?: number;
  name?: string;
}

export interface MapFleetUnit {
  at: number;
  to: number;
  start?: number;
  end: number;
  path?: number[];
  paused?: number;
  mode?: string;
  name?: string;
}

export interface MapNpcUnit {
  i?: number;
  a: number;
  b: number;
  g: number;
  start: number;
  end: number;
  path?: number[];
}

export interface MapEventItem {
  c: number;
  m: number;
  until: number;
}

export interface MapWorldEventItem {
  untilDay: number;
  city?: number;
  kind?: string;
}

export interface MapWorkshopItem {
  c: number;
}

export interface MapPropertyItem {
  c: number;
}

export interface MapAgentItem {
  c: number;
}

export interface MapWarehouseItem {
  lv: number;
}

export interface MapGameState {
  at: number;
  inv: number[];
  avg: number[];
  ks?: Record<number, number>;
  seen?: Record<string, { p: number; d?: number } | 1 | undefined>;
  vol?: Record<number, number>;
  iqta?: Record<number, number>;
  ports?: Record<number, number>;
  wh?: Record<number, MapWarehouseItem | undefined>;
  props?: MapPropertyItem[];
  ws?: MapWorkshopItem[];
  agents?: MapAgentItem[];
  ev?: MapEventItem[];
  worldEv?: MapWorldEventItem[];
  wk?: { done?: boolean | number; c: number } | null;
  fair?: { c: number; until: number } | null;
  trip?: MapTripState | null;
  npc?: MapNpcUnit[];
  cv?: MapCaravanUnit[];
  fleet?: MapFleetUnit[];
  fx?: number;
  defZoom?: number;
  gold?: number;
  xp?: number;
  rested?: number;
}

export type RealmLabelInput = RealmLabelDef;
export type SeaLabelInput = SeaLabelDef;
export type LakeLabelInput = LakeLabelDef;

export interface MapRuntimeDeps {
  C: MapCity[];
  G: MapGoodTuple[];
  STATES: Record<string, MapStateInfo>;
  TAXS: Record<string, MapTaxInfo>;
  TZ: MapTerrainZone[];
  ADJ: Record<number, MapAdjEdge[]> | MapAdjEdge[][];
  PORTS: number[];
  RIV: MapRivalInfo[];
  CAPS: ReadonlySet<string>;
  MAJOR_HUBS: ReadonlySet<string>;
  SILK: string[];
  SILK_CHAINS?: string[][];
  HAN_SPOTS?: readonly LonLat[];
  DESERT_DUNES: readonly LonLat[];
  RIVER_LABELS: readonly (readonly (string | number)[])[];
  LAND_E: readonly LonLat[];
  SEA_E: readonly LonLat[];
  BLACK_SEA: LonLat[];
  CASPIAN_SEA: LonLat[];
  MARMARA_SEA: LonLat[];
  PERSIAN_GULF: LonLat[];
  LAND_POLY: LonLat[];
  CYPRUS_POLY: LonLat[];
  AEGEAN_ISLS: LonLat[][];
  TERR: MapTerritory[];
  RIVERS: LonLat[][];
  lakes: LonLat[][];
  MTN: readonly LonLat[];
  ORIG: { st: Record<string, { sn: string }> };
  REALMS?: RealmLabelInput[];
  SEA_LABELS?: SeaLabelInput[];
  LAKE_LABELS?: LakeLabelInput[];
  getState: () => MapGameState;
  getSel: () => number | null;
  setSel: (v: number | null) => void;
  getSelRoad: () => [number, number] | null;
  setSelRoad: (v: [number, number] | null) => void;
  getMapGood: () => number;
  getMapZoom: () => number;
  setMapZoom: (v: number) => void;
  getMapCenter: () => WorldPoint;
  setMapCenter: (v: WorldPoint) => void;
  getRouteMode: () => RouteMode;
  getRouteWaypoints?: () => number[];
  setSheetCollapsed?: (collapsed: boolean) => void;
  getHistVer: () => number;
  /** İsteğe bağlı harici durum revizyonu: sağlanırsa dirtyState algısını hızlandırır. */
  getStateRev?: () => number;
  XY: (i: number) => WorldPoint;
  cur: (st: string) => string;
  sp: (cityIdx: number, goodIdx: number) => number;
  lv: (cityIdx: number) => number;
  ssnIdx: () => number;
  day: () => number;
  isFair: (cityIdx: number) => boolean;
  isSeaEdge: (a: number, b: number) => boolean;
  edgeRisk: (a: number, b: number) => number;
  isWarEdge: (a: number, b: number) => boolean;
  warAt: (cityIdx: number) => unknown;
  activeWars: () => MapWarInfo[];
  taxSt: (st: string) => number;
  taxHeat: (st: string) => string;
  landCtrl: (a: number, b: number) => WorldPoint | null;
  seaCurveCtrl: (a: number, b: number) => WorldPoint;
  cityRadarInfo: (cityIdx: number) => { kind: string; txt: string } | null;
  findPath: (a: number, b: number, useRest?: boolean, mode?: string) => { path: number[] };
  posOnPath: (
    path: number[],
    legs: number[] | null | undefined,
    start: number,
    end: number,
    now: number,
  ) => WorldPoint;
  pick: (cityIdx: number) => void;
  beep: (f: number, d: number) => void;
  refreshMapUI: () => void;
  closeSearch?: () => void;
  hudTick?: (ts: number) => void;
  getHoverCityInfo?: (cityIdx: number) => CityHoverInfo | null;
  getHoverRoadInfo?: (a: number, b: number) => CityHoverInfo | null;
  getHoverUnitInfo?: (kind: UnitKind, idx: number) => CityHoverInfo | null;
}

export interface CityHoverInfo {
  line1: string;
  line2?: string;
}

export interface DragState {
  x: number;
  y: number;
  t: number;
  sx: number;
  sy: number;
  lx: number;
  ly: number;
  lt: number;
}

export interface PinchState {
  d0: number;
  z0: number;
  wp: WorldPoint;
  mx: number;
  my: number;
  zt: number;
}

export interface WheelZoomState {
  zt: number;
  wp: WorldPoint;
  x: number;
  y: number;
}

export interface FlyState {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  t0: number;
  dur: number;
}

export interface BaseCacheEntry {
  key: string;
  s: number;
  ox: number;
  oy: number;
  w: number;
  h: number;
  dpr: number;
}

export interface BmpCacheEntry {
  key: string;
  bmp: HTMLCanvasElement | null;
  dpr: number;
  verified: boolean;
  software: boolean;
  disabled: boolean;
}

export type BaseBmpEntry = BmpCacheEntry;
export type MiniBmpEntry = BmpCacheEntry;

export interface GeoPolygon {
  path: Path2D;
  bounds: Bounds;
}

export interface GeoRiver {
  path: Path2D;
  segs: (Path2D | null)[];
  bounds: Bounds;
}

export interface GeoEdgeLand {
  a: number;
  b: number;
  lc: WorldPoint | null;
  k: string;
  isSilk: boolean;
  bounds: Bounds;
}

export interface GeoEdgeSea {
  a: number;
  b: number;
  cx: number;
  cy: number;
  k: string;
  bounds: Bounds;
}

export interface GeoHanSpot {
  a: number;
  b: number;
  mx: number;
  my: number;
  ang: number;
}

export interface GeoMountain {
  p: WorldPoint;
  sc: number;
}

export interface GeoDune {
  p: WorldPoint;
  sc: number;
}

export interface GeoPointLabel {
  t: string;
  p: WorldPoint;
  rot: number;
}

export interface GeoRealmLabel {
  t: string;
  p: WorldPoint;
  st: string;
  curve: number;
}

export interface GeoSeaLabel {
  t: string;
  p: WorldPoint;
  rot: number;
  curve: number;
}

export interface GeoCache {
  land: Path2D;
  seas: GeoPolygon[];
  cyprus: GeoPolygon;
  aegean: GeoPolygon[];
  terrPoly: GeoPolygon[];
  rivers: GeoRiver[];
  lakes: GeoPolygon[];
  mtn: GeoMountain[];
  dunes: GeoDune[];
  xy: WorldPoint[];
  silkIdx: number[];
  silk: WorldPoint[];
  silkEdgeSet: Set<string>;
  silkPath: Path2D;
  hanSpots: GeoHanSpot[];
  landE: GeoEdgeLand[];
  seaE: GeoEdgeSea[];
  realm: GeoRealmLabel[];
  seaLbl: GeoSeaLabel[];
  lakeLbl: GeoPointLabel[];
  riverLbl: GeoPointLabel[];
}

export interface UnitRef {
  kind: UnitKind;
  idx: number;
}

export interface ScreenUnit extends UnitRef {
  sx: number;
  sy: number;
  r: number;
}

export interface CityPill {
  t: string;
  c: string;
}

export interface MapEngineState {
  cv: HTMLCanvasElement | null;
  ctx: CanvasRenderingContext2D | null;
  wrap: HTMLElement | null;
  W: number;
  H: number;
  dpr: number;
  unobserveResize: (() => void) | null;
  mini: HTMLCanvasElement | null;
  miniCtx: CanvasRenderingContext2D | null;
  baseBmpCache: BitmapCache;
  miniBmpCache: BitmapCache;
  baseCache: BaseCacheEntry | null;
  lastDrawTs: number;
  raf: number;
  tmr: number;
  resizeRaf: number;
  lastTs: number;
  dprCap: number;
  ptrs: Map<number, { x: number; y: number }>;
  drag: DragState | null;
  pinch: PinchState | null;
  pz: WheelZoomState | null;
  vx: number;
  vy: number;
  inertia: number;
  inertiaT: number;
  fly: FlyState | null;
  moved: boolean;
  wheelT: number;
  dirtyState: boolean;
  inputSig: string;
  stateVer: number;
  sig: string;
  labKey: string;
  lab: PlacedLabel[] | null;
  labS: number;
  labStateVer: number;
  markKey: string;
  markers: MarkerLayout[] | null;
  markersS: number;
  markersLiveS: number;
  markersStateVer: number;
  screenMarkers: ScreenMarker[];
  pri: Uint8Array;
  pill: (CityPill | null)[];
  mark: string[];
  spec: number[];
  order: number[];
  path: number[];
  pathSet: Set<number>;
  pathKey: string;
  altPath: number[];
  altMode: 'safe' | 'fast' | 'cheap';
  altPaths: { mode: 'safe' | 'fast' | 'cheap'; path: number[] }[];
  waypoints: number[];
  a: number;
  dest: number | null;
  nbrs: Set<number>;
  minD: number[] | null;
  geo: GeoCache | null;
  theme: MapTheme;
  hist: number;
  me: WorldPoint | null;
  hoverCity: number | null;
  hoverRoad: [number, number] | null;
  hoverUnit: UnitRef | null;
  pinnedUnit: UnitRef | null;
  trackUnit: UnitRef | null;
  hoverXY: [number, number] | null;
  screenUnits: ScreenUnit[];
  weatherPool: WeatherParticle[] | null;
  weatherTs: number;
  lastErr: string;
  errUntil: number;
  loggedErrs: Set<string>;
  warnedFallbacks: Set<string>;
  lastTapTs: number;
  lastTapXY: [number, number];
}

// ---------- Saf (deps bağımsız) yardımcı hesaplamalar ----------

export function computeTerrStatesKey(
  terr: readonly { st: string }[],
  states: Record<string, { c?: string }>,
): string {
  return terr.map((t) => t.st).join(',') + '|' + (states.cyprus?.c || '');
}

export function computeBaseKey(
  theme: MapTheme,
  mg: number,
  ssnIdx: number,
  hist: number,
  econVolSum: number,
  flowSig = '',
): string {
  const modeKey = isPersistentMode(mg) ? 'p' : String(mg);
  const extraKey =
    mg === MG.CLIMATE
      ? String(ssnIdx)
      : mg === MG.ECONOMY
        ? String(econVolSum)
        : mg === MG.FLOW
          ? flowSig
          : '';
  return `${theme}|${modeKey}|${extraKey}|${hist}`;
}

export function computeLabelScaleKey(
  s: number,
  stateVer: number,
  zooming: boolean,
  compact = false,
): string {
  const scaleBucket = zooming
    ? 'z' + Math.round(Math.log2(Math.max(0.01, s)) * 3)
    : String(Math.round(s * 500));
  return compact ? `${scaleBucket}|${stateVer}|c` : `${scaleBucket}|${stateVer}`;
}

export function isMajorCityPure(params: {
  cityIdx: number;
  stateAt: number;
  sel: number | null;
  pri: number;
  cityName: string;
  caps: ReadonlySet<string>;
  majorHubs: ReadonlySet<string>;
  hasPill: boolean;
  isNeighbor: boolean;
  tripPath?: readonly number[] | null;
  pathSet?: ReadonlySet<number> | null;
}): boolean {
  const {
    cityIdx,
    stateAt,
    sel,
    pri,
    cityName,
    caps,
    majorHubs,
    hasPill,
    isNeighbor,
    tripPath,
    pathSet,
  } = params;
  return (
    cityIdx === 0 ||
    cityIdx === stateAt ||
    cityIdx === sel ||
    pri <= 1 ||
    caps.has(cityName) ||
    majorHubs.has(cityName) ||
    hasPill ||
    isNeighbor ||
    !!(tripPath && tripPath.includes(cityIdx)) ||
    !!(pathSet && pathSet.has(cityIdx))
  );
}

/**
 * syncState girdi parmak izi: seçim, rota modu, hedef, gün, mevsim, katman modu (mg),
 * aktif olaylar ve geçici oyuncu durumu değiştiğinde dirtyState tetiklenir.
 */
export function computeStateInputSig(params: {
  S: MapGameState;
  sel: number | null;
  mg: number;
  mode: RouteMode;
  waypoints?: readonly number[];
  day: number;
  ssnIdx: number;
  hist: number;
  stateRev?: number;
}): string {
  const { S, sel, mg, mode, waypoints, day, ssnIdx, hist, stateRev } = params;
  const wpKey = waypoints && waypoints.length ? waypoints.join(',') : '';
  if (typeof stateRev === 'number') {
    const base = `${stateRev}|${sel ?? ''}|${mg}|${mode}|${day}|${ssnIdx}|${hist}`;
    return wpKey ? `${base}|wp:${wpKey}` : base;
  }
  const T = S.trip;
  const evLen = S.ev ? S.ev.length : 0;
  const evLast = evLen > 0 && S.ev ? S.ev[evLen - 1] : null;
  const wevLen = S.worldEv ? S.worldEv.length : 0;
  const seenLen = S.seen ? Object.keys(S.seen).length : 0;
  const invAtMg = mg >= 0 && S.inv ? (S.inv[mg] ?? 0) : 0;
  const avgAtMg = mg >= 0 && S.avg ? Math.round(S.avg[mg] ?? 0) : 0;
  return [
    S.at,
    T ? `${T.from}>${T.to}:${T.path?.length ?? 0}` : '-',
    sel ?? '',
    mg,
    mode,
    wpKey,
    day,
    ssnIdx,
    hist,
    evLen,
    evLast ? `${evLast.c}:${evLast.until}` : '',
    wevLen,
    S.wk && !S.wk.done ? S.wk.c : -1,
    S.fair ? `${S.fair.c}:${S.fair.until}` : '-',
    seenLen,
    invAtMg,
    avgAtMg,
    S.gold ?? 0,
    S.xp ?? 0,
    S.rested ?? 0,
  ].join('|');
}
