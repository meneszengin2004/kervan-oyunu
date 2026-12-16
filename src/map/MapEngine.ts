import {
  buildTaperedRiverPaths,
  computeGraticuleTicks,
  computeScaleBar,
  createWeatherPool,
  stepWeatherParticles,
  WeatherParticle,
} from './cartography.ts';
import { hitTestCity, ScreenMarker } from './hitTest.ts';
import {
  computeLabelLayout,
  computeMarkerPositions,
  LabelSpec,
  MarkerLayout,
  MarkerMeta,
  PlacedLabel,
} from './labels.ts';
import {
  Bounds,
  boundsIntersect,
  clamp,
  clampCenter,
  computePolyBounds,
  defaultZoomForViewport,
  fitScale,
  LonLat,
  MAP_H,
  MAP_W,
  miniPointToWorld,
  miniViewportRect,
  polyPtsD,
  s2w,
  smoothLandPolyD,
  smoothPolyD,
  smoothRiverD,
  w2s,
  WorldPoint,
  XYp,
  zMinForViewport,
} from './projection.ts';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const ZMAX = 9;

const LBL_FONT = '400 13px Cardo,Georgia,serif';
const LBL_FONT_B = '700 13.5px Cardo,Georgia,serif';
const PILL_FONT = '700 10.5px "Fira Sans",system-ui,sans-serif';
const C_GOOD = '#4a7a5c';
const C_BAD = '#8a3b2b';
const C_WARM = '#9a6b1c';
const C_HOT = '#8c2f25';

export interface MapRuntimeDeps {
  C: any[];
  G: any[];
  STATES: Record<string, any>;
  TAXS: Record<string, any>;
  TZ: any[];
  ADJ: Record<number, any[]> | any[][];
  PORTS: number[];
  RIV: any[];
  CAPS: Set<string>;
  MAJOR_HUBS: Set<string>;
  SILK: string[];
  SILK_CHAINS?: string[][];
  HAN_SPOTS?: [number, number][];
  SHIPS: [number, number][];
  DESERT_DUNES: [number, number][];
  RIVER_LABELS: [string, number, number, number][];
  LAND_E: [number, number][];
  SEA_E: [number, number][];
  BLACK_SEA: LonLat[];
  CASPIAN_SEA: LonLat[];
  MARMARA_SEA: LonLat[];
  PERSIAN_GULF: LonLat[];
  LAND_POLY: LonLat[];
  CYPRUS_POLY: LonLat[];
  AEGEAN_ISLS: LonLat[][];
  TERR: { st: string; isl?: number; pts: LonLat[] }[];
  RIVERS: LonLat[][];
  lakes: LonLat[][];
  MTN: [number, number][];
  ORIG: { st: Record<string, { sn: string }> };
  getState: () => any;
  getSel: () => number | null;
  setSel: (v: number | null) => void;
  getSelRoad: () => [number, number] | null;
  setSelRoad: (v: [number, number] | null) => void;
  getMapGood: () => number;
  getMapZoom: () => number;
  setMapZoom: (v: number) => void;
  getMapCenter: () => WorldPoint;
  setMapCenter: (v: WorldPoint) => void;
  getRouteMode: () => string;
  getHistVer: () => number;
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
  warAt: (cityIdx: number) => any;
  activeWars: () => any[];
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
  getHoverCityInfo?: (cityIdx: number) => { line1: string; line2?: string } | null;
  getHoverRoadInfo?: (a: number, b: number) => { line1: string; line2?: string } | null;
  getHoverUnitInfo?: (kind: 'trip' | 'cv' | 'fleet' | 'npc', idx: number) => { line1: string; line2?: string } | null;
}

interface Palette {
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

const PAL: Record<'light' | 'dark', Palette> = {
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

export function createMapEngine(deps: MapRuntimeDeps) {
  const {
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
    HAN_SPOTS = [],
    SHIPS,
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
  } = deps;
  const PORTS_SET = new Set(PORTS);

  const E: any = {
    cv: null as HTMLCanvasElement | null,
    ctx: null as CanvasRenderingContext2D | null,
    wrap: null as HTMLElement | null,
    W: 0,
    H: 0,
    dpr: 1,
    ro: null as ResizeObserver | null,
    onWinResize: null as (() => void) | null,
    mini: null as HTMLCanvasElement | null,
    miniCtx: null as CanvasRenderingContext2D | null,
    miniBmp: null as HTMLCanvasElement | null,
    miniKey: '',
    baseBmp: null as HTMLCanvasElement | null,
    baseKey: '',
    baseCache: null as {
      key: string;
      s: number;
      ox: number;
      oy: number;
      w: number;
      h: number;
      dpr: number;
    } | null,
    lastDrawTs: 0,
    raf: 0,
    tmr: 0,
    resizeRaf: 0,
    lastTs: 0,
    dprCap: (() => {
      try {
        const v = Number(localStorage.getItem('kervan_dpr'));
        if (v >= 1.25 && v <= 2) return v;
      } catch (_) {
        // ignore storage errors
      }
      const isMobileTouch =
        typeof window !== 'undefined' &&
        ((navigator.maxTouchPoints || 0) > 0 || !!window.matchMedia?.('(pointer:coarse)').matches);
      if (isMobileTouch) return 1.5;
      return (navigator.hardwareConcurrency || 8) <= 4 ? 1.5 : 2;
    })(),
    ptrs: new Map<number, { x: number; y: number }>(),
    drag: null as any,
    pinch: null as any,
    pz: null as any,
    vx: 0,
    vy: 0,
    inertia: 0,
    inertiaT: 0,
    fly: null as any,
    moved: false,
    wheelT: 0,
    stateVer: 0,
    sig: '',
    labKey: '',
    lab: null as PlacedLabel[] | null,
    labS: 0,
    labStateVer: -1,
    markKey: '',
    markers: null as MarkerLayout[] | null,
    markersS: 0,
    markersLiveS: 0,
    markersStateVer: -1,
    screenMarkers: [] as ScreenMarker[],
    pri: new Uint8Array(512),
    pill: [] as ({ t: string; c: string } | null)[],
    mark: [] as string[],
    spec: [] as number[],
    order: [] as number[],
    path: [] as number[],
    pathSet: new Set<number>(),
    pathKey: '',
    altPath: [] as number[],
    altMode: 'safe' as 'safe' | 'fast',
    a: 0,
    dest: null as number | null,
    nbrs: new Set<number>(),
    minD: null as number[] | null,
    geo: null as any,
    theme: 'light' as 'light' | 'dark',
    hist: 0,
    textW: new Map<string, number>(),
    me: null as WorldPoint | null,
    hoverCity: null as number | null,
    hoverRoad: null as [number, number] | null,
    hoverUnit: null as { kind: 'trip' | 'cv' | 'fleet' | 'npc'; idx: number } | null,
    pinnedUnit: null as { kind: 'trip' | 'cv' | 'fleet' | 'npc'; idx: number } | null,
    trackUnit: null as { kind: 'trip' | 'cv' | 'fleet' | 'npc'; idx: number } | null,
    hoverXY: null as [number, number] | null,
    screenUnits: [] as { kind: 'trip' | 'cv' | 'fleet' | 'npc'; idx: number; sx: number; sy: number; r: number }[],
    weatherPool: null as WeatherParticle[] | null,
    weatherTs: 0,
    lastErr: '' as string,
    errUntil: 0,
    loggedErrs: new Set<string>(),
    disableBaseCache: false,
    disableMiniCache: false,
    baseBmpVerified: false,
    miniBmpVerified: false,
    baseBmpSoftware: false,
    miniBmpSoftware: false,
    warnedFallbacks: new Set<string>(),
  };

  function warnMapFallback(scope: string, msg: string) {
    if (!E.warnedFallbacks.has(scope)) {
      E.warnedFallbacks.add(scope);
      if (typeof console !== 'undefined' && console.warn) {
        console.warn(`[MapEngine:${scope}] ${msg}`);
      }
    }
  }

  function reportMapError(scope: string, err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const key = `${scope}:${msg}`;
    if (!E.loggedErrs.has(key)) {
      E.loggedErrs.add(key);
      if (typeof console !== 'undefined' && console.error) {
        console.error(`[MapEngine:${scope}]`, err);
      }
      E.lastErr = `${scope}: ${msg}`;
      E.errUntil = (typeof performance !== 'undefined' ? performance.now() : Date.now()) + 9000;
    }
  }

  function drawErrorBadge(ctx: CanvasRenderingContext2D, W: number) {
    const nowT = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!E.lastErr || nowT >= E.errUntil) return;
    ctx.save();
    ctx.font = '600 11px "Fira Sans",system-ui,sans-serif';
    const raw = `⚠ Harita uyarısı: ${E.lastErr}`;
    const maxW = Math.max(120, W - 28);
    let txt = raw;
    if (ctx.measureText(txt).width > maxW - 18) {
      while (txt.length > 16 && ctx.measureText(txt + '…').width > maxW - 18) {
        txt = txt.slice(0, -1);
      }
      txt += '…';
    }
    const bw = Math.min(maxW, ctx.measureText(txt).width + 18);
    const bx = Math.max(10, (W - bw) / 2);
    const by = 56;
    roundRect(ctx, bx, by, bw, 24, 6);
    ctx.fillStyle = 'rgba(122,28,22,.92)';
    ctx.fill();
    ctx.strokeStyle = '#f2c464';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#fff4dc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, bx + bw / 2, by + 12.5);
    ctx.restore();
  }

  let _mq: MediaQueryList | null = null;
  function themeNow(): 'light' | 'dark' {
    const r = document.documentElement;
    const t = r.getAttribute('data-theme');
    if (t === 'dark') return 'dark';
    if (t === 'light') return 'light';
    if (!_mq && typeof window.matchMedia === 'function') _mq = window.matchMedia('(prefers-color-scheme: dark)');
    return _mq && _mq.matches ? 'dark' : 'light';
  }
  const pal = (): Palette => PAL[E.theme as 'light' | 'dark'] || PAL.light;

  function buildGeo() {
    const P = (s: string) => new Path2D(s);
    const g: any = {};
    g.land = P(smoothLandPolyD(LAND_POLY));
    g.seas = [BLACK_SEA, CASPIAN_SEA, MARMARA_SEA, PERSIAN_GULF].map((p) => ({
      path: P(smoothPolyD(p)),
      bounds: computePolyBounds(p, 24),
    }));
    g.cyprus = { path: P(smoothPolyD(CYPRUS_POLY)), bounds: computePolyBounds(CYPRUS_POLY, 18) };
    g.aegean = AEGEAN_ISLS.map((p) => ({
      path: P(smoothPolyD(p)),
      bounds: computePolyBounds(p, 16),
    }));
    g.terrPoly = TERR.map((t) => ({
      path: t.isl ? P(smoothPolyD(t.pts)) : P(polyPtsD(t.pts)),
      bounds: computePolyBounds(t.pts, 18),
    }));
    g.rivers = RIVERS.map((r) => {
      const segStrs = buildTaperedRiverPaths(r);
      return {
        path: P(smoothRiverD(r)),
        segs: segStrs.map((d) => (d ? P(d) : null)),
        bounds: computePolyBounds(r, 18),
      };
    });
    g.lakes = lakes.map((p) => ({
      path: P(smoothPolyD(p)),
      bounds: computePolyBounds(p, 14),
    }));
    g.mtn = MTN.map((m, i) => ({ p: XYp(m[0], m[1]), sc: 0.86 + (i % 4) * 0.14 }));
    g.dunes = DESERT_DUNES.map(([lo, la], i) => ({
      p: XYp(lo, la),
      sc: 0.85 + (i % 3) * 0.16,
    }));
    g.xy = C.map((_, i) => deps.XY(i));

    const ix = (n: string) => C.findIndex((c) => c.n === n);
    const chains = SILK_CHAINS && SILK_CHAINS.length ? SILK_CHAINS : [SILK];
    const silkIdxSet = new Set<number>();
    const silkEdgeSet = new Set<string>();
    const silkPath = new Path2D();
    for (const chain of chains) {
      const idxChain = chain.map(ix).filter((i) => i >= 0);
      for (let i = 0; i < idxChain.length; i++) {
        const u = idxChain[i];
        silkIdxSet.add(u);
        const [ux, uy] = g.xy[u];
        if (i === 0) {
          silkPath.moveTo(ux, uy);
        } else {
          const prev = idxChain[i - 1];
          silkEdgeSet.add(Math.min(prev, u) + '-' + Math.max(prev, u));
          const lc = deps.landCtrl(prev, u);
          if (lc) silkPath.quadraticCurveTo(lc[0], lc[1], ux, uy);
          else silkPath.lineTo(ux, uy);
        }
      }
    }
    const silkIdx = [...silkIdxSet];
    g.silkIdx = silkIdx;
    g.silk = silkIdx.map((i) => g.xy[i]);
    g.silkEdgeSet = silkEdgeSet;
    g.silkPath = silkPath;

    g.hanSpots = HAN_SPOTS.filter(
      ([a, b]) => a >= 0 && a < C.length && b >= 0 && b < C.length,
    ).map(([a, b]) => {
      const [ax, ay] = g.xy[a];
      const [bx, by] = g.xy[b];
      const lc = deps.landCtrl(a, b);
      const cx = lc ? lc[0] : (ax + bx) * 0.5;
      const cy = lc ? lc[1] : (ay + by) * 0.5;
      return {
        a,
        b,
        mx: 0.25 * ax + 0.5 * cx + 0.25 * bx,
        my: 0.25 * ay + 0.5 * cy + 0.25 * by,
        ang: Math.atan2(by - ay, bx - ax),
      };
    });

    g.landE = LAND_E.map(([a, b]) => {
      const [x1, y1] = g.xy[a];
      const [x2, y2] = g.xy[b];
      const lc = deps.landCtrl(a, b);
      const pad = 28;
      const minX = Math.min(x1, x2, lc ? lc[0] : x1) - pad;
      const minY = Math.min(y1, y2, lc ? lc[1] : y1) - pad;
      const maxX = Math.max(x1, x2, lc ? lc[0] : x1) + pad;
      const maxY = Math.max(y1, y2, lc ? lc[1] : y1) + pad;
      const k = Math.min(a, b) + '-' + Math.max(a, b);
      return {
        a,
        b,
        lc,
        k,
        isSilk: silkEdgeSet.has(k),
        bounds: [minX, minY, maxX, maxY] as Bounds,
      };
    });
    g.seaE = SEA_E.map(([a, b]) => {
      const [x1, y1] = g.xy[a];
      const [x2, y2] = g.xy[b];
      const [cx, cy] = deps.seaCurveCtrl(a, b);
      const pad = 28;
      const bounds: Bounds = [
        Math.min(x1, x2, cx) - pad,
        Math.min(y1, y2, cy) - pad,
        Math.max(x1, x2, cx) + pad,
        Math.max(y1, y2, cy) + pad,
      ];
      return { a, b, cx, cy, k: Math.min(a, b) + '-' + Math.max(a, b), bounds };
    });

    g.realm = [
      ['SELÇUKLU DEVLETİ', 34.2, 39.42, 'seljuk', 0.22],
      ['İZNİK İMP.', 28.2, 39.25, 'nicaea', 0.14],
      ['LATİN İMP.', 27.2, 41.35, 'latin', 0.1],
      ['TRABZON', 40.35, 40.82, 'trebizond', 0.12],
      ['KİLİKYA', 34.85, 37.05, 'cilicia', 0],
      ['ARTUKLU', 39.8, 37.46, 'artuqid', 0],
      ['EYYUBİLER', 38.5, 34.4, 'ayyubid', 0.2],
      ['MISIR (EYYUBİ)', 28.2, 30.25, 'ayyubid', 0.16],
      ['KIBRIS KR.', 33.3, 34.45, 'cyprus', 0],
      ['GÜRCİSTAN', 44.2, 41.25, 'georgia', 0.12],
      ['KIPÇAK', 42.0, 46.6, 'kipchak', 0.2],
      ['RESÛLÎLER', 45.2, 15.5, 'rasulid', 0.14],
      ['UYÛNÎLER', 50.1, 24.4, 'uyunid', 0],
      ['UMMAN', 56.5, 22.2, 'oman', 0],
      ['ARAP KABİLELERİ', 45.2, 26.2, 'arab', 0.22],
      ['ABBASİLER', 45.1, 32.95, 'abbasid', 0.16],
      ['KUDÜS KR.', 34.6, 33.32, 'jerusalem', 0],
      ['HARZEMŞAHLAR', 48.0, 36.85, 'khwarazm', 0.24],
      ['ANTAKYA', 34.95, 35.92, 'antioch', 0],
      ['GİRİT', 24.9, 34.55, 'venice', 0],
      ['ATİNA D.', 23.3, 37.15, 'athens', 0],
      ['MOĞOL İMPARATORLUĞU', 97.0, 44.5, 'chagatai', 0.28],
      ['DELHİ SULTANLIĞI', 79.0, 28.5, 'delhi', 0.24],
      ['GUCERAT', 71.4, 23.3, 'gujarat', 0.12],
      ['RACİPUT', 76.5, 23.9, 'rajput', 0.12],
      ['YADAVA', 75.0, 18.2, 'yadava', 0.12],
      ['KAKATİYA', 80.5, 18.5, 'kakatiya', 0.12],
      ['TİBET', 89.5, 32.0, 'tibet', 0.18],
      ['ÇOLA', 77.8, 11.5, 'chola', 0.12],
      ['JİN HANEDANLIĞI', 113.5, 35.0, 'jin', 0.22],
      ['DOĞU XİA', 124.8, 41.6, 'eastern_xia', 0.12],
      ['GÜNEY SONG', 112.5, 28.0, 'song', 0.24],
      ['KİLVA SULTANLIĞI', 38.0, -7.8, 'kilwa', 0.18],
      ['MUVAHHİDLER', -4.2, 33.4, 'almohad', 0.2],
      ['HAFSÎLER', 9.2, 34.2, 'hafsid', 0.16],
      ['ENDÜLÜS', -4.2, 37.4, 'almohad', 0.14],
      ['KASTİLYA', -4.2, 40.8, 'castile', 0.14],
      ['PORTEKİZ', -8.2, 39.4, 'portugal', 0.12],
      ['ARAGON', 0.4, 41.2, 'aragon', 0.12],
      ['CENEVİZ', 8.2, 44.3, 'genoa', 0],
      ['FLORANSA', 11.2, 43.4, 'florence', 0],
      ['VENEDİK', 13.5, 45.1, 'venice', 0],
      ['PAPALIK', 12.8, 42.3, 'papal', 0],
      ['SİCİLYA', 15.2, 39.2, 'sicily', 0.12],
      ['MACARİSTAN', 19.8, 47.0, 'hungary', 0.16],
      ['BULGAR İMP.', 25.0, 43.2, 'bulgar', 0.14],
      ['EPİRUS', 21.2, 40.2, 'epirus', 0.1],
      ['SIRBİSTAN', 20.1, 43.3, 'serbia', 0.12],
      ['BOSNA', 17.9, 43.8, 'bosnia', 0],
      ['AHAYA', 22.1, 37.3, 'achaea', 0],
      ['RAGUSA', 17.9, 42.6, 'ragusa', 0],
    ].map(([t, lo, la, st, curve]) => ({ t, p: XYp(lo as number, la as number), st, curve: curve as number }));
    g.seaLbl = [
      ['K A R A D E N İ Z', 33.2, 43.4, 0, -0.22],
      ['A K D E N İ Z', 30.2, 34.45, 0, 0.2],
      ['H A Z A R', 51.2, 41.6, 0, 0.18],
      ['ADALAR DENİZİ', 25.15, 37.85, -72, 0],
      ['B A H R - İ   Z E N C', 52.0, -3.5, 0, 0.2],
      ['H İ N T   O K Y A N U S U', 64.0, 6.0, 0, 0.22],
      ['B E N G A L   K Ö R F E Z İ', 88.0, 14.0, 0, 0.18],
      ['G Ü N E Y   Ç İ N   D E N İ Z İ', 114.0, 15.0, 0, 0.2],
      ['D O Ğ U   Ç İ N   D E N İ Z İ', 126.0, 28.0, 0, 0.18],
      ['B Ü Y Ü K   O K Y A N U S', 132.0, 12.0, 0, 0.2],
      ['BATI AKDENİZ', 4.8, 39.3, 0, 0.16],
      ['ATLAS OKYANUSU', -9.4, 34.2, -80, 0],
    ].map(([t, lo, la, rot, curve]) => ({ t, p: XYp(lo as number, la as number), rot, curve: curve as number }));
    g.lakeLbl = [
      ['Aral Gölü', 59.8, 45.3],
      ['Urmiye G.', 45.4, 37.6],
      ['Hâmûn', 61.3, 31.1],
      ['Issık Göl', 77.2, 42.4],
      ['Lut G.', 35.4, 31.4],
    ].map(([t, lo, la]) => ({ t, p: XYp(lo as number, la as number), rot: 0 }));
    g.riverLbl = RIVER_LABELS.map(([t, lo, la, rot]) => ({ t, p: XYp(lo, la), rot }));
    g.ships = SHIPS.map(([lo, la], k) => ({ p: XYp(lo, la), f: k % 2 ? -1 : 1 }));

    const minD = new Array(C.length);
    for (let i = 0; i < C.length; i++) {
      let m = 1e9;
      for (let j = 0; j < C.length; j++) {
        if (i !== j) {
          const d = Math.hypot(g.xy[i][0] - g.xy[j][0], g.xy[i][1] - g.xy[j][1]);
          if (d < m) m = d;
        }
      }
      minD[i] = m;
    }
    E.minD = minD;
    E.geo = g;
  }

  const baseScale = () => fitScale(E.W, E.H);
  const scale = () => baseScale() * deps.getMapZoom();
  const zMin = () => zMinForViewport(E.W, E.H);

  function clampViewCenter() {
    if (!(E.W > 0 && E.H > 0)) return;
    const c = deps.getMapCenter();
    deps.setMapCenter(clampCenter(c[0], c[1], scale(), E.W, E.H));
  }

  const w2sNow = (x: number, y: number): [number, number] => {
    const c = deps.getMapCenter();
    return w2s(x, y, c[0], c[1], scale(), E.W, E.H);
  };
  const s2wNow = (x: number, y: number): [number, number] => {
    const c = deps.getMapCenter();
    return s2w(x, y, c[0], c[1], scale(), E.W, E.H);
  };

  function newCanvas(w: number, h: number) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  let _wavePat: HTMLCanvasElement | null = null;
  let _noiseTile: HTMLCanvasElement | null = null;
  function waveTile() {
    if (_wavePat) return _wavePat;
    const c = newCanvas(112, 48);
    const x = c.getContext('2d')!;
    x.strokeStyle = '#fff';
    x.lineWidth = 1.05;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(6, 13);
    x.quadraticCurveTo(16, 7, 26, 13);
    x.quadraticCurveTo(36, 19, 46, 13);
    x.moveTo(60, 35);
    x.quadraticCurveTo(70, 29, 80, 35);
    x.quadraticCurveTo(90, 41, 100, 35);
    x.stroke();
    x.lineWidth = 0.7;
    x.globalAlpha = 0.55;
    x.beginPath();
    x.moveTo(66, 11);
    x.quadraticCurveTo(76, 8, 86, 11);
    x.moveTo(14, 36);
    x.quadraticCurveTo(24, 33, 34, 36);
    x.stroke();
    _wavePat = c;
    return c;
  }
  function noiseTile() {
    if (_noiseTile) return _noiseTile;
    const c = newCanvas(128, 128);
    const x = c.getContext('2d')!;
    const d = x.createImageData(128, 128);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < d.data.length; i += 4) {
      const n = rnd();
      const v = (116 + n * 138) | 0;
      d.data[i] = Math.min(255, v + 6);
      d.data[i + 1] = v;
      d.data[i + 2] = Math.max(0, v - 10);
      d.data[i + 3] = Math.round(n * 24);
    }
    x.putImageData(d, 0, 0);
    // Subtle organic vellum fibers
    x.strokeStyle = 'rgba(138,104,54,0.06)';
    x.lineWidth = 0.8;
    for (let f = 0; f < 28; f++) {
      const fx = rnd() * 128;
      const fy = rnd() * 128;
      const ang = rnd() * TAU;
      const len = 6 + rnd() * 12;
      x.beginPath();
      x.moveTo(fx, fy);
      x.quadraticCurveTo(
        fx + Math.cos(ang + 0.3) * len * 0.5,
        fy + Math.sin(ang + 0.3) * len * 0.5,
        fx + Math.cos(ang) * len,
        fy + Math.sin(ang) * len,
      );
      x.stroke();
    }
    _noiseTile = c;
    return c;
  }

  const _patCache = new WeakMap<
    CanvasRenderingContext2D,
    { wave: CanvasPattern | null; noise: CanvasPattern | null }
  >();
  function getCtxPatterns(x: CanvasRenderingContext2D) {
    let entry = _patCache.get(x);
    if (!entry) {
      let wave: CanvasPattern | null = null;
      let noise: CanvasPattern | null = null;
      try {
        wave = x.createPattern(waveTile(), 'repeat');
      } catch (_) {
        wave = null;
      }
      try {
        noise = x.createPattern(noiseTile(), 'repeat');
      } catch (_) {
        noise = null;
      }
      entry = { wave, noise };
      _patCache.set(x, entry);
    }
    return entry;
  }

  const _muteC = new Map<string, string>();
  function parseHex(c: string): [number, number, number] {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c);
    return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [120, 120, 120];
  }
  function mute(c: string, dark: boolean) {
    const k = c + (dark ? 'd' : 'l');
    let v = _muteC.get(k);
    if (!v) {
      const [r, g, b] = parseHex(c);
      const m = dark ? [150, 140, 115] : [176, 142, 92];
      const t = 0.42;
      v = `rgb(${(r * (1 - t) + m[0] * t) | 0},${(g * (1 - t) + m[1] * t) | 0},${(b * (1 - t) + m[2] * t) | 0})`;
      _muteC.set(k, v);
    }
    return v;
  }

  function terrStates() {
    return TERR.map((t) => t.st).join(',') + '|' + (STATES.cyprus?.c || '');
  }

  function baseKeyNow() {
    const mg = deps.getMapGood();
    let econSig = '';
    if (mg === -6) {
      const S = deps.getState();
      const volObj = S?.vol || {};
      let sum = 0;
      for (const k in volObj) sum += Math.floor((volObj[k] || 0) / 30);
      econSig = String(sum);
    }
    return [
      E.theme,
      mg < 0 && mg !== -2 && mg !== -4 && mg !== -5 && mg !== -6 && mg !== -7 ? 'p' : mg,
      mg === -7 ? deps.ssnIdx() : econSig,
      E.hist,
    ].join('|');
  }

  function paintBase(
    x: CanvasRenderingContext2D,
    s: number,
    ox: number,
    oy: number,
    w: number,
    h: number,
    ratio: number,
    isMini = false,
  ) {
    if (!x || w <= 0 || h <= 0 || ratio <= 0) return;
    const P = pal();
    const g = E.geo;
    if (!g) return;
    const mg = deps.getMapGood();
    const mapBounds: Bounds = [16, 16, MAP_W - 16, MAP_H - 16];
    const viewBounds: Bounds = isMini
      ? mapBounds
      : [
          Math.max(-80, (-ox) / s - 24),
          Math.max(-80, (-oy) / s - 24),
          Math.min(MAP_W + 80, (w - ox) / s + 24),
          Math.min(MAP_H + 80, (h - oy) / s + 24),
        ];

    const pxW = Math.max(1, Math.ceil(w * ratio));
    const pxH = Math.max(1, Math.ceil(h * ratio));
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'source-over';
    x.clearRect(0, 0, pxW, pxH);

    // Seamless full-viewport sea base
    const sg = x.createLinearGradient(0, 0, 0, pxH);
    sg.addColorStop(0, P.seaTop);
    sg.addColorStop(0.5, P.seaMid);
    sg.addColorStop(1, P.seaBot);
    x.fillStyle = sg;
    x.fillRect(0, 0, pxW, pxH);

    const runStep = (stepName: string, fn: () => void) => {
      x.save();
      try {
        fn();
      } catch (err) {
        reportMapError(stepName, err);
      } finally {
        x.restore();
      }
    };

    // Sea wave pattern cached per rendering context & locked to world origin
    const pats = getCtxPatterns(x);
    const wavePat = pats.wave;
    if (wavePat) {
      runStep('sea-wave', () => {
        const ws = isMini ? ratio * 0.45 : ratio * clamp(s * 2.1, 0.72, 1.32);
        if (typeof DOMMatrix !== 'undefined' && typeof wavePat.setTransform === 'function') {
          wavePat.setTransform(new DOMMatrix([ws, 0, 0, ws, ox * ratio, oy * ratio]));
        }
        x.globalAlpha = E.theme === 'dark' ? 0.34 : 0.42;
        x.fillStyle = wavePat;
        x.fillRect(0, 0, pxW, pxH);
      });
    }

    const k = s * ratio;
    x.setTransform(k, 0, 0, k, ox * ratio, oy * ratio);
    const px = (v: number) => (v * ratio) / k;

    const frameX = 16;
    const frameY = 16;
    const frameW = MAP_W - 32;
    const frameH = MAP_H - 32;

    const tax = mg === -2;
    const dng = mg === -4;
    const ws = dng ? new Set(deps.activeWars().flatMap((wr: any) => [wr.a, wr.b])) : null;
    const dk = E.theme === 'dark';
    const fillFor = (st: string) =>
      tax
        ? deps.taxHeat(st)
        : dng && ws && ws.has(st)
          ? '#a8402a'
          : mute((STATES[st] || { c: '#888' }).c, dk);
    const opFor = (st: string) => (tax ? 0.48 : dng ? (ws && ws.has(st) ? 0.4 : 0.1) : P.tint);
    const geoM = mg === -5 || mg === -7;

    const lg = x.createRadialGradient(MAP_W * 0.45, MAP_H * 0.46, 60, MAP_W * 0.45, MAP_H * 0.46, MAP_W * 0.62);
    lg.addColorStop(0, P.landA);
    lg.addColorStop(0.62, P.landB);
    lg.addColorStop(1, P.landC);

    x.save();
    try {
      x.beginPath();
      x.rect(frameX, frameY, frameW, frameH);
      x.clip();

      // Outer coastal bathymetry & shoreline ripples around landmass & islands
      const strokeBathymetry = (path: Path2D, scaleMult = 1) => {
        if (isMini) {
          x.strokeStyle = P.bathy3;
          x.lineWidth = px(6 * scaleMult);
          x.stroke(path);
          return;
        }
        x.strokeStyle = P.bathy1;
        x.lineWidth = px(32 * scaleMult);
        x.stroke(path);
        x.strokeStyle = P.bathy2;
        x.lineWidth = px(18 * scaleMult);
        x.stroke(path);
        x.strokeStyle = P.bathy3;
        x.lineWidth = px(9 * scaleMult);
        x.stroke(path);
        x.strokeStyle = P.ripple;
        x.lineWidth = px(5.4 * scaleMult);
        x.setLineDash([px(10), px(4.5)]);
        x.stroke(path);
        x.setLineDash([]);
      };

      runStep('bathymetry', () => {
        x.lineJoin = 'round';
        x.lineCap = 'round';
        strokeBathymetry(g.land, 1);
        if (boundsIntersect(viewBounds, g.cyprus.bounds)) strokeBathymetry(g.cyprus.path, 0.72);
        for (let i = 0; i < TERR.length; i++) {
          if (TERR[i].isl && boundsIntersect(viewBounds, g.terrPoly[i].bounds)) {
            strokeBathymetry(g.terrPoly[i].path, 0.72);
          }
        }
        for (const q of g.aegean) {
          if (boundsIntersect(viewBounds, q.bounds)) strokeBathymetry(q.path, 0.65);
        }
      });

      // Core Landmass vellum fill
      runStep('land-fill', () => {
        x.fillStyle = lg;
        x.fill(g.land);
      });

      // Clip landmass grain, coastal stipple, territories, dunes, and climate to g.land
      runStep('land-interior', () => {
        x.clip(g.land);

        if (pats.noise) {
          runStep('land-noise', () => {
            const pt = pats.noise!;
            if (typeof DOMMatrix !== 'undefined' && typeof pt.setTransform === 'function') {
              pt.setTransform(new DOMMatrix([ratio * 0.9, 0, 0, ratio * 0.9, ox * ratio, oy * ratio]));
            }
            x.setTransform(1, 0, 0, 1, 0, 0);
            x.globalAlpha = E.theme === 'dark' ? 0.56 : 0.82;
            x.fillStyle = pt;
            x.fillRect(0, 0, pxW, pxH);
          });
        }

        // Delicate inner coastline stippling/hatching along land edge
        if (!isMini) {
          runStep('coast-stipple', () => {
            x.strokeStyle = P.coastStipple;
            x.lineWidth = px(6.5);
            x.globalAlpha = 0.28;
            x.stroke(g.land);
            x.lineWidth = px(3.8);
            x.globalAlpha = 0.62;
            x.setLineDash([px(0.9), px(2.6)]);
            x.stroke(g.land);
          });
        }

        // Political territories & zoom-aware historical atlas borders
        if (!geoM) {
          runStep('territories-fill', () => {
            for (let i = 0; i < TERR.length; i++) {
              const t = TERR[i];
              if (t.isl) continue;
              const tp = g.terrPoly[i];
              if (!boundsIntersect(viewBounds, tp.bounds)) continue;
              const col = fillFor(t.st);
              x.globalAlpha = opFor(t.st);
              x.fillStyle = col;
              x.fill(tp.path);

              // Soft inner territory tint band (hand-tinted historical atlas edge)
              if (!isMini) {
                x.save();
                try {
                  x.clip(tp.path);
                  x.strokeStyle = col;
                  x.globalAlpha = tax || dng ? 0.34 : 0.24;
                  x.lineWidth = px(s > 0.35 ? 10.5 : 7.5);
                  x.stroke(tp.path);
                } finally {
                  x.restore();
                }
              }
            }
          });

          runStep('territories-border', () => {
            if (!isMini) {
              x.strokeStyle = P.borderOuter;
              x.lineWidth = px(s > 0.35 ? 2.5 : 1.9);
              for (let i = 0; i < TERR.length; i++) {
                const t = TERR[i];
                if (t.isl) continue;
                const tp = g.terrPoly[i];
                if (!boundsIntersect(viewBounds, tp.bounds)) continue;
                x.stroke(tp.path);
              }
            }
            x.strokeStyle = P.border;
            x.lineWidth = px(s > 0.35 ? 1.35 : 1.05);
            x.setLineDash(s > 0.35 ? [px(9), px(3), px(1.6), px(3)] : [px(6), px(2.6), px(1.2), px(2.6)]);
            for (let i = 0; i < TERR.length; i++) {
              const t = TERR[i];
              if (t.isl) continue;
              const tp = g.terrPoly[i];
              if (!boundsIntersect(viewBounds, tp.bounds)) continue;
              x.stroke(tp.path);
            }
          });
        }

        // World-locked geographic latitude/longitude graticule across land
        if (!isMini) {
          runStep('graticule', () => {
            const grat = computeGraticuleTicks(viewBounds, s > 0.4 ? 5 : 10);
            x.strokeStyle = E.theme === 'dark' ? 'rgba(225,205,160,.10)' : 'rgba(92,64,34,.11)';
            x.lineWidth = px(0.75);
            x.setLineDash([px(3), px(5)]);
            for (const ln of grat.lons) {
              x.beginPath();
              x.moveTo(ln.x, frameY);
              x.lineTo(ln.x, frameY + frameH);
              x.stroke();
            }
            for (const lt of grat.lats) {
              x.beginPath();
              x.moveTo(frameX, lt.y);
              x.lineTo(frameX + frameW, lt.y);
              x.stroke();
            }
          });
        }

        // Wind-swept desert dunes & stipple patterns
        if (!isMini && s > 0.13) {
          runStep('dunes', () => {
            for (const dn of g.dunes) {
              const [dx, dy] = dn.p;
              const sc = dn.sc;
              if (
                dx < viewBounds[0] - 24 ||
                dx > viewBounds[2] + 24 ||
                dy < viewBounds[1] - 16 ||
                dy > viewBounds[3] + 16
              ) {
                continue;
              }
              x.strokeStyle = P.dune;
              x.lineWidth = px(1.05);
              x.beginPath();
              x.moveTo(dx - 13 * sc, dy);
              x.quadraticCurveTo(dx - 4 * sc, dy - 4.8 * sc, dx + 5 * sc, dy);
              x.quadraticCurveTo(dx + 11 * sc, dy + 4.2 * sc, dx + 17 * sc, dy - 0.5 * sc);
              x.stroke();

              x.strokeStyle = P.duneShade;
              x.lineWidth = px(0.8);
              x.beginPath();
              x.moveTo(dx - 7 * sc, dy + 4.5 * sc);
              x.quadraticCurveTo(dx + 1 * sc, dy + 1.5 * sc, dx + 9 * sc, dy + 4.8 * sc);
              x.stroke();

              if (s > 0.22) {
                x.fillStyle = P.duneShade;
                const dotR = px(0.75);
                for (let kDot = 0; kDot < 4; kDot++) {
                  const sx = dx - 6 * sc + kDot * 5.2 * sc;
                  const sy = dy + (kDot % 2 ? 7.2 : -3.2) * sc;
                  x.beginPath();
                  x.arc(sx, sy, dotR, 0, TAU);
                  x.fill();
                }
              }
            }
          });
        }

        // Climate mode overlay
        if (mg === -7) {
          runStep('climate', () => {
            const wi = deps.ssnIdx();
            for (const z of TZ) {
              const [x0, y0] = XYp(z[1], z[3]);
              const [x1, y1] = XYp(z[2], z[4]);
              const cx = (x0 + x1) / 2;
              const cy = (y0 + y1) / 2;
              const rx = Math.abs(x1 - x0) / 2;
              const ry = Math.abs(y1 - y0) / 2;
              if (rx < 1 || ry < 1) continue;
              const col =
                z[7] === 'mtn'
                  ? wi === 3
                    ? '236,240,246'
                    : '120,128,150'
                  : z[7] === 'des'
                    ? wi === 1
                      ? '226,150,40'
                      : '214,170,70'
                    : z[7] === 'plain'
                      ? '96,152,92'
                      : '176,158,96';
              const al = z[7] === 'mtn' && wi === 3 ? 0.62 : z[7] === 'des' && wi === 1 ? 0.52 : 0.4;
              x.save();
              try {
                x.translate(cx, cy);
                x.scale(1, ry / rx);
                const gr = x.createRadialGradient(0, 0, rx * 0.15, 0, 0, rx);
                gr.addColorStop(0, `rgba(${col},${al})`);
                gr.addColorStop(1, `rgba(${col},0)`);
                x.fillStyle = gr;
                x.beginPath();
                x.arc(0, 0, rx, 0, TAU);
                x.fill();
              } finally {
                x.restore();
              }
            }
          });
        }
      }); // end land clip

      // Primary coastline ink line
      runStep('coastline', () => {
        x.strokeStyle = P.coast;
        x.lineWidth = px(1.75);
        x.stroke(g.land);
      });

      // Internal seas with world-anchored gradient, waves, and inner coastal bathymetry
      runStep('internal-seas', () => {
        const internalSeaGrad = x.createLinearGradient(0, 0, 0, MAP_H);
        internalSeaGrad.addColorStop(0, P.seaTop);
        internalSeaGrad.addColorStop(0.5, P.seaMid);
        internalSeaGrad.addColorStop(1, P.seaBot);
        for (const q of g.seas) {
          if (!boundsIntersect(viewBounds, q.bounds)) continue;
          runStep('internal-sea', () => {
            x.save();
            try {
              x.clip(q.path);
              x.fillStyle = internalSeaGrad;
              x.fill(q.path);

              if (wavePat) {
                x.save();
                try {
                  x.setTransform(1, 0, 0, 1, 0, 0);
                  x.globalAlpha = E.theme === 'dark' ? 0.34 : 0.42;
                  x.fillStyle = wavePat;
                  x.fillRect(0, 0, pxW, pxH);
                } finally {
                  x.restore();
                }
              }

              // Inner sea coastal bathymetry & shoreline ripples
              x.strokeStyle = P.bathy1;
              x.lineWidth = px(28);
              x.stroke(q.path);
              x.strokeStyle = P.bathy2;
              x.lineWidth = px(16);
              x.stroke(q.path);
              x.strokeStyle = P.bathy3;
              x.lineWidth = px(8);
              x.stroke(q.path);
              if (!isMini) {
                x.strokeStyle = P.ripple;
                x.lineWidth = px(4.8);
                x.setLineDash([px(9), px(4.5)]);
                x.stroke(q.path);
                x.setLineDash([]);
              }
            } finally {
              x.restore();
            }

            if (!isMini) {
              x.save();
              try {
                x.strokeStyle = P.coastStipple;
                x.lineWidth = px(3.4);
                x.globalAlpha = 0.45;
                x.setLineDash([px(0.9), px(2.5)]);
                x.stroke(q.path);
              } finally {
                x.restore();
              }
            }

            x.strokeStyle = P.coast;
            x.lineWidth = px(1.55);
            x.stroke(q.path);
          });
        }
      });

      // Islands
      runStep('islands', () => {
        const drawIsl = (path: Path2D, bounds: Bounds, st: string) => {
          if (!boundsIntersect(viewBounds, bounds)) return;
          x.fillStyle = lg;
          x.fill(path);
          if (!geoM) {
            x.globalAlpha = opFor(st);
            x.fillStyle = fillFor(st);
            x.fill(path);
            if (!isMini) {
              x.save();
              try {
                x.clip(path);
                x.strokeStyle = fillFor(st);
                x.globalAlpha = 0.25;
                x.lineWidth = px(6);
                x.stroke(path);
              } finally {
                x.restore();
              }
            }
            x.globalAlpha = 1;
          }
          x.strokeStyle = P.coast;
          x.lineWidth = px(1.4);
          x.stroke(path);
        };
        drawIsl(g.cyprus.path, g.cyprus.bounds, 'cyprus');
        for (let i = 0; i < TERR.length; i++) {
          const t = TERR[i];
          if (t.isl) drawIsl(g.terrPoly[i].path, g.terrPoly[i].bounds, t.st);
        }
        for (const q of g.aegean) {
          if (!boundsIntersect(viewBounds, q.bounds)) continue;
          x.fillStyle = lg;
          x.fill(q.path);
          x.strokeStyle = P.coast;
          x.lineWidth = px(1.1);
          x.stroke(q.path);
        }
      });

      // Tapered rivers & lakes
      runStep('rivers-lakes', () => {
        x.lineCap = 'round';
        x.lineJoin = 'round';
        const glowW = geoM ? [2.9, 4.1, 5.3] : [2.1, 3.1, 4.1];
        const inkW = geoM ? [1.25, 2.0, 2.85] : [0.95, 1.5, 2.2];
        for (const r of g.rivers) {
          if (!boundsIntersect(viewBounds, r.bounds)) continue;
          const segs = r.segs;
          for (let si = 0; si < 3; si++) {
            if (!segs[si]) continue;
            x.strokeStyle = P.riverGlow;
            x.lineWidth = px(glowW[si]);
            x.stroke(segs[si]);
          }
          for (let si = 0; si < 3; si++) {
            if (!segs[si]) continue;
            x.strokeStyle = P.river;
            x.lineWidth = px(inkW[si]);
            x.stroke(segs[si]);
          }
        }
        for (const l of g.lakes) {
          if (!boundsIntersect(viewBounds, l.bounds)) continue;
          x.fillStyle = P.lake;
          x.fill(l.path);
          if (!isMini) {
            x.save();
            try {
              x.clip(l.path);
              x.strokeStyle = P.ripple;
              x.lineWidth = px(3.2);
              x.stroke(l.path);
            } finally {
              x.restore();
            }
          }
          x.strokeStyle = P.lakeLine;
          x.lineWidth = px(1.15);
          x.stroke(l.path);
        }
      });

      // Silk Road double-braided golden-ochre imperial spine
      if (!dng && g.silkPath) {
        runStep('silk-road', () => {
          x.lineCap = 'round';
          x.lineJoin = 'round';
          x.strokeStyle = P.silkAura;
          x.lineWidth = px(6.2);
          x.stroke(g.silkPath);
          x.strokeStyle = P.silkCase;
          x.lineWidth = px(3.4);
          x.stroke(g.silkPath);
          x.strokeStyle = P.silkGold;
          x.lineWidth = px(2.1);
          x.stroke(g.silkPath);
          x.strokeStyle = P.silkBraid;
          x.lineWidth = px(1.25);
          x.setLineDash([px(3.5), px(3.5)]);
          x.stroke(g.silkPath);
        });
      }

      // Trade roads (standard land roads & nautical sea lanes)
      if (!geoM) {
        runStep('trade-roads', () => {
          paintRoads(x, px, P, viewBounds);
        });
      }

      // Seljuk Caravanserai corridor monuments (HAN_SPOTS)
      if (!geoM && !isMini && s > 0.14 && g.hanSpots) {
        runStep('han-spots', () => {
          const hs = clamp(s * 4.4, 0.55, 0.95);
          for (const hSpot of g.hanSpots) {
            const { mx, my, ang } = hSpot;
            if (
              mx < viewBounds[0] - 20 ||
              mx > viewBounds[2] + 20 ||
              my < viewBounds[1] - 20 ||
              my > viewBounds[3] + 20
            ) {
              continue;
            }
            const u = hs / s;
            x.save();
            try {
              x.translate(mx, my);
              x.rotate(ang);
              x.scale(u, u);
              x.fillStyle = dk ? '#261f14' : '#f9efd4';
              x.strokeStyle = P.silkGold;
              x.lineWidth = px(1.2) / u;
              x.beginPath();
              x.moveTo(0, -4.6);
              x.lineTo(4.6, 0);
              x.lineTo(0, 4.6);
              x.lineTo(-4.6, 0);
              x.closePath();
              x.fill();
              x.stroke();
              x.fillStyle = dk ? '#e5b858' : '#8a5216';
              x.beginPath();
              x.arc(0, 0, 1.5, 0, TAU);
              x.fill();
            } finally {
              x.restore();
            }
          }
        });
      }

      // Layered historical hachured mountains
      if (!isMini && s > 0.075) {
        runStep('mountains', () => {
          const ms = clamp(s * 5.2, 0.52, 0.96) * (geoM ? 1.32 : 1);
          for (const m of g.mtn) {
            const [mx, my] = m.p;
            if (
              mx < viewBounds[0] - 32 ||
              mx > viewBounds[2] + 32 ||
              my < viewBounds[1] - 32 ||
              my > viewBounds[3] + 32
            ) {
              continue;
            }
            const u = (m.sc * ms) / s;
            x.save();
            try {
              x.translate(mx, my);
              x.scale(u, u);
              x.fillStyle = P.mtnShadow;
              x.beginPath();
              x.ellipse(1.2, 5.4, 9.6, 2.2, 0, 0, TAU);
              x.fill();

              x.globalAlpha = 0.85;
              x.fillStyle = P.mtnA;
              x.beginPath();
              x.moveTo(-9.5, 5);
              x.lineTo(0, -7.6);
              x.lineTo(1.2, 5);
              x.closePath();
              x.fill();

              x.fillStyle = P.mtnB;
              x.globalAlpha = 0.72;
              x.beginPath();
              x.moveTo(0, -7.6);
              x.lineTo(9.5, 5);
              x.lineTo(1.0, 5);
              x.closePath();
              x.fill();

              x.globalAlpha = 0.85;
              x.strokeStyle = P.mtnHachure;
              x.lineWidth = px(0.85) / u;
              x.beginPath();
              x.moveTo(0.8, -4.5);
              x.lineTo(3.6, 4.6);
              x.moveTo(2.4, -1.6);
              x.lineTo(5.6, 4.6);
              x.moveTo(4.2, 1.0);
              x.lineTo(7.4, 4.6);
              x.stroke();

              x.globalAlpha = 0.9;
              x.strokeStyle = P.mtnLine;
              x.lineWidth = px(1.1) / u;
              x.beginPath();
              x.moveTo(-9.5, 5);
              x.lineTo(0, -7.6);
              x.lineTo(9.5, 5);
              x.moveTo(0, -7.6);
              x.lineTo(1.0, 5);
              x.stroke();
            } finally {
              x.restore();
            }
          }
        });
      }
    } catch (err) {
      reportMapError('frame-clip', err);
    } finally {
      x.restore(); // end map frame clip
    }

    // Soft outer border shadow & ornate 1229 graduated atlas neatline frame
    runStep('neatline-frame', () => {
      x.fillStyle = P.outerTint;
      x.fillRect(-2000, -2000, MAP_W + 4000, frameY + 2000);
      x.fillRect(-2000, frameY + frameH, MAP_W + 4000, MAP_H + 2000 - (frameY + frameH));
      x.fillRect(-2000, frameY, frameX + 2000, frameH);
      x.fillRect(frameX + frameW, frameY, MAP_W + 2000 - (frameX + frameW), frameH);

      if (!isMini) {
        const band = px(5.2);
        const gratFrame = computeGraticuleTicks(mapBounds, 5);
        x.lineWidth = band;
        for (let i = 0; i < gratFrame.lons.length - 1; i++) {
          const x0 = clamp(gratFrame.lons[i].x, frameX, frameX + frameW);
          const x1 = clamp(gratFrame.lons[i + 1].x, frameX, frameX + frameW);
          if (x1 <= x0) continue;
          x.strokeStyle = i % 2 === 0 ? P.frameGold : P.frameInk;
          x.beginPath();
          x.moveTo(x0, frameY - band * 0.5);
          x.lineTo(x1, frameY - band * 0.5);
          x.moveTo(x0, frameY + frameH + band * 0.5);
          x.lineTo(x1, frameY + frameH + band * 0.5);
          x.stroke();
        }
        for (let i = 0; i < gratFrame.lats.length - 1; i++) {
          const y0 = clamp(gratFrame.lats[i].y, frameY, frameY + frameH);
          const y1 = clamp(gratFrame.lats[i + 1].y, frameY, frameY + frameH);
          if (y1 <= y0) continue;
          x.strokeStyle = i % 2 === 0 ? P.frameGold : P.frameInk;
          x.beginPath();
          x.moveTo(frameX - band * 0.5, y0);
          x.lineTo(frameX - band * 0.5, y1);
          x.moveTo(frameX + frameW + band * 0.5, y0);
          x.lineTo(frameX + frameW + band * 0.5, y1);
          x.stroke();
        }

        const showStep = s > 0.42 ? 5 : 10;
        x.font = `600 ${px(9.5)}px "Fira Sans",system-ui,sans-serif`;
        x.fillStyle = P.frameGold;
        x.textAlign = 'center';
        x.textBaseline = 'bottom';
        for (const ln of gratFrame.lons) {
          if (ln.deg % showStep !== 0 || ln.x < viewBounds[0] || ln.x > viewBounds[2]) continue;
          if (frameY >= viewBounds[1] && frameY <= viewBounds[3]) {
            x.fillText(ln.label, ln.x, frameY - band - px(2));
          }
        }
        x.textAlign = 'right';
        x.textBaseline = 'middle';
        for (const lt of gratFrame.lats) {
          if (lt.deg % showStep !== 0 || lt.y < viewBounds[1] || lt.y > viewBounds[3]) continue;
          if (frameX >= viewBounds[0] && frameX <= viewBounds[2]) {
            x.fillText(lt.label, frameX - band - px(3), lt.y);
          }
        }

        x.strokeStyle = P.frameGold;
        x.lineWidth = px(1.6);
        x.strokeRect(frameX, frameY, frameW, frameH);
        x.strokeStyle = P.frameGold;
        x.lineWidth = px(1.2);
        x.strokeRect(frameX - band, frameY - band, frameW + band * 2, frameH + band * 2);
      } else {
        x.strokeStyle = P.frameGold;
        x.lineWidth = px(1.4);
        x.strokeRect(frameX, frameY, frameW, frameH);
      }
    });

    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalAlpha = 1;
  }

  function paintRoads(
    x: CanvasRenderingContext2D,
    px: (v: number) => number,
    P: Palette,
    viewBounds: Bounds,
  ) {
    const g = E.geo;
    const mg = deps.getMapGood();
    const dng = mg === -4;
    const econ = mg === -6;
    const S = deps.getState();
    const dk = E.theme === 'dark';
    const riskCol = (r: number) => (r >= 0.22 ? '#b23a2a' : r >= 0.12 ? '#c98a2a' : '#4f8a5e');

    for (const e of g.landE) {
      if (!boundsIntersect(viewBounds, e.bounds)) continue;
      if (!dng && !econ && e.isSilk) continue; // Braided Silk Road spline renders these cleanly
      const [x1, y1] = g.xy[e.a];
      const [x2, y2] = g.xy[e.b];
      if (dng) {
        const r = deps.edgeRisk(e.a, e.b);
        const war = deps.isWarEdge(e.a, e.b);
        x.strokeStyle = war ? '#a8281c' : riskCol(r);
        x.globalAlpha = war || r >= 0.22 ? 0.95 : 0.8;
        x.lineWidth = px(war || r >= 0.22 ? 3 : 2.2);
        x.setLineDash(war ? [px(8), px(3)] : [px(5), px(4)]);
        x.beginPath();
        x.moveTo(x1, y1);
        if (e.lc) x.quadraticCurveTo(e.lc[0], e.lc[1], x2, y2);
        else x.lineTo(x2, y2);
        x.stroke();
      } else if (econ) {
        const volScore =
          deps.lv(e.a) +
          deps.lv(e.b) +
          ((S.ks?.[e.a] || 0) + (S.ks?.[e.b] || 0)) * 1.4 +
          (e.isSilk ? 2 : 0) +
          (((S.vol?.[e.a] || 0) + (S.vol?.[e.b] || 0)) / 90);
        if (volScore >= 1.5) {
          x.beginPath();
          x.moveTo(x1, y1);
          if (e.lc) x.quadraticCurveTo(e.lc[0], e.lc[1], x2, y2);
          else x.lineTo(x2, y2);
          x.setLineDash([]);
          x.strokeStyle = dk ? 'rgba(84,184,132,.24)' : 'rgba(42,138,94,.20)';
          x.globalAlpha = clamp(0.45 + volScore * 0.08, 0.45, 0.92);
          x.lineWidth = px(clamp(2.8 + volScore * 0.55, 3.0, 6.8));
          x.stroke();
          x.strokeStyle = volScore >= 4.5 ? '#e5b84b' : dk ? '#5ec290' : '#2d7a56';
          x.globalAlpha = clamp(0.55 + volScore * 0.08, 0.55, 0.96);
          x.lineWidth = px(clamp(1.5 + volScore * 0.3, 1.6, 3.6));
          x.stroke();
        } else if (!e.isSilk) {
          x.beginPath();
          x.moveTo(x1, y1);
          if (e.lc) x.quadraticCurveTo(e.lc[0], e.lc[1], x2, y2);
          else x.lineTo(x2, y2);
          x.strokeStyle = P.roadL;
          x.globalAlpha = 0.55;
          x.lineWidth = px(1.0);
          x.setLineDash([px(4), px(4)]);
          x.stroke();
        }
      } else {
        x.beginPath();
        x.moveTo(x1, y1);
        if (e.lc) x.quadraticCurveTo(e.lc[0], e.lc[1], x2, y2);
        else x.lineTo(x2, y2);
        x.strokeStyle = P.roadCase;
        x.globalAlpha = 0.75;
        x.lineWidth = px(2.3);
        x.setLineDash([]);
        x.stroke();
        x.strokeStyle = P.roadL;
        x.globalAlpha = 1;
        x.lineWidth = px(1.2);
        x.setLineDash([px(4.2), px(3.8)]);
        x.stroke();
      }
    }

    for (const e of g.seaE) {
      if (!boundsIntersect(viewBounds, e.bounds)) continue;
      const [x1, y1] = g.xy[e.a];
      const [x2, y2] = g.xy[e.b];
      if (dng) {
        const r = deps.edgeRisk(e.a, e.b);
        const war = deps.isWarEdge(e.a, e.b);
        x.strokeStyle = war || r >= 0.22 ? '#b23a2a' : r >= 0.12 ? '#c98a2a' : '#4f8a5e';
        x.globalAlpha = 0.9;
        x.lineWidth = px(war || r >= 0.22 ? 3 : 2.2);
        x.setLineDash([px(3.5), px(4.5)]);
      } else if (econ) {
        const seaVol = deps.lv(e.a) + deps.lv(e.b) + ((S.ports?.[e.a] || 0) + (S.ports?.[e.b] || 0)) * 1.5;
        x.strokeStyle = seaVol >= 2 ? (dk ? '#76d4dc' : '#0b7a84') : P.roadS;
        x.globalAlpha = seaVol >= 2 ? 0.92 : 0.62;
        x.lineWidth = px(seaVol >= 2 ? clamp(1.8 + seaVol * 0.35, 2.0, 3.6) : 1.1);
        x.setLineDash([px(7.5), px(3.2), px(1.2), px(3.2)]);
      } else {
        // Fine nautical compass-line dashes for sea lanes
        x.strokeStyle = P.roadS;
        x.globalAlpha = 0.92;
        x.lineWidth = px(1.25);
        x.setLineDash([px(7.5), px(3.2), px(1.2), px(3.2)]);
      }
      x.beginPath();
      x.moveTo(x1, y1);
      x.quadraticCurveTo(e.cx, e.cy, x2, y2);
      x.stroke();
    }
    x.setLineDash([]);
    x.globalAlpha = 1;
  }

  // ---------- Etiket ve işaret yerleşimi ----------
  function invalidateLabels() {
    E.labKey = '';
    E.markKey = '';
    E.markersStateVer = -1;
    E.labStateVer = -1;
  }
  function refreshFonts() {
    E.textW.clear();
    invalidateLabels();
    request();
  }
  function textWidth(ctx: CanvasRenderingContext2D, font: string, t: string): number {
    const k = font + '|' + t;
    let w = E.textW.get(k);
    if (w === undefined) {
      ctx.font = font;
      w = ctx.measureText(t).width;
      E.textW.set(k, w);
      if (E.textW.size > 3000) E.textW.clear();
    }
    return w;
  }

  function isMajorCity(i: number) {
    const S = deps.getState();
    const sel = deps.getSel();
    const c = C[i];
    return (
      i === 0 ||
      i === S.at ||
      i === sel ||
      E.pri[i] <= 1 ||
      CAPS.has(c.n) ||
      MAJOR_HUBS.has(c.n) ||
      !!E.pill[i] ||
      E.nbrs.has(i) ||
      (S.trip && S.trip.path && S.trip.path.includes(i)) ||
      (E.pathSet && E.pathSet.has(i))
    );
  }

  function syncState() {
    const S = deps.getState();
    const sel = deps.getSel();
    const mg = deps.getMapGood();
    const T = S.trip;
    const a = T ? T.from : S.at;
    const dest = T ? T.to : sel;
    const evs = (S.ev || []).filter((e: any) => e.until >= deps.day());
    const mode = deps.getRouteMode();
    const path =
      T
        ? T.path
        : dest !== null && dest !== undefined && dest !== a
          ? deps.findPath(a, dest, true, mode).path
          : [];
    const altMode = mode === 'safe' ? 'fast' : 'safe';
    const altRaw =
      !T && dest !== null && dest !== undefined && dest !== a
        ? deps.findPath(a, dest, true, altMode).path
        : [];
    E.path = path;
    E.pathSet = new Set(path);
    E.pathKey = path.join(',');
    E.altMode = altMode;
    E.altPath = altRaw.length > 1 && altRaw.join(',') !== E.pathKey ? altRaw : [];
    E.a = a;
    E.dest = dest;
    const adjA = (ADJ as any)[a] || [];
    E.nbrs = new Set(T ? [] : adjA.map((e: any) => e.to));
    const dng = mg === -4;
    E.pill = new Array(C.length).fill(null);
    E.mark = new Array(C.length).fill('');

    for (let i = 0; i < C.length; i++) {
      const c = C[i];
      const hasEv = evs.some((e: any) => e.c === i);
      const hasWk = S.wk && !S.wk.done && S.wk.c === i;
      const han = (S.ks && S.ks[i]) || 0;
      let pri = 3;
      if (CAPS.has(c.n) || i === 0) pri = 2;
      if (MAJOR_HUBS.has(c.n)) pri = Math.min(pri, 2);
      if (han > 0 || hasEv || hasWk || deps.isFair(i)) pri = Math.min(pri, 2);
      let pill: { t: string; c: string } | null = null;
      if (mg >= 0) {
        const sn = (S.seen || {})[i + '-' + mg];
        const val = i === S.at ? deps.sp(i, mg) : sn ? sn.p : null;
        if (val !== null) {
          const diff = S.inv[mg] > 0 ? Math.round(val - S.avg[mg]) : 0;
          const hi = S.inv[mg] > 0 ? diff > 0 : val > G[mg][2];
          pill = { t: S.inv[mg] > 0 ? `${val} (${diff >= 0 ? '+' : ''}${diff})` : `${val}`, c: hi ? C_GOOD : C_BAD };
          pri = Math.min(pri, 2);
        }
      } else if (mg === -3) {
        const rd = deps.cityRadarInfo(i);
        if (rd) {
          pill = { t: rd.txt, c: rd.kind === 'profit' ? C_GOOD : C_WARM };
          pri = Math.min(pri, 1);
        }
      } else if (dng) {
        const adjI = (ADJ as any)[i] || [];
        const mr = adjI.length ? Math.max(...adjI.map((e: any) => deps.edgeRisk(i, e.to))) : 0;
        const war = !!deps.warAt(i);
        const pirate = PORTS.includes(i) && adjI.some((e: any) => e.sea && deps.edgeRisk(i, e.to) >= 0.14);
        if (war || pirate || mr >= 0.22 || i === a || E.nbrs.has(i)) {
          pill = {
            t: `${war ? '⚔' : pirate ? '☠' : '!'} %${Math.round(mr * 100)}`,
            c: war || mr >= 0.22 ? C_HOT : mr >= 0.12 ? C_WARM : C_GOOD,
          };
          if (war || pirate || mr >= 0.22) pri = Math.min(pri, 2);
        }
      } else if (mg === -6) {
        const L = deps.lv(i);
        const vol = Math.round((S.vol && S.vol[i]) || 0);
        if (L > 0 || vol >= 25) {
          pill = {
            t: L > 0 ? `R${L} · ${vol}` : `${vol} h`,
            c: L >= 3 ? C_GOOD : L >= 1 ? C_WARM : '#4b686a',
          };
          if (L >= 2 || vol >= 80) pri = Math.min(pri, 2);
        }
      } else if (mg === -8) {
        const icList: string[] = [];
        if (S.iqta && S.iqta[i] > 0) icList.push('📜');
        if (S.ports && S.ports[i] > 0) icList.push('⚓');
        if (S.wh && S.wh[i] && S.wh[i].lv > 0) icList.push('📦');
        if (Array.isArray(S.props) && S.props.some((p: any) => p && p.c === i)) icList.push('🏪');
        if (Array.isArray(S.ws) && S.ws.some((w: any) => w && w.c === i)) icList.push('🏭');
        if (Array.isArray(S.agents) && S.agents.some((a: any) => a && a.c === i)) icList.push('🤖');
        if (han > 0) icList.push('★');
        if (icList.length) {
          pill = { t: icList.join(''), c: C_GOOD };
          pri = Math.min(pri, 1);
        }
      }
      if (E.nbrs.has(i)) pri = Math.min(pri, 2);
      if (i === a && !T) pri = 0;
      if (i === sel && !T) pri = Math.min(pri, 1);
      E.pri[i] = pri;
      E.pill[i] = pill;
      E.mark[i] = (han ? ' ' + '★'.repeat(han) : '') + (hasWk ? ' ⚑' : hasEv ? ' !' : '') + (deps.isFair(i) ? ' ✦' : '');
    }

    E.order = Array.from({ length: C.length }, (_, k) => k).sort((p, q) => E.pri[q] - E.pri[p] || p - q);
    const sig =
      Array.prototype.join.call(E.pri.subarray(0, C.length), '') +
      '|' +
      E.pill.map((p: any) => (p ? p.t + p.c : '')).join(';') +
      '|' +
      E.mark.join(';') +
      '|' +
      mg +
      '|' +
      (T ? 1 : 0) +
      '|' +
      (sel ?? '');
    if (sig !== E.sig) {
      E.sig = sig;
      E.stateVer++;
      invalidateLabels();
    }

    const spec = new Set<number>();
    if (!T) spec.add(a);
    if (dest !== null && dest !== undefined && dest !== a) spec.add(dest);
    if (!T && sel !== null && sel !== undefined) spec.add(sel);
    path.forEach((i: number) => spec.add(i));
    E.spec = [...spec].filter((i) => i >= 0 && i < C.length);
  }

  const isZoomingNow = () =>
    !!(E.pinch || E.pz || E.fly || performance.now() - E.wheelT < 180);

  function ensureMarkers(s: number): MarkerLayout[] {
    const zooming = isZoomingNow();
    if (
      zooming &&
      E.markers &&
      E.markersStateVer === E.stateVer &&
      E.markersS > 0 &&
      s / E.markersS >= 0.72 &&
      s / E.markersS <= 1.4
    ) {
      if (s !== E.markersLiveS) {
        const xy = E.geo.xy;
        for (let i = 0; i < E.markers.length; i++) {
          const m = E.markers[i];
          m.wsx = xy[i][0] * s + m.nudgeX;
          m.wsy = xy[i][1] * s + m.nudgeY;
        }
        E.markersLiveS = s;
      }
      return E.markers;
    }

    const key = (zooming ? 'z' + Math.round(Math.log2(Math.max(0.01, s)) * 3) : Math.round(s * 500)) + '|' + E.stateVer;
    if (E.markKey === key && E.markers) {
      if (s !== E.markersLiveS) {
        const xy = E.geo.xy;
        for (let i = 0; i < E.markers.length; i++) {
          const m = E.markers[i];
          m.wsx = xy[i][0] * s + m.nudgeX;
          m.wsy = xy[i][1] * s + m.nudgeY;
        }
        E.markersLiveS = s;
      }
      return E.markers;
    }
    const S = deps.getState();
    const meta: MarkerMeta[] = new Array(C.length);
    for (let i = 0; i < C.length; i++) {
      meta[i] = {
        isRoot: i === 0,
        isCap: i === 0 || CAPS.has(C[i].n),
        isHub: MAJOR_HUBS.has(C[i].n),
        isPort: PORTS_SET.has(i),
        hanLv: (S.ks && S.ks[i]) || 0,
        pri: E.pri[i],
      };
    }
    E.markers = computeMarkerPositions(E.geo.xy, meta, s);
    E.markKey = key;
    E.markersS = s;
    E.markersLiveS = s;
    E.markersStateVer = E.stateVer;
    return E.markers;
  }

  function ensureLabels(ctx: CanvasRenderingContext2D, s: number): PlacedLabel[] {
    const zooming = isZoomingNow();
    if (
      zooming &&
      E.lab &&
      E.labStateVer === E.stateVer &&
      E.labS > 0 &&
      s / E.labS >= 0.72 &&
      s / E.labS <= 1.4
    ) {
      return E.lab;
    }
    const key = (zooming ? 'z' + Math.round(Math.log2(Math.max(0.01, s)) * 3) : Math.round(s * 500)) + '|' + E.stateVer;
    if (E.labKey === key && E.lab) return E.lab;
    const markers = ensureMarkers(s);
    const sel = deps.getSel();
    const S = deps.getState();
    const specs: LabelSpec[] = new Array(C.length);
    for (let i = 0; i < C.length; i++) {
      const pri = E.pri[i];
      const c = C[i];
      const txt = c.n + (E.mark[i] || '');
      const pill = E.pill[i];
      specs[i] = {
        pri,
        txt,
        textWidthPx: textWidth(ctx, pri <= 1 ? LBL_FONT_B : LBL_FONT, txt),
        pillText: pill ? pill.t : null,
        pillWidthPx: pill ? textWidth(ctx, PILL_FONT, pill.t) : 0,
        lbHint: c.lb || [12, 4, 'start'],
        isMajor: isMajorCity(i),
        isSelected: (i === S.at && !S.trip) || i === sel || i === E.dest,
        minWorldDist: E.minD ? E.minD[i] : 200,
      };
    }
    E.lab = computeLabelLayout(markers, specs, s);
    E.labKey = key;
    E.labS = s;
    E.labStateVer = E.stateVer;
    return E.lab;
  }

  function drawSeasonTint(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const k = deps.ssnIdx();
    const col = [
      'rgba(130,170,110,.035)',
      'rgba(214,176,90,.04)',
      'rgba(190,120,60,.045)',
      'rgba(170,195,215,.06)',
    ][k];
    if (!col) return;
    ctx.fillStyle = col;
    ctx.fillRect(0, 0, w, h);
  }

  function drawShips(
    ctx: CanvasRenderingContext2D,
    s: number,
    vx: (x: number) => number,
    vy: (y: number) => number,
    W: number,
    H: number,
    now: number,
  ) {
    if (s <= 0.2) return;
    ctx.globalAlpha = 0.62;
    let idx = 0;
    for (const sh of E.geo.ships) {
      const bob = Math.sin(now / 850 + idx * 1.4) * 1.4;
      const sway = Math.cos(now / 1200 + idx) * 1.2;
      idx++;
      const X = vx(sh.p[0]) + sway;
      const Y = vy(sh.p[1]) + bob;
      if (X < -20 || X > W + 20 || Y < -20 || Y > H + 20) continue;
      ctx.save();
      ctx.translate(X, Y);
      // Subtle wake ripple behind vessel
      ctx.strokeStyle = 'rgba(255,250,235,.42)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-10 * sh.f, 5.5);
      ctx.quadraticCurveTo(-4 * sh.f, 7, 2 * sh.f, 5.5);
      ctx.stroke();

      ctx.scale(sh.f * 0.92, 0.92);
      ctx.fillStyle = '#6b4a1e';
      ctx.beginPath();
      ctx.moveTo(-7, 1);
      ctx.lineTo(7, 1);
      ctx.lineTo(5, 5);
      ctx.lineTo(-5, 5);
      ctx.fill();
      ctx.fillStyle = '#faf0d7';
      ctx.beginPath();
      ctx.moveTo(0, 1);
      ctx.lineTo(0, -9);
      ctx.lineTo(6, -2);
      ctx.lineTo(0, -2);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawSpacedArcText(
    ctx: CanvasRenderingContext2D,
    text: string,
    cx: number,
    cy: number,
    curve: number,
    spacePx: number,
    strokeHalo: boolean,
  ): [number, number, number, number] {
    const chars = Array.from(text);
    const widths = chars.map((ch) => ctx.measureText(ch).width);
    const totalW = widths.reduce((a, b) => a + b, 0) + Math.max(0, chars.length - 1) * spacePx;
    const halfW = totalW * 0.5;
    const fs = parseFloat((/\b(\d+(?:\.\d+)?)px/.exec(ctx.font) || ['', '14'])[1]) || 14;

    if (Math.abs(curve) < 0.02 || chars.length < 3 || totalW < 18) {
      let x = cx - halfW;
      for (let i = 0; i < chars.length; i++) {
        const w = widths[i];
        const mx = x + w * 0.5;
        if (strokeHalo) ctx.strokeText(chars[i], mx, cy);
        ctx.fillText(chars[i], mx, cy);
        x += w + spacePx;
      }
      return [cx - halfW, cy - fs * 0.55, cx + halfW, cy + fs * 0.55];
    }

    const absC = Math.min(0.42, Math.abs(curve));
    const R = Math.max(115, totalW / absC);
    const sag = R * (1 - Math.cos(halfW / R));

    let curPos = -halfW;
    for (let i = 0; i < chars.length; i++) {
      const w = widths[i];
      const midArc = curPos + w * 0.5;
      const theta = midArc / R;
      ctx.save();
      if (curve > 0) {
        // Gentle upward arch
        const ang = -Math.PI / 2 + theta;
        ctx.translate(cx + Math.cos(ang) * R, cy + R + Math.sin(ang) * R);
        ctx.rotate(theta);
      } else {
        // Gentle downward basin curve (for seas)
        const ang = Math.PI / 2 - theta;
        ctx.translate(cx + Math.cos(ang) * R, cy - R + Math.sin(ang) * R);
        ctx.rotate(-theta);
      }
      if (strokeHalo) ctx.strokeText(chars[i], 0, 0);
      ctx.fillText(chars[i], 0, 0);
      ctx.restore();
      curPos += w + spacePx;
    }

    return curve > 0
      ? [cx - halfW, cy - fs * 0.55, cx + halfW, cy + sag + fs * 0.55]
      : [cx - halfW, cy - sag - fs * 0.55, cx + halfW, cy + fs * 0.55];
  }

  function drawWorldLabels(
    ctx: CanvasRenderingContext2D,
    s: number,
    vx: (x: number) => number,
    vy: (y: number) => number,
    W: number,
    H: number,
  ) {
    const g = E.geo;
    const P = pal();
    const mg = deps.getMapGood();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';

    ctx.fillStyle = P.seaLbl;
    for (const l of g.seaLbl) {
      const X = vx(l.p[0]);
      const Y = vy(l.p[1]);
      if (X < -240 || X > W + 240 || Y < -220 || Y > H + 220) continue;
      const sfs =
        l.t === 'ADALAR DENİZİ' || l.t === 'BATI AKDENİZ' || l.t === 'ATLAS OKYANUSU'
          ? clamp(s * 38, 9, 17)
          : clamp(s * 60, 11, 29);
      ctx.font = `italic 400 ${sfs}px Cardo,Georgia,serif`;
      ctx.save();
      ctx.translate(X, Y);
      if (l.rot) ctx.rotate(l.rot * DEG);
      drawSpacedArcText(ctx, l.t, 0, 0, l.curve || 0, sfs * 0.08, false);
      ctx.restore();
    }

    if (s > 0.28) {
      const rfs = clamp(s * 29, 10, 14.5);
      ctx.font = `italic 400 ${rfs}px Cardo,Georgia,serif`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = P.realmHalo;
      ctx.fillStyle = E.theme === 'dark' ? '#9ec6d4' : '#3d6373';
      for (const l of g.riverLbl.concat(g.lakeLbl)) {
        const X = vx(l.p[0]);
        const Y = vy(l.p[1]);
        if (X < -70 || X > W + 70 || Y < -40 || Y > H + 40) continue;
        ctx.save();
        ctx.translate(X, Y);
        if (l.rot) ctx.rotate(l.rot * DEG);
        ctx.strokeText(l.t, 0, 0);
        ctx.fillText(l.t, 0, 0);
        ctx.restore();
      }
    }

    const alpha = s > 0.42 ? clamp(0.84 - (s - 0.42) * 1.9, 0, 0.84) : 0.84;
    if (alpha >= 0.05 && mg !== -5 && mg !== -7) {
      const markers = ensureMarkers(s);
      const lab = ensureLabels(ctx, s);
      const ox = vx(0);
      const oy = vy(0);

      // Build obstacle boxes from visible city labels and markers so realm watermarks never collide with city names
      const cityObs: [number, number, number, number][] = [];
      for (let i = 0; i < C.length; i++) {
        const m = markers[i];
        const mx = m.wsx + ox;
        const my = m.wsy + oy;
        if (mx < -180 || mx > W + 180 || my < -80 || my > H + 80) continue;
        const mr = m.r + 2;
        cityObs.push([mx - mr, my - mr, mx + mr, my + mr]);
        const L = lab[i];
        if (L && L.show) {
          cityObs.push([mx + L.dx - 3, my + L.dy - 2, mx + L.dx + L.fullW + 3, my + L.dy + L.fullH + 2]);
        }
      }

      const fs = clamp(s * 50, 10, 20);
      const spc = fs * 0.17;
      ctx.font = `400 ${fs}px Cardo,Georgia,serif`;
      ctx.lineWidth = Math.max(2.6, fs * 0.22);
      ctx.strokeStyle = P.realmHalo;
      ctx.fillStyle = P.realmInk;

      const placed: [number, number, number, number][] = [];
      const hitsBox = (a: [number, number, number, number], list: [number, number, number, number][]) =>
        list.some((p) => a[0] < p[2] && a[2] > p[0] && a[1] < p[3] && a[3] > p[1]);

      for (const r of g.realm) {
        const st = deps.cur(r.st);
        const def = STATES[st];
        if (!def) continue;
        let t = String(r.t);
        if (st !== r.st || (ORIG.st[st] && def.sn !== ORIG.st[st].sn)) {
          t = String(def.sn).toLocaleUpperCase('tr-TR');
        }
        if (mg === -2 && TAXS[st]) t += ' %' + Math.round(deps.taxSt(st) * 100);

        const X = vx(r.p[0]);
        const Y = vy(r.p[1]);
        const chars = Array.from(t);
        const w = chars.reduce((acc: number, ch: string) => acc + ctx.measureText(ch).width, 0) + Math.max(0, chars.length - 1) * spc;
        if (X + w / 2 < 0 || X - w / 2 > W || Y < -40 || Y > H + 40) continue;

        const yOffsets = [0, -fs * 1.45, fs * 1.45, -fs * 2.4, fs * 2.4];
        let chosenY: number | null = null;
        let chosenBox: [number, number, number, number] | null = null;
        for (const dy of yOffsets) {
          const yy = Y + dy;
          const sag = r.curve ? Math.min(10, (w * Math.abs(r.curve)) / 8) : 0;
          const box: [number, number, number, number] = [
            X - w / 2 - 4,
            yy - fs * 0.6 - (r.curve < 0 ? sag : 0),
            X + w / 2 + 4,
            yy + fs * 0.6 + (r.curve > 0 ? sag : 0),
          ];
          if (!hitsBox(box, placed) && !hitsBox(box, cityObs)) {
            chosenY = yy;
            chosenBox = box;
            break;
          }
        }
        if (chosenY === null || !chosenBox) continue;
        placed.push(chosenBox);
        ctx.globalAlpha = alpha;
        drawSpacedArcText(ctx, t, X, chosenY, r.curve || 0, spc, true);
      }
    }
    ctx.globalAlpha = 1;
  }

  function seljukStar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    fill: string,
    stroke?: string,
  ) {
    // Classic 8-pointed Seljuk star (Rub el Hizb)
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = fill;
    for (let pass = 0; pass < 2; pass++) {
      ctx.save();
      if (pass === 1) ctx.rotate(Math.PI / 4);
      const side = r * 1.38;
      ctx.beginPath();
      ctx.rect(-side * 0.5, -side * 0.5, side, side);
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function polygonPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, sides: number, rot = 0) {
    ctx.beginPath();
    for (let k = 0; k < sides; k++) {
      const a = rot + (k * TAU) / sides;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function markerBody(
    ctx: CanvasRenderingContext2D,
    i: number,
    X: number,
    Y: number,
    rr: number,
    stc: string,
    mode: number,
  ) {
    const isRoot = i === 0;
    const cap = isRoot || CAPS.has(C[i].n);
    const hub = !cap && MAJOR_HUBS.has(C[i].n);
    const isPort = PORTS_SET.has(i);
    const S = deps.getState();
    const hanLv = (S.ks && S.ks[i]) || 0;

    const dk = E.theme === 'dark';
    const ink = dk ? '#e6d8b6' : '#3a2a18';
    const paper = dk ? '#2a261e' : '#f7edd3';
    const gold = dk ? '#e5b84b' : '#b8861c';
    const fill =
      mode === 1
        ? '#e2b546'
        : mode === 2
          ? dk
            ? '#6b3a2e'
            : '#f0d9b8'
          : mode === 3
            ? dk
              ? '#4a4126'
              : '#ead49a'
            : paper;

    const rimStroke = mode === 2 ? '#8a3b2b' : cap ? (isRoot ? gold : ink) : hub ? ink : ink;

    // Port nautical crescent rim below marker
    if (isPort && rr >= 3.4) {
      ctx.save();
      ctx.strokeStyle = dk ? '#62bac4' : '#1b7a85';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(X, Y, rr + 2.1, Math.PI * 0.18, Math.PI * 0.82);
      ctx.stroke();
      ctx.restore();
    }

    ctx.lineWidth = cap ? 1.85 : hub ? 1.65 : 1.3;
    ctx.fillStyle = fill;
    ctx.strokeStyle = rimStroke;

    if (cap) {
      // Capitals: crisp circular medallion bezel + 8-pointed Seljuk star + center jewel
      ctx.beginPath();
      ctx.arc(X, Y, rr, 0, TAU);
      ctx.fill();
      ctx.stroke();
      seljukStar(ctx, X, Y, rr * 0.68, mode === 1 ? '#3a2a18' : isRoot ? '#b8861c' : mute(stc, dk));
      ctx.fillStyle = isRoot ? '#fbf2d4' : mode === 1 ? '#e2b546' : paper;
      ctx.beginPath();
      ctx.arc(X, Y, Math.max(1.2, rr * 0.25), 0, TAU);
      ctx.fill();
    } else if (hub) {
      // Major Silk Road / regional hubs: faceted octagon medallion + inner ring + jewel core
      polygonPath(ctx, X, Y, rr + 0.3, 8, Math.PI / 8);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = gold;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(X, Y, Math.max(1.5, rr * 0.62), 0, TAU);
      ctx.stroke();
      ctx.fillStyle = mute(stc, dk);
      ctx.beginPath();
      ctx.arc(X, Y, Math.max(1.3, rr * 0.38), 0, TAU);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(X, Y, rr, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = mute(stc, dk);
      ctx.beginPath();
      ctx.arc(X, Y, Math.max(1.1, rr * 0.42), 0, TAU);
      ctx.fill();
    }

    // Player-built caravanserai pips along top crown
    if (hanLv > 0 && rr >= 3.2) {
      ctx.save();
      const spread = 0.42;
      const startA = -Math.PI / 2 - ((hanLv - 1) * spread) / 2;
      for (let h = 0; h < hanLv; h++) {
        const a = startA + h * spread;
        const hx = X + Math.cos(a) * (rr + 2.5);
        const hy = Y + Math.sin(a) * (rr + 2.5);
        ctx.fillStyle = '#e5b84b';
        ctx.strokeStyle = dk ? '#1d1810' : '#4a3216';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(hx, hy - 1.8);
        ctx.lineTo(hx + 1.8, hy);
        ctx.lineTo(hx, hy + 1.8);
        ctx.lineTo(hx - 1.8, hy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function plate(
    ctx: CanvasRenderingContext2D,
    i: number,
    L: PlacedLabel,
    bx: number,
    by: number,
    focus: boolean,
    a: number,
  ) {
    const pri = E.pri[i];
    const dk = E.theme === 'dark';
    const P = pal();
    ctx.globalAlpha = a;
    const strong = focus || pri <= 1;
    ctx.font = strong ? LBL_FONT_B : LBL_FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    if (focus) {
      roundRect(ctx, bx + 1, by, L.w - 2, L.hh, 3.5);
      ctx.fillStyle = dk ? 'rgba(26,22,16,.96)' : 'rgba(251,243,216,.97)';
      ctx.fill();
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = dk ? '#d4a234' : '#b8861c';
      ctx.stroke();
      ctx.fillStyle = P.ink;
      ctx.fillText(L.txt, bx + 6, by + L.hh / 2 + 0.5);
    } else {
      ctx.lineJoin = 'round';
      ctx.lineWidth = 3.4;
      ctx.strokeStyle = P.halo;
      ctx.strokeText(L.txt, bx + 6, by + L.hh / 2 + 0.5);
      ctx.fillStyle = P.ink;
      ctx.fillText(L.txt, bx + 6, by + L.hh / 2 + 0.5);
    }
    const pl = E.pill[i];
    if (pl) {
      const py = by + L.hh + 1.5;
      roundRect(ctx, bx + 2, py, L.pw, 14, 3.5);
      ctx.fillStyle = pl.c;
      ctx.fill();
      ctx.strokeStyle = dk ? 'rgba(18,14,9,.85)' : 'rgba(250,240,208,.94)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.font = PILL_FONT;
      ctx.fillStyle = '#fbf3dc';
      ctx.textAlign = 'center';
      ctx.fillText(pl.t, bx + 2 + L.pw / 2, py + 7.4);
      ctx.textAlign = 'left';
    }
    ctx.globalAlpha = 1;
  }

  function drawHighlights(
    ctx: CanvasRenderingContext2D,
    vx: (x: number) => number,
    vy: (y: number) => number,
    now: number,
  ) {
    const g = E.geo;
    const S = deps.getState();
    const T = S.trip;
    const mg = deps.getMapGood();
    const selRoad = deps.getSelRoad();

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (!T && E.nbrs && E.nbrs.size && mg !== -4) {
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(176,120,24,.9)';
      for (const e of g.landE) {
        if (e.a !== E.a && e.b !== E.a) continue;
        if (E.pathSet.has(e.a) && E.pathSet.has(e.b)) continue;
        const [x1, y1] = g.xy[e.a];
        const [x2, y2] = g.xy[e.b];
        ctx.beginPath();
        ctx.moveTo(vx(x1), vy(y1));
        if (e.lc) ctx.quadraticCurveTo(vx(e.lc[0]), vy(e.lc[1]), vx(x2), vy(y2));
        else ctx.lineTo(vx(x2), vy(y2));
        ctx.stroke();
      }
      ctx.setLineDash([2, 6]);
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = 'rgba(252,246,226,.95)';
      for (const e of g.seaE) {
        if (e.a !== E.a && e.b !== E.a) continue;
        const [x1, y1] = g.xy[e.a];
        const [x2, y2] = g.xy[e.b];
        ctx.beginPath();
        ctx.moveTo(vx(x1), vy(y1));
        ctx.quadraticCurveTo(vx(e.cx), vy(e.cy), vx(x2), vy(y2));
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    if (E.hoverRoad && !T) {
      const [ra, rb] = E.hoverRoad;
      const isAlreadySel = selRoad && ((selRoad[0] === ra && selRoad[1] === rb) || (selRoad[0] === rb && selRoad[1] === ra));
      if (!isAlreadySel) {
        const [x1, y1] = g.xy[ra];
        const [x2, y2] = g.xy[rb];
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(240,194,74,.65)';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(vx(x1), vy(y1));
        if (deps.isSeaEdge(ra, rb)) {
          const [cx, cy] = deps.seaCurveCtrl(ra, rb);
          ctx.quadraticCurveTo(vx(cx), vy(cy), vx(x2), vy(y2));
        } else {
          const lc = deps.landCtrl(ra, rb);
          if (lc) ctx.quadraticCurveTo(vx(lc[0]), vy(lc[1]), vx(x2), vy(y2));
          else ctx.lineTo(vx(x2), vy(y2));
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    if (selRoad) {
      const [ra, rb] = selRoad;
      const [x1, y1] = g.xy[ra];
      const [x2, y2] = g.xy[rb];
      const trR = () => {
        ctx.beginPath();
        ctx.moveTo(vx(x1), vy(y1));
        if (deps.isSeaEdge(ra, rb)) {
          const [cx, cy] = deps.seaCurveCtrl(ra, rb);
          ctx.quadraticCurveTo(vx(cx), vy(cy), vx(x2), vy(y2));
        } else {
          const lc = deps.landCtrl(ra, rb);
          if (lc) ctx.quadraticCurveTo(vx(lc[0]), vy(lc[1]), vx(x2), vy(y2));
          else ctx.lineTo(vx(x2), vy(y2));
        }
        ctx.stroke();
      };
      ctx.save();
      ctx.lineCap = 'round';
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(20,16,8,.55)';
      ctx.lineWidth = 7;
      trR();
      ctx.strokeStyle = '#f0c24a';
      ctx.lineWidth = 3.6;
      trR();
      ctx.restore();
    }

    const traceRoute = (rPath: number[]) => {
      ctx.beginPath();
      for (let k = 0; k < rPath.length - 1; k++) {
        const u = rPath[k];
        const v = rPath[k + 1];
        const [x1, y1] = g.xy[u];
        const [x2, y2] = g.xy[v];
        if (k === 0) ctx.moveTo(vx(x1), vy(y1));
        if (deps.isSeaEdge(u, v)) {
          const [cx, cy] = deps.seaCurveCtrl(u, v);
          ctx.quadraticCurveTo(vx(cx), vy(cy), vx(x2), vy(y2));
        } else {
          const lc = deps.landCtrl(u, v);
          if (lc) ctx.quadraticCurveTo(vx(lc[0]), vy(lc[1]), vx(x2), vy(y2));
          else ctx.lineTo(vx(x2), vy(y2));
        }
      }
    };

    // Alternative route comparison ghost line (Fast vs Safe) beneath primary route
    if (!T && E.altPath && E.altPath.length > 1) {
      const dk = E.theme === 'dark';
      const isAltSafe = E.altMode === 'safe';
      ctx.save();
      ctx.setLineDash([]);
      ctx.strokeStyle = isAltSafe
        ? dk
          ? 'rgba(84,184,132,.16)'
          : 'rgba(34,118,86,.16)'
        : dk
          ? 'rgba(229,184,75,.16)'
          : 'rgba(184,122,28,.16)';
      ctx.lineWidth = 5;
      traceRoute(E.altPath);
      ctx.stroke();

      ctx.setLineDash([7, 6]);
      ctx.strokeStyle = isAltSafe
        ? dk
          ? 'rgba(104,204,158,.58)'
          : 'rgba(34,118,86,.52)'
        : dk
          ? 'rgba(235,190,82,.58)'
          : 'rgba(184,116,24,.52)';
      ctx.lineWidth = 2.4;
      traceRoute(E.altPath);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    const path = E.path;
    if (path && path.length > 1) {
      const phase = (now / 60) % 22;
      const trace = () => traceRoute(path);
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(50,34,16,.45)';
      ctx.lineWidth = 6.4;
      trace();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(250,242,218,.92)';
      ctx.lineWidth = 4.4;
      trace();
      ctx.stroke();
      ctx.setLineDash([9, 7]);
      ctx.lineDashOffset = -phase;
      ctx.strokeStyle = T ? '#8c2b2b' : '#b5651d';
      ctx.lineWidth = 3;
      trace();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;

      // Directional chevron on each leg
      ctx.fillStyle = T ? '#8c2b2b' : '#b5651d';
      ctx.strokeStyle = '#faf2da';
      ctx.lineWidth = 1.3;
      for (let k = 0; k < path.length - 1; k++) {
        const u = path[k];
        const v = path[k + 1];
        const [ax, ay] = g.xy[u];
        const [bx, by] = g.xy[v];
        let cx = (ax + bx) / 2;
        let cy = (ay + by) / 2;
        if (deps.isSeaEdge(u, v)) [cx, cy] = deps.seaCurveCtrl(u, v);
        else {
          const lc = deps.landCtrl(u, v);
          if (lc) [cx, cy] = lc;
        }
        const mx = vx(0.25 * ax + 0.5 * cx + 0.25 * bx);
        const my = vy(0.25 * ay + 0.5 * cy + 0.25 * by);
        const ang = Math.atan2(vy(bx) - vy(ax), vx(bx) - vx(ax));
        if (Math.hypot(vx(bx) - vx(ax), vy(bx) - vy(ax)) < 26) continue;
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(5, 0);
        ctx.lineTo(-4, -3.5);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-4, 3.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawCitiesAndLabels(
    ctx: CanvasRenderingContext2D,
    s: number,
    ox: number,
    oy: number,
    W: number,
    H: number,
    now: number,
  ) {
    const markers = ensureMarkers(s);
    const lab = ensureLabels(ctx, s);
    const mg = deps.getMapGood();
    const S = deps.getState();
    const T = S.trip;
    const sel = deps.getSel();
    const screenM: ScreenMarker[] = new Array(C.length);

    for (let i = 0; i < C.length; i++) {
      screenM[i] = {
        sx: markers[i].wsx + ox,
        sy: markers[i].wsy + oy,
        r: markers[i].r,
      };
    }
    E.screenMarkers = screenM;

    const dayNow = deps.day();
    const evByCity = new Map<number, any>();
    for (const ev of S.ev || []) {
      if (ev && ev.until >= dayNow) evByCity.set(ev.c, ev);
    }
    const worldEvByCity = new Map<number, any>();
    for (const we of S.worldEv || []) {
      if (we && we.untilDay >= dayNow && typeof we.city === 'number') worldEvByCity.set(we.city, we);
    }
    const pulse = 0.5 + 0.5 * Math.sin(now / 380);
    const geoMode = mg === -5 || mg === -7;

    // Draw all cities — ZERO cities are ever hidden!
    for (const i of E.order) {
      const m = screenM[i];
      if (m.sx < -30 || m.sx > W + 30 || m.sy < -30 || m.sy > H + 30) continue;
      const c = C[i];
      const stc = (STATES[c.st] || { c: '#777' }).c;
      const rr = m.r;
      const pl = E.pill[i];
      if (pl && mg === -3 && pl.c === C_GOOD) {
        ctx.fillStyle = 'rgba(74,122,92,.22)';
        ctx.strokeStyle = '#4a7a5c';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(m.sx, m.sy, rr + 5.5, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
      const isWarCity = !!deps.warAt(i);
      if (mg === -4 && isWarCity) {
        ctx.fillStyle = 'rgba(168,64,42,.20)';
        ctx.strokeStyle = '#a8402a';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 2]);
        ctx.beginPath();
        ctx.arc(m.sx, m.sy, rr + 5.5, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (!geoMode && mg !== -4 && isWarCity) {
        // Subtle war-front indicator in Political & Standard modes
        ctx.strokeStyle = 'rgba(168,64,42,.74)';
        ctx.lineWidth = 1.35;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.arc(m.sx, m.sy, rr + 4.4 + pulse * 1.4, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (mg === -8 && pl) {
        ctx.fillStyle = 'rgba(212,162,44,.22)';
        ctx.strokeStyle = '#d4a22c';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(m.sx, m.sy, rr + 5.5, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
      if (mg === -6) {
        const L = deps.lv(i);
        const vol = (S.vol && S.vol[i]) || 0;
        if (L > 0 || vol >= 15) {
          const haloR = rr + 4 + L * 2.5 + Math.min(7, vol / 45);
          const grad = ctx.createRadialGradient(m.sx, m.sy, rr * 0.4, m.sx, m.sy, haloR + 5);
          const haloRgb = L >= 3 ? '74,142,102' : '202,148,40';
          grad.addColorStop(0, `rgba(${haloRgb},${(0.24 + L * 0.06).toFixed(2)})`);
          grad.addColorStop(1, `rgba(${haloRgb},0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(m.sx, m.sy, haloR + 5, 0, TAU);
          ctx.fill();

          ctx.strokeStyle = L >= 3 ? '#4a8e66' : '#c89228';
          ctx.lineWidth = L >= 2 ? 1.5 : 1.1;
          ctx.beginPath();
          ctx.arc(m.sx, m.sy, haloR, 0, TAU);
          ctx.stroke();
        }
      }
      if (!geoMode) {
        // Active Fair pulse halo
        if (deps.isFair(i)) {
          ctx.strokeStyle = `rgba(229,184,75,${(0.45 + pulse * 0.45).toFixed(2)})`;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(m.sx, m.sy, rr + 5 + pulse * 4.5, 0, TAU);
          ctx.stroke();
        }
        // Active Shortage / Boom pulse halo + mini pip
        const cev = evByCity.get(i);
        if (cev) {
          const isShort = cev.m > 1;
          ctx.strokeStyle = isShort
            ? `rgba(212,112,38,${(0.42 + pulse * 0.4).toFixed(2)})`
            : `rgba(54,146,112,${(0.42 + pulse * 0.4).toFixed(2)})`;
          ctx.lineWidth = 1.45;
          ctx.beginPath();
          ctx.arc(m.sx, m.sy, rr + 3.6 + pulse * 3.2, 0, TAU);
          ctx.stroke();
        }
        // Active World Event halo on city
        const we = worldEvByCity.get(i);
        if (we) {
          const goodEv = we.kind === 'revival' || we.kind === 'privilege';
          ctx.strokeStyle = goodEv ? '#3e9c74' : '#b83c2a';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 3]);
          ctx.beginPath();
          ctx.arc(m.sx, m.sy, rr + 6.2, 0, TAU);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      markerBody(ctx, i, m.sx, m.sy, rr, stc, 0);
      // Tiny event badge pip at top-right when zoomed enough
      if (!geoMode && rr >= 3.2) {
        const cev = evByCity.get(i);
        if (cev) {
          const bx = m.sx + rr * 0.85;
          const by = m.sy - rr * 0.85;
          ctx.fillStyle = cev.m > 1 ? '#d47026' : '#2e8b6a';
          ctx.strokeStyle = '#fbf2d4';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          if (cev.m > 1) {
            ctx.moveTo(bx, by - 2.8);
            ctx.lineTo(bx + 2.5, by + 1.8);
            ctx.lineTo(bx - 2.5, by + 1.8);
          } else {
            ctx.moveTo(bx, by + 2.8);
            ctx.lineTo(bx + 2.5, by - 1.8);
            ctx.lineTo(bx - 2.5, by - 1.8);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    // Neighbor halo rings
    if (E.nbrs && E.nbrs.size) {
      ctx.strokeStyle = 'rgba(150,104,30,.75)';
      ctx.lineWidth = 1.3;
      for (const i of E.nbrs) {
        if (i === E.dest) continue;
        const m = screenM[i];
        if (!m || m.sx < -30 || m.sx > W + 30 || m.sy < -30 || m.sy > H + 30) continue;
        ctx.beginPath();
        ctx.arc(m.sx, m.sy, m.r + 3.8, 0, TAU);
        ctx.stroke();
      }
    }

    // Current, selected, destination, and route cities on top
    for (const i of E.spec) {
      const m = screenM[i];
      if (!m || m.sx < -30 || m.sx > W + 30 || m.sy < -30 || m.sy > H + 30) continue;
      const stc = (STATES[C[i].st] || { c: '#777' }).c;
      const rr = m.r;
      const cur_ = i === E.a && !T;
      const isDest = i === E.dest && !T && i !== E.a;
      const onWay = E.pathSet.has(i);
      if (cur_) {
        ctx.strokeStyle = 'rgba(196,140,28,' + (0.85 - pulse * 0.5) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(m.sx, m.sy, rr + 4 + pulse * 6, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = '#b8861c';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(m.sx, m.sy, rr + 5, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (isDest || (i === sel && !T)) {
        ctx.setLineDash([6, 3]);
        ctx.strokeStyle = '#8a3b2b';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(m.sx, m.sy, rr + 6, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      markerBody(
        ctx,
        i,
        m.sx,
        m.sy,
        rr + 0.4,
        stc,
        cur_ ? 1 : isDest || (i === sel && !T) ? 2 : onWay ? 3 : 0,
      );
    }

    // Hover halo around city marker
    if (E.hoverCity !== null && screenM[E.hoverCity]) {
      const hm = screenM[E.hoverCity];
      ctx.save();
      ctx.strokeStyle = 'rgba(226,181,80,.92)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(hm.sx, hm.sy, hm.r + 5, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // Non-overlapping city labels placed relative to exact rendered marker position
    for (const i of E.order) {
      const L = lab[i];
      if (!L || !L.show) continue;
      const m = screenM[i];
      if (m.sx < -160 || m.sx > W + 160 || m.sy < -60 || m.sy > H + 60) continue;
      plate(ctx, i, L, m.sx + L.dx, m.sy + L.dy, E.pri[i] === 0 || (i === sel && !T), E.pri[i] >= 3 ? 0.94 : 1);
    }

    // Ensure focused city label is always crisp and on top
    for (const i of E.spec) {
      const L = lab[i];
      if (!L) continue;
      const focus = (i === E.a && !T) || i === E.dest || (i === sel && !T);
      if (!focus) continue;
      const m = screenM[i];
      if (!m || m.sx < -160 || m.sx > W + 160 || m.sy < -60 || m.sy > H + 60) continue;
      plate(ctx, i, L, m.sx + L.dx, m.sy + L.dy, true, 1);
    }
  }

  function getUnitWorldPos(kind: 'trip' | 'cv' | 'fleet' | 'npc', idx: number, now = Date.now()): WorldPoint | null {
    const S = deps.getState();
    if (!S) return null;
    if (kind === 'trip' && S.trip) {
      const T = S.trip;
      return deps.posOnPath(T.path || [T.from, T.to], T.legs, T.start, T.end, now);
    }
    if (kind === 'cv' && S.cv?.[idx]) {
      const c = S.cv[idx];
      return c.paused
        ? deps.XY(c.at)
        : deps.posOnPath(c.path || [c.at, c.to], null, c.start || now, c.end, now);
    }
    if (kind === 'fleet' && S.fleet?.[idx]) {
      const sh = S.fleet[idx];
      if (sh.mode === 'flagship') return null;
      return sh.paused
        ? deps.XY(sh.at)
        : deps.posOnPath(sh.path || [sh.at, sh.to], null, sh.start || now, sh.end, now);
    }
    if (kind === 'npc' && S.npc?.[idx]) {
      const n = S.npc[idx];
      return deps.posOnPath(n.path || [n.a, n.b], null, n.start, n.end, now);
    }
    return null;
  }

  function drawUnits(
    ctx: CanvasRenderingContext2D,
    vx: (x: number) => number,
    vy: (y: number) => number,
    now: number,
  ) {
    const W = E.W;
    const H = E.H;
    const S = deps.getState();
    const units: { kind: 'trip' | 'cv' | 'fleet' | 'npc'; idx: number; sx: number; sy: number; r: number }[] = [];
    const hu = E.hoverUnit;
    const pu = E.pinnedUnit;
    const drawUnitHoverRing = (X: number, Y: number, r: number, pinned = false) => {
      ctx.save();
      ctx.strokeStyle = pinned ? '#f4d37e' : 'rgba(240,194,74,.95)';
      ctx.lineWidth = pinned ? 2.4 : 2;
      if (pinned) ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(X, Y, r + 4.5, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    };
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    interface RawUnit {
      kind: 'npc' | 'cv' | 'fleet';
      idx: number;
      bx: number;
      by: number;
      sx: number;
      sy: number;
      r: number;
      col?: string;
    }
    const raw: RawUnit[] = [];

    const npcList = S.npc || [];
    for (let ni = 0; ni < npcList.length; ni++) {
      const n = npcList[ni];
      const [x, y] = deps.posOnPath(n.path || [n.a, n.b], null, n.start, n.end, now);
      const X = vx(x);
      const Y = vy(y);
      if (X < -24 || X > W + 24 || Y < -24 || Y > H + 24) continue;
      raw.push({
        kind: 'npc',
        idx: ni,
        bx: X,
        by: Y,
        sx: X,
        sy: Y,
        r: 8,
        col: (RIV[(n.i || 0) % RIV.length] || { c: '#4f5c5e' }).c,
      });
    }

    const cvList = S.cv || [];
    for (let ci = 0; ci < cvList.length; ci++) {
      const c = cvList[ci];
      const [x, y] = c.paused
        ? deps.XY(c.at)
        : deps.posOnPath(c.path || [c.at, c.to], null, c.start || now, c.end, now);
      const X = vx(x);
      const Y = vy(y);
      if (X < -24 || X > W + 24 || Y < -24 || Y > H + 24) continue;
      raw.push({ kind: 'cv', idx: ci, bx: X, by: Y, sx: X, sy: Y, r: 10 });
    }

    const fleetList = S.fleet || [];
    for (let fi = 0; fi < fleetList.length; fi++) {
      const sh = fleetList[fi];
      if (sh.mode === 'flagship') continue;
      const [x, y] = sh.paused
        ? deps.XY(sh.at)
        : deps.posOnPath(sh.path || [sh.at, sh.to], null, sh.start || now, sh.end, now);
      const X = vx(x);
      const Y = vy(y);
      if (X < -24 || X > W + 24 || Y < -24 || Y > H + 24) continue;
      raw.push({ kind: 'fleet', idx: fi, bx: X, by: Y, sx: X, sy: Y, r: 10 });
    }

    // Fan out overlapping units that share the same city/position and badge stacks with ×N
    const visited = new Uint8Array(raw.length);
    const stackBadges: { x: number; y: number; n: number }[] = [];
    for (let i = 0; i < raw.length; i++) {
      if (visited[i]) continue;
      visited[i] = 1;
      const cluster = [raw[i]];
      for (let j = i + 1; j < raw.length; j++) {
        if (visited[j]) continue;
        if (Math.hypot(raw[j].bx - raw[i].bx, raw[j].by - raw[i].by) <= 13) {
          visited[j] = 1;
          cluster.push(raw[j]);
        }
      }
      if (cluster.length > 1) {
        let cx = 0;
        let cy = 0;
        for (const u of cluster) {
          cx += u.bx;
          cy += u.by;
        }
        cx /= cluster.length;
        cy /= cluster.length;
        const spreadR = cluster.length === 2 ? 9.5 : clamp(9 + cluster.length * 1.4, 10, 15);
        for (let k = 0; k < cluster.length; k++) {
          const ang = -Math.PI / 4 + (k * TAU) / cluster.length;
          cluster[k].sx = cx + Math.cos(ang) * spreadR;
          cluster[k].sy = cy + Math.sin(ang) * spreadR;
        }
        stackBadges.push({ x: cx + spreadR + 4, y: cy - spreadR - 4, n: cluster.length });
      }
    }

    for (const u of raw) {
      const X = u.sx;
      const Y = u.sy;
      units.push({ kind: u.kind, idx: u.idx, sx: X, sy: Y, r: u.r });
      const isHover = !!(hu && hu.kind === u.kind && hu.idx === u.idx);
      const isPinned = !!(pu && pu.kind === u.kind && pu.idx === u.idx);
      if (isHover || isPinned) drawUnitHoverRing(X, Y, u.r - 1, isPinned && !isHover);

      if (u.kind === 'npc') {
        const col = u.col || '#4f5c5e';
        roundRect(ctx, X - 6, Y - 6, 12, 12, 3);
        ctx.fillStyle = '#3a2a18';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = mute(col, false);
        ctx.stroke();
        ctx.fillStyle = mute(col, false);
        ctx.beginPath();
        ctx.arc(X, Y, 2.4, 0, TAU);
        ctx.fill();
      } else if (u.kind === 'cv') {
        roundRect(ctx, X - 8, Y - 8, 16, 16, 5);
        ctx.fillStyle = '#3a2a18';
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = '#c9a24a';
        ctx.stroke();
        ctx.font = "11px system-ui,'Noto Color Emoji',sans-serif";
        ctx.fillStyle = '#fff';
        ctx.fillText('🐪', X, Y + 0.5);
      } else {
        roundRect(ctx, X - 8, Y - 8, 16, 16, 5);
        ctx.fillStyle = '#144058';
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = '#70b4d8';
        ctx.stroke();
        ctx.font = "11px system-ui,'Noto Color Emoji',sans-serif";
        ctx.fillStyle = '#fff';
        ctx.fillText('⛵', X, Y + 0.5);
      }
    }

    for (const sb of stackBadges) {
      const txt = '×' + sb.n;
      ctx.font = '700 9.5px "Fira Sans",system-ui,sans-serif';
      const bw = Math.max(17, ctx.measureText(txt).width + 6);
      roundRect(ctx, sb.x - bw / 2, sb.y - 6.5, bw, 13, 6);
      ctx.fillStyle = 'rgba(26,20,12,.92)';
      ctx.fill();
      ctx.strokeStyle = '#e5b84b';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.fillStyle = '#f4e8c8';
      ctx.fillText(txt, sb.x, sb.y + 0.4);
    }

    const T = S.trip;
    if (T) {
      const [x, y] = deps.posOnPath(T.path || [T.from, T.to], T.legs, T.start, T.end, now);
      const X = vx(x);
      const Y = vy(y);
      E.me = [x, y];
      units.push({ kind: 'trip', idx: 0, sx: X, sy: Y, r: 13 });
      const isHoverT = !!(hu && hu.kind === 'trip');
      const isPinnedT = !!(pu && pu.kind === 'trip');
      if (isHoverT || isPinnedT) drawUnitHoverRing(X, Y, 12, isPinnedT && !isHoverT);
      ctx.fillStyle = 'rgba(140,43,43,.25)';
      ctx.beginPath();
      ctx.arc(X, Y, 16 + 2 * Math.sin(now / 250), 0, TAU);
      ctx.fill();
      roundRect(ctx, X - 10, Y - 10, 20, 20, 6);
      ctx.fillStyle = '#8c2b2b';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#f4e8c8';
      ctx.stroke();
      ctx.font = "13px system-ui,'Noto Color Emoji',sans-serif";
      ctx.fillStyle = '#fff';
      ctx.fillText(T.hasSea ? '⛵' : '🐪', X, Y + 0.5);
      const sec = Math.max(0, Math.ceil((T.end - now) / 1000)) + 's';
      ctx.font = PILL_FONT;
      const tw = ctx.measureText(sec).width + 10;
      roundRect(ctx, X - tw / 2, Y + 14, tw, 14, 6);
      ctx.fillStyle = 'rgba(40,28,14,.92)';
      ctx.fill();
      ctx.strokeStyle = '#c9a24a';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.fillStyle = '#e8c870';
      ctx.fillText(sec, X, Y + 21.5);
    } else {
      E.me = E.geo.xy[S.at];
    }
    E.screenUnits = units;
    if (pu && !units.some((u) => u.kind === pu.kind && u.idx === pu.idx)) {
      if (!getUnitWorldPos(pu.kind, pu.idx, now)) {
        E.pinnedUnit = null;
        if (E.trackUnit && E.trackUnit.kind === pu.kind && E.trackUnit.idx === pu.idx) E.trackUnit = null;
      }
    }
  }

  function drawWeather(ctx: CanvasRenderingContext2D, W: number, H: number, now: number) {
    const S = deps.getState();
    if (!S || S.fx !== 1) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion:reduce)').matches) return;
    const ssn = deps.ssnIdx();
    if (!E.weatherPool) E.weatherPool = createWeatherPool(36, W, H);
    const dt = E.weatherTs ? Math.min(160, now - E.weatherTs) : 32;
    E.weatherTs = now;
    stepWeatherParticles(E.weatherPool, ssn, W, H, dt);

    ctx.save();
    for (const p of E.weatherPool) {
      ctx.globalAlpha = p.alpha;
      if (ssn === 0) {
        // Spring soft rain
        ctx.strokeStyle = E.theme === 'dark' ? '#a6d2e4' : '#e6f4f8';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - 3.5, p.y + 9);
        ctx.stroke();
      } else if (ssn === 2) {
        // Autumn golden motes/leaves
        ctx.fillStyle = p.phase % 2 > 1 ? '#d89238' : '#b86228';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.size * 1.4, p.size * 0.75, p.phase, 0, TAU);
        ctx.fill();
      } else if (ssn === 3) {
        // Winter snow
        ctx.fillStyle = '#f8fbff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.95, 0, TAU);
        ctx.fill();
      } else {
        // Summer sun motes
        ctx.fillStyle = '#fce7a2';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.75, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawCompassAndScale(ctx: CanvasRenderingContext2D, s: number, W: number, H: number) {
    const dk = E.theme === 'dark';
    const P = pal();
    const sheetOpen = !!document.getElementById('mxSheet')?.classList.contains('open');
    const miniVis = E.mini && E.mini.style.display !== 'none';
    const mobilePortrait = W < 768 && H > 600;

    // 1. Alternating brass/ink subdivided Scale Bar plaque
    const bar = computeScaleBar(s);
    const bx = mobilePortrait && sheetOpen ? 12 : miniVis ? (W >= 768 ? 186 : 148) : 14;
    const by = mobilePortrait && sheetOpen ? H - 24 : H - 22;
    if (bx + bar.widthPx + 90 < (sheetOpen && W >= 768 ? W - 410 : W - 75)) {
      ctx.save();
      const boxW = Math.max(bar.widthPx + 18, 96);
      const px = bx - 8;
      const py = by - 26;
      roundRect(ctx, px, py, boxW, 31, 4.5);
      ctx.fillStyle = dk ? 'rgba(18,22,28,.84)' : 'rgba(249,240,214,.92)';
      ctx.fill();
      ctx.strokeStyle = P.frameGold;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Inner subtle brass hairline
      roundRect(ctx, px + 2, py + 2, boxW - 4, 27, 3);
      ctx.strokeStyle = dk ? 'rgba(225,205,160,.16)' : 'rgba(92,64,34,.18)';
      ctx.lineWidth = 0.6;
      ctx.stroke();

      // Alternating brass & ink segments
      const subs = Math.max(2, bar.subdivisions);
      const segW = bar.widthPx / subs;
      const barY = by - 9;
      const barH = 4.5;
      for (let k = 0; k < subs; k++) {
        const sx0 = bx + k * segW;
        ctx.fillStyle = k % 2 === 0 ? P.ink : P.frameGold;
        ctx.fillRect(sx0, barY, segW, barH);
      }
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = 0.9;
      ctx.strokeRect(bx, barY, bar.widthPx, barH);

      // End & midpoint ticks
      ctx.beginPath();
      ctx.moveTo(bx, barY - 2);
      ctx.lineTo(bx, barY + barH + 1);
      ctx.moveTo(bx + bar.widthPx, barY - 2);
      ctx.lineTo(bx + bar.widthPx, barY + barH + 1);
      ctx.stroke();

      ctx.font = '600 10.5px "Fira Sans",system-ui,sans-serif';
      ctx.fillStyle = P.ink;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(bar.label, bx + 1, barY - 2.5);
      ctx.restore();
    }

    // 2. Museum-grade 1229 Astrolabe Compass Rose
    if (W >= 540 && (!sheetOpen || W >= 768)) {
      const cx = W >= 768 ? 44 : 36;
      const cy = H <= 600 ? 80 : 118;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.globalAlpha = 0.92;

      const R = 24;
      ctx.fillStyle = dk ? 'rgba(18,24,32,.80)' : 'rgba(249,240,214,.88)';
      ctx.strokeStyle = P.frameGold;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, TAU);
      ctx.fill();
      ctx.stroke();

      // Inner ring + 36 graduated brass degree ticks
      ctx.strokeStyle = dk ? 'rgba(225,205,160,.36)' : 'rgba(114,82,42,.42)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.arc(0, 0, R - 4.5, 0, TAU);
      ctx.stroke();

      for (let d = 0; d < 36; d++) {
        const a = (d * TAU) / 36;
        const maj = d % 9 === 0;
        const mid = d % 3 === 0;
        const rIn = maj ? R - 5.5 : mid ? R - 4.2 : R - 2.8;
        ctx.strokeStyle = maj ? P.frameGold : P.frameInk;
        ctx.lineWidth = maj ? 1.1 : 0.6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
        ctx.lineTo(Math.cos(a) * (R - 0.8), Math.sin(a) * (R - 0.8));
        ctx.stroke();
      }

      // Intercardinal needles (KD, GD, GB, KB)
      for (let k = 0; k < 4; k++) {
        ctx.save();
        ctx.rotate(Math.PI / 4 + (k * Math.PI) / 2);
        ctx.fillStyle = dk ? '#7d6b47' : '#bfa166';
        ctx.beginPath();
        ctx.moveTo(0, -13.5);
        ctx.lineTo(2.2, 0);
        ctx.lineTo(0, -1.8);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = dk ? '#4d412c' : '#8a6c3c';
        ctx.beginPath();
        ctx.moveTo(0, -13.5);
        ctx.lineTo(-2.2, 0);
        ctx.lineTo(0, -1.8);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Faceted cardinal needles (North in Seljuk crimson + gold)
      for (let k = 0; k < 4; k++) {
        ctx.save();
        ctx.rotate((k * Math.PI) / 2);
        ctx.fillStyle = k === 0 ? '#a8402a' : P.ink;
        ctx.beginPath();
        ctx.moveTo(0, -18.5);
        ctx.lineTo(3.6, 0);
        ctx.lineTo(0, -2.5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = P.frameGold;
        ctx.beginPath();
        ctx.moveTo(0, -18.5);
        ctx.lineTo(-3.6, 0);
        ctx.lineTo(0, -2.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Central Rub el Hizb rosette + brass hub
      seljukStar(ctx, 0, 0, 4.2, P.frameGold, dk ? '#1b1a14' : '#4a3216');
      ctx.fillStyle = '#a8402a';
      ctx.beginPath();
      ctx.arc(0, 0, 1.8, 0, TAU);
      ctx.fill();

      ctx.font = '700 8.5px Cardo,Georgia,serif';
      ctx.fillStyle = '#a8402a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('K', 0, -R - 1.5);
      ctx.restore();
    }
  }

  function drawHoverTooltip(ctx: CanvasRenderingContext2D, W: number, H: number) {
    if (E.drag || E.pinch) return;
    let info: { line1: string; line2?: string } | null = null;
    let ax = 0;
    let ay = 0;

    const unitTarget = E.hoverUnit || (E.hoverCity === null && !E.hoverRoad ? E.pinnedUnit : null);
    const isPinnedView = !E.hoverUnit && E.hoverCity === null && !E.hoverRoad && !!E.pinnedUnit;

    if (unitTarget) {
      const su = E.screenUnits.find((u: any) => u.kind === unitTarget.kind && u.idx === unitTarget.idx);
      if (su) {
        ax = su.sx;
        ay = su.sy - su.r - 10;
        if (deps.getHoverUnitInfo) {
          info = deps.getHoverUnitInfo(unitTarget.kind, unitTarget.idx);
        } else {
          const S = deps.getState();
          const now = Date.now();
          if (su.kind === 'trip' && S.trip) {
            const sec = Math.max(0, Math.ceil((S.trip.end - now) / 1000));
            info = {
              line1: `${S.trip.hasSea ? '⛵' : '🐪'} ${C[S.trip.from]?.n} → ${C[S.trip.to]?.n}`,
              line2: `Kalan ${sec} sn`,
            };
          } else if (su.kind === 'cv' && S.cv?.[su.idx]) {
            const c = S.cv[su.idx];
            const sec = Math.max(0, Math.ceil((c.end - now) / 1000));
            info = {
              line1: `🐪 ${c.name || 'Otonom Kervan'} · ${C[c.at]?.n} → ${C[c.to]?.n}`,
              line2: c.paused ? 'Beklemede' : `Kalan ${sec} sn`,
            };
          } else if (su.kind === 'fleet' && S.fleet?.[su.idx]) {
            const sh = S.fleet[su.idx];
            const sec = Math.max(0, Math.ceil((sh.end - now) / 1000));
            info = {
              line1: `⛵ ${sh.name || 'Ticaret Gemisi'} · ${C[sh.at]?.n} → ${C[sh.to]?.n}`,
              line2: sh.paused ? 'Limanda' : `Kalan ${sec} sn`,
            };
          } else if (su.kind === 'npc' && S.npc?.[su.idx]) {
            const n = S.npc[su.idx];
            const R = RIV[(n.i || 0) % RIV.length] || { n: 'Rakip Tüccar', e: '🐪' };
            const sec = Math.max(0, Math.ceil((n.end - now) / 1000));
            info = {
              line1: `${R.e} ${R.n} · ${C[n.a]?.n} → ${C[n.b]?.n}`,
              line2: `${G[n.g]?.[0] || ''} · ${sec} sn`,
            };
          }
        }
        if (info && isPinnedView) {
          info = { line1: `📌 ${info.line1}`, line2: info.line2 };
        }
      }
    } else if (E.hoverCity !== null && E.screenMarkers[E.hoverCity]) {
      const m = E.screenMarkers[E.hoverCity];
      ax = m.sx;
      ay = m.sy - m.r - 12;
      info = deps.getHoverCityInfo
        ? deps.getHoverCityInfo(E.hoverCity)
        : { line1: C[E.hoverCity].n };
    } else if (E.hoverRoad && E.hoverXY) {
      ax = E.hoverXY[0];
      ay = E.hoverXY[1] - 14;
      info = deps.getHoverRoadInfo
        ? deps.getHoverRoadInfo(E.hoverRoad[0], E.hoverRoad[1])
        : { line1: `${C[E.hoverRoad[0]].n} ⇄ ${C[E.hoverRoad[1]].n}` };
    }

    if (!info) return;
    const dk = E.theme === 'dark';
    ctx.save();
    ctx.font = '700 12.5px "Fira Sans",system-ui,sans-serif';
    const w1 = ctx.measureText(info.line1).width;
    ctx.font = '500 11.5px "Fira Sans",system-ui,sans-serif';
    const w2 = info.line2 ? ctx.measureText(info.line2).width : 0;
    const boxW = Math.min(W - 24, Math.max(w1, w2) + 22);
    const boxH = info.line2 ? 44 : 26;
    const bx = clamp(ax - boxW / 2, 12, W - boxW - 12);
    let by = ay - boxH;
    if (by < 58) by = Math.min(H - boxH - 12, ay + 28);

    roundRect(ctx, bx, by, boxW, boxH, 8);
    ctx.fillStyle = dk ? 'rgba(20,30,40,.95)' : 'rgba(255,250,240,.96)';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = dk ? 'rgba(229,181,80,.48)' : '#b8861c';
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = '700 12.5px "Fira Sans",system-ui,sans-serif';
    ctx.fillStyle = dk ? '#f4e8c8' : '#1c2a2d';
    ctx.fillText(info.line1, bx + 11, by + 6);
    if (info.line2) {
      ctx.font = '500 11.5px "Fira Sans",system-ui,sans-serif';
      ctx.fillStyle = dk ? '#9bc2c8' : '#0b7a84';
      ctx.fillText(info.line2, bx + 11, by + 23);
    }
    ctx.restore();
  }

  function drawFrame(now: number) {
    const ctx = E.ctx;
    if (!ctx || !E.cv || !E.W || !E.H || E.cv.width <= 0 || E.cv.height <= 0) return;
    const W = E.W;
    const H = E.H;
    const ratio = E.dpr;
    const dstW = Math.floor(E.cv.width);
    const dstH = Math.floor(E.cv.height);
    if (dstW <= 0 || dstH <= 0) return;

    // Always reset transform, clear, and base-fill main canvas so previous frames / tints never smear
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, dstW, dstH);
    ctx.fillStyle = pal().seaMid;
    ctx.fillRect(0, 0, dstW, dstH);

    const s = scale();
    const mc = deps.getMapCenter();
    const ox = -mc[0] * s + W / 2;
    const oy = -mc[1] * s + H / 2;
    const vx = (wx: number) => wx * s + ox;
    const vy = (wy: number) => wy * s + oy;

    // Integer-clamped slice helper so fractional DPR never throws IndexSizeError in Safari/WebKit
    const drawBaseSlice = (sxF: number, syF: number, swF: number, shF: number): boolean => {
      const bmp = E.baseBmp;
      if (!bmp) return false;
      const bmpW = Math.floor(bmp.width);
      const bmpH = Math.floor(bmp.height);
      if (bmpW <= 0 || bmpH <= 0 || dstW <= 0 || dstH <= 0) return false;
      let sx = Math.round(sxF) || 0;
      let sy = Math.round(syF) || 0;
      let sw = Math.round(swF) || 0;
      let sh = Math.round(shF) || 0;
      if (sx < 0) {
        sw += sx;
        sx = 0;
      }
      if (sy < 0) {
        sh += sy;
        sy = 0;
      }
      if (sx >= bmpW || sy >= bmpH || sw <= 0 || sh <= 0) return false;
      if (sx + sw > bmpW) sw = bmpW - sx;
      if (sy + sh > bmpH) sh = bmpH - sy;
      if (sw < 1 || sh < 1) return false;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, dstW, dstH);
      return true;
    };

    // Overscanned world-anchored base cache: 60fps zero-raster pan & inertia, smooth zoom scale-blit
    const styleKey = [baseKeyNow(), terrStates()].join('|');
    const isZooming = !!(E.pinch || E.pz || E.fly);
    const bc = E.baseCache;
    let drawnFromCache = false;

    if (!E.disableBaseCache) {
      try {
        if (E.baseBmp && E.baseBmp.width > 0 && E.baseBmp.height > 0 && bc && bc.key === styleKey && bc.dpr === ratio) {
          if (Math.abs(bc.s - s) < 1e-6) {
            const srcX = bc.ox - ox;
            const srcY = bc.oy - oy;
            if (srcX >= -0.5 && srcY >= -0.5 && srcX + W <= bc.w + 0.5 && srcY + H <= bc.h + 0.5) {
              drawnFromCache = drawBaseSlice(srcX * ratio, srcY * ratio, W * ratio, H * ratio);
            }
          } else if (isZooming && s / bc.s >= 0.65 && s / bc.s <= 1.55) {
            const bx0 = (-ox / s) * bc.s + bc.ox;
            const by0 = (-oy / s) * bc.s + bc.oy;
            const bwSrc = (W / s) * bc.s;
            const bhSrc = (H / s) * bc.s;
            if (bx0 >= -0.5 && by0 >= -0.5 && bx0 + bwSrc <= bc.w + 0.5 && by0 + bhSrc <= bc.h + 0.5) {
              drawnFromCache = drawBaseSlice(bx0 * ratio, by0 * ratio, bwSrc * ratio, bhSrc * ratio);
            }
          }
        }

        if (!drawnFromCache) {
          if (!E.baseBmp) E.baseBmp = document.createElement('canvas');
          const coarseOrTouch =
            typeof window !== 'undefined' &&
            ((navigator.maxTouchPoints || 0) > 0 || !!window.matchMedia?.('(pointer:coarse)').matches);
          const maxCachePx = coarseOrTouch ? 2048 : 3200;
          const maxDim = Math.floor(maxCachePx / Math.max(1, ratio));
          const largeViewport = W * ratio > 1400 || H * ratio > 1400;
          const wantPadX = largeViewport ? clamp(W * 0.25, 80, 200) : clamp(W * 0.42, 140, 360);
          const wantPadY = largeViewport ? clamp(H * 0.25, 80, 180) : clamp(H * 0.42, 140, 320);
          const padX = Math.max(0, Math.min(Math.round(wantPadX), Math.floor((maxDim - W) * 0.5)));
          const padY = Math.max(0, Math.min(Math.round(wantPadY), Math.floor((maxDim - H) * 0.5)));
          const cacheW = W + padX * 2;
          const cacheH = H + padY * 2;
          const bw = Math.round(cacheW * ratio);
          const bh = Math.round(cacheH * ratio);
          if (bw > 0 && bh > 0) {
            if (E.baseBmp.width !== bw || E.baseBmp.height !== bh) {
              E.baseBmp.width = bw;
              E.baseBmp.height = bh;
            }
            let bctx = E.baseBmp.getContext('2d', E.baseBmpSoftware ? { willReadFrequently: true } : undefined);
            if (bctx && E.baseBmp.width > 0 && E.baseBmp.height > 0) {
              const oxCache = ox + padX;
              const oyCache = oy + padY;
              paintBase(bctx, s, oxCache, oyCache, cacheW, cacheH, ratio, false);
              // Verify once per session that offscreen backing store rendered opaque pixels;
              // if hardware offscreen fails, retry once on a software-backed canvas before falling back to direct paint.
              if (!E.baseBmpVerified) {
                let pxCheck = bctx.getImageData(0, 0, 1, 1).data;
                if (pxCheck[3] === 0 && !E.baseBmpSoftware) {
                  E.baseBmpSoftware = true;
                  const swCanvas = document.createElement('canvas');
                  swCanvas.width = bw;
                  swCanvas.height = bh;
                  const swCtx = swCanvas.getContext('2d', { willReadFrequently: true });
                  if (swCtx && swCanvas.width > 0 && swCanvas.height > 0) {
                    paintBase(swCtx, s, oxCache, oyCache, cacheW, cacheH, ratio, false);
                    pxCheck = swCtx.getImageData(0, 0, 1, 1).data;
                    if (pxCheck[3] > 0) {
                      E.baseBmp = swCanvas;
                      bctx = swCtx;
                    }
                  }
                }
                if (pxCheck[3] === 0) {
                  E.disableBaseCache = true;
                  warnMapFallback('baseBmp', 'Offscreen base cache rendered transparent; using direct paint');
                } else {
                  E.baseBmpVerified = true;
                }
              }
              if (!E.disableBaseCache) {
                E.baseCache = { key: styleKey, s, ox: oxCache, oy: oyCache, w: cacheW, h: cacheH, dpr: ratio };
                E.baseKey = styleKey;
                drawnFromCache = drawBaseSlice(padX * ratio, padY * ratio, W * ratio, H * ratio);
              }
            }
          }
        }
      } catch (err) {
        reportMapError('baseCache', err);
        drawnFromCache = false;
      }
    }

    if (!drawnFromCache) {
      E.baseCache = null;
      E.baseKey = '';
      E.baseBmp = null;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      try {
        paintBase(ctx, s, ox, oy, W, H, ratio, false);
      } catch (err) {
        reportMapError('paintBase-direct', err);
      }
    }

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    drawSeasonTint(ctx, W, H);
    drawWorldLabels(ctx, s, vx, vy, W, H);
    drawShips(ctx, s, vx, vy, W, H, now);
    drawHighlights(ctx, vx, vy, now);
    drawCitiesAndLabels(ctx, s, ox, oy, W, H, now);
    drawUnits(ctx, vx, vy, now);
    drawWeather(ctx, W, H, now);
    drawCompassAndScale(ctx, s, W, H);
    drawHoverTooltip(ctx, W, H);
    drawErrorBadge(ctx, W);
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // Minimap renders synchronously in the exact same frame as main canvas
    try {
      updateMini();
    } catch (err) {
      reportMapError('minimap', err);
    }
  }

  const isMoving = () =>
    !!(E.drag || E.pinch || E.inertia || E.fly || E.pz || performance.now() - E.wheelT < 180);

  function onViewChange() {
    const zl = document.getElementById('mapZoomLbl');
    if (zl) {
      const t = deps.getMapZoom().toFixed(1) + '×';
      if (zl.textContent !== t) zl.textContent = t;
    }
  }

  function stepAnims(ts: number) {
    if (E.pinch) {
      const p = E.pinch;
      const cur = deps.getMapZoom();
      let next = cur + (p.zt - cur) * 0.38;
      if (Math.abs(p.zt - next) < 0.002) next = p.zt;
      deps.setMapZoom(next);
      const s = scale();
      deps.setMapCenter([p.wp[0] - (p.mx - E.W / 2) / s, p.wp[1] - (p.my - E.H / 2) / s]);
      clampViewCenter();
      onViewChange();
      if (Math.abs(p.zt - next) > 0.002) request();
    }
    if (E.pz) {
      const p = E.pz;
      const cur = deps.getMapZoom();
      let next = cur + (p.zt - cur) * 0.32;
      if (Math.abs(p.zt - next) < 0.002) {
        next = p.zt;
        E.pz = null;
      }
      deps.setMapZoom(next);
      const s = scale();
      deps.setMapCenter([p.wp[0] - (p.x - E.W / 2) / s, p.wp[1] - (p.y - E.H / 2) / s]);
      clampViewCenter();
      onViewChange();
    }
    if (E.inertia) {
      const dt = Math.min(40, ts - (E.inertiaT || ts));
      E.inertiaT = ts;
      const f = Math.exp(-dt / 260);
      E.vx *= f;
      E.vy *= f;
      const s = scale();
      const c = deps.getMapCenter();
      deps.setMapCenter([c[0] - (E.vx * dt) / s, c[1] - (E.vy * dt) / s]);
      clampViewCenter();
      if (Math.hypot(E.vx, E.vy) < 0.015) E.inertia = 0;
      onViewChange();
    }
    if (E.fly) {
      const f = E.fly;
      const t = clamp((ts - f.t0) / f.dur, 0, 1);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      deps.setMapZoom(f.z0 + (f.z1 - f.z0) * e);
      deps.setMapCenter([f.x0 + (f.x1 - f.x0) * e, f.y0 + (f.y1 - f.y0) * e]);
      clampViewCenter();
      if (t >= 1) E.fly = null;
      onViewChange();
    }
    if (E.trackUnit && !E.drag && !E.pinch && !E.fly && !E.inertia) {
      const wp = getUnitWorldPos(E.trackUnit.kind, E.trackUnit.idx, Date.now());
      if (wp) {
        const mc = deps.getMapCenter();
        deps.setMapCenter([mc[0] + (wp[0] - mc[0]) * 0.22, mc[1] + (wp[1] - mc[1]) * 0.22]);
        clampViewCenter();
      } else {
        E.trackUnit = null;
      }
    }
  }

  function request() {
    if (E.raf || !E.cv) return;
    E.raf = requestAnimationFrame(loop);
  }

  function loop(ts: number) {
    E.raf = 0;
    if (!E.cv || document.hidden) return;
    try {
      const now = Date.now();
      const th = themeNow();
      if (th !== E.theme) {
        E.theme = th;
        E.miniKey = '';
        E.baseKey = '';
        E.baseCache = null;
      }
      stepAnims(ts);
      const movingNow = isMoving();
      const cacheWarm = !!(E.baseBmp && E.baseCache);
      if (!movingNow || cacheWarm || E.dpr < 1.75 || ts - E.lastDrawTs >= 32) {
        drawFrame(now);
        E.lastDrawTs = ts;
      }
      if (typeof deps.hudTick === 'function') deps.hudTick(ts);
    } catch (err) {
      if (typeof console !== 'undefined' && console.error) {
        console.error('[MapEngine] render loop error:', err);
      }
    }
    const moving = isMoving();
    const S = deps.getState();
    if (moving) {
      E.raf = requestAnimationFrame(loop);
    } else {
      clearTimeout(E.tmr);
      E.tmr = window.setTimeout(() => {
        E.tmr = 0;
        request();
      }, S.trip || E.trackUnit || E.pinnedUnit ? 75 : S.fx === 1 ? 110 : 220);
    }
  }

  // ---------- Kurulum ----------
  function resize(force?: boolean) {
    if (!E.cv || !E.wrap) return;
    const r = E.wrap.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) {
      E.W = 0;
      E.H = 0;
      E.baseCache = null;
      E.baseKey = '';
      if (!E.resizeRaf) {
        E.resizeRaf = requestAnimationFrame(() => {
          E.resizeRaf = 0;
          resize(true);
        });
      }
      return;
    }
    const W = Math.max(120, Math.round(r.width));
    const H = Math.max(120, Math.round(r.height));
    const dpr = Math.min(window.devicePixelRatio || 1, E.dprCap);
    if (!force && W === E.W && H === E.H && dpr === E.dpr) return;
    E.W = W;
    E.H = H;
    E.dpr = dpr;
    E.lastDrawTs = 0;
    E.cv.width = Math.max(1, Math.round(W * dpr));
    E.cv.height = Math.max(1, Math.round(H * dpr));
    E.cv.style.width = '100%';
    E.cv.style.height = '100%';
    if (deps.getMapZoom() < zMin()) deps.setMapZoom(zMin());
    clampViewCenter();
    onViewChange();
    invalidateLabels();
    E.miniKey = '';
    E.baseKey = '';
    E.baseCache = null;
    E.weatherPool = null;
    E.weatherTs = 0;
    request();
  }

  function mount(cv: HTMLCanvasElement, wrap: HTMLElement) {
    if (E.cv === cv) return;
    E.cv = cv;
    E.wrap = wrap;
    E.ctx = cv.getContext('2d');
    E.theme = themeNow();
    if (!E.geo) buildGeo();
    bindGestures();
    if (window.ResizeObserver) {
      if (E.ro) E.ro.disconnect();
      E.ro = new ResizeObserver(() => resize());
      E.ro.observe(wrap);
    }
    if (!E.onWinResize) {
      E.onWinResize = () => resize(true);
      window.addEventListener('resize', E.onWinResize);
      window.addEventListener('orientationchange', E.onWinResize);
      if (window.visualViewport) window.visualViewport.addEventListener('resize', E.onWinResize);
    }
    syncState();
    resize(true);
    if (E.resizeRaf) cancelAnimationFrame(E.resizeRaf);
    E.resizeRaf = requestAnimationFrame(() => {
      E.resizeRaf = 0;
      if (E.cv && E.wrap && E.cv.isConnected) resize(true);
    });
  }

  function unmount() {
    if (E.ro) {
      E.ro.disconnect();
      E.ro = null;
    }
    if (E.onWinResize) {
      window.removeEventListener('resize', E.onWinResize);
      window.removeEventListener('orientationchange', E.onWinResize);
      if (window.visualViewport) window.visualViewport.removeEventListener('resize', E.onWinResize);
      E.onWinResize = null;
    }
    cancelAnimationFrame(E.raf);
    E.raf = 0;
    cancelAnimationFrame(E.resizeRaf);
    E.resizeRaf = 0;
    clearTimeout(E.tmr);
    E.tmr = 0;
    E.cv = null;
    E.ctx = null;
    E.wrap = null;
    E.baseCache = null;
  }

  // ---------- API ----------
  function flyTo(x: number, y: number, z?: number | null, dur?: number) {
    E.inertia = 0;
    const zTarget = clamp(z == null ? deps.getMapZoom() : z, zMin(), ZMAX);
    const clampedTarget = clampCenter(x, y, baseScale() * zTarget, E.W, E.H);
    const mc = deps.getMapCenter();
    E.fly = {
      x0: mc[0],
      y0: mc[1],
      z0: deps.getMapZoom(),
      x1: clampedTarget[0],
      y1: clampedTarget[1],
      z1: zTarget,
      t0: performance.now(),
      dur: dur || 380,
    };
    request();
  }

  function flyToAnchored(wp: WorldPoint, ox: number, oy: number, z1: number, dur?: number) {
    const s1 = baseScale() * z1;
    const x1 = wp[0] - (ox - E.W / 2) / s1;
    const y1 = wp[1] - (oy - E.H / 2) / s1;
    flyTo(x1, y1, z1, dur);
  }

  function zoomBy(d: number, ax?: number, ay?: number) {
    const ox = ax == null ? E.W / 2 : ax;
    const oy = ay == null ? E.H / 2 : ay;
    const before = s2wNow(ox, oy);
    const z1 = clamp(+(deps.getMapZoom() + d).toFixed(3), zMin(), ZMAX);
    flyToAnchored(before, ox, oy, z1, 220);
  }

  function setView(x: number, y: number, z?: number | null) {
    deps.setMapCenter([x, y]);
    if (z != null) deps.setMapZoom(clamp(z, zMin(), ZMAX));
    clampViewCenter();
    E.fly = null;
    E.inertia = 0;
    onViewChange();
    request();
  }

  function markDirty() {
    E.hist = deps.getHistVer();
    E.miniKey = '';
    E.baseKey = '';
    E.baseCache = null;
    request();
  }

  function sync() {
    syncState();
    request();
  }

  // ---------- Dokunma / fare ----------
  function bindGestures() {
    const el = E.cv as HTMLCanvasElement | null;
    if (!el) return;
    el.style.touchAction = 'none';
    if (!el.hasAttribute('tabindex')) el.tabIndex = 0;
    el.style.outline = 'none';
    const pos = (e: PointerEvent | WheelEvent | MouseEvent): [number, number] => {
      const r = el.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };

    el.onpointerdown = (e: PointerEvent) => {
      try {
        if (typeof el.setPointerCapture === 'function') el.setPointerCapture(e.pointerId);
      } catch (_) {
        // ignore
      }
      const [x, y] = pos(e);
      if (E.ptrs.size >= 2 && !E.ptrs.has(e.pointerId)) E.ptrs.clear();
      E.ptrs.set(e.pointerId, { x, y });
      E.inertia = 0;
      E.fly = null;
      E.pz = null;
      E.moved = false;
      if (E.ptrs.size === 1) {
        E.drag = { x, y, t: performance.now(), sx: x, sy: y, lx: x, ly: y, lt: performance.now() };
        E.vx = E.vy = 0;
      } else if (E.ptrs.size === 2) {
        const [a, b] = [...E.ptrs.values()];
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        E.pinch = {
          d0: Math.hypot(a.x - b.x, a.y - b.y) || 1,
          z0: deps.getMapZoom(),
          wp: s2wNow(mx, my),
          mx,
          my,
          zt: deps.getMapZoom(),
        };
        E.drag = null;
        E.vx = E.vy = 0;
        E.moved = true;
        E.trackUnit = null;
      }
      request();
    };

    el.onpointermove = (e: PointerEvent) => {
      const [x, y] = pos(e);
      if (!E.ptrs.has(e.pointerId)) {
        if (e.pointerType !== 'touch') {
          const hit = hitTest(x, y, false);
          const uHit = hitUnit(x, y, false);
          let nextUnit: { kind: 'trip' | 'cv' | 'fleet' | 'npc'; idx: number } | null = null;
          let nextCity: number | null = hit >= 0 ? hit : null;
          if (uHit) {
            if (nextCity === null) {
              nextUnit = { kind: uHit.kind, idx: uHit.idx };
            } else if (E.screenMarkers[nextCity]) {
              const cm = E.screenMarkers[nextCity];
              const dCity = Math.hypot(x - cm.sx, y - cm.sy);
              if (uHit.dist <= dCity + 1) {
                nextUnit = { kind: uHit.kind, idx: uHit.idx };
                nextCity = null;
              }
            }
          }
          const S = deps.getState();
          const rd = nextCity === null && !nextUnit && !S.trip ? hitRoad(x, y, false) : null;
          const changed =
            nextCity !== E.hoverCity ||
            (nextUnit?.kind ?? '') !== (E.hoverUnit?.kind ?? '') ||
            (nextUnit?.idx ?? -1) !== (E.hoverUnit?.idx ?? -1) ||
            (rd?.[0] ?? -1) !== (E.hoverRoad?.[0] ?? -1) ||
            (rd?.[1] ?? -1) !== (E.hoverRoad?.[1] ?? -1);
          E.hoverUnit = nextUnit;
          E.hoverCity = nextCity;
          E.hoverRoad = rd;
          E.hoverXY = [x, y];
          el.style.cursor = nextUnit || nextCity !== null || rd ? 'pointer' : 'grab';
          if (changed || rd || nextCity !== null || nextUnit) request();
        }
        return;
      }
      E.ptrs.set(e.pointerId, { x, y });
      if (E.pinch && E.ptrs.size >= 2) {
        const [a, b] = [...E.ptrs.values()];
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        E.pinch.zt = clamp((E.pinch.z0 * d) / E.pinch.d0, zMin(), ZMAX);
        E.pinch.mx = mx;
        E.pinch.my = my;
        request();
        return;
      }
      const d = E.drag;
      if (!d) return;
      const dx = x - d.lx;
      const dy = y - d.ly;
      const tn = performance.now();
      if (!E.moved && Math.hypot(x - d.sx, y - d.sy) > 6) {
        E.moved = true;
        E.trackUnit = null;
        E.hoverUnit = null;
        E.hoverCity = null;
        E.hoverRoad = null;
      }
      if (E.moved) {
        const s = scale();
        const c = deps.getMapCenter();
        deps.setMapCenter([c[0] - dx / s, c[1] - dy / s]);
        clampViewCenter();
        const dtm = Math.max(1, tn - d.lt);
        E.vx = E.vx * 0.45 + (dx / dtm) * 0.55;
        E.vy = E.vy * 0.45 + (dy / dtm) * 0.55;
        d.lx = x;
        d.ly = y;
        d.lt = tn;
        request();
      }
    };

    el.onpointerleave = () => {
      if (E.hoverCity !== null || E.hoverRoad !== null || E.hoverUnit !== null) {
        E.hoverUnit = null;
        E.hoverCity = null;
        E.hoverRoad = null;
        E.hoverXY = null;
        el.style.cursor = 'grab';
        request();
      }
    };

    const end = (e: PointerEvent) => {
      if (!E.ptrs.has(e.pointerId)) return;
      const [x, y] = pos(e);
      E.ptrs.delete(e.pointerId);
      if (E.pinch) {
        if (E.ptrs.size < 2) {
          E.pinch = null;
          E.vx = E.vy = 0;
          if (E.ptrs.size === 1) {
            const [p] = [...E.ptrs.values()];
            E.drag = {
              x: p.x,
              y: p.y,
              t: performance.now(),
              sx: p.x,
              sy: p.y,
              lx: p.x,
              ly: p.y,
              lt: performance.now(),
            };
            E.moved = true;
          }
        }
        request();
        return;
      }
      const d = E.drag;
      E.drag = null;
      if (d && !E.moved && e.type === 'pointerup') {
        tap(x, y, e.pointerType === 'touch' || e.pointerType === 'pen');
        return;
      }
      if (
        d &&
        E.moved &&
        e.type === 'pointerup' &&
        performance.now() - d.lt < 120 &&
        Math.hypot(E.vx, E.vy) > 0.05
      ) {
        E.inertia = 1;
        E.inertiaT = performance.now();
      }
      request();
    };

    el.onpointerup = end;
    el.onpointercancel = end;
    el.onlostpointercapture = end;
    el.onwheel = (e: WheelEvent) => {
      e.preventDefault();
      E.wheelT = performance.now();
      E.inertia = 0;
      E.fly = null;
      E.trackUnit = null;
      const [x, y] = pos(e);
      const zBase = E.pz ? E.pz.zt : deps.getMapZoom();
      const zt = clamp(zBase * Math.exp(-e.deltaY * 0.0016), zMin(), ZMAX);
      const wp = E.pz && Math.hypot(E.pz.x - x, E.pz.y - y) < 12 ? E.pz.wp : s2wNow(x, y);
      E.pz = { zt, wp, x, y };
      request();
    };
    el.ondblclick = (e: MouseEvent) => {
      const [x, y] = pos(e);
      const z = deps.getMapZoom();
      zoomBy(z < 5 ? z * 0.9 : -z * 0.6, x, y);
    };
    const smoothPan = (dxPx: number, dyPx: number) => {
      E.trackUnit = null;
      E.fly = null;
      panBy(dxPx * 0.4, dyPx * 0.4);
      E.vx = -dxPx * 0.0045;
      E.vy = -dyPx * 0.0045;
      E.inertia = 1;
      E.inertiaT = performance.now();
      request();
    };
    el.onkeydown = (e: KeyboardEvent) => {
      const k = e.key;
      if (k === '+' || k === '=') {
        e.preventDefault();
        e.stopPropagation();
        zoomBy(0.5);
      } else if (k === '-' || k === '_') {
        e.preventDefault();
        e.stopPropagation();
        zoomBy(-0.5);
      } else if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        e.preventDefault();
        e.stopPropagation();
        smoothPan(-90, 0);
      } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        e.preventDefault();
        e.stopPropagation();
        smoothPan(90, 0);
      } else if (k === 'ArrowUp' || k === 'w' || k === 'W') {
        e.preventDefault();
        e.stopPropagation();
        smoothPan(0, -90);
      } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
        e.preventDefault();
        e.stopPropagation();
        smoothPan(0, 90);
      } else if (k === 'Escape') {
        const searchBox = document.getElementById('mxSearch');
        const searchOpen = !!(searchBox && !searchBox.hidden);
        const hadUnit = !!(E.pinnedUnit || E.trackUnit);
        E.pinnedUnit = null;
        E.trackUnit = null;
        E.hoverUnit = null;
        E.hoverCity = null;
        E.hoverRoad = null;
        if (searchOpen) {
          e.preventDefault();
          e.stopPropagation();
          if (deps.closeSearch) deps.closeSearch();
          else if (searchBox) searchBox.hidden = true;
          request();
        } else if (deps.getSelRoad() !== null || deps.getSel() !== null || hadUnit) {
          e.preventDefault();
          e.stopPropagation();
          deps.setSelRoad(null);
          deps.setSel(null);
          deps.refreshMapUI();
          request();
        }
      }
    };
  }

  let _lastTap = 0;
  let _lastTapXY: [number, number] = [0, 0];
  function tap(x: number, y: number, isTouch = false) {
    const uHit = hitUnit(x, y, isTouch);
    const hit = hitTest(x, y, isTouch);
    const now = performance.now();
    if (!uHit && now - _lastTap < 320 && Math.hypot(x - _lastTapXY[0], y - _lastTapXY[1]) < 24 && hit < 0) {
      const z = deps.getMapZoom();
      zoomBy(z < 5 ? z * 0.9 : -z * 0.6, x, y);
      _lastTap = 0;
      return;
    }
    _lastTap = now;
    _lastTapXY = [x, y];
    const S = deps.getState();

    // Prioritize direct unit hits so players can focus/track units and pin tooltips on touch too
    if (uHit) {
      E.pinnedUnit = { kind: uHit.kind, idx: uHit.idx };
      E.trackUnit = { kind: uHit.kind, idx: uHit.idx };
      if (deps.getSelRoad()) deps.setSelRoad(null);
      deps.beep(520, 0.04);
      const wp = getUnitWorldPos(uHit.kind, uHit.idx);
      if (wp) flyTo(wp[0], wp[1], Math.max(deps.getMapZoom(), 2.6), 340);
      deps.refreshMapUI();
      request();
      return;
    }

    E.pinnedUnit = null;
    E.trackUnit = null;
    if (hit >= 0) {
      deps.pick(hit);
    } else {
      const rd = !S.trip ? hitRoad(x, y, isTouch) : null;
      if (rd) {
        deps.setSelRoad(rd);
        deps.setSel(null);
        deps.beep(440, 0.03);
        deps.refreshMapUI();
      } else if (deps.getSelRoad()) {
        deps.setSelRoad(null);
        deps.refreshMapUI();
      } else if (deps.getSel() !== null && !S.trip) {
        deps.setSel(null);
        deps.refreshMapUI();
      } else {
        request();
      }
    }
  }

  function hitUnit(
    x: number,
    y: number,
    forceCoarse?: boolean,
  ): { kind: 'trip' | 'cv' | 'fleet' | 'npc'; idx: number; dist: number } | null {
    const units = E.screenUnits;
    if (!units || !units.length) return null;
    const coarse =
      !!forceCoarse ||
      (typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer:coarse)').matches);
    const pad = coarse ? 9 : 4;
    for (let k = units.length - 1; k >= 0; k--) {
      const u = units[k];
      const d = Math.hypot(x - u.sx, y - u.sy);
      if (d <= u.r + pad) return { kind: u.kind, idx: u.idx, dist: d };
    }
    return null;
  }

  function hitTest(x: number, y: number, forceCoarse?: boolean): number {
    if (!E.geo) return -1;
    const s = scale();
    const mc = deps.getMapCenter();
    const ox = -mc[0] * s + E.W / 2;
    const oy = -mc[1] * s + E.H / 2;
    const markers = ensureMarkers(s);
    const screenM: ScreenMarker[] = markers.map((m) => ({
      sx: m.wsx + ox,
      sy: m.wsy + oy,
      r: m.r,
    }));
    const coarse =
      !!forceCoarse ||
      (typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer:coarse)').matches);
    return hitTestCity(x, y, screenM, E.lab, E.pri, coarse);
  }

  function hitRoad(x: number, y: number, forceCoarse?: boolean): [number, number] | null {
    const g = E.geo;
    if (!g) return null;
    const s = scale();
    const coarse =
      !!forceCoarse ||
      (typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer:coarse)').matches);
    let best: [number, number] | null = null;
    let bd = coarse ? 20 : 12;
    const mc = deps.getMapCenter();
    const X = (wx: number) => (wx - mc[0]) * s + E.W / 2;
    const Y = (wy: number) => (wy - mc[1]) * s + E.H / 2;
    const dseg = (x1: number, y1: number, x2: number, y2: number) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const l2 = dx * dx + dy * dy || 1;
      let t = ((x - x1) * dx + (y - y1) * dy) / l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
    };
    const test = (e: { a: number; b: number }, cx: number, cy: number) => {
      const [ax, ay] = g.xy[e.a];
      const [bx, by] = g.xy[e.b];
      let px = X(ax);
      let py = Y(ay);
      for (let k = 1; k <= 10; k++) {
        const t = k / 10;
        const u = 1 - t;
        const qx = X(u * u * ax + 2 * u * t * cx + t * t * bx);
        const qy = Y(u * u * ay + 2 * u * t * cy + t * t * by);
        const d = dseg(px, py, qx, qy);
        if (d < bd) {
          bd = d;
          best = [e.a, e.b];
        }
        px = qx;
        py = qy;
      }
    };
    g.landE.forEach((e: any) =>
      test(
        e,
        e.lc ? e.lc[0] : (g.xy[e.a][0] + g.xy[e.b][0]) / 2,
        e.lc ? e.lc[1] : (g.xy[e.a][1] + g.xy[e.b][1]) / 2,
      ),
    );
    g.seaE.forEach((e: any) => test(e, e.cx, e.cy));
    return best;
  }

  // ---------- Mini harita ----------
  function mountMini(cv: HTMLCanvasElement | null) {
    E.mini = cv;
    E.miniCtx = cv ? cv.getContext('2d') : null;
    E.miniKey = '';
    if (cv) {
      const pan = (e: PointerEvent) => {
        const r = cv.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const [wx, wy] = miniPointToWorld((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
        setView(wx, wy);
      };
      let dn = false;
      cv.onpointerdown = (e) => {
        e.stopPropagation();
        dn = true;
        try {
          cv.setPointerCapture(e.pointerId);
        } catch (_) {
          // ignore
        }
        pan(e);
      };
      cv.onpointermove = (e) => {
        if (dn) {
          e.stopPropagation();
          pan(e);
        }
      };
      cv.onpointerup = cv.onpointercancel = () => {
        dn = false;
      };
    }
  }

  function updateMini() {
    const cv = E.mini;
    const x = E.miniCtx;
    if (!cv || !x || !cv.isConnected || !E.W || !E.H || !E.geo) return;
    if (cv.style.display === 'none') return;
    const w = cv.clientWidth;
    const h = cv.clientHeight;
    if (!w || !h || w <= 0 || h <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const mw = Math.round(w * dpr);
    const mh = Math.round(h * dpr);
    if (mw <= 0 || mh <= 0) return;
    if (cv.width !== mw || cv.height !== mh) {
      cv.width = mw;
      cv.height = mh;
      E.miniKey = '';
    }
    if (cv.width <= 0 || cv.height <= 0) return;
    const key = baseKeyNow() + '|' + terrStates() + '|' + w + 'x' + h;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'source-over';
    x.clearRect(0, 0, cv.width, cv.height);
    x.fillStyle = pal().seaMid;
    x.fillRect(0, 0, cv.width, cv.height);

    let miniPainted = false;
    if (!E.disableMiniCache) {
      try {
        if (E.miniKey !== key || !E.miniBmp || E.miniBmp.width !== cv.width || E.miniBmp.height !== cv.height) {
          let t = document.createElement('canvas');
          t.width = cv.width;
          t.height = cv.height;
          let mctx = t.getContext('2d', E.miniBmpSoftware ? { willReadFrequently: true } : undefined);
          if (mctx && t.width > 0 && t.height > 0) {
            paintBase(mctx, w / MAP_W, 0, 0, w, h, dpr, true);
            if (!E.miniBmpVerified) {
              let pxCheck = mctx.getImageData(0, 0, 1, 1).data;
              if (pxCheck[3] === 0 && !E.miniBmpSoftware) {
                E.miniBmpSoftware = true;
                const swMini = document.createElement('canvas');
                swMini.width = cv.width;
                swMini.height = cv.height;
                const swCtx = swMini.getContext('2d', { willReadFrequently: true });
                if (swCtx && swMini.width > 0 && swMini.height > 0) {
                  paintBase(swCtx, w / MAP_W, 0, 0, w, h, dpr, true);
                  pxCheck = swCtx.getImageData(0, 0, 1, 1).data;
                  if (pxCheck[3] > 0) {
                    t = swMini;
                    mctx = swCtx;
                  }
                }
              }
              if (pxCheck[3] === 0) {
                E.disableMiniCache = true;
                warnMapFallback('miniBmp', 'Offscreen minimap rendered transparent; using direct paint');
              } else {
                E.miniBmpVerified = true;
              }
            }
            if (!E.disableMiniCache) {
              E.miniBmp = t;
              E.miniKey = key;
            }
          }
        }
        if (!E.disableMiniCache && E.miniBmp && E.miniBmp.width > 0 && E.miniBmp.height > 0) {
          x.drawImage(E.miniBmp, 0, 0, cv.width, cv.height);
          miniPainted = true;
        }
      } catch (err) {
        reportMapError('miniCache', err);
        E.miniBmp = null;
        E.miniKey = '';
      }
    }
    if (!miniPainted) {
      paintBase(x, w / MAP_W, 0, 0, w, h, dpr, true);
    }
    x.setTransform(dpr, 0, 0, dpr, 0, 0);

    const sx = w / MAP_W;
    const sy = h / MAP_H;
    const dk = E.theme === 'dark';
    const P = pal();

    // Inner brass hairline & corner brackets
    x.strokeStyle = dk ? 'rgba(156,126,60,.55)' : 'rgba(130,96,42,.55)';
    x.lineWidth = 1;
    x.strokeRect(1.5, 1.5, w - 3, h - 3);
    x.strokeStyle = P.frameGold;
    x.lineWidth = 1.4;
    const br = 6;
    x.beginPath();
    x.moveTo(2, 2 + br); x.lineTo(2, 2); x.lineTo(2 + br, 2);
    x.moveTo(w - 2 - br, 2); x.lineTo(w - 2, 2); x.lineTo(w - 2, 2 + br);
    x.moveTo(2, h - 2 - br); x.lineTo(2, h - 2); x.lineTo(2 + br, h - 2);
    x.moveTo(w - 2 - br, h - 2); x.lineTo(w - 2, h - 2); x.lineTo(w - 2, h - 2 - br);
    x.stroke();

    for (let i = 0; i < C.length; i++) {
      const [a, b] = E.geo.xy[i];
      const cap = i === 0 || CAPS.has(C[i].n);
      const hub = !cap && MAJOR_HUBS.has(C[i].n);
      if (cap || hub) {
        x.fillStyle = cap ? '#e5b84b' : '#c89b3c';
        x.fillRect(a * sx - 1.1, b * sy - 1.1, 2.2, 2.2);
      } else {
        x.fillStyle = dk ? 'rgba(235,220,180,.62)' : 'rgba(58,42,24,.60)';
        x.fillRect(a * sx - 0.6, b * sy - 0.6, 1.2, 1.2);
      }
    }

    const S = deps.getState();
    const me = E.me || E.geo.xy[S.at];
    x.fillStyle = '#8c2b2b';
    x.strokeStyle = '#f4e8c8';
    x.lineWidth = 1.1;
    x.beginPath();
    x.arc(me[0] * sx, me[1] * sy, 3.2, 0, TAU);
    x.fill();
    x.stroke();

    // Synchronized viewport rectangle matching the exact rendered area
    const mc = deps.getMapCenter();
    const vr = miniViewportRect(mc[0], mc[1], scale(), E.W, E.H, w, h);
    x.strokeStyle = dk ? '#e5b84b' : '#8a3b2b';
    x.lineWidth = 1.4;
    x.fillStyle = dk ? 'rgba(229,184,75,.14)' : 'rgba(138,59,43,.14)';
    x.beginPath();
    x.rect(vr.x + 0.7, vr.y + 0.7, Math.max(2, vr.w - 1.4), Math.max(2, vr.h - 1.4));
    x.fill();
    x.stroke();
  }

  function panBy(dxPx: number, dyPx: number) {
    const s = scale();
    const c = deps.getMapCenter();
    deps.setMapCenter([c[0] + dxPx / s, c[1] + dyPx / s]);
    clampViewCenter();
    onViewChange();
    request();
  }

  return {
    E,
    mount,
    unmount,
    resize,
    request,
    sync,
    markDirty,
    flyTo,
    zoomBy,
    panBy,
    setView,
    mountMini,
    hitTest,
    w2s: w2sNow,
    s2w: s2wNow,
    scale,
    zMin,
    defaultZoom: () => defaultZoomForViewport(E.W, E.H, deps.getState()?.defZoom),
    clampCenter: clampViewCenter,
    invalidateLabels,
    refreshFonts,
    updateMini,
    get ready() {
      return !!E.cv;
    },
  };
}
