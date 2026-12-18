import { logError, logWarn } from '../game/logger.ts';
import { BitmapCache, PathCache, PatternCache, TextWidthCache } from './cache.ts';
import {
  computeLabelLayout,
  computeMarkerPositions,
  LabelSpec,
  LabelTier,
  MarkerLayout,
  MarkerMeta,
  PlacedLabel,
} from './labels.ts';
import { createInteractionController } from './interaction.ts';
import { buildGeo, FULL_BASE_PROFILE, MINI_BASE_PROFILE, paintBase } from './layers.ts';
import {
  C_GOOD,
  C_HOT,
  C_WARM,
  drawCitiesAndLabels,
  drawCompassAndScale,
  drawErrorBadge,
  drawHighlights,
  drawHoverTooltip,
  drawMinimapOverlay,
  drawSeasonTint,
  drawShips,
  drawUnits,
  drawWaypointPins,
  drawWeather,
  drawWorldLabels,
  LBL_FONT,
  LBL_FONT_B,
  PILL_FONT,
} from './overlay.ts';
import { clamp, defaultZoomForViewport, MAP_W } from './projection.ts';
import {
  computeBaseKey,
  computeLabelScaleKey,
  computeStateInputSig,
  computeTerrStatesKey,
  isMajorCityPure,
  isPersistentMode,
  MapEngineState,
  MapRuntimeDeps,
  MapTheme,
  MG,
  PAL,
} from './state.ts';

import { createBrowserViewportAdapter, ViewportAdapter } from './viewport.ts';

export {
  computeBaseKey,
  computeLabelScaleKey,
  computeStateInputSig,
  computeTerrStatesKey,
  isMajorCityPure,
  isPersistentMode,
  MG,
};
export type { MapEngineState, MapRuntimeDeps, ViewportAdapter };
export { createBrowserViewportAdapter };

export function createMapEngine(
  deps: MapRuntimeDeps,
  viewport: ViewportAdapter = createBrowserViewportAdapter(),
) {
  const { C, G, STATES, PORTS, CAPS, MAJOR_HUBS, SILK } = deps;
  const PORTS_SET = new Set(PORTS);
  const SILK_SET = new Set(SILK);
  const preferSwCanvas = viewport.detectSoftwareCanvas();

  const patterns = new PatternCache();
  const textCache = new TextWidthCache();
  const pathCache = new PathCache(64);
  let lastMiniDrawKey = '';

  const initialDprCap = viewport.getInitialDprCap();

  const E: MapEngineState = {
    cv: null,
    ctx: null,
    wrap: null,
    W: 0,
    H: 0,
    dpr: 1,
    unobserveResize: null,
    mini: null,
    miniCtx: null,
    baseBmpCache: new BitmapCache(),
    miniBmpCache: new BitmapCache(),
    baseCache: null,
    lastDrawTs: 0,
    raf: 0,
    tmr: 0,
    resizeRaf: 0,
    lastTs: 0,
    dprCap: initialDprCap,
    ptrs: new Map(),
    drag: null,
    pinch: null,
    pz: null,
    vx: 0,
    vy: 0,
    inertia: 0,
    inertiaT: 0,
    fly: null,
    moved: false,
    wheelT: 0,
    dirtyState: true,
    inputSig: '',
    stateVer: 0,
    sig: '',
    labKey: '',
    lab: null,
    labS: 0,
    labStateVer: -1,
    markKey: '',
    markers: null,
    markersS: 0,
    markersLiveS: 0,
    markersStateVer: -1,
    screenMarkers: [],
    pri: new Uint8Array(Math.max(256, C.length)),
    pill: [],
    mark: [],
    spec: [],
    order: [],
    path: [],
    pathSet: new Set<number>(),
    pathKey: '',
    altPath: [],
    altMode: 'safe',
    altPaths: [],
    waypoints: [],
    a: 0,
    dest: null,
    nbrs: new Set<number>(),
    minD: null,
    geo: null,
    theme: 'light',
    hist: 0,
    me: null,
    hoverCity: null,
    hoverRoad: null,
    hoverUnit: null,
    pinnedUnit: null,
    trackUnit: null,
    hoverXY: null,
    screenUnits: [],
    weatherPool: null,
    weatherTs: 0,
    lastErr: '',
    errUntil: 0,
    loggedErrs: new Set<string>(),
    warnedFallbacks: new Set<string>(),
    lastTapTs: 0,
    lastTapXY: [0, 0],
  };

  function warnMapFallback(scope: string, msg: string): void {
    if (!E.warnedFallbacks.has(scope)) {
      E.warnedFallbacks.add(scope);
      logWarn(`[MapEngine:${scope}] ${msg}`);
    }
  }

  function reportMapError(scope: string, err: unknown): void {
    const msg = err instanceof Error ? err.message : String(err);
    const key = `${scope}:${msg}`;
    if (!E.loggedErrs.has(key)) {
      E.loggedErrs.add(key);
      logError(`[MapEngine:${scope}]`, err);
      E.lastErr = `${scope}: ${msg}`;
      E.errUntil = viewport.now() + 9000;
    }
  }

  function themeNow(): MapTheme {
    const t = viewport.getDocumentThemeAttr();
    if (t === 'dark') return 'dark';
    if (t === 'light') return 'light';
    return viewport.prefersDarkTheme() ? 'dark' : 'light';
  }

  function baseKeyNow(): string {
    const mg = deps.getMapGood();
    let econVolSum = 0;
    let flowSig = '';
    if (mg === MG.ECONOMY || mg === MG.FLOW) {
      const S = deps.getState();
      const volObj = S?.vol || {};
      for (const k in volObj) econVolSum += Math.floor((volObj[k] || 0) / 30);
      if (mg === MG.FLOW && S) {
        let seenPriceBucket = 0;
        let seenCount = 0;
        if (S.seen) {
          for (const sk in S.seen) {
            const entry = S.seen[sk];
            if (entry && typeof entry === 'object' && typeof entry.p === 'number') {
              seenCount++;
              seenPriceBucket += Math.floor(entry.p / 10);
            }
          }
        }
        const hanTotal = S.ks ? Object.values(S.ks).reduce((acc, v) => acc + (v || 0), 0) : 0;
        const portTotal = S.ports ? Object.values(S.ports).reduce((acc, v) => acc + (v || 0), 0) : 0;
        const tripSig = S.trip ? `${S.trip.from}-${S.trip.to}` : '-';
        const cvSig = S.cv ? S.cv.map((c) => `${c.at}-${c.to}`).join(',') : '';
        const flSig = S.fleet ? S.fleet.map((f) => `${f.at}-${f.to}`).join(',') : '';
        flowSig = `${S.at}|${econVolSum}|${seenCount}:${seenPriceBucket}|${hanTotal}:${portTotal}|${tripSig}|${cvSig}|${flSig}`;
      }
    }
    return computeBaseKey(E.theme, mg, deps.ssnIdx(), E.hist, econVolSum, flowSig);
  }

  function invalidateLabels(): void {
    E.labKey = '';
    E.markKey = '';
    E.markersStateVer = -1;
    E.labStateVer = -1;
  }

  function refreshFonts(): void {
    textCache.clear();
    invalidateLabels();
    request();
  }

  /**
   * Dışarıdan açıkça durum geçersizleştirme API'si.
   * Entegrasyon notu: Oyun döngüsü (`runtime.ts`) harici bir `stateRev` sayacı
   * göndermek zorunda kalmasın diye `syncState()` hem bu `dirtyState` bayrağını hem de
   * O(1) maliyetli `computeStateInputSig` parmak izini birlikte kontrol eder; böylece
   * `invalidateState()` çağrılmasa bile seçim, mod, gün, mevsim veya olay değişimleri
   * yakalanır, aynı girdilerde tekrar çağrılan `sync()` ise milisaniye altı maliyetle atlanır.
   */
  function invalidateState(): void {
    E.dirtyState = true;
    pathCache.clear();
  }

  function syncState(): void {
    const S = deps.getState();
    const sel = deps.getSel();
    const mg = deps.getMapGood();
    const mode = deps.getRouteMode();
    const rawWaypoints = deps.getRouteWaypoints ? deps.getRouteWaypoints() : [];
    const waypoints = rawWaypoints.filter((w, idx) => w >= 0 && w < C.length && rawWaypoints.indexOf(w) === idx).slice(0, 3);
    const dayNow = deps.day();
    const ssnNow = deps.ssnIdx();
    const nextInputSig = computeStateInputSig({
      S,
      sel,
      mg,
      mode,
      waypoints,
      day: dayNow,
      ssnIdx: ssnNow,
      hist: E.hist,
      stateRev: deps.getStateRev ? deps.getStateRev() : undefined,
    });

    if (!E.dirtyState && nextInputSig === E.inputSig) {
      return;
    }
    E.dirtyState = false;
    E.inputSig = nextInputSig;

    const T = S.trip;
    const a = T ? T.from : S.at;
    const dest = T ? T.to : sel;
    const evs = (S.ev || []).filter((e) => e.until >= dayNow);
    const activeEvCities = new Set<number>();
    for (let k = 0; k < evs.length; k++) activeEvCities.add(evs[k].c);

    // Yol bulma önbelleğini gün, mevsim, han/dünya olayı dönemine göre senkronize tut
    const ksCount = S.ks ? Object.keys(S.ks).length : 0;
    const wevCount = S.worldEv ? S.worldEv.length : 0;
    pathCache.syncEpoch(`${dayNow}|${ssnNow}|${E.hist}|${wevCount}|${ksCount}|${S.rested ?? 0}`);

    let path: number[] = [];
    const altPaths: { mode: 'safe' | 'fast' | 'cheap'; path: number[] }[] = [];
    let altMode: 'safe' | 'fast' | 'cheap' = mode === 'safe' ? 'fast' : 'safe';

    const cleanWp = !T ? waypoints.filter((w) => w !== a) : [];
    if (T?.path) {
      path = T.path;
    } else if (cleanWp.length > 0) {
      const chain: number[] = [a];
      for (const wp of cleanWp) {
        const leg = pathCache.getOrCompute(chain[chain.length - 1], wp, mode, () =>
          deps.findPath(chain[chain.length - 1], wp, true, mode).path,
        );
        if (leg.length > 1) {
          for (let k = 1; k < leg.length; k++) chain.push(leg[k]);
        }
      }
      path = chain.length > 1 ? chain : [];
    } else if (dest !== null && dest !== undefined && dest !== a) {
      path = pathCache.getOrCompute(a, dest, mode, () => deps.findPath(a, dest, true, mode).path);
      const pKey = path.join(',');
      const seenKeys = new Set<string>([pKey]);
      const candidates: ('fast' | 'safe' | 'cheap')[] = ['fast', 'safe', 'cheap'];
      for (const cm of candidates) {
        if (cm === mode) continue;
        const altRaw = pathCache.getOrCompute(a, dest, cm, () => deps.findPath(a, dest, true, cm).path);
        const aKey = altRaw.join(',');
        if (altRaw.length > 1 && !seenKeys.has(aKey)) {
          seenKeys.add(aKey);
          altPaths.push({ mode: cm, path: altRaw });
        }
      }
      if (altPaths.length > 0) altMode = altPaths[0].mode;
    }

    E.path = path;
    E.pathSet = new Set(path);
    E.pathKey = path.join(',');
    E.waypoints = cleanWp;
    E.altMode = altMode;
    E.altPaths = altPaths;
    E.altPath = altPaths.length > 0 ? altPaths[0].path : [];
    E.a = a;
    E.dest = cleanWp.length > 0 ? cleanWp[cleanWp.length - 1] : (dest ?? null);
    const adjMap = deps.ADJ as Record<number, { to: number }[]>;
    const adjA = adjMap[a] || [];
    E.nbrs = new Set(T ? [] : adjA.map((e) => e.to));
    const dng = mg === MG.DANGER;
    E.pill = new Array(C.length).fill(null);
    E.mark = new Array(C.length).fill('');

    for (let i = 0; i < C.length; i++) {
      const c = C[i];
      const hasEv = activeEvCities.has(i);
      const hasWk = !!(S.wk && !S.wk.done && S.wk.c === i);
      const han = (S.ks && S.ks[i]) || 0;
      let pri = 3;
      if (CAPS.has(c.n) || i === 0) pri = 2;
      if (MAJOR_HUBS.has(c.n)) pri = Math.min(pri, 2);
      if (han > 0 || hasEv || hasWk || deps.isFair(i)) pri = Math.min(pri, 2);

      let pill: { t: string; c: string } | null = null;
      if (mg >= 0) {
        const sn = (S.seen || {})[i + '-' + mg];
        const val = i === S.at ? deps.sp(i, mg) : typeof sn === 'object' && sn ? sn.p : null;
        if (val !== null) {
          const diff = S.inv[mg] > 0 ? Math.round(val - S.avg[mg]) : 0;
          const hi = S.inv[mg] > 0 ? diff > 0 : val > G[mg][2];
          pill = {
            t: S.inv[mg] > 0 ? `${val} (${diff >= 0 ? '+' : ''}${diff})` : `${val}`,
            c: hi ? C_GOOD : '#8a3b2b',
          };
          pri = Math.min(pri, 2);
        }
      } else if (mg === MG.RADAR) {
        const rd = deps.cityRadarInfo(i);
        if (rd) {
          pill = { t: rd.txt, c: rd.kind === 'profit' ? C_GOOD : C_WARM };
          pri = Math.min(pri, 1);
        }
      } else if (dng) {
        const adjI = adjMap[i] || [];
        let mr = 0;
        let hasHighSeaRisk = false;
        for (let k = 0; k < adjI.length; k++) {
          const edge = adjI[k];
          const r = deps.edgeRisk(i, edge.to);
          if (r > mr) mr = r;
          if ((edge as { sea?: boolean }).sea && r >= 0.14) hasHighSeaRisk = true;
        }
        const war = !!deps.warAt(i);
        const pirate = PORTS_SET.has(i) && hasHighSeaRisk;
        if (war || pirate || mr >= 0.22 || i === a || E.nbrs.has(i)) {
          pill = {
            t: `${war ? '⚔' : pirate ? '☠' : '!'} %${Math.round(mr * 100)}`,
            c: war || mr >= 0.22 ? C_HOT : mr >= 0.12 ? C_WARM : C_GOOD,
          };
          if (war || pirate || mr >= 0.22) pri = Math.min(pri, 2);
        }
      } else if (mg === MG.ECONOMY) {
        const L = deps.lv(i);
        const vol = Math.round((S.vol && S.vol[i]) || 0);
        if (L > 0 || vol >= 25) {
          pill = {
            t: L > 0 ? `R${L} · ${vol}` : `${vol} h`,
            c: L >= 3 ? C_GOOD : L >= 1 ? C_WARM : '#4b686a',
          };
          if (L >= 2 || vol >= 80) pri = Math.min(pri, 2);
        }
      } else if (mg === MG.INVENTORY) {
        const icList: string[] = [];
        if (S.iqta && S.iqta[i] > 0) icList.push('📜');
        if (S.ports && S.ports[i] > 0) icList.push('⚓');
        const wh = S.wh && S.wh[i];
        if (wh && wh.lv > 0) icList.push('📦');
        if (Array.isArray(S.props) && S.props.some((p) => p && p.c === i)) icList.push('🏪');
        if (Array.isArray(S.ws) && S.ws.some((w) => w && w.c === i)) icList.push('🏭');
        if (Array.isArray(S.agents) && S.agents.some((ag) => ag && ag.c === i)) icList.push('🤖');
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
      E.mark[i] =
        (han ? ' ' + '★'.repeat(han) : '') +
        (hasWk ? ' ⚑' : hasEv ? ' !' : '') +
        (deps.isFair(i) ? ' ✦' : '');
    }

    E.order = Array.from({ length: C.length }, (_, k) => k).sort(
      (p, q) => E.pri[q] - E.pri[p] || p - q,
    );
    const sig =
      Array.prototype.join.call(E.pri.subarray(0, C.length), '') +
      '|' +
      E.pill.map((p) => (p ? p.t + p.c : '')).join(';') +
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
    path.forEach((i) => spec.add(i));
    E.spec = [...spec].filter((i) => i >= 0 && i < C.length);
  }

  let ctrl: ReturnType<typeof createInteractionController>;

  function ensureMarkers(s: number): MarkerLayout[] {
    if (!E.geo) return [];
    const zooming = ctrl.isZoomingNow();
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

    const key = computeLabelScaleKey(s, E.stateVer, zooming);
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
    const compactViewport = E.W > 0 && E.W <= 560;
    const zooming = ctrl.isZoomingNow();
    if (
      zooming &&
      E.lab &&
      E.labStateVer === E.stateVer &&
      E.labS > 0 &&
      s / E.labS >= 0.92 &&
      s / E.labS <= 1.12
    ) {
      return E.lab;
    }
    const key = computeLabelScaleKey(s, E.stateVer, zooming, compactViewport);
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
      const isCap = i === 0 || CAPS.has(c.n);
      const isHub = MAJOR_HUBS.has(c.n);
      const isPort = PORTS_SET.has(i);
      const isSelected = (i === S.at && !S.trip) || i === sel || i === E.dest;
      const minWorldDist = E.minD ? E.minD[i] : 200;
      const isMajor = isMajorCityPure({
        cityIdx: i,
        stateAt: S.at,
        sel,
        pri,
        cityName: c.n,
        caps: CAPS,
        majorHubs: MAJOR_HUBS,
        hasPill: !!pill,
        isNeighbor: E.nbrs.has(i),
        tripPath: S.trip?.path,
        pathSet: E.pathSet,
      });
      let tier: LabelTier = 3;
      if (isSelected || pri === 0 || !!pill || (E.pathSet && E.pathSet.has(i))) {
        tier = 0;
      } else if (isCap || (isHub && (SILK_SET.has(c.n) || minWorldDist >= 165))) {
        tier = 1;
      } else if (isHub || isPort || E.nbrs.has(i) || pri <= 2) {
        tier = 2;
      }
      specs[i] = {
        pri,
        txt,
        textWidthPx: textCache.measure(ctx, pri <= 1 ? LBL_FONT_B : LBL_FONT, txt),
        pillText: pill ? pill.t : null,
        pillWidthPx: pill ? textCache.measure(ctx, PILL_FONT, pill.t) : 0,
        lbHint: c.lb && c.lb.length >= 3 ? [Number(c.lb[0]), Number(c.lb[1]), String(c.lb[2])] : [12, 4, 'start'],
        isMajor,
        isSelected,
        minWorldDist,
        tier,
        isCapital: isCap,
        isHub,
        isPort,
      };
    }
    E.lab = computeLabelLayout(markers, specs, s, { compactViewport });
    E.labKey = key;
    E.labS = s;
    E.labStateVer = E.stateVer;
    return E.lab;
  }

  function request(): void {
    if (E.raf || !E.cv) return;
    E.raf = viewport.requestAnimationFrame(loop);
  }

  ctrl = createInteractionController(E, deps, ensureMarkers, request, viewport);

  function updateMini(): void {
    const cv = E.mini;
    const x = E.miniCtx;
    if (!cv || !x || !cv.isConnected || !E.W || !E.H || !E.geo) return;
    if (cv.style.display === 'none') return;
    const w = cv.clientWidth;
    const h = cv.clientHeight;
    if (!w || !h || w <= 0 || h <= 0) return;
    const dpr = Math.min(viewport.getDevicePixelRatio(), 2);
    const mw = Math.round(w * dpr);
    const mh = Math.round(h * dpr);
    if (mw <= 0 || mh <= 0) return;
    if (cv.width !== mw || cv.height !== mh) {
      cv.width = mw;
      cv.height = mh;
      E.miniBmpCache.invalidate();
    }
    if (cv.width <= 0 || cv.height <= 0) return;

    const key = baseKeyNow() + '|' + computeTerrStatesKey(deps.TERR, STATES) + '|' + w + 'x' + h;
    const mcNow = deps.getMapCenter();
    const sNow = ctrl.scale();
    const S = deps.getState();
    const meNow = E.me || E.geo.xy[S.at];
    const overlayKey = `${key}|${mcNow[0].toFixed(1)},${mcNow[1].toFixed(1)}|${sNow.toFixed(3)}|${E.W}x${E.H}|${meNow[0].toFixed(1)},${meNow[1].toFixed(1)}|${E.pathKey}`;
    if (overlayKey === lastMiniDrawKey && E.miniBmpCache.bmp) return;

    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'source-over';
    x.clearRect(0, 0, cv.width, cv.height);
    x.fillStyle = PAL[E.theme].seaMid;
    x.fillRect(0, 0, cv.width, cv.height);

    const miniBmp = E.miniBmpCache.getOrRender(
      key,
      w,
      h,
      (mctx, mwCss, mhCss, mDpr) => {
        paintBase(
          mctx,
          E,
          deps,
          patterns,
          mwCss / MAP_W,
          0,
          0,
          mwCss,
          mhCss,
          mDpr,
          MINI_BASE_PROFILE,
          reportMapError,
        );
      },
      {
        ratio: dpr,
        preferSoftware: preferSwCanvas,
        onDisableCache: (reason) => warnMapFallback('miniBmp', reason),
        onError: (err) => reportMapError('miniCache', err),
      },
    );

    if (miniBmp && miniBmp.width > 0 && miniBmp.height > 0) {
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.drawImage(miniBmp, 0, 0, cv.width, cv.height);
    } else {
      paintBase(
        x,
        E,
        deps,
        patterns,
        w / MAP_W,
        0,
        0,
        w,
        h,
        dpr,
        MINI_BASE_PROFILE,
        reportMapError,
      );
    }

    drawMinimapOverlay(x, E, deps, w, h, dpr, sNow);
    lastMiniDrawKey = overlayKey;
  }

  function drawFrame(now: number): void {
    const ctx = E.ctx;
    if (!ctx || !E.cv || !E.W || !E.H) return;
    const W = E.W;
    const H = E.H;
    const ratio = E.dpr;
    const expectedW = Math.max(1, Math.round(W * ratio));
    const expectedH = Math.max(1, Math.round(H * ratio));
    if (E.cv.width !== expectedW) E.cv.width = expectedW;
    if (E.cv.height !== expectedH) E.cv.height = expectedH;
    const cssW = W + 'px';
    const cssH = H + 'px';
    if (E.cv.style.width !== cssW) E.cv.style.width = cssW;
    if (E.cv.style.height !== cssH) E.cv.style.height = cssH;
    const dstW = E.cv.width;
    const dstH = E.cv.height;
    if (dstW <= 0 || dstH <= 0) return;

    // Her karede dönüşümü sıfırla, temizle ve deniz rengiyle doldur (ghosting/iz bırakmayı önler)
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, dstW, dstH);
    ctx.fillStyle = PAL[E.theme].seaMid;
    ctx.fillRect(0, 0, dstW, dstH);

    const s = ctrl.scale();
    const mc = deps.getMapCenter();
    const ox = -mc[0] * s + W / 2;
    const oy = -mc[1] * s + H / 2;
    const vx = (wx: number) => wx * s + ox;
    const vy = (wy: number) => wy * s + oy;

    const drawBaseSlice = (
      srcXCss: number,
      srcYCss: number,
      srcWCss: number,
      srcHCss: number,
      blitDpr: number,
    ): boolean => {
      const bmp = E.baseBmpCache.bmp;
      if (!bmp || blitDpr <= 0) return false;
      const bmpW = Math.floor(bmp.width);
      const bmpH = Math.floor(bmp.height);
      if (bmpW <= 0 || bmpH <= 0 || dstW <= 0 || dstH <= 0) return false;
      let sx = Math.round(srcXCss * blitDpr) || 0;
      let sy = Math.round(srcYCss * blitDpr) || 0;
      let sw = Math.round(srcWCss * blitDpr) || 0;
      let sh = Math.round(srcHCss * blitDpr) || 0;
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
      ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, E.cv!.width, E.cv!.height);
      return true;
    };

    const styleKey = [baseKeyNow(), computeTerrStatesKey(deps.TERR, STATES)].join('|');
    const isZooming = !!(E.pinch || E.pz || E.fly);
    const bc = E.baseCache;
    let drawnFromCache = false;

    if (!E.baseBmpCache.disabled) {
      try {
        if (
          E.baseBmpCache.bmp &&
          E.baseBmpCache.bmp.width > 0 &&
          E.baseBmpCache.bmp.height > 0 &&
          E.baseBmpCache.dpr === ratio &&
          bc &&
          bc.key === styleKey &&
          bc.dpr === ratio &&
          E.baseBmpCache.bmp.width === Math.round(bc.w * bc.dpr) &&
          E.baseBmpCache.bmp.height === Math.round(bc.h * bc.dpr)
        ) {
          if (Math.abs(bc.s - s) < 1e-6) {
            const srcX = bc.ox - ox;
            const srcY = bc.oy - oy;
            if (srcX >= -0.25 && srcY >= -0.25 && srcX + W <= bc.w + 0.25 && srcY + H <= bc.h + 0.25) {
              drawnFromCache = drawBaseSlice(srcX, srcY, W, H, bc.dpr);
            }
          } else if (isZooming && s / bc.s >= 0.65 && s / bc.s <= 1.55) {
            const bx0 = (-ox / s) * bc.s + bc.ox;
            const by0 = (-oy / s) * bc.s + bc.oy;
            const bwSrc = (W / s) * bc.s;
            const bhSrc = (H / s) * bc.s;
            if (bx0 >= -0.25 && by0 >= -0.25 && bx0 + bwSrc <= bc.w + 0.25 && by0 + bhSrc <= bc.h + 0.25) {
              drawnFromCache = drawBaseSlice(bx0, by0, bwSrc, bhSrc, bc.dpr);
            }
          }
        }

        if (!drawnFromCache) {
          const coarseOrTouch = viewport.hasTouchInput();
          const maxCachePx = coarseOrTouch ? 2048 : 3200;
          const maxDim = Math.floor(maxCachePx / Math.max(1, ratio));
          const largeViewport = W * ratio > 1400 || H * ratio > 1400;
          const wantPadX = largeViewport ? clamp(W * 0.25, 80, 200) : clamp(W * 0.42, 140, 360);
          const wantPadY = largeViewport ? clamp(H * 0.25, 80, 180) : clamp(H * 0.42, 140, 320);
          const padX = Math.max(0, Math.min(Math.round(wantPadX), Math.floor((maxDim - W) * 0.5)));
          const padY = Math.max(0, Math.min(Math.round(wantPadY), Math.floor((maxDim - H) * 0.5)));
          const cacheW = W + padX * 2;
          const cacheH = H + padY * 2;
          const oxCache = ox + padX;
          const oyCache = oy + padY;

          const bmp = E.baseBmpCache.getOrRender(
            styleKey,
            cacheW,
            cacheH,
            (bctx, cw, ch, r) => {
              paintBase(
                bctx,
                E,
                deps,
                patterns,
                s,
                oxCache,
                oyCache,
                cw,
                ch,
                r,
                FULL_BASE_PROFILE,
                reportMapError,
              );
            },
            {
              ratio,
              forceRender: true,
              preferSoftware: preferSwCanvas,
              onDisableCache: (reason) => warnMapFallback('baseBmp', reason),
              onError: (err) => reportMapError('baseCache', err),
            },
          );

          if (bmp && !E.baseBmpCache.disabled) {
            const renderDpr = E.baseBmpCache.dpr || ratio;
            E.baseCache = { key: styleKey, s, ox: oxCache, oy: oyCache, w: cacheW, h: cacheH, dpr: renderDpr };
            drawnFromCache = drawBaseSlice(padX, padY, W, H, renderDpr);
          }
        }
      } catch (err) {
        reportMapError('baseCache', err);
        drawnFromCache = false;
      }
    }

    if (!drawnFromCache) {
      E.baseCache = null;
      E.baseBmpCache.reset();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      try {
        paintBase(ctx, E, deps, patterns, s, ox, oy, W, H, ratio, FULL_BASE_PROFILE, reportMapError);
      } catch (err) {
        reportMapError('paintBase-direct', err);
      }
    }

    const rx = E.cv.width / W;
    const ry = E.cv.height / H;
    const reducedMotion = viewport.prefersReducedMotion();
    const sheetOpen = viewport.isElementOpen('mxSheet', 'open');
    const nowPerf = viewport.now();
    ctx.setTransform(rx, 0, 0, ry, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    drawSeasonTint(ctx, deps, W, H);
    drawWorldLabels(ctx, E, deps, textCache, ensureMarkers, ensureLabels, s, vx, vy, W, H);
    drawShips(ctx, E, deps, s, vx, vy, W, H, now, reducedMotion);
    drawHighlights(ctx, E, deps, vx, vy, now, reducedMotion);
    drawCitiesAndLabels(
      ctx,
      E,
      deps,
      PORTS_SET,
      ensureMarkers,
      ensureLabels,
      s,
      ox,
      oy,
      W,
      H,
      now,
      reducedMotion,
    );
    drawWaypointPins(ctx, E, deps, vx, vy);
    drawUnits(ctx, E, deps, vx, vy, now);
    drawWeather(ctx, E, deps, W, H, now, reducedMotion, s, ox, oy);
    drawCompassAndScale(ctx, E, s, W, H, sheetOpen);
    drawHoverTooltip(ctx, E, deps, W, H, now);
    drawErrorBadge(ctx, E, W, nowPerf);
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    try {
      updateMini();
    } catch (err) {
      reportMapError('minimap', err);
    }
  }

  function loop(ts: number): void {
    E.raf = 0;
    if (!E.cv || viewport.isDocumentHidden()) return;
    let lastDrawMs = 0;
    try {
      const now = viewport.epochNow();
      const th = themeNow();
      if (th !== E.theme) {
        E.theme = th;
        E.miniBmpCache.invalidate();
        E.baseBmpCache.invalidate();
        E.baseCache = null;
        lastMiniDrawKey = '';
      }
      ctrl.stepAnims(ts);
      const movingNow = ctrl.isMoving();
      const cacheWarm = !!(E.baseBmpCache.bmp && E.baseCache);
      if (!movingNow || cacheWarm || E.dpr < 1.75 || ts - E.lastDrawTs >= 32) {
        const t0 = viewport.now();
        drawFrame(now);
        lastDrawMs = viewport.now() - t0;
        E.lastDrawTs = ts;
      }
      if (typeof deps.hudTick === 'function') deps.hudTick(ts);
    } catch (err) {
      logError('[MapEngine] render loop error:', err);
    }
    const moving = ctrl.isMoving();
    const S = deps.getState();
    viewport.clearTimeout(E.tmr);
    E.tmr = 0;
    if (moving) {
      E.raf = viewport.requestAnimationFrame(loop);
    } else {
      const bodyState = viewport.getBodyDatasetState();
      const overlayPaused = bodyState === 'title' || bodyState === 'paused' || bodyState === 'gameover';
      const cvVisible = !!E.cv && E.cv.getClientRects().length > 0 && E.W > 0 && E.H > 0;
      if (!overlayPaused && cvVisible) {
        const hasActiveMotion = !!(S.trip || E.trackUnit || E.pinnedUnit);
        const animateWeather = S.fx === 1 && !viewport.prefersReducedMotion();
        const baseDelay = hasActiveMotion ? 85 : animateWeather ? 140 : 360;
        const idleDelay = Math.max(baseDelay, Math.min(2000, Math.round(lastDrawMs * 2.5)));
        E.tmr = viewport.setTimeout(() => {
          E.tmr = 0;
          request();
        }, idleDelay);
      }
    }
  }

  function resize(force?: boolean): void {
    if (!E.cv || !E.wrap) return;
    const r = E.wrap.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) {
      E.W = 0;
      E.H = 0;
      E.baseCache = null;
      E.baseBmpCache.invalidate();
      lastMiniDrawKey = '';
      if (!E.resizeRaf) {
        E.resizeRaf = viewport.requestAnimationFrame(() => {
          E.resizeRaf = 0;
          resize(true);
        });
      }
      return;
    }
    const W = Math.max(120, Math.round(r.width));
    const H = Math.max(120, Math.round(r.height));
    const dpr = Math.min(viewport.getDevicePixelRatio(), E.dprCap);
    const targetW = Math.max(1, Math.round(W * dpr));
    const targetH = Math.max(1, Math.round(H * dpr));
    const cssW = W + 'px';
    const cssH = H + 'px';
    const bufMismatch =
      E.cv.width !== targetW ||
      E.cv.height !== targetH ||
      E.cv.style.width !== cssW ||
      E.cv.style.height !== cssH;
    const dimsChanged = W !== E.W || H !== E.H || dpr !== E.dpr;
    if (!force && !dimsChanged && !bufMismatch) return;
    E.W = W;
    E.H = H;
    E.dpr = dpr;
    if (dimsChanged || bufMismatch) {
      E.lastDrawTs = 0;
      if (E.cv.width !== targetW) E.cv.width = targetW;
      if (E.cv.height !== targetH) E.cv.height = targetH;
      if (E.cv.style.width !== cssW) E.cv.style.width = cssW;
      if (E.cv.style.height !== cssH) E.cv.style.height = cssH;
    }
    if (deps.getMapZoom() < ctrl.zMin()) deps.setMapZoom(ctrl.zMin());
    ctrl.clampViewCenter();
    ctrl.onViewChange();
    if (dimsChanged || bufMismatch || !E.baseBmpCache.bmp) {
      invalidateLabels();
      E.miniBmpCache.invalidate();
      E.baseBmpCache.invalidate();
      E.baseCache = null;
      E.weatherPool = null;
      E.weatherTs = 0;
      lastMiniDrawKey = '';
    }
    request();
  }

  function mount(cv: HTMLCanvasElement, wrap: HTMLElement): void {
    if (E.cv === cv) return;
    E.cv = cv;
    E.wrap = wrap;
    E.ctx = cv.getContext('2d', preferSwCanvas ? { willReadFrequently: true } : undefined);
    E.theme = themeNow();
    if (!E.geo) {
      const built = buildGeo(deps);
      E.geo = built.geo;
      E.minD = built.minD;
    }
    ctrl.bindGestures();
    if (E.unobserveResize) E.unobserveResize();
    E.unobserveResize = viewport.observeResize(wrap, () => resize());
    syncState();
    resize(true);
    if (E.resizeRaf) viewport.cancelAnimationFrame(E.resizeRaf);
    E.resizeRaf = viewport.requestAnimationFrame(() => {
      E.resizeRaf = 0;
      if (E.cv && E.wrap && E.cv.isConnected) resize(true);
    });
  }

  function unmount(): void {
    if (E.unobserveResize) {
      E.unobserveResize();
      E.unobserveResize = null;
    }
    viewport.cancelAnimationFrame(E.raf);
    E.raf = 0;
    viewport.cancelAnimationFrame(E.resizeRaf);
    E.resizeRaf = 0;
    viewport.clearTimeout(E.tmr);
    E.tmr = 0;
    E.cv = null;
    E.ctx = null;
    E.wrap = null;
    E.baseCache = null;
    lastMiniDrawKey = '';
  }

  function mountMini(cv: HTMLCanvasElement | null): void {
    E.mini = cv;
    E.miniCtx = cv
      ? cv.getContext('2d', preferSwCanvas ? { willReadFrequently: true } : undefined)
      : null;
    E.miniBmpCache.invalidate();
    lastMiniDrawKey = '';
    if (cv) ctrl.bindMiniGestures(cv);
  }

  function markDirty(): void {
    E.hist = deps.getHistVer();
    E.dirtyState = true;
    pathCache.clear();
    E.miniBmpCache.invalidate();
    E.baseBmpCache.invalidate();
    E.baseCache = null;
    lastMiniDrawKey = '';
    request();
  }

  function sync(): void {
    syncState();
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
    invalidateState,
    flyTo: ctrl.flyTo,
    zoomBy: ctrl.zoomBy,
    panBy: ctrl.panBy,
    setView: ctrl.setView,
    mountMini,
    hitTest: ctrl.hitTest,
    w2s: ctrl.w2sNow,
    s2w: ctrl.s2wNow,
    scale: ctrl.scale,
    zMin: ctrl.zMin,
    defaultZoom: () => defaultZoomForViewport(E.W, E.H, deps.getState()?.defZoom),
    clampCenter: ctrl.clampViewCenter,
    invalidateLabels,
    refreshFonts,
    updateMini,
    get ready() {
      return !!E.cv;
    },
  };
}
