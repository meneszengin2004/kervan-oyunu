import {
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
  hudTick?: (ts: number) => void;
  getHoverCityInfo?: (cityIdx: number) => { line1: string; line2?: string } | null;
  getHoverRoadInfo?: (a: number, b: number) => { line1: string; line2?: string } | null;
}

interface Palette {
  seaTop: string;
  seaMid: string;
  seaBot: string;
  wave: string;
  glow1: string;
  glow2: string;
  landA: string;
  landB: string;
  landC: string;
  coast: string;
  border: string;
  river: string;
  riverGlow: string;
  lake: string;
  lakeLine: string;
  roadL: string;
  roadS: string;
  mtnA: string;
  mtnB: string;
  mtnLine: string;
  dune: string;
  outerTint: string;
  frameGold: string;
  realmHalo: string;
  seaLbl: string;
  ink: string;
  halo: string;
  realmInk: string;
  tint: number;
}

const PAL: Record<'light' | 'dark', Palette> = {
  light: {
    seaTop: '#88a7a7',
    seaMid: '#96b1ae',
    seaBot: '#a3bab3',
    wave: 'rgba(255,250,235,.18)',
    glow1: 'rgba(244,232,200,.30)',
    glow2: 'rgba(250,242,218,.45)',
    landA: '#f4e8c8',
    landB: '#ead9b0',
    landC: '#dac799',
    coast: '#5a4128',
    border: 'rgba(92,64,34,.52)',
    river: '#6d93a0',
    riverGlow: 'rgba(255,250,235,.35)',
    lake: 'rgba(132,166,174,.88)',
    lakeLine: '#5f8591',
    roadL: 'rgba(104,70,34,.40)',
    roadS: 'rgba(250,242,218,.70)',
    mtnA: '#eadcb8',
    mtnB: '#b79b6c',
    mtnLine: '#7d6240',
    dune: 'rgba(156,122,72,.22)',
    outerTint: 'rgba(42,30,16,.24)',
    frameGold: '#b99a52',
    realmHalo: 'rgba(244,232,200,.82)',
    seaLbl: 'rgba(250,243,222,.78)',
    ink: '#3a2a18',
    halo: 'rgba(246,236,210,.94)',
    realmInk: 'rgba(86,58,28,.62)',
    tint: 0.3,
  },
  dark: {
    seaTop: '#16262d',
    seaMid: '#1b2f37',
    seaBot: '#213a42',
    wave: 'rgba(150,190,200,.07)',
    glow1: 'rgba(120,150,150,.14)',
    glow2: 'rgba(160,190,185,.14)',
    landA: '#3a362c',
    landB: '#322e25',
    landC: '#2a261f',
    coast: '#0b0a07',
    border: 'rgba(225,205,160,.36)',
    river: '#5b8795',
    riverGlow: 'rgba(90,130,140,.18)',
    lake: 'rgba(52,92,108,.85)',
    lakeLine: '#7fb0c0',
    roadL: 'rgba(225,185,110,.34)',
    roadS: 'rgba(160,200,205,.42)',
    mtnA: '#56524a',
    mtnB: '#2e2b25',
    mtnLine: '#968d74',
    dune: 'rgba(200,170,110,.10)',
    outerTint: 'rgba(5,7,10,.45)',
    frameGold: '#8f7436',
    realmHalo: 'rgba(16,20,22,.82)',
    seaLbl: 'rgba(160,190,195,.55)',
    ink: '#ece3cd',
    halo: 'rgba(18,16,12,.88)',
    realmInk: 'rgba(225,205,160,.55)',
    tint: 0.3,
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
    lastDrawTs: 0,
    raf: 0,
    tmr: 0,
    lastTs: 0,
    dprCap: (() => {
      try {
        const v = Number(localStorage.getItem('kervan_dpr'));
        if (v >= 1.25 && v <= 2) return v;
      } catch (_) {
        // ignore storage errors
      }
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
    markKey: '',
    markers: null as MarkerLayout[] | null,
    screenMarkers: [] as ScreenMarker[],
    pri: new Uint8Array(512),
    pill: [] as ({ t: string; c: string } | null)[],
    mark: [] as string[],
    spec: [] as number[],
    order: [] as number[],
    path: [] as number[],
    pathSet: new Set<number>(),
    pathKey: '',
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
    hoverXY: null as [number, number] | null,
    weatherPool: null as WeatherParticle[] | null,
    weatherTs: 0,
  };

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
    g.rivers = RIVERS.map((r) => ({
      path: P(smoothRiverD(r)),
      bounds: computePolyBounds(r, 18),
    }));
    g.lakes = lakes.map((p) => ({
      path: P(smoothPolyD(p)),
      bounds: computePolyBounds(p, 14),
    }));
    g.mtn = MTN.map((m, i) => ({ p: XYp(m[0], m[1]), sc: 0.88 + (i % 3) * 0.16 }));
    g.dunes = DESERT_DUNES.map(([lo, la]) => XYp(lo, la));
    g.xy = C.map((_, i) => deps.XY(i));

    g.landE = LAND_E.map(([a, b]) => {
      const [x1, y1] = g.xy[a];
      const [x2, y2] = g.xy[b];
      const lc = deps.landCtrl(a, b);
      const pad = 28;
      const minX = Math.min(x1, x2, lc ? lc[0] : x1) - pad;
      const minY = Math.min(y1, y2, lc ? lc[1] : y1) - pad;
      const maxX = Math.max(x1, x2, lc ? lc[0] : x1) + pad;
      const maxY = Math.max(y1, y2, lc ? lc[1] : y1) + pad;
      return { a, b, lc, k: Math.min(a, b) + '-' + Math.max(a, b), bounds: [minX, minY, maxX, maxY] as Bounds };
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

    const ix = (n: string) => C.findIndex((c) => c.n === n);
    g.silk = SILK.map(ix)
      .filter((i) => i >= 0)
      .map((i) => g.xy[i]);
    g.realm = [
      ['SELÇUKLU DEVLETİ', 34.2, 39.42, 'seljuk'],
      ['İZNİK İMP.', 28.2, 39.25, 'nicaea'],
      ['LATİN İMP.', 27.2, 41.35, 'latin'],
      ['TRABZON', 40.35, 40.82, 'trebizond'],
      ['KİLİKYA', 34.85, 37.05, 'cilicia'],
      ['ARTUKLU', 39.8, 37.46, 'artuqid'],
      ['EYYUBİLER', 38.5, 34.4, 'ayyubid'],
      ['MISIR (EYYUBİ)', 28.2, 30.25, 'ayyubid'],
      ['KIBRIS KR.', 33.3, 34.45, 'cyprus'],
      ['GÜRCİSTAN', 44.2, 41.25, 'georgia'],
      ['KIPÇAK', 42.0, 46.6, 'kipchak'],
      ['RESÛLÎLER', 45.2, 15.5, 'rasulid'],
      ['UYÛNÎLER', 50.1, 24.4, 'uyunid'],
      ['UMMAN', 56.5, 22.2, 'oman'],
      ['ARAP KABİLELERİ', 45.2, 26.2, 'arab'],
      ['ABBASİLER', 45.1, 32.95, 'abbasid'],
      ['KUDÜS KR.', 34.6, 33.32, 'jerusalem'],
      ['HARZEMŞAHLAR', 48.0, 36.85, 'khwarazm'],
      ['ANTAKYA', 34.95, 35.92, 'antioch'],
      ['GİRİT', 24.9, 34.55, 'venice'],
      ['ATİNA D.', 23.3, 37.15, 'athens'],
      ['MOĞOL İMPARATORLUĞU', 97.0, 44.5, 'chagatai'],
      ['DELHİ SULTANLIĞI', 79.0, 28.5, 'delhi'],
      ['GUCERAT', 71.4, 23.3, 'gujarat'],
      ['RACİPUT', 76.5, 23.9, 'rajput'],
      ['YADAVA', 75.0, 18.2, 'yadava'],
      ['KAKATİYA', 80.5, 18.5, 'kakatiya'],
      ['TİBET', 89.5, 32.0, 'tibet'],
      ['ÇOLA', 77.8, 11.5, 'chola'],
      ['JİN HANEDANLIĞI', 113.5, 35.0, 'jin'],
      ['GÜNEY SONG', 112.5, 28.0, 'song'],
      ['KİLVA SULTANLIĞI', 38.0, -7.8, 'kilwa'],
      ['MUVAHHİDLER', -4.2, 33.4, 'almohad'],
      ['HAFSÎLER', 9.2, 34.2, 'hafsid'],
      ['ENDÜLÜS', -4.2, 37.4, 'almohad'],
      ['KASTİLYA', -4.2, 40.8, 'castile'],
      ['PORTEKİZ', -8.2, 39.4, 'portugal'],
      ['ARAGON', 0.4, 41.2, 'aragon'],
      ['CENEVİZ', 8.2, 44.3, 'genoa'],
      ['FLORANSA', 11.2, 43.4, 'florence'],
      ['VENEDİK', 13.5, 45.1, 'venice'],
      ['PAPALIK', 12.8, 42.3, 'papal'],
      ['SİCİLYA', 15.2, 39.2, 'sicily'],
      ['MACARİSTAN', 19.8, 47.0, 'hungary'],
      ['BULGAR İMP.', 25.0, 43.2, 'bulgar'],
      ['EPİRUS', 21.2, 40.2, 'epirus'],
      ['SIRBİSTAN', 20.1, 43.3, 'serbia'],
      ['BOSNA', 17.9, 43.8, 'bosnia'],
      ['AHAYA', 22.1, 37.3, 'achaea'],
      ['RAGUSA', 17.9, 42.6, 'ragusa'],
    ].map(([t, lo, la, st]) => ({ t, p: XYp(lo as number, la as number), st }));
    g.seaLbl = [
      ['K A R A D E N İ Z', 33.2, 43.4, 0],
      ['A K D E N İ Z', 30.2, 34.45, 0],
      ['H A Z A R', 51.2, 41.6, 0],
      ['ADALAR DENİZİ', 25.15, 37.85, -72],
      ['B A H R - İ   Z E N C', 52.0, -3.5, 0],
      ['H İ N T   O K Y A N U S U', 64.0, 6.0, 0],
      ['B E N G A L   K Ö R F E Z İ', 88.0, 14.0, 0],
      ['G Ü N E Y   Ç İ N   D E N İ Z İ', 114.0, 15.0, 0],
      ['D O Ğ U   Ç İ N   D E N İ Z İ', 126.0, 28.0, 0],
      ['B Ü Y Ü K   O K Y A N U S', 132.0, 12.0, 0],
      ['BATI AKDENİZ', 4.8, 39.3, 0],
      ['ATLAS OKYANUSU', -9.4, 34.2, -80],
    ].map(([t, lo, la, rot]) => ({ t, p: XYp(lo as number, la as number), rot }));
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
    const c = newCanvas(96, 40);
    const x = c.getContext('2d')!;
    x.strokeStyle = '#fff';
    x.lineWidth = 1.1;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(6, 12);
    x.quadraticCurveTo(16, 6, 26, 12);
    x.quadraticCurveTo(36, 18, 46, 12);
    x.moveTo(54, 30);
    x.quadraticCurveTo(64, 24, 74, 30);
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
      const v = (120 + rnd() * 135) | 0;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
      d.data[i + 3] = Math.round(rnd() * 26);
    }
    x.putImageData(d, 0, 0);
    _noiseTile = c;
    return c;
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
    return [
      E.theme,
      mg < 0 && mg !== -2 && mg !== -4 && mg !== -5 && mg !== -7 ? 'p' : mg,
      mg === -7 ? deps.ssnIdx() : '',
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
    const P = pal();
    const g = E.geo;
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

    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, w * ratio, h * ratio);

    // Seamless full-viewport sea base (no clipped slabs on tall/ultrawide screens)
    const sg = x.createLinearGradient(0, 0, 0, h * ratio);
    sg.addColorStop(0, P.seaTop);
    sg.addColorStop(0.5, P.seaMid);
    sg.addColorStop(1, P.seaBot);
    x.fillStyle = sg;
    x.fillRect(0, 0, w * ratio, h * ratio);

    // Subtle sea wave pattern locked cleanly to world origin
    try {
      const pt = x.createPattern(waveTile(), 'repeat');
      if (pt) {
        const ws = isMini ? ratio * 0.45 : ratio * clamp(s * 2.2, 0.72, 1.35);
        pt.setTransform(new DOMMatrix([ws, 0, 0, ws, ox * ratio, oy * ratio]));
        x.globalAlpha = E.theme === 'dark' ? 0.3 : 0.38;
        x.fillStyle = pt;
        x.fillRect(0, 0, w * ratio, h * ratio);
        x.globalAlpha = 1;
      }
    } catch (_) {
      // ignore pattern error
    }

    const k = s * ratio;
    x.setTransform(k, 0, 0, k, ox * ratio, oy * ratio);
    const px = (v: number) => (v * ratio) / k;

    // World-locked cartographic map frame [16, 16, MAP_W - 32, MAP_H - 32]
    const frameX = 16;
    const frameY = 16;
    const frameW = MAP_W - 32;
    const frameH = MAP_H - 32;

    x.save();
    const framePath = new Path2D();
    framePath.rect(frameX, frameY, frameW, frameH);
    x.clip(framePath);

    // Coast glows
    x.lineJoin = 'round';
    x.lineCap = 'round';
    x.strokeStyle = P.glow1;
    x.lineWidth = px(16);
    x.stroke(g.land);
    x.strokeStyle = P.glow2;
    x.lineWidth = px(6);
    x.stroke(g.land);
    if (boundsIntersect(viewBounds, g.cyprus.bounds)) {
      x.strokeStyle = P.glow1;
      x.lineWidth = px(11);
      x.stroke(g.cyprus.path);
    }
    for (const q of g.aegean) {
      if (!boundsIntersect(viewBounds, q.bounds)) continue;
      x.strokeStyle = P.glow1;
      x.lineWidth = px(10);
      x.stroke(q.path);
    }

    // Landmass fill
    const lg = x.createRadialGradient(MAP_W * 0.45, MAP_H * 0.46, 60, MAP_W * 0.45, MAP_H * 0.46, MAP_W * 0.62);
    lg.addColorStop(0, P.landA);
    lg.addColorStop(0.62, P.landB);
    lg.addColorStop(1, P.landC);
    x.fillStyle = lg;
    x.fill(g.land);

    // Paper grain clipped to land
    x.save();
    x.clip(g.land);
    try {
      const pt = x.createPattern(noiseTile(), 'repeat');
      if (pt) {
        pt.setTransform(new DOMMatrix([ratio * 0.9, 0, 0, ratio * 0.9, ox * ratio, oy * ratio]));
        x.setTransform(1, 0, 0, 1, 0, 0);
        x.globalAlpha = E.theme === 'dark' ? 0.52 : 0.76;
        x.fillStyle = pt;
        x.fillRect(0, 0, w * ratio, h * ratio);
        x.globalAlpha = 1;
        x.setTransform(k, 0, 0, k, ox * ratio, oy * ratio);
      }
    } catch (_) {
      // ignore
    }

    // Political territories & borders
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
    const opFor = (st: string) => (tax ? 0.5 : dng ? (ws && ws.has(st) ? 0.4 : 0.1) : P.tint);
    const geoM = mg === -5 || mg === -7;

    if (!geoM) {
      for (let i = 0; i < TERR.length; i++) {
        const t = TERR[i];
        if (t.isl) continue;
        const tp = g.terrPoly[i];
        if (!boundsIntersect(viewBounds, tp.bounds)) continue;
        x.globalAlpha = opFor(t.st);
        x.fillStyle = fillFor(t.st);
        x.fill(tp.path);
      }
      x.globalAlpha = 1;
      x.strokeStyle = P.border;
      x.lineWidth = px(1.25);
      x.setLineDash([px(7), px(3), px(1.5), px(3)]);
      for (let i = 0; i < TERR.length; i++) {
        const t = TERR[i];
        if (t.isl) continue;
        const tp = g.terrPoly[i];
        if (!boundsIntersect(viewBounds, tp.bounds)) continue;
        x.stroke(tp.path);
      }
      x.setLineDash([]);
    }

    // World-locked geographic latitude/longitude graticule
    if (!isMini) {
      const grat = computeGraticuleTicks(viewBounds, s > 0.4 ? 5 : 10);
      x.save();
      x.strokeStyle = E.theme === 'dark' ? 'rgba(225,205,160,.09)' : 'rgba(92,64,34,.11)';
      x.lineWidth = px(0.8);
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
      x.setLineDash([]);
      x.restore();
    }

    // Desert dunes
    if (!isMini && s > 0.14) {
      x.strokeStyle = P.dune;
      x.lineWidth = px(1);
      for (const [dx, dy] of g.dunes) {
        if (dx < viewBounds[0] - 20 || dx > viewBounds[2] + 20 || dy < viewBounds[1] - 10 || dy > viewBounds[3] + 10) {
          continue;
        }
        x.beginPath();
        x.moveTo(dx - 12, dy);
        x.quadraticCurveTo(dx - 4, dy - 4.5, dx + 4, dy);
        x.quadraticCurveTo(dx + 10, dy + 4.5, dx + 16, dy);
        x.stroke();
      }
    }

    // Climate mode overlay
    if (mg === -7) {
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
        x.translate(cx, cy);
        x.scale(1, ry / rx);
        const gr = x.createRadialGradient(0, 0, rx * 0.15, 0, 0, rx);
        gr.addColorStop(0, `rgba(${col},${al})`);
        gr.addColorStop(1, `rgba(${col},0)`);
        x.fillStyle = gr;
        x.beginPath();
        x.arc(0, 0, rx, 0, TAU);
        x.fill();
        x.restore();
      }
    }
    x.restore(); // end land clip

    // Coastline
    x.strokeStyle = P.coast;
    x.lineWidth = px(1.7);
    x.stroke(g.land);

    // Internal seas with world-anchored gradient (0 -> MAP_H) so pan/zoom never shifts sea colors!
    const internalSeaGrad = x.createLinearGradient(0, 0, 0, MAP_H);
    internalSeaGrad.addColorStop(0, P.seaTop);
    internalSeaGrad.addColorStop(0.5, P.seaMid);
    internalSeaGrad.addColorStop(1, P.seaBot);
    for (const q of g.seas) {
      if (!boundsIntersect(viewBounds, q.bounds)) continue;
      x.fillStyle = internalSeaGrad;
      x.fill(q.path);
      x.strokeStyle = P.glow1;
      x.lineWidth = px(10);
      x.stroke(q.path);
      x.strokeStyle = P.glow2;
      x.lineWidth = px(3.4);
      x.stroke(q.path);
      x.strokeStyle = P.coast;
      x.lineWidth = px(1.5);
      x.stroke(q.path);
    }

    // Islands
    const drawIsl = (path: Path2D, bounds: Bounds, st: string) => {
      if (!boundsIntersect(viewBounds, bounds)) return;
      x.fillStyle = lg;
      x.fill(path);
      if (!geoM) {
        x.globalAlpha = opFor(st);
        x.fillStyle = fillFor(st);
        x.fill(path);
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

    // Rivers & lakes
    x.lineCap = 'round';
    x.strokeStyle = P.riverGlow;
    x.lineWidth = px(3.4);
    for (const r of g.rivers) {
      if (boundsIntersect(viewBounds, r.bounds)) x.stroke(r.path);
    }
    x.strokeStyle = P.river;
    x.lineWidth = px(geoM ? 2 : 1.2);
    for (const r of g.rivers) {
      if (boundsIntersect(viewBounds, r.bounds)) x.stroke(r.path);
    }
    x.fillStyle = P.lake;
    x.strokeStyle = P.lakeLine;
    x.lineWidth = px(1.1);
    for (const l of g.lakes) {
      if (boundsIntersect(viewBounds, l.bounds)) {
        x.fill(l.path);
        x.stroke(l.path);
      }
    }

    // Silk Road gold dotted spine
    x.strokeStyle = 'rgba(160,118,32,.38)';
    x.lineWidth = px(2.6);
    x.setLineDash([px(0.5), px(7)]);
    x.beginPath();
    g.silk.forEach(([a, b]: WorldPoint, i: number) => (i ? x.lineTo(a, b) : x.moveTo(a, b)));
    x.stroke();
    x.setLineDash([]);

    // Trade roads
    if (!geoM) paintRoads(x, px, P, viewBounds);

    // Mountains
    if (!isMini && s > 0.075) {
      const ms = clamp(s * 5.2, 0.5, 0.95) * (geoM ? 1.3 : 1);
      for (const m of g.mtn) {
        const [mx, my] = m.p;
        if (mx < viewBounds[0] - 30 || mx > viewBounds[2] + 30 || my < viewBounds[1] - 30 || my > viewBounds[3] + 30) {
          continue;
        }
        const u = (m.sc * ms) / s;
        x.save();
        x.translate(mx, my);
        x.scale(u, u);
        x.globalAlpha = 0.7;
        x.fillStyle = P.mtnA;
        x.beginPath();
        x.moveTo(-9, 5);
        x.lineTo(0, -7);
        x.lineTo(9, 5);
        x.closePath();
        x.fill();
        x.fillStyle = P.mtnB;
        x.globalAlpha = 0.4;
        x.beginPath();
        x.moveTo(0, -7);
        x.lineTo(9, 5);
        x.lineTo(1.5, 5);
        x.closePath();
        x.fill();
        x.globalAlpha = 0.8;
        x.strokeStyle = P.mtnLine;
        x.lineWidth = px(1.1) / u;
        x.beginPath();
        x.moveTo(-9, 5);
        x.lineTo(0, -7);
        x.lineTo(9, 5);
        x.stroke();
        x.restore();
      }
    }

    x.restore(); // end map frame clip

    // Soft outer border shadow & gold frame — keeps outer sea living & never creates solid cut-off slabs
    x.save();
    x.fillStyle = P.outerTint;
    x.beginPath();
    x.rect(-2000, -2000, MAP_W + 4000, MAP_H + 4000);
    x.rect(frameX, frameY, frameW, frameH);
    x.fill('evenodd');
    x.strokeStyle = P.frameGold;
    x.lineWidth = px(isMini ? 1.4 : 2.2);
    x.strokeRect(frameX, frameY, frameW, frameH);
    if (!isMini) {
      x.strokeStyle = 'rgba(185,154,82,.42)';
      x.lineWidth = px(1);
      x.strokeRect(frameX - px(5), frameY - px(5), frameW + px(10), frameH + px(10));
    }
    x.restore();

    x.setTransform(1, 0, 0, 1, 0, 0);
  }

  function paintRoads(
    x: CanvasRenderingContext2D,
    px: (v: number) => number,
    P: Palette,
    viewBounds: Bounds,
  ) {
    const g = E.geo;
    const dng = deps.getMapGood() === -4;
    const riskCol = (r: number) => (r >= 0.22 ? '#b23a2a' : r >= 0.12 ? '#c98a2a' : '#4f8a5e');

    for (const e of g.landE) {
      if (!boundsIntersect(viewBounds, e.bounds)) continue;
      const [x1, y1] = g.xy[e.a];
      const [x2, y2] = g.xy[e.b];
      if (dng) {
        const r = deps.edgeRisk(e.a, e.b);
        const war = deps.isWarEdge(e.a, e.b);
        x.strokeStyle = war ? '#a8281c' : riskCol(r);
        x.globalAlpha = war || r >= 0.22 ? 0.95 : 0.8;
        x.lineWidth = px(war || r >= 0.22 ? 3 : 2.2);
        x.setLineDash(war ? [px(8), px(3)] : [px(5), px(4)]);
      } else {
        x.strokeStyle = P.roadL;
        x.globalAlpha = 1;
        x.lineWidth = px(1.3);
        x.setLineDash([px(2), px(5)]);
      }
      x.beginPath();
      x.moveTo(x1, y1);
      if (e.lc) x.quadraticCurveTo(e.lc[0], e.lc[1], x2, y2);
      else x.lineTo(x2, y2);
      x.stroke();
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
      } else {
        x.strokeStyle = P.roadS;
        x.globalAlpha = 1;
        x.lineWidth = px(1.3);
        x.setLineDash([px(1.5), px(5)]);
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
    const path =
      T
        ? T.path
        : dest !== null && dest !== undefined && dest !== a
          ? deps.findPath(a, dest, true, deps.getRouteMode()).path
          : [];
    E.path = path;
    E.pathSet = new Set(path);
    E.pathKey = path.join(',');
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

  function ensureMarkers(s: number): MarkerLayout[] {
    const key = Math.round(s * 500) + '|' + E.stateVer;
    if (E.markKey === key && E.markers) return E.markers;
    const meta: MarkerMeta[] = new Array(C.length);
    for (let i = 0; i < C.length; i++) {
      meta[i] = {
        isRoot: i === 0,
        isCap: i === 0 || CAPS.has(C[i].n),
        pri: E.pri[i],
      };
    }
    E.markers = computeMarkerPositions(E.geo.xy, meta, s);
    E.markKey = key;
    return E.markers;
  }

  function ensureLabels(ctx: CanvasRenderingContext2D, s: number): PlacedLabel[] {
    const key = Math.round(s * 500) + '|' + E.stateVer;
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
      if (X < -200 || X > W + 200 || Y < -200 || Y > H + 200) continue;
      const sfs =
        l.t === 'ADALAR DENİZİ' || l.t === 'BATI AKDENİZ' || l.t === 'ATLAS OKYANUSU'
          ? clamp(s * 38, 9, 17)
          : clamp(s * 62, 11, 30);
      ctx.font = `italic 400 ${sfs}px Cardo,Georgia,serif`;
      ctx.save();
      ctx.translate(X, Y);
      if (l.rot) ctx.rotate(l.rot * DEG);
      ctx.fillText(l.t, 0, 0);
      ctx.restore();
    }

    if (s > 0.28) {
      ctx.font = `italic 400 ${clamp(s * 30, 10, 15)}px Cardo,Georgia,serif`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = P.realmHalo;
      ctx.fillStyle = E.theme === 'dark' ? '#a9cfdc' : '#3f6574';
      for (const l of g.riverLbl.concat(g.lakeLbl)) {
        const X = vx(l.p[0]);
        const Y = vy(l.p[1]);
        if (X < -60 || X > W + 60 || Y < -40 || Y > H + 40) continue;
        ctx.save();
        ctx.translate(X, Y);
        if (l.rot) ctx.rotate(l.rot * DEG);
        ctx.strokeText(l.t, 0, 0);
        ctx.fillText(l.t, 0, 0);
        ctx.restore();
      }
    }

    const fs = clamp(s * 52, 10.5, 21);
    ctx.font = `400 ${fs}px Cardo,Georgia,serif`;
    ctx.lineWidth = Math.max(2.5, fs * 0.2);
    ctx.strokeStyle = P.realmHalo;
    try {
      (ctx as any).letterSpacing = (fs * 0.16).toFixed(1) + 'px';
    } catch (_) {
      // ignore
    }
    const placed: [number, number, number, number][] = [];
    for (const r of mg === -5 || mg === -7 ? [] : g.realm) {
      const st = deps.cur(r.st);
      const def = STATES[st];
      if (!def) continue;
      let t = r.t;
      if (st !== r.st || (ORIG.st[st] && def.sn !== ORIG.st[st].sn)) {
        t = def.sn.toLocaleUpperCase('tr-TR');
      }
      if (mg === -2 && TAXS[st]) t += ' %' + Math.round(deps.taxSt(st) * 100);
      const X = vx(r.p[0]);
      const Y = vy(r.p[1]);
      const w = ctx.measureText(t).width;
      if (X + w / 2 < 0 || X - w / 2 > W || Y < -20 || Y > H + 20) continue;
      const b: [number, number, number, number] = [X - w / 2, Y - fs / 2, X + w / 2, Y + fs / 2];
      if (placed.some((p) => b[0] < p[2] && b[2] > p[0] && b[1] < p[3] && b[3] > p[1])) continue;
      placed.push(b);
      ctx.globalAlpha = s > 0.45 ? clamp(0.8 - (s - 0.45) * 1.5, 0, 0.5) : 0.75;
      if (ctx.globalAlpha < 0.04) continue;
      ctx.strokeStyle = P.realmHalo;
      ctx.strokeText(t, X, Y);
      ctx.fillStyle = P.realmInk;
      ctx.fillText(t, X, Y);
    }
    try {
      (ctx as any).letterSpacing = '0px';
    } catch (_) {
      // ignore
    }
    ctx.globalAlpha = 1;
  }

  function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) {
    ctx.fillStyle = col;
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const rr = k % 2 ? r * 0.45 : r;
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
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
    const cap = i === 0 || CAPS.has(C[i].n);
    const dk = E.theme === 'dark';
    const ink = dk ? '#e3d6b4' : '#3a2a18';
    const paper = dk ? '#2b2a24' : '#f6ecd0';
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
    ctx.lineWidth = cap ? 1.9 : 1.4;
    ctx.fillStyle = fill;
    ctx.strokeStyle = mode === 2 ? '#8a3b2b' : ink;
    ctx.beginPath();
    ctx.arc(X, Y, rr, 0, TAU);
    ctx.fill();
    ctx.stroke();
    if (cap) {
      star(ctx, X, Y, rr * 0.66, mode === 1 ? '#3a2a18' : i === 0 ? '#b8861c' : ink);
    } else {
      ctx.fillStyle = mute(stc, dk);
      ctx.beginPath();
      ctx.arc(X, Y, Math.max(1.2, rr * 0.42), 0, TAU);
      ctx.fill();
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
      roundRect(ctx, bx + 1, by, L.w - 2, L.hh, 4);
      ctx.fillStyle = dk ? 'rgba(40,36,26,.96)' : 'rgba(250,240,208,.97)';
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = '#b8861c';
      ctx.stroke();
      ctx.fillStyle = P.ink;
      ctx.fillText(L.txt, bx + 6, by + L.hh / 2 + 0.5);
    } else {
      ctx.lineJoin = 'round';
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = P.halo;
      ctx.strokeText(L.txt, bx + 6, by + L.hh / 2 + 0.5);
      ctx.fillStyle = P.ink;
      ctx.fillText(L.txt, bx + 6, by + L.hh / 2 + 0.5);
    }
    const pl = E.pill[i];
    if (pl) {
      const py = by + L.hh + 1;
      roundRect(ctx, bx + 2, py, L.pw, 14, 7);
      ctx.fillStyle = pl.c;
      ctx.fill();
      ctx.strokeStyle = dk ? 'rgba(20,16,10,.8)' : 'rgba(250,240,208,.95)';
      ctx.lineWidth = 1;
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

    const path = E.path;
    if (path && path.length > 1) {
      const phase = (now / 60) % 22;
      const trace = () => {
        ctx.beginPath();
        for (let k = 0; k < path.length - 1; k++) {
          const u = path[k];
          const v = path[k + 1];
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

    // Draw all 137 markers — ZERO cities are ever hidden!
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
      if (mg === -4 && deps.warAt(i)) {
        ctx.fillStyle = 'rgba(168,64,42,.20)';
        ctx.strokeStyle = '#a8402a';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 2]);
        ctx.beginPath();
        ctx.arc(m.sx, m.sy, rr + 5.5, 0, TAU);
        ctx.fill();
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
        if (L > 0) {
          ctx.fillStyle = 'rgba(184,134,11,' + (0.1 + L * 0.06) + ')';
          ctx.strokeStyle = '#b8860b';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(m.sx, m.sy, rr + 3 + L * 1.8, 0, TAU);
          ctx.fill();
          ctx.stroke();
        }
      }
      markerBody(ctx, i, m.sx, m.sy, rr, stc, 0);
    }

    // Neighbor halo rings
    const pulse = 0.5 + 0.5 * Math.sin(now / 380);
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

  function drawUnits(
    ctx: CanvasRenderingContext2D,
    vx: (x: number) => number,
    vy: (y: number) => number,
    now: number,
  ) {
    const W = E.W;
    const H = E.H;
    const S = deps.getState();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const n of S.npc || []) {
      const [x, y] = deps.posOnPath(n.path || [n.a, n.b], null, n.start, n.end, now);
      const X = vx(x);
      const Y = vy(y);
      if (X < -20 || X > W + 20 || Y < -20 || Y > H + 20) continue;
      const col = (RIV[(n.i || 0) % RIV.length] || { c: '#4f5c5e' }).c;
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
    }

    for (const c of S.cv || []) {
      const [x, y] = c.paused
        ? deps.XY(c.at)
        : deps.posOnPath(c.path || [c.at, c.to], null, c.start || now, c.end, now);
      const X = vx(x);
      const Y = vy(y);
      if (X < -20 || X > W + 20 || Y < -20 || Y > H + 20) continue;
      roundRect(ctx, X - 8, Y - 8, 16, 16, 5);
      ctx.fillStyle = '#3a2a18';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#c9a24a';
      ctx.stroke();
      ctx.font = "11px system-ui,'Noto Color Emoji',sans-serif";
      ctx.fillStyle = '#fff';
      ctx.fillText('🐪', X, Y + 0.5);
    }

    for (const sh of S.fleet || []) {
      if (sh.mode === 'flagship') continue;
      const [x, y] = sh.paused
        ? deps.XY(sh.at)
        : deps.posOnPath(sh.path || [sh.at, sh.to], null, sh.start || now, sh.end, now);
      const X = vx(x);
      const Y = vy(y);
      if (X < -20 || X > W + 20 || Y < -20 || Y > H + 20) continue;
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

    const T = S.trip;
    if (T) {
      const [x, y] = deps.posOnPath(T.path || [T.from, T.to], T.legs, T.start, T.end, now);
      const X = vx(x);
      const Y = vy(y);
      E.me = [x, y];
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

    // 1. Scale bar (bottom-left next to minimap on wide viewports, or bottom-left when mini is at top)
    const bar = computeScaleBar(s);
    const bx = mobilePortrait && sheetOpen ? 12 : miniVis ? (W >= 768 ? 186 : 148) : 14;
    const by = mobilePortrait && sheetOpen ? H - 24 : H - 22;
    if (bx + bar.widthPx + 90 < (sheetOpen && W >= 768 ? W - 410 : W - 75)) {
      ctx.save();
      ctx.fillStyle = dk ? 'rgba(18,22,28,.78)' : 'rgba(248,238,212,.88)';
      ctx.strokeStyle = dk ? 'rgba(225,205,160,.28)' : 'rgba(92,64,34,.35)';
      ctx.lineWidth = 1;
      roundRect(ctx, bx - 6, by - 22, bar.widthPx + 14, 28, 7);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = P.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(bx, by - 8);
      ctx.lineTo(bx, by - 4);
      ctx.lineTo(bx + bar.widthPx, by - 4);
      ctx.lineTo(bx + bar.widthPx, by - 8);
      ctx.stroke();
      ctx.font = '600 10.5px "Fira Sans",system-ui,sans-serif';
      ctx.fillStyle = P.ink;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(bar.label, bx + 1, by - 9);
      ctx.restore();
    }

    // 2. Seljuk 8-pointed Compass Rose (top-left below mode bar on desktop/landscape when unobscured)
    if (W >= 540 && (!sheetOpen || W >= 768)) {
      const cx = W >= 768 ? 40 : 34;
      const cy = H <= 600 ? 78 : 114;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.globalAlpha = 0.88;
      ctx.fillStyle = dk ? 'rgba(20,26,34,.75)' : 'rgba(248,238,212,.85)';
      ctx.strokeStyle = P.frameGold;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, TAU);
      ctx.fill();
      ctx.stroke();

      // Cardinal points
      for (let k = 0; k < 4; k++) {
        ctx.save();
        ctx.rotate((k * Math.PI) / 2);
        ctx.fillStyle = k === 0 ? '#a8402a' : P.ink;
        ctx.beginPath();
        ctx.moveTo(0, -16);
        ctx.lineTo(3.5, 0);
        ctx.lineTo(0, -2.5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = P.frameGold;
        ctx.beginPath();
        ctx.moveTo(0, -16);
        ctx.lineTo(-3.5, 0);
        ctx.lineTo(0, -2.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = P.frameGold;
      ctx.beginPath();
      ctx.arc(0, 0, 2.5, 0, TAU);
      ctx.fill();
      ctx.font = '700 8.5px "Fira Sans",sans-serif';
      ctx.fillStyle = '#a8402a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('K', 0, -16.5);
      ctx.restore();
    }
  }

  function drawHoverTooltip(ctx: CanvasRenderingContext2D, W: number, H: number) {
    if (E.drag || E.pinch) return;
    let info: { line1: string; line2?: string } | null = null;
    let ax = 0;
    let ay = 0;

    if (E.hoverCity !== null && E.screenMarkers[E.hoverCity]) {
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
    if (!ctx || !E.W || !E.H) return;
    const W = E.W;
    const H = E.H;
    const ratio = E.dpr;
    const s = scale();
    const mc = deps.getMapCenter();
    const ox = -mc[0] * s + W / 2;
    const oy = -mc[1] * s + H / 2;
    const vx = (wx: number) => wx * s + ox;
    const vy = (wy: number) => wy * s + oy;

    // Cached static base layer: zero re-rasterization cost when view is stationary, crisp vector redraw on pan/zoom
    const bk = [baseKeyNow(), terrStates(), s.toFixed(6), mc[0].toFixed(3), mc[1].toFixed(3), W, H, ratio].join('|');
    if (E.baseKey !== bk || !E.baseBmp) {
      if (!E.baseBmp) E.baseBmp = document.createElement('canvas');
      const bw = Math.round(W * ratio);
      const bh = Math.round(H * ratio);
      if (E.baseBmp.width !== bw || E.baseBmp.height !== bh) {
        E.baseBmp.width = bw;
        E.baseBmp.height = bh;
      }
      const bctx = E.baseBmp.getContext('2d')!;
      paintBase(bctx, s, ox, oy, W, H, ratio, false);
      E.baseKey = bk;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(E.baseBmp, 0, 0);

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawSeasonTint(ctx, W, H);
    drawWorldLabels(ctx, s, vx, vy, W, H);
    drawShips(ctx, s, vx, vy, W, H, now);
    drawHighlights(ctx, vx, vy, now);
    drawCitiesAndLabels(ctx, s, ox, oy, W, H, now);
    drawUnits(ctx, vx, vy, now);
    drawWeather(ctx, W, H, now);
    drawCompassAndScale(ctx, s, W, H);
    drawHoverTooltip(ctx, W, H);
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // Minimap renders synchronously in the exact same frame as main canvas
    updateMini();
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
  }

  function request() {
    if (E.raf || !E.cv) return;
    E.raf = requestAnimationFrame(loop);
  }

  function loop(ts: number) {
    E.raf = 0;
    if (!E.cv || document.hidden) return;
    const now = Date.now();
    const th = themeNow();
    if (th !== E.theme) {
      E.theme = th;
      E.miniKey = '';
      E.baseKey = '';
    }
    stepAnims(ts);
    const moving = isMoving();
    // At high device-pixel ratios, rebuilding the detailed base canvas every RAF
    // is expensive. Keep input/animation updates at RAF cadence while limiting
    // raster redraws during motion to about 30 FPS on those devices.
    if (!moving || E.dpr < 1.75 || ts - E.lastDrawTs >= 32) {
      drawFrame(now);
      E.lastDrawTs = ts;
    }
    const S = deps.getState();
    if (moving) {
      E.raf = requestAnimationFrame(loop);
    } else {
      clearTimeout(E.tmr);
      E.tmr = window.setTimeout(() => {
        E.tmr = 0;
        request();
      }, S.trip ? 75 : S.fx === 1 ? 110 : 220);
    }
    if (typeof deps.hudTick === 'function') deps.hudTick(ts);
  }

  // ---------- Kurulum ----------
  function resize(force?: boolean) {
    if (!E.cv || !E.wrap) return;
    const r = E.wrap.getBoundingClientRect();
    const W = Math.max(120, Math.round(r.width));
    const H = Math.max(120, Math.round(r.height));
    const dpr = Math.min(window.devicePixelRatio || 1, E.dprCap);
    if (!force && W === E.W && H === E.H && dpr === E.dpr) return;
    E.W = W;
    E.H = H;
    E.dpr = dpr;
    E.lastDrawTs = 0;
    E.cv.width = Math.round(W * dpr);
    E.cv.height = Math.round(H * dpr);
    E.cv.style.width = W + 'px';
    E.cv.style.height = H + 'px';
    if (deps.getMapZoom() < zMin()) deps.setMapZoom(zMin());
    clampViewCenter();
    onViewChange();
    invalidateLabels();
    E.miniKey = '';
    E.baseKey = '';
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
    clearTimeout(E.tmr);
    E.tmr = 0;
    E.cv = null;
    E.ctx = null;
    E.wrap = null;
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
      }
      request();
    };

    el.onpointermove = (e: PointerEvent) => {
      const [x, y] = pos(e);
      if (!E.ptrs.has(e.pointerId)) {
        if (e.pointerType !== 'touch') {
          const hit = hitTest(x, y, false);
          const S = deps.getState();
          const rd = hit < 0 && !S.trip ? hitRoad(x, y, false) : null;
          const nextCity = hit >= 0 ? hit : null;
          const changed = nextCity !== E.hoverCity || (rd?.[0] ?? -1) !== (E.hoverRoad?.[0] ?? -1) || (rd?.[1] ?? -1) !== (E.hoverRoad?.[1] ?? -1);
          E.hoverCity = nextCity;
          E.hoverRoad = rd;
          E.hoverXY = [x, y];
          el.style.cursor = nextCity !== null || rd ? 'pointer' : 'grab';
          if (changed || rd || nextCity !== null) request();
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
      if (E.hoverCity !== null || E.hoverRoad !== null) {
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
    el.onkeydown = (e: KeyboardEvent) => {
      const k = e.key;
      if (k === '+' || k === '=') zoomBy(0.5);
      else if (k === '-') zoomBy(-0.5);
    };
  }

  let _lastTap = 0;
  let _lastTapXY: [number, number] = [0, 0];
  function tap(x: number, y: number, isTouch = false) {
    const hit = hitTest(x, y, isTouch);
    const now = performance.now();
    if (now - _lastTap < 320 && Math.hypot(x - _lastTapXY[0], y - _lastTapXY[1]) < 24 && hit < 0) {
      const z = deps.getMapZoom();
      zoomBy(z < 5 ? z * 0.9 : -z * 0.6, x, y);
      _lastTap = 0;
      return;
    }
    _lastTap = now;
    _lastTapXY = [x, y];
    const S = deps.getState();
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
      }
    }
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
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      E.miniKey = '';
    }
    const key = baseKeyNow() + '|' + terrStates() + '|' + w + 'x' + h;
    if (E.miniKey !== key || !E.miniBmp) {
      const t = document.createElement('canvas');
      t.width = cv.width;
      t.height = cv.height;
      paintBase(t.getContext('2d')!, w / MAP_W, 0, 0, w, h, dpr, true);
      E.miniBmp = t;
      E.miniKey = key;
    }

    x.setTransform(1, 0, 0, 1, 0, 0);
    x.drawImage(E.miniBmp, 0, 0, cv.width, cv.height);
    x.setTransform(dpr, 0, 0, dpr, 0, 0);

    const sx = w / MAP_W;
    const sy = h / MAP_H;
    x.fillStyle = E.theme === 'dark' ? 'rgba(235,220,180,.78)' : 'rgba(58,42,24,.72)';
    for (let i = 0; i < C.length; i++) {
      const [a, b] = E.geo.xy[i];
      x.fillRect(a * sx - 0.7, b * sy - 0.7, 1.4, 1.4);
    }

    const S = deps.getState();
    const me = E.me || E.geo.xy[S.at];
    x.fillStyle = '#8c2b2b';
    x.strokeStyle = '#f4e8c8';
    x.lineWidth = 1;
    x.beginPath();
    x.arc(me[0] * sx, me[1] * sy, 3, 0, TAU);
    x.fill();
    x.stroke();

    // Synchronized viewport rectangle matching the exact rendered area
    const mc = deps.getMapCenter();
    const vr = miniViewportRect(mc[0], mc[1], scale(), E.W, E.H, w, h);
    x.strokeStyle = '#8a3b2b';
    x.lineWidth = 1.4;
    x.fillStyle = 'rgba(138,59,43,.14)';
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
