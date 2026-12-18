import assert from 'node:assert/strict';
import test from 'node:test';
import { BLACK_SEA, C, CASPIAN_SEA, LAND_E, LAND_POLY, MARMARA_SEA, PERSIAN_GULF, SEA_E, SILK_CHAINS, STATES, TERR } from '../game/geoData.ts';
import { describePathWeather } from '../game/weather.ts';
import { TZ } from '../game/worldData.ts';
import { computeCityMicroStatusKinds, resolveMicroStatusBaseAngle } from './cityOverlay.ts';
import { hitTestCity, ScreenMarker } from './hitTest.ts';
import {
  computeLabelLayout,
  computeMarkerPositions,
  isLabelAllowedAtScale,
  LabelSpec,
  MarkerMeta,
  resolveLabelTier,
} from './labels.ts';
import { computeCorridorFlowHeat } from './waterRouteLayers.ts';
import {
  clampCenter,
  defaultZoomForViewport,
  fitScale,
  LonLat,
  MAP_H,
  MAP_W,
  miniPointToWorld,
  miniViewportRect,
  s2w,
  smoothLandPolyD,
  smoothPolyD,
  w2s,
  XYp,
  zMinForViewport,
} from './projection.ts';

function sampleSvgPath(d: string): [number, number][] {
  const tokens = d.match(/[MLQZ]|-?\d+(?:\.\d+)?/g) || [];
  const pts: [number, number][] = [];
  let idx = 0;
  let cx = 0;
  let cy = 0;
  while (idx < tokens.length) {
    const cmd = tokens[idx++];
    if (cmd === 'M' || cmd === 'L') {
      cx = Number(tokens[idx++]);
      cy = Number(tokens[idx++]);
      pts.push([cx, cy]);
    } else if (cmd === 'Q') {
      const qx = Number(tokens[idx++]);
      const qy = Number(tokens[idx++]);
      const ex = Number(tokens[idx++]);
      const ey = Number(tokens[idx++]);
      for (let step = 1; step <= 4; step++) {
        const t = step / 4;
        const u = 1 - t;
        pts.push([
          u * u * cx + 2 * u * t * qx + t * t * ex,
          u * u * cy + 2 * u * t * qy + t * t * ey,
        ]);
      }
      cx = ex;
      cy = ey;
    } else if (cmd === 'Z') {
      break;
    }
  }
  return pts;
}

function pointInPoly(x: number, y: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

test('smoothLandPolyD preserves outer rectangle corners so Kaşgar, Delhi, Azak and Issık stay on land', () => {
  const d = smoothLandPolyD(LAND_POLY as LonLat[]);
  const poly = sampleSvgPath(d);
  assert.ok(poly.length > 100);

  for (const name of ['Kaşgar', 'Delhi', 'Azak', 'Konya', 'Tebriz']) {
    const city = C.find((c) => c.n === name);
    assert.ok(city, `Missing city ${name}`);
    const [x, y] = XYp(city.p[0], city.p[1]);
    assert.ok(pointInPoly(x, y, poly), `${name} should lie strictly inside smoothed land polygon`);
  }

  // Issık Göl center
  const [ix, iy] = XYp(77.1, 42.4);
  assert.ok(pointInPoly(ix, iy, poly), 'Issık Göl should lie inside eastern Eurasia landmass');

  // Coastal cities audit: must lie on land and outside internal sea polygons
  const pgPoly = sampleSvgPath(smoothPolyD(PERSIAN_GULF as LonLat[]));
  const bsPoly = sampleSvgPath(smoothPolyD(BLACK_SEA as LonLat[]));
  const msPoly = sampleSvgPath(smoothPolyD(MARMARA_SEA as LonLat[]));
  for (const name of ['Draç', 'Dubrovnik', 'Kotor', 'Becâye', 'Bingazi', 'Umman', 'Aden', 'Masavva', 'Sinop', 'Konstantinopolis']) {
    const city = C.find((c) => c.n === name);
    assert.ok(city, `Missing coastal city ${name}`);
    const [cx, cy] = XYp(city.p[0], city.p[1]);
    assert.ok(pointInPoly(cx, cy, poly), `${name} should lie strictly inside LAND_POLY`);
    assert.equal(pointInPoly(cx, cy, pgPoly), false, `${name} should lie outside PERSIAN_GULF`);
    assert.equal(pointInPoly(cx, cy, bsPoly), false, `${name} should lie outside BLACK_SEA`);
    assert.equal(pointInPoly(cx, cy, msPoly), false, `${name} should lie outside MARMARA_SEA`);
  }

  // Every segment of SILK_CHAINS must match a real LAND_E edge
  const edgeSet = new Set(LAND_E.map(([a, b]) => Math.min(a, b) + '-' + Math.max(a, b)));
  for (const chain of SILK_CHAINS) {
    assert.ok(chain.length >= 2);
    for (let i = 1; i < chain.length; i++) {
      const a = C.findIndex((c) => c.n === chain[i - 1]);
      const b = C.findIndex((c) => c.n === chain[i]);
      assert.ok(a >= 0 && b >= 0, `Missing Silk Road city ${chain[i - 1]} or ${chain[i]}`);
      assert.ok(edgeSet.has(Math.min(a, b) + '-' + Math.max(a, b)), `Silk segment ${chain[i - 1]}<->${chain[i]} missing in LAND_E`);
    }
  }

  // 1229 state & TERR data integrity: hospitaller + eastern_xia (Liaoyang, Şenyang)
  const terrStates = new Set(TERR.map((t) => t.st));
  assert.ok(terrStates.has('hospitaller'), 'hospitaller should have a TERR polygon');
  assert.ok(terrStates.has('eastern_xia'), 'eastern_xia should have a TERR polygon');
  assert.ok(terrStates.has('cyprus'), 'cyprus should have a TERR polygon');
  const cyprusTerr = TERR.find((t) => t.st === 'cyprus' && t.isl);
  assert.ok(cyprusTerr, 'cyprus should have an isl:1 entry in TERR');
  const nikosia = C.find((c) => c.n === 'Nikosia');
  assert.ok(nikosia, 'Nikosia city must remain defined');
  const cyprusPoly = sampleSvgPath(smoothPolyD(cyprusTerr.pts as LonLat[]));
  const [nkx, nky] = XYp(nikosia.p[0], nikosia.p[1]);
  assert.ok(pointInPoly(nkx, nky, cyprusPoly), 'Nikosia should lie inside Cyprus TERR polygon');
  for (const st of terrStates) {
    assert.ok(Object.prototype.hasOwnProperty.call(STATES, st), `TERR state ${st} must exist in STATES`);
  }
  for (const name of ['Liaoyang', 'Şenyang']) {
    const city = C.find((c) => c.n === name);
    assert.ok(city, `Missing city ${name}`);
    assert.equal(city.st, 'eastern_xia', `${name} should belong to eastern_xia instead of chagatai`);
  }
});

test('zMinForViewport and fitScale fit entire 3400x1960 map without clipping on desktop & mobile', () => {
  const viewports: [number, number][] = [
    [390, 844], // mobile portrait
    [844, 390], // mobile landscape
    [768, 1024], // tablet portrait
    [1440, 900], // desktop
  ];

  for (const [W, H] of viewports) {
    assert.equal(zMinForViewport(W, H), 1);
    const fit = fitScale(W, H);
    assert.ok(MAP_W * fit <= W + 1e-6, `Width clipped for ${W}x${H}`);
    assert.ok(MAP_H * fit <= H + 1e-6, `Height clipped for ${W}x${H}`);
    const defZ = defaultZoomForViewport(W, H);
    assert.ok(defZ >= 1.35 && defZ <= 3.4, `Ergonomic zoom out of range for ${W}x${H}: ${defZ}`);
  }
});

test('clampCenter prevents panning blank gaps while allowing seamless framing at 1.0x', () => {
  // At 1.0x portrait (390x844), width matches MAP_W and height fits inside screen
  const W = 390;
  const H = 844;
  const s1 = fitScale(W, H);
  const [cx1, cy1] = clampCenter(0, 0, s1, W, H);
  assert.equal(cx1, MAP_W / 2);
  assert.equal(cy1, MAP_H / 2);

  // When zoomed in (e.g., s = 0.5 on 390x844), edges clamp cleanly with zero overscroll margin
  const sZoom = 0.5;
  const [lx, ly] = clampCenter(-500, -500, sZoom, W, H);
  const vw = W / sZoom;
  const vh = H / sZoom;
  assert.ok(lx >= vw / 2 - 1e-6);
  assert.ok(ly >= vh / 2 - 1e-6);

  const [rx, ry] = clampCenter(9999, 9999, sZoom, W, H);
  assert.ok(rx <= MAP_W - vw / 2 + 1e-6);
  assert.ok(ry <= MAP_H - vh / 2 + 1e-6);
});

test('w2s/s2w and miniViewportRect/miniPointToWorld stay geometrically synchronized', () => {
  const cx = 1450;
  const cy = 890;
  const s = 0.45;
  const W = 1280;
  const H = 720;

  const [sx, sy] = w2s(1700, 980, cx, cy, s, W, H);
  const [wx, wy] = s2w(sx, sy, cx, cy, s, W, H);
  assert.ok(Math.abs(wx - 1700) < 1e-9);
  assert.ok(Math.abs(wy - 980) < 1e-9);

  const miniW = 158;
  const miniH = Math.round((miniW * MAP_H) / MAP_W);
  const rect = miniViewportRect(cx, cy, s, W, H, miniW, miniH);
  assert.ok(rect.x > 0 && rect.y > 0);
  assert.ok(Math.abs(rect.w - (W / s) * (miniW / MAP_W)) < 1e-6);
  assert.ok(Math.abs(rect.h - (H / s) * (miniH / MAP_H)) < 1e-6);

  const centerFx = (rect.x + rect.w / 2) / miniW;
  const centerFy = (rect.y + rect.h / 2) / miniH;
  const [mx, my] = miniPointToWorld(centerFx, centerFy);
  assert.ok(Math.abs(mx - cx) < 1e-6);
  assert.ok(Math.abs(my - cy) < 1e-6);
});

test('all 183 cities remain visible and dense clusters separate smoothly at low zoom', () => {
  const xy = C.map((c) => XYp(c.p[0], c.p[1]));
  const meta: MarkerMeta[] = C.map((c, i) => ({
    isRoot: i === 0,
    isCap: i === 0 || c.n === 'Konstantinopolis' || c.n === 'Kahire',
    pri: i === 0 ? 0 : 2,
  }));

  // Regional mobile scale (~0.115)
  const lowS = 0.115;
  const lowMarkers = computeMarkerPositions(xy, meta, lowS);
  assert.equal(lowMarkers.length, C.length);

  for (const m of lowMarkers) {
    const distFromOrigin = Math.hypot(m.nudgeX, m.nudgeY);
    assert.ok(distFromOrigin <= 4.65, `Nudge exceeded bounded tolerance: ${distFromOrigin}`);
  }

  // Tight cluster e.g. Tikrit & Samarra should be separated cleanly
  const tikrit = C.findIndex((c) => c.n === 'Tikrit');
  const samarra = C.findIndex((c) => c.n === 'Samarra');
  assert.ok(tikrit >= 0 && samarra >= 0);
  const clusterDist = Math.hypot(
    lowMarkers[tikrit].wsx - lowMarkers[samarra].wsx,
    lowMarkers[tikrit].wsy - lowMarkers[samarra].wsy,
  );
  assert.ok(
    clusterDist > lowMarkers[tikrit].r + lowMarkers[samarra].r,
    `Tikrit & Samarra overlapped at low zoom: dist=${clusterDist}`,
  );

  // At high zoom (s >= 0.34), micro-nudge fades cleanly to zero
  const highMarkers = computeMarkerPositions(xy, meta, 0.45);
  for (const m of highMarkers) {
    assert.equal(m.nudgeX, 0);
    assert.equal(m.nudgeY, 0);
  }
});

test('city labels never collide with each other or stay out of world bounds', () => {
  const xy = C.map((c) => XYp(c.p[0], c.p[1]));
  const meta: MarkerMeta[] = C.map((_, i) => ({ isRoot: i === 0, isCap: i < 8, pri: i === 0 ? 0 : i < 12 ? 1 : 2 }));
  const s = 0.4;
  const markers = computeMarkerPositions(xy, meta, s);
  const specs: LabelSpec[] = C.map((c, i) => ({
    pri: meta[i].pri,
    txt: c.n,
    textWidthPx: c.n.length * 7.2,
    pillText: null,
    pillWidthPx: 0,
    lbHint: (c.lb as [number, number, string]) || [12, 4, 'start'],
    isMajor: i < 40,
    isSelected: i === 0,
    minWorldDist: 100,
  }));

  const labels = computeLabelLayout(markers, specs, s);
  const boxes: [number, number, number, number][] = [];
  for (let i = 0; i < C.length; i++) {
    const L = labels[i];
    if (!L.show) continue;
    const x0 = markers[i].wsx + L.dx;
    const y0 = markers[i].wsy + L.dy;
    const x1 = x0 + L.fullW;
    const y1 = y0 + L.fullH;
    assert.ok(x0 >= 0 && y0 >= 0 && x1 <= MAP_W * s && y1 <= MAP_H * s, `${C[i].n} label out of world bounds`);
    for (const b of boxes) {
      const overlap = x0 < b[2] && x1 > b[0] && y0 < b[3] && y1 > b[1];
      assert.equal(overlap, false, `Label collision for ${C[i].n}`);
    }
    boxes.push([x0, y0, x1, y1]);
  }
  assert.ok(boxes.length >= 25);
});

test('hitTestCity selects the exact tapped city across all 183 markers without neighbor theft', () => {
  const xy = C.map((c) => XYp(c.p[0], c.p[1]));
  const meta: MarkerMeta[] = C.map((_, i) => ({ isRoot: i === 0, isCap: i < 12, pri: i === 0 ? 0 : i < 12 ? 1 : 3 }));
  const pris = meta.map((m) => m.pri);

  for (const s of [0.16, 0.35, 0.72]) {
    const markers = computeMarkerPositions(xy, meta, s);
    const screenMarkers: ScreenMarker[] = markers.map((m) => ({
      sx: m.wsx + 120,
      sy: m.wsy + 80,
      r: m.r,
    }));

    for (let i = 0; i < C.length; i++) {
      const m = screenMarkers[i];
      const hitMouse = hitTestCity(m.sx, m.sy, screenMarkers, null, pris, false);
      assert.equal(hitMouse, i, `Mouse center hit failed at s=${s} for ${C[i].n} (got ${C[hitMouse]?.n})`);

      const hitTouch = hitTestCity(m.sx, m.sy, screenMarkers, null, pris, true);
      assert.equal(hitTouch, i, `Touch center hit failed at s=${s} for ${C[i].n} (got ${C[hitTouch]?.n})`);
    }
  }
});

import {
  classifyWeatherGeoZone,
  computeGraticuleTicks,
  computeScaleBar,
  createWeatherPool,
  resolveParticleKind,
  stepWeatherParticles,
} from './cartography.ts';

test('cartography scale bar and graticule compute valid bounded coordinates', () => {
  const barLow = computeScaleBar(0.2);
  const barHigh = computeScaleBar(1.2);
  assert.ok(barLow.widthPx >= 36 && barLow.widthPx <= 148);
  assert.ok(barHigh.widthPx >= 36 && barHigh.widthPx <= 148);
  assert.ok(barLow.km > barHigh.km);
  assert.match(barLow.label, /km · \d+ fersah/);

  const grat = computeGraticuleTicks([0, 0, MAP_W, MAP_H], 10);
  assert.ok(grat.lons.length >= 4);
  assert.ok(grat.lats.length >= 2);
  for (const l of grat.lons) assert.ok(l.x >= 0 && l.x <= MAP_W);
  for (const l of grat.lats) assert.ok(l.y >= 0 && l.y <= MAP_H);

  const pool = createWeatherPool(24, 800, 600);
  assert.equal(pool.length, 24);
  for (let s = 0; s < 4; s++) {
    stepWeatherParticles(pool, s, 800, 600, 32);
    for (const p of pool) {
      assert.ok(p.x >= -12 && p.x <= 812);
      assert.ok(p.y >= -12 && p.y <= 612);
    }
  }
});

import { BitmapCache, PathCache, TextWidthCache } from './cache.ts';
import { DEFAULT_LAKE_LABELS, DEFAULT_REALMS, DEFAULT_SEA_LABELS } from './defaults.ts';
import {
  computeBaseKey,
  computeLabelScaleKey,
  computeStateInputSig,
  isMajorCityPure,
  isPersistentMode,
  MapGameState,
  MG,
} from './state.ts';

test('MG constants, isPersistentMode, computeBaseKey, and isMajorCityPure behave consistently', () => {
  assert.equal(isPersistentMode(MG.NONE), true);
  assert.equal(isPersistentMode(MG.RADAR), true);
  assert.equal(isPersistentMode(MG.INVENTORY), true);
  assert.equal(isPersistentMode(MG.TAX), false);
  assert.equal(isPersistentMode(MG.DANGER), false);
  assert.equal(isPersistentMode(MG.GEO), false);
  assert.equal(isPersistentMode(MG.ECONOMY), false);
  assert.equal(isPersistentMode(MG.CLIMATE), false);
  assert.equal(isPersistentMode(0), false);
  assert.equal(isPersistentMode(5), false);

  // Persistent modes share 'p' key; climate & economy incorporate their extra keys
  assert.equal(computeBaseKey('light', MG.NONE, 1, 0, 50), 'light|p||0');
  assert.equal(computeBaseKey('light', MG.RADAR, 2, 0, 99), 'light|p||0');
  assert.equal(computeBaseKey('dark', MG.CLIMATE, 3, 2, 0), 'dark|-7|3|2');
  assert.equal(computeBaseKey('light', MG.ECONOMY, 1, 4, 120), 'light|-6|120|4');

  const zoomKey = computeLabelScaleKey(0.4, 7, true);
  assert.ok(zoomKey.startsWith('z') && zoomKey.endsWith('|7'));
  assert.equal(computeLabelScaleKey(0.4, 7, false), '200|7');

  assert.equal(
    isMajorCityPure({
      cityIdx: 12,
      stateAt: 0,
      sel: null,
      pri: 3,
      cityName: 'Sıradan',
      caps: new Set(['Konya']),
      majorHubs: new Set(['Tebriz']),
      hasPill: false,
      isNeighbor: false,
      tripPath: null,
      pathSet: null,
    }),
    false,
  );
  assert.equal(
    isMajorCityPure({
      cityIdx: 12,
      stateAt: 0,
      sel: null,
      pri: 3,
      cityName: 'Tebriz',
      caps: new Set(['Konya']),
      majorHubs: new Set(['Tebriz']),
      hasPill: false,
      isNeighbor: false,
    }),
    true,
  );
  assert.equal(
    isMajorCityPure({
      cityIdx: 12,
      stateAt: 0,
      sel: null,
      pri: 3,
      cityName: 'Sıradan',
      caps: new Set(),
      majorHubs: new Set(),
      hasPill: false,
      isNeighbor: false,
      pathSet: new Set([12]),
    }),
    true,
  );
});

test('computeStateInputSig detects state/selection/day changes cleanly', () => {
  const S: MapGameState = {
    at: 0,
    inv: [0, 2],
    avg: [0, 50],
    gold: 670,
    xp: 10,
    ev: [{ c: 3, m: 1.2, until: 15 }],
  };
  const sigA = computeStateInputSig({
    S,
    sel: 4,
    mg: MG.NONE,
    mode: 'safe',
    day: 5,
    ssnIdx: 2,
    hist: 0,
  });
  const sigSame = computeStateInputSig({
    S: { ...S },
    sel: 4,
    mg: MG.NONE,
    mode: 'safe',
    day: 5,
    ssnIdx: 2,
    hist: 0,
  });
  assert.equal(sigA, sigSame);

  const sigDayChanged = computeStateInputSig({
    S,
    sel: 4,
    mg: MG.NONE,
    mode: 'safe',
    day: 6,
    ssnIdx: 2,
    hist: 0,
  });
  assert.notEqual(sigA, sigDayChanged);

  const sigFastRev = computeStateInputSig({
    S,
    sel: 4,
    mg: MG.NONE,
    mode: 'safe',
    day: 5,
    ssnIdx: 2,
    hist: 0,
    stateRev: 42,
  });
  assert.equal(sigFastRev, '42|4|-1|safe|5|2|0');
});

test('BitmapCache handles cache hits, hardware-to-software transparent retry, and direct-paint fallback', () => {
  function makeMockCanvasFactory(alphaPerAttempt: number[]) {
    let attempt = 0;
    const optsSeen: (boolean | undefined)[] = [];
    const createCanvas = (pxW: number, pxH: number) => {
      const idx = attempt++;
      const alpha = alphaPerAttempt[idx] ?? 255;
      const canvas = {
        width: pxW,
        height: pxH,
        getContext: (_type: string, opts?: { willReadFrequently?: boolean }) => {
          optsSeen.push(opts?.willReadFrequently);
          return {
            getImageData: () => ({ data: new Uint8ClampedArray([0, 0, 0, alpha]) }),
          } as unknown as CanvasRenderingContext2D;
        },
      };
      return canvas as unknown as HTMLCanvasElement;
    };
    return { createCanvas, optsSeen };
  }

  // Case 1: Normal verified bitmap reuses cache across identical key/dimensions
  const normal = makeMockCanvasFactory([255]);
  const cacheOk = new BitmapCache();
  let drawCalls = 0;
  const first = cacheOk.getOrRender('k1', 100, 80, () => {
    drawCalls++;
  }, { ratio: 1, createCanvas: normal.createCanvas });
  const second = cacheOk.getOrRender('k1', 100, 80, () => {
    drawCalls++;
  }, { ratio: 1, createCanvas: normal.createCanvas });
  assert.ok(first && second === first);
  assert.equal(drawCalls, 1);
  assert.equal(cacheOk.verified, true);
  assert.equal(cacheOk.disabled, false);

  // Case 2: Hardware transparent (alpha=0) -> software retry (alpha=255) succeeds & preserves DPR
  const retry = makeMockCanvasFactory([0, 255]);
  const cacheRetry = new BitmapCache();
  let retryDraws = 0;
  const recovered = cacheRetry.getOrRender('k1', 391, 612, () => {
    retryDraws++;
  }, { ratio: 1.5, createCanvas: retry.createCanvas });
  assert.ok(recovered);
  assert.equal(retryDraws, 2);
  assert.equal(cacheRetry.software, true);
  assert.equal(cacheRetry.disabled, false);
  assert.equal(cacheRetry.dpr, 1.5);
  assert.equal(recovered.width, Math.round(391 * 1.5));
  assert.equal(recovered.height, Math.round(612 * 1.5));
  assert.deepEqual(retry.optsSeen, [undefined, true]);

  // Ratio change invalidates cache hit even with same key and CSS dimensions
  const ratioChanged = cacheRetry.getOrRender('k1', 391, 612, () => {
    retryDraws++;
  }, { ratio: 2, createCanvas: retry.createCanvas });
  assert.ok(ratioChanged);
  assert.equal(retryDraws, 3);
  assert.equal(cacheRetry.dpr, 2);
  assert.equal(ratioChanged.width, Math.round(391 * 2));

  // Case 3: Both hardware and software stay transparent -> disables cache with reason
  const fail = makeMockCanvasFactory([0, 0]);
  const cacheFail = new BitmapCache();
  let reasonSeen = '';
  const nullBmp = cacheFail.getOrRender('k1', 100, 80, () => {}, {
    ratio: 1,
    createCanvas: fail.createCanvas,
    onDisableCache: (reason) => {
      reasonSeen = reason;
    },
  });
  assert.equal(nullBmp, null);
  assert.equal(cacheFail.disabled, true);
  assert.ok(reasonSeen.length > 0);
});

test('TextWidthCache caches per-char widths so arc labels never re-measure repeated characters', () => {
  const tw = new TextWidthCache();
  const measured: string[] = [];
  const mockCtx = {
    font: '',
    measureText: (txt: string) => {
      measured.push(txt);
      return { width: txt.length * 8 };
    },
  };

  const w1 = tw.measureSpacedWidth(mockCtx, '600 12px serif', 'AKDENİZ', 2);
  const callsAfterFirst = measured.length;
  const w2 = tw.measureSpacedWidth(mockCtx, '600 12px serif', 'AKDENİZ', 2);
  assert.equal(w1, w2);
  assert.equal(w1, 7 * 8 + 6 * 2);
  assert.equal(measured.length, callsAfterFirst);

  // 'DENİZ' shares D,E,N,İ,Z with 'AKDENİZ' so zero additional measureText calls happen
  tw.getArcLayout(mockCtx, '600 12px serif', 'DENİZ');
  assert.equal(measured.length, callsAfterFirst);
});

test('PathCache performs LRU eviction and epoch invalidation', () => {
  const pc = new PathCache(2);
  pc.syncEpoch('e1');
  let computes = 0;
  const p1 = pc.getOrCompute(0, 1, 'safe', () => {
    computes++;
    return [0, 1];
  });
  const p2 = pc.getOrCompute(0, 2, 'safe', () => {
    computes++;
    return [0, 2];
  });
  // Access (0,1) to refresh LRU recency so (0,2) is evicted next
  assert.deepEqual(pc.getOrCompute(0, 1, 'safe', () => {
    computes++;
    return [9];
  }), p1);
  assert.equal(computes, 2);

  pc.getOrCompute(0, 3, 'fast', () => {
    computes++;
    return [0, 3];
  });
  assert.equal(computes, 3);

  // (0,1) is still cached; (0,2) was evicted
  pc.getOrCompute(0, 1, 'safe', () => {
    computes++;
    return [9];
  });
  assert.equal(computes, 3);
  pc.getOrCompute(0, 2, 'safe', () => {
    computes++;
    return p2;
  });
  assert.equal(computes, 4);

  // Epoch change clears everything
  pc.syncEpoch('e2');
  pc.getOrCompute(0, 1, 'safe', () => {
    computes++;
    return [0, 1];
  });
  assert.equal(computes, 5);
});

test('DEFAULT_REALMS, DEFAULT_SEA_LABELS, and DEFAULT_LAKE_LABELS maintain valid metadata', () => {
  assert.ok(DEFAULT_REALMS.length >= 45);
  assert.ok(DEFAULT_SEA_LABELS.length >= 10);
  assert.ok(DEFAULT_LAKE_LABELS.length >= 4);
  for (const [, , , st] of DEFAULT_REALMS) {
    assert.ok(Object.prototype.hasOwnProperty.call(STATES, st), `Unknown realm state ${st}`);
  }
});

import { createMapEngine } from './MapEngine.ts';
import { computeLiveSeaVessels } from './shipTraffic.ts';
import type { GeoEdgeSea, MapRuntimeDeps } from './state.ts';
import type { ViewportAdapter } from './viewport.ts';

function testSeaCtrl(xy: [number, number][], a: number, b: number): [number, number] {
  const [ax, ay] = xy[a];
  const [bx, by] = xy[b];
  return [(ax + bx) / 2, (ay + by) / 2 - 14];
}

test('computeLiveSeaVessels tracks active SEA_E routes, reacts to fleet/ports, and freezes on reducedMotion', () => {
  const xy = C.map((c) => XYp(c.p[0], c.p[1]));
  const seaEdges: GeoEdgeSea[] = SEA_E.map(([a, b]) => {
    const [cx, cy] = testSeaCtrl(xy, a, b);
    const [x1, y1] = xy[a];
    const [x2, y2] = xy[b];
    return {
      a,
      b,
      cx,
      cy,
      k: a < b ? `${a}-${b}` : `${b}-${a}`,
      bounds: [
        Math.min(x1, x2, cx) - 8,
        Math.min(y1, y2, cy) - 8,
        Math.max(x1, x2, cx) + 8,
        Math.max(y1, y2, cy) + 8,
      ],
    };
  });

  // Fallback ambient traffic when fleet and ports are empty
  const ambientT0 = computeLiveSeaVessels({
    seaE: seaEdges,
    xy,
    cities: C,
    fleet: [],
    ports: {},
    now: 10_000,
    reducedMotion: false,
  });
  const ambientT1 = computeLiveSeaVessels({
    seaE: seaEdges,
    xy,
    cities: C,
    fleet: [],
    ports: {},
    now: 16_500,
    reducedMotion: false,
  });
  assert.ok(ambientT0.length >= 16, 'Expected balanced ambient sea vessels across SEA_E');
  assert.equal(ambientT0.every((v) => v.isPlayerBacked === false), true);
  assert.equal(
    ambientT0.every((v) => (v.f === 1 || v.f === -1) && Number.isFinite(v.p[0]) && Number.isFinite(v.p[1])),
    true,
  );
  // Ships advance smoothly over time along SEA_E quadratic Bezier curves
  const movedCount = ambientT0.filter(
    (v, idx) => Math.hypot(v.p[0] - ambientT1[idx].p[0], v.p[1] - ambientT1[idx].p[1]) > 1,
  ).length;
  assert.ok(movedCount >= 12, `Expected ships to sail over time, moved=${movedCount}`);

  // Player fleet + upgraded port prioritizes those routes as player-backed
  const targetEdge = seaEdges[0];
  const boosted = computeLiveSeaVessels({
    seaE: seaEdges,
    xy,
    cities: C,
    ports: { [targetEdge.a]: 2 },
    fleet: [{ at: targetEdge.a, to: targetEdge.b, path: [targetEdge.a, targetEdge.b], end: 50_000 }],
    now: 12_000,
    reducedMotion: false,
  });
  const matched = boosted.find((v) => v.edgeKey === targetEdge.k);
  assert.ok(matched, 'Player active fleet edge must appear in live sea vessels');
  assert.equal(matched.isPlayerBacked, true);

  // Reduced motion freezes positions, facing, bob, and sway identically across timestamps
  const frozenA = computeLiveSeaVessels({
    seaE: seaEdges,
    xy,
    cities: C,
    now: 10_000,
    reducedMotion: true,
  });
  const frozenB = computeLiveSeaVessels({
    seaE: seaEdges,
    xy,
    cities: C,
    now: 95_000,
    reducedMotion: true,
  });
  assert.deepEqual(frozenA, frozenB);
  assert.equal(frozenA.every((v) => v.bob === 0 && v.sway === 0), true);
});

test('createMapEngine runs cleanly in Node with a mocked ViewportAdapter (zero window globals)', () => {
  const mockViewport: ViewportAdapter = {
    getDevicePixelRatio: () => 2,
    getInitialDprCap: () => 1.5,
    isCoarsePointer: () => true,
    hasTouchInput: () => true,
    prefersDarkTheme: () => true,
    prefersReducedMotion: () => true,
    getDocumentThemeAttr: () => null,
    isDocumentHidden: () => false,
    getBodyDatasetState: () => 'play',
    isElementOpen: () => false,
    getElementById: () => null,
    detectSoftwareCanvas: () => false,
    observeResize: () => () => {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    setTimeout: () => 1,
    clearTimeout: () => {},
    now: () => 1234,
    epochNow: () => 1_700_000_000_000,
  };

  let zoom = 1.6;
  let center: [number, number] = [1700, 980];
  let sel: number | null = null;
  let selRoad: [number, number] | null = null;

  const mockDeps: MapRuntimeDeps = {
    C,
    G: [['İpek', '🧵', 120, 260]],
    STATES,
    TAXS: {},
    TZ: [],
    ADJ: {},
    PORTS: [0],
    RIV: [],
    CAPS: new Set(['Konya']),
    MAJOR_HUBS: new Set(['Tebriz']),
    SILK: [],
    DESERT_DUNES: [],
    RIVER_LABELS: [],
    LAND_E,
    SEA_E,
    BLACK_SEA,
    CASPIAN_SEA,
    MARMARA_SEA,
    PERSIAN_GULF,
    LAND_POLY,
    CYPRUS_POLY: [],
    AEGEAN_ISLS: [],
    TERR,
    RIVERS: [],
    lakes: [],
    MTN: [],
    ORIG: { st: {} },
    getState: () => ({ at: 0, inv: [0], avg: [0] }),
    getSel: () => sel,
    setSel: (v) => {
      sel = v;
    },
    getSelRoad: () => selRoad,
    setSelRoad: (v) => {
      selRoad = v;
    },
    getMapGood: () => -1,
    getMapZoom: () => zoom,
    setMapZoom: (v) => {
      zoom = v;
    },
    getMapCenter: () => center,
    setMapCenter: (v) => {
      center = v;
    },
    getRouteMode: () => 'safe',
    getHistVer: () => 0,
    XY: (i) => XYp(C[i].p[0], C[i].p[1]),
    cur: (st) => st,
    sp: () => 100,
    lv: () => 1,
    ssnIdx: () => 0,
    day: () => 1,
    isFair: () => false,
    isSeaEdge: () => false,
    edgeRisk: () => 0.05,
    isWarEdge: () => false,
    warAt: () => null,
    activeWars: () => [],
    taxSt: () => 0.1,
    taxHeat: () => '',
    landCtrl: () => null,
    seaCurveCtrl: (a, b) => {
      const p0 = XYp(C[a].p[0], C[a].p[1]);
      const p1 = XYp(C[b].p[0], C[b].p[1]);
      return [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2 - 14];
    },
    cityRadarInfo: () => null,
    findPath: (a, b) => ({ path: [a, b] }),
    posOnPath: (path) => XYp(C[path[0] || 0].p[0], C[path[0] || 0].p[1]),
    pick: () => {},
    beep: () => {},
    refreshMapUI: () => {},
  };

  const engine = createMapEngine(mockDeps, mockViewport);
  assert.equal(engine.E.dprCap, 1.5);
  assert.equal(engine.ready, false);
  engine.E.W = 800;
  engine.E.H = 600;
  assert.equal(engine.zMin(), 1);
  assert.ok(engine.scale() > 0);
  assert.ok(engine.defaultZoom() >= 1.35);
  engine.invalidateState();
  assert.equal(engine.E.dirtyState, true);
  engine.unmount();
});

test('Phase 6: zoom-tiered label hierarchy hides minor tiers when zoomed out and reveals progressively on zoom', () => {
  const mkSpec = (over: Partial<LabelSpec>): LabelSpec => ({
    pri: 2,
    txt: 'Konya',
    textWidthPx: 42,
    pillText: null,
    pillWidthPx: 0,
    lbHint: [12, 4, 'start'],
    isMajor: false,
    isSelected: false,
    minWorldDist: 100,
    ...over,
  });

  const specSel = mkSpec({ pri: 0, isMajor: true, isSelected: true });
  const specCap = mkSpec({ pri: 1, isMajor: true, isCapital: true });
  const specHub = mkSpec({ pri: 2, isMajor: false, isHub: true });
  const specMinor = mkSpec({ pri: 3, isMajor: false });

  assert.equal(resolveLabelTier(specSel), 0);
  assert.equal(resolveLabelTier(specCap), 1);
  assert.equal(resolveLabelTier(specHub), 2);
  assert.equal(resolveLabelTier(specMinor), 3);

  assert.equal(isLabelAllowedAtScale(specSel, 0.08, true), true);
  assert.equal(isLabelAllowedAtScale(specCap, 0.12, false), true);
  assert.equal(isLabelAllowedAtScale(specHub, 0.12, false), false);
  assert.equal(isLabelAllowedAtScale(specMinor, 0.28, false), false);
  assert.equal(isLabelAllowedAtScale(specHub, 0.28, true), false);
  assert.equal(isLabelAllowedAtScale(specHub, 0.34, true), true);
  assert.equal(isLabelAllowedAtScale(specMinor, 0.48, true), true);

  const xy = C.map((c) => XYp(c.p[0], c.p[1]));
  const meta: MarkerMeta[] = C.map((c, i) => ({
    isRoot: i === 0,
    isCap: i === 0 || c.n === 'Konstantinopolis' || c.n === 'Kahire' || c.n === 'Bağdat',
    pri: i === 0 ? 0 : c.n === 'Konstantinopolis' || c.n === 'Kahire' ? 1 : i < 35 ? 2 : 3,
  }));

  const sLow = 0.13;
  const markersLow = computeMarkerPositions(xy, meta, sLow);
  const specsLow: LabelSpec[] = C.map((c, i) => ({
    pri: meta[i].pri,
    tier: i === 0 ? 0 : meta[i].isCap ? 1 : i < 40 ? 2 : 3,
    txt: c.n,
    textWidthPx: c.n.length * 7.2,
    pillText: null,
    pillWidthPx: 0,
    lbHint: (c.lb as [number, number, string]) || [12, 4, 'start'],
    isMajor: i < 40,
    isCapital: meta[i].isCap,
    isSelected: i === 0,
    minWorldDist: 140,
  }));

  const outLow = computeLabelLayout(markersLow, specsLow, sLow, { compactViewport: true });
  assert.equal(outLow[0].show, true, 'Selected/root city Konya must remain visible when zoomed out');
  assert.equal(
    outLow.some((l, i) => l.show && specsLow[i].tier === 3),
    false,
    'Tier 3 minor towns must stay hidden at zoomed-out mobile scale',
  );

  const sHigh = 0.5;
  const markersHigh = computeMarkerPositions(xy, meta, sHigh);
  const outHigh = computeLabelLayout(markersHigh, specsLow, sHigh, { compactViewport: false });
  assert.ok(
    outHigh.filter((l, i) => l.show && specsLow[i].tier === 3).length >= 10,
    'Zoomed-in view should reveal minor tier cities cleanly',
  );
});

test('Phase 6: seasonal weather particles classify geography, freeze under reducedMotion, and drive Turkish hints', () => {
  const kisMtn = describePathWeather(3, [{ sea: false, terrainKind: 'mtn', passName: 'Toros Geçidi' }]);
  assert.equal(kisMtn.tone, 'bad');
  assert.equal(kisMtn.fullText, 'Kış Tipisi: hız düşük, risk yüksek');

  const yazDes = describePathWeather(1, [{ sea: false, terrainKind: 'des' }]);
  assert.equal(yazDes.tone, 'warn');
  assert.match(yazDes.fullText, /Kum Fırtınası/);

  const guzSea = describePathWeather(2, [{ sea: true }]);
  assert.equal(guzSea.tone, 'warn');
  assert.match(guzSea.fullText, /Deniz seferi yavaş/i);

  const [mtnX, mtnY] = XYp(34.2, 37.5);
  const [desX, desY] = XYp(42.0, 24.5);
  const [seaX, seaY] = XYp(30.0, 35.0);
  assert.equal(classifyWeatherGeoZone(mtnX, mtnY, TZ, []), 'mtn');
  assert.equal(classifyWeatherGeoZone(desX, desY, TZ, []), 'des');
  assert.equal(classifyWeatherGeoZone(seaX, seaY, TZ, [[seaX, seaY]]), 'sea');

  assert.equal(resolveParticleKind(3, 'mtn'), 'snow');
  assert.equal(resolveParticleKind(1, 'des'), 'dust');
  assert.equal(resolveParticleKind(2, 'sea'), 'storm');

  const pool = createWeatherPool(12, 800, 600);
  const before = pool.map((p) => ({ x: p.x, y: p.y, phase: p.phase }));
  stepWeatherParticles(pool, 3, 800, 600, 40, true, () => 'mtn');
  for (let i = 0; i < pool.length; i++) {
    assert.equal(pool[i].x, before[i].x);
    assert.equal(pool[i].y, before[i].y);
    assert.equal(pool[i].phase, before[i].phase);
    assert.equal(pool[i].kind, 'snow');
    assert.equal(pool[i].zone, 'mtn');
  }
});

test('Phase 6: MG.FLOW heat computation and base-cache invalidation', () => {
  assert.equal(MG.FLOW, -9);
  assert.equal(isPersistentMode(MG.FLOW), false);
  const kA = computeBaseKey('light', MG.FLOW, 1, 0, 10, '0|10|2:5|1:0|-|-|');
  const kB = computeBaseKey('light', MG.FLOW, 1, 0, 10, '3|10|2:5|1:0|-|-|');
  assert.notEqual(kA, kB);

  const cold = computeCorridorFlowHeat({
    bestSpreadPct: 0,
    volA: 0,
    volB: 0,
    hanA: 0,
    hanB: 0,
    portA: 0,
    portB: 0,
    lvA: 0,
    lvB: 0,
    isSilk: false,
    activeTraffic: 0,
  });
  assert.equal(cold, 0);

  const hot = computeCorridorFlowHeat({
    bestSpreadPct: 0.72,
    volA: 240,
    volB: 190,
    hanA: 2,
    hanB: 1,
    portA: 1,
    portB: 0,
    lvA: 3,
    lvB: 3,
    isSilk: true,
    activeTraffic: 2,
  });
  assert.ok(hot > 0.8 && hot <= 1);
});

test('Phase 6: map micro-status badges gate cleanly by zoom and avoid placed city labels', () => {
  assert.deepEqual(
    computeCityMicroStatusKinds({
      hasWar: true,
      hasFair: true,
      hasHolding: true,
      maxEdgeRisk: 0.35,
      zoomScale: 0.11,
      markerRadius: 2.3,
      geoMode: false,
    }),
    [],
  );

  assert.deepEqual(
    computeCityMicroStatusKinds({
      hasWar: true,
      hasFair: true,
      hasHolding: true,
      maxEdgeRisk: 0.35,
      zoomScale: 0.21,
      markerRadius: 3.1,
      geoMode: false,
    }),
    ['war', 'fair'],
  );

  assert.deepEqual(
    computeCityMicroStatusKinds({
      hasWar: false,
      hasFair: true,
      hasHolding: true,
      maxEdgeRisk: 0.28,
      zoomScale: 0.42,
      markerRadius: 5.0,
      geoMode: false,
    }),
    ['fair', 'holding', 'risk'],
  );

  const blockedSE = {
    show: true,
    dx: 4,
    dy: 2,
    w: 54,
    fullW: 54,
    hh: 16,
    pw: 0,
    fullH: 16,
    txt: 'Konya',
    x0: 0,
    y0: 0,
    x1: 54,
    y1: 16,
  };
  const chosenAngle = resolveMicroStatusBaseAngle(blockedSE, true, 5, 11);
  assert.notEqual(chosenAngle, Math.PI * 0.25, 'Should avoid colliding with label plate to the SE');
});

test('Phase 7: coarse mobile touch hit-tolerance expands tap target for small ports without neighbor theft', () => {
  const markers = [
    { sx: 100, sy: 100, r: 2.5 },
    { sx: 138, sy: 100, r: 6.5 },
  ];
  const pris = new Uint8Array([3, 1]);

  // 28px away from small port (100,100) hits on coarse touch (30px halo) but misses on fine pointer (15px halo)
  assert.equal(hitTestCity(72, 100, markers, null, pris, true), 0);
  assert.equal(hitTestCity(72, 100, markers, null, pris, false), -1);

  // Tap closer to small port (112,100 -> 12px from #0 vs 26px from larger #1) selects #0 cleanly
  assert.equal(hitTestCity(112, 100, markers, null, pris, true), 0);
});



