import assert from 'node:assert/strict';
import test from 'node:test';
import { BLACK_SEA, C, LAND_E, LAND_POLY, MARMARA_SEA, PERSIAN_GULF, SILK_CHAINS, STATES, TERR } from '../game/geoData.ts';
import { hitTestCity, ScreenMarker } from './hitTest.ts';
import {
  computeLabelLayout,
  computeMarkerPositions,
  LabelSpec,
  MarkerMeta,
} from './labels.ts';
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

import { computeGraticuleTicks, computeScaleBar, createWeatherPool, stepWeatherParticles } from './cartography.ts';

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

