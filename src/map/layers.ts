import {
  buildTaperedRiverPaths,
  computeGraticuleTicks,
} from './cartography.ts';
import { muteColor, PatternCache } from './cache.ts';
import {
  DEFAULT_LAKE_LABELS,
  DEFAULT_REALMS,
  DEFAULT_SEA_LABELS,
} from './defaults.ts';
import {
  Bounds,
  boundsIntersect,
  clamp,
  computePolyBounds,
  MAP_H,
  MAP_W,
  polyPtsD,
  smoothLandPolyD,
  smoothPolyD,
  smoothRiverD,
  WorldPoint,
  XYp,
} from './projection.ts';
import {
  GeoCache,
  GeoDune,
  GeoEdgeLand,
  GeoEdgeSea,
  GeoHanSpot,
  GeoMountain,
  GeoPolygon,
  GeoRiver,
  MapEngineState,
  MapRuntimeDeps,
  MapTheme,
  MG,
  PAL,
  Palette,
} from './state.ts';

const TAU = Math.PI * 2;

/**
 * Ana harita ile mini harita arasındaki ayrıntı farklarını boolean `isMini` bayrağı
 * yerine yapılandırılabilir bir profil üzerinden yönetir.
 */
export interface BaseRenderProfile {
  bathymetryMode: 'full' | 'mini';
  showStipple: boolean;
  showTerritoryTintBand: boolean;
  showTerritoryOuterBorder: boolean;
  showGraticule: boolean;
  showDunes: boolean;
  showSeaWavesAndRipples: boolean;
  showIslandTintBand: boolean;
  showLakeRipple: boolean;
  showHanSpots: boolean;
  showMountains: boolean;
  showNeatlineGraduations: boolean;
}

export const FULL_BASE_PROFILE: BaseRenderProfile = {
  bathymetryMode: 'full',
  showStipple: true,
  showTerritoryTintBand: true,
  showTerritoryOuterBorder: true,
  showGraticule: true,
  showDunes: true,
  showSeaWavesAndRipples: true,
  showIslandTintBand: true,
  showLakeRipple: true,
  showHanSpots: true,
  showMountains: true,
  showNeatlineGraduations: true,
};

export const MINI_BASE_PROFILE: BaseRenderProfile = {
  bathymetryMode: 'mini',
  showStipple: false,
  showTerritoryTintBand: false,
  showTerritoryOuterBorder: false,
  showGraticule: false,
  showDunes: false,
  showSeaWavesAndRipples: false,
  showIslandTintBand: false,
  showLakeRipple: false,
  showHanSpots: false,
  showMountains: false,
  showNeatlineGraduations: false,
};

export interface BuiltGeometryResult {
  geo: GeoCache;
  minD: number[];
}

export function buildGeo(deps: MapRuntimeDeps): BuiltGeometryResult {
  const {
    C,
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
  } = deps;

  const P = (s: string) => new Path2D(s);
  const land = P(smoothLandPolyD(LAND_POLY));
  const seas: GeoPolygon[] = [BLACK_SEA, CASPIAN_SEA, MARMARA_SEA, PERSIAN_GULF].map((p) => ({
    path: P(smoothPolyD(p)),
    bounds: computePolyBounds(p, 24),
  }));
  const cyprus: GeoPolygon = {
    path: P(smoothPolyD(CYPRUS_POLY)),
    bounds: computePolyBounds(CYPRUS_POLY, 18),
  };
  const aegean: GeoPolygon[] = AEGEAN_ISLS.map((p) => ({
    path: P(smoothPolyD(p)),
    bounds: computePolyBounds(p, 16),
  }));
  const terrPoly: GeoPolygon[] = TERR.map((t) => ({
    path: t.isl ? P(smoothPolyD(t.pts)) : P(polyPtsD(t.pts)),
    bounds: computePolyBounds(t.pts, 18),
  }));
  const rivers: GeoRiver[] = RIVERS.map((r) => ({
    path: P(smoothRiverD(r)),
    segs: buildTaperedRiverPaths(r).map((d) => (d ? P(d) : null)),
    bounds: computePolyBounds(r, 18),
  }));
  const lakePolys: GeoPolygon[] = lakes.map((p) => ({
    path: P(smoothPolyD(p)),
    bounds: computePolyBounds(p, 14),
  }));
  const mtn: GeoMountain[] = MTN.map((m, i) => ({
    p: XYp(m[0], m[1]),
    sc: 0.86 + (i % 4) * 0.14,
  }));
  const dunes: GeoDune[] = DESERT_DUNES.map(([lo, la], i) => ({
    p: XYp(lo, la),
    sc: 0.85 + (i % 3) * 0.16,
  }));
  const xy: WorldPoint[] = C.map((_, i) => deps.XY(i));

  const cityByName = new Map<string, number>();
  for (let i = 0; i < C.length; i++) cityByName.set(C[i].n, i);

  const chains = SILK_CHAINS && SILK_CHAINS.length ? SILK_CHAINS : [SILK];
  const silkIdxSet = new Set<number>();
  const silkEdgeSet = new Set<string>();
  const silkPath = new Path2D();
  for (const chain of chains) {
    const idxChain: number[] = [];
    for (const name of chain) {
      const idx = cityByName.get(name);
      if (idx !== undefined && idx >= 0) idxChain.push(idx);
    }
    for (let i = 0; i < idxChain.length; i++) {
      const u = idxChain[i];
      silkIdxSet.add(u);
      const [ux, uy] = xy[u];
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
  const silk = silkIdx.map((i) => xy[i]);

  const hanSpots: GeoHanSpot[] = HAN_SPOTS.filter(
    ([a, b]) => a >= 0 && a < C.length && b >= 0 && b < C.length,
  ).map(([a, b]) => {
    const [ax, ay] = xy[a];
    const [bx, by] = xy[b];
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

  const landE: GeoEdgeLand[] = LAND_E.map(([a, b]) => {
    const [x1, y1] = xy[a];
    const [x2, y2] = xy[b];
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
      bounds: [minX, minY, maxX, maxY],
    };
  });

  const seaE: GeoEdgeSea[] = SEA_E.map(([a, b]) => {
    const [x1, y1] = xy[a];
    const [x2, y2] = xy[b];
    const [cx, cy] = deps.seaCurveCtrl(a, b);
    const pad = 28;
    return {
      a,
      b,
      cx,
      cy,
      k: Math.min(a, b) + '-' + Math.max(a, b),
      bounds: [
        Math.min(x1, x2, cx) - pad,
        Math.min(y1, y2, cy) - pad,
        Math.max(x1, x2, cx) + pad,
        Math.max(y1, y2, cy) + pad,
      ],
    };
  });

  const realmSource = deps.REALMS ?? DEFAULT_REALMS;
  const seaLabelSource = deps.SEA_LABELS ?? DEFAULT_SEA_LABELS;
  const lakeLabelSource = deps.LAKE_LABELS ?? DEFAULT_LAKE_LABELS;

  const realm = realmSource.map(([t, lo, la, st, curve]) => ({
    t,
    p: XYp(lo, la),
    st,
    curve,
  }));
  const seaLbl = seaLabelSource.map(([t, lo, la, rot, curve]) => ({
    t,
    p: XYp(lo, la),
    rot,
    curve,
  }));
  const lakeLbl = lakeLabelSource.map(([t, lo, la]) => ({
    t,
    p: XYp(lo, la),
    rot: 0,
  }));
  const riverLbl = RIVER_LABELS.map(([t, lo, la, rot]) => ({
    t: String(t),
    p: XYp(Number(lo), Number(la)),
    rot: Number(rot),
  }));
  const ships = SHIPS.map(([lo, la], k) => ({
    p: XYp(lo, la),
    f: k % 2 ? -1 : 1,
  }));

  const minD: number[] = new Array(C.length);
  for (let i = 0; i < C.length; i++) {
    let m = 1e9;
    for (let j = 0; j < C.length; j++) {
      if (i !== j) {
        const d = Math.hypot(xy[i][0] - xy[j][0], xy[i][1] - xy[j][1]);
        if (d < m) m = d;
      }
    }
    minD[i] = m;
  }

  return {
    geo: {
      land,
      seas,
      cyprus,
      aegean,
      terrPoly,
      rivers,
      lakes: lakePolys,
      mtn,
      dunes,
      xy,
      silkIdx,
      silk,
      silkEdgeSet,
      silkPath,
      hanSpots,
      landE,
      seaE,
      realm,
      seaLbl,
      lakeLbl,
      riverLbl,
      ships,
    },
    minD,
  };
}

// ---------- Altlık harita katman fonksiyonları ----------

interface LayerContext {
  x: CanvasRenderingContext2D;
  P: Palette;
  g: GeoCache;
  deps: MapRuntimeDeps;
  theme: MapTheme;
  mg: number;
  s: number;
  ox: number;
  oy: number;
  w: number;
  h: number;
  ratio: number;
  rx: number;
  ry: number;
  pxW: number;
  pxH: number;
  viewBounds: Bounds;
  mapBounds: Bounds;
  profile: BaseRenderProfile;
  px: (v: number) => number;
  fillFor: (st: string) => string;
  opFor: (st: string) => number;
  landGrad: CanvasGradient;
  wavePat: CanvasPattern | null;
  noisePat: CanvasPattern | null;
  geoM: boolean;
  tax: boolean;
  dng: boolean;
}

export function drawSeaBase(lc: LayerContext): void {
  const { x, P, pxW, pxH } = lc;
  const sg = x.createLinearGradient(0, 0, 0, pxH);
  sg.addColorStop(0, P.seaTop);
  sg.addColorStop(0.5, P.seaMid);
  sg.addColorStop(1, P.seaBot);
  x.fillStyle = sg;
  x.fillRect(0, 0, pxW, pxH);
}

function strokeBathymetryPath(
  x: CanvasRenderingContext2D,
  P: Palette,
  px: (v: number) => number,
  path: Path2D,
  scaleMult: number,
  mode: 'full' | 'mini',
): void {
  if (mode === 'mini') {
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
}

export function drawBathymetry(lc: LayerContext): void {
  const { x, P, g, deps, px, viewBounds, profile } = lc;
  x.lineJoin = 'round';
  x.lineCap = 'round';
  strokeBathymetryPath(x, P, px, g.land, 1, profile.bathymetryMode);
  const hasTerrCyprus = deps.TERR.some((t) => t.isl && t.st === 'cyprus');
  if (!hasTerrCyprus && boundsIntersect(viewBounds, g.cyprus.bounds)) {
    strokeBathymetryPath(x, P, px, g.cyprus.path, 0.72, profile.bathymetryMode);
  }
  for (let i = 0; i < deps.TERR.length; i++) {
    if (deps.TERR[i].isl && boundsIntersect(viewBounds, g.terrPoly[i].bounds)) {
      strokeBathymetryPath(x, P, px, g.terrPoly[i].path, 0.72, profile.bathymetryMode);
    }
  }
  for (const q of g.aegean) {
    if (boundsIntersect(viewBounds, q.bounds)) {
      strokeBathymetryPath(x, P, px, q.path, 0.65, profile.bathymetryMode);
    }
  }
}

export function drawLandFill(lc: LayerContext): void {
  lc.x.fillStyle = lc.landGrad;
  lc.x.fill(lc.g.land);
}

export function drawCoastStipple(lc: LayerContext): void {
  const { x, P, g, px } = lc;
  x.strokeStyle = P.coastStipple;
  x.lineWidth = px(6.5);
  x.globalAlpha = 0.28;
  x.stroke(g.land);
  x.lineWidth = px(3.8);
  x.globalAlpha = 0.62;
  x.setLineDash([px(0.9), px(2.6)]);
  x.stroke(g.land);
}

export function drawTerritories(lc: LayerContext): void {
  const { x, P, g, deps, s, px, viewBounds, profile, fillFor, opFor, tax, dng } = lc;
  const TERR = deps.TERR;

  for (let i = 0; i < TERR.length; i++) {
    const t = TERR[i];
    if (t.isl) continue;
    const tp = g.terrPoly[i];
    if (!boundsIntersect(viewBounds, tp.bounds)) continue;
    const col = fillFor(t.st);
    x.globalAlpha = opFor(t.st);
    x.fillStyle = col;
    x.fill(tp.path);

    if (profile.showTerritoryTintBand) {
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

  x.globalAlpha = 1;
  if (profile.showTerritoryOuterBorder) {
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
  x.setLineDash(
    s > 0.35 ? [px(9), px(3), px(1.6), px(3)] : [px(6), px(2.6), px(1.2), px(2.6)],
  );
  for (let i = 0; i < TERR.length; i++) {
    const t = TERR[i];
    if (t.isl) continue;
    const tp = g.terrPoly[i];
    if (!boundsIntersect(viewBounds, tp.bounds)) continue;
    x.stroke(tp.path);
  }
}

export function drawGraticule(lc: LayerContext, frameX: number, frameY: number, frameW: number, frameH: number): void {
  const { x, theme, s, px, viewBounds } = lc;
  const grat = computeGraticuleTicks(viewBounds, s > 0.4 ? 5 : 10);
  x.strokeStyle = theme === 'dark' ? 'rgba(225,205,160,.10)' : 'rgba(92,64,34,.11)';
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
}

export function drawDunes(lc: LayerContext): void {
  const { x, P, g, s, px, viewBounds } = lc;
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
}

export function drawClimateOverlay(lc: LayerContext): void {
  const { x, deps } = lc;
  const wi = deps.ssnIdx();
  for (const z of deps.TZ) {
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
}

export function drawCoastline(lc: LayerContext): void {
  lc.x.strokeStyle = lc.P.coast;
  lc.x.lineWidth = lc.px(1.75);
  lc.x.stroke(lc.g.land);
}

export function drawInternalSeas(
  lc: LayerContext,
  runStep: (name: string, fn: () => void) => void,
): void {
  const { x, P, g, theme, px, pxW, pxH, viewBounds, profile, wavePat } = lc;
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
            const waveMult =
              profile.bathymetryMode === 'mini' ? 0.45 : clamp(lc.s * 2.1, 0.72, 1.32);
            const wsScaleX = lc.rx * waveMult;
            const wsScaleY = lc.ry * waveMult;
            const invSX = 1 / wsScaleX;
            const invSY = 1 / wsScaleY;
            const tx = lc.ox * lc.rx;
            const ty = lc.oy * lc.ry;
            x.setTransform(wsScaleX, 0, 0, wsScaleY, tx, ty);
            x.globalAlpha = theme === 'dark' ? 0.34 : 0.42;
            x.fillStyle = wavePat;
            x.fillRect(-tx * invSX - 2, -ty * invSY - 2, pxW * invSX + 4, pxH * invSY + 4);
          } finally {
            x.restore();
          }
        }

        x.strokeStyle = P.bathy1;
        x.lineWidth = px(28);
        x.stroke(q.path);
        x.strokeStyle = P.bathy2;
        x.lineWidth = px(16);
        x.stroke(q.path);
        x.strokeStyle = P.bathy3;
        x.lineWidth = px(8);
        x.stroke(q.path);
        if (profile.showSeaWavesAndRipples) {
          x.strokeStyle = P.ripple;
          x.lineWidth = px(4.8);
          x.setLineDash([px(9), px(4.5)]);
          x.stroke(q.path);
          x.setLineDash([]);
        }
      } finally {
        x.restore();
      }

      if (profile.showStipple) {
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
}

export function drawIslands(lc: LayerContext): void {
  const { x, P, g, deps, px, viewBounds, profile, landGrad, geoM, fillFor, opFor } = lc;
  const drawIsl = (path: Path2D, bounds: Bounds, st: string) => {
    if (!boundsIntersect(viewBounds, bounds)) return;
    x.fillStyle = landGrad;
    x.fill(path);
    if (!geoM) {
      x.globalAlpha = opFor(st);
      x.fillStyle = fillFor(st);
      x.fill(path);
      if (profile.showIslandTintBand) {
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

  const hasTerrCyprus = deps.TERR.some((t) => t.isl && t.st === 'cyprus');
  if (!hasTerrCyprus) {
    drawIsl(g.cyprus.path, g.cyprus.bounds, 'cyprus');
  }
  for (let i = 0; i < deps.TERR.length; i++) {
    const t = deps.TERR[i];
    if (t.isl) drawIsl(g.terrPoly[i].path, g.terrPoly[i].bounds, t.st);
  }
  for (const q of g.aegean) {
    if (!boundsIntersect(viewBounds, q.bounds)) continue;
    x.fillStyle = landGrad;
    x.fill(q.path);
    x.strokeStyle = P.coast;
    x.lineWidth = px(1.1);
    x.stroke(q.path);
  }
}

export function drawRiversAndLakes(lc: LayerContext): void {
  const { x, P, g, px, viewBounds, profile, geoM } = lc;
  x.lineCap = 'round';
  x.lineJoin = 'round';
  const glowW = geoM ? [2.9, 4.1, 5.3] : [2.1, 3.1, 4.1];
  const inkW = geoM ? [1.25, 2.0, 2.85] : [0.95, 1.5, 2.2];
  for (const r of g.rivers) {
    if (!boundsIntersect(viewBounds, r.bounds)) continue;
    const segs = r.segs;
    for (let si = 0; si < 3; si++) {
      const seg = segs[si];
      if (!seg) continue;
      x.strokeStyle = P.riverGlow;
      x.lineWidth = px(glowW[si]);
      x.stroke(seg);
    }
    for (let si = 0; si < 3; si++) {
      const seg = segs[si];
      if (!seg) continue;
      x.strokeStyle = P.river;
      x.lineWidth = px(inkW[si]);
      x.stroke(seg);
    }
  }
  for (const l of g.lakes) {
    if (!boundsIntersect(viewBounds, l.bounds)) continue;
    x.fillStyle = P.lake;
    x.fill(l.path);
    if (profile.showLakeRipple) {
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
}

export function drawSilkRoad(lc: LayerContext): void {
  const { x, P, g, px } = lc;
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
}

export function drawRoads(lc: LayerContext): void {
  const { x, P, g, deps, theme, mg, px, viewBounds } = lc;
  const dng = mg === MG.DANGER;
  const econ = mg === MG.ECONOMY;
  const S = deps.getState();
  const dk = theme === 'dark';
  const riskCol = (r: number) => (r >= 0.22 ? '#b23a2a' : r >= 0.12 ? '#c98a2a' : '#4f8a5e');

  for (const e of g.landE) {
    if (!boundsIntersect(viewBounds, e.bounds)) continue;
    if (!dng && !econ && e.isSilk) continue; // Örgülü İpek Yolu omurgası ayrıca çizilir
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
      const seaVol =
        deps.lv(e.a) + deps.lv(e.b) + ((S.ports?.[e.a] || 0) + (S.ports?.[e.b] || 0)) * 1.5;
      x.strokeStyle = seaVol >= 2 ? (dk ? '#76d4dc' : '#0b7a84') : P.roadS;
      x.globalAlpha = seaVol >= 2 ? 0.92 : 0.62;
      x.lineWidth = px(seaVol >= 2 ? clamp(1.8 + seaVol * 0.35, 2.0, 3.6) : 1.1);
      x.setLineDash([px(7.5), px(3.2), px(1.2), px(3.2)]);
    } else {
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

export function drawHanSpots(lc: LayerContext): void {
  const { x, P, g, theme, s, px, viewBounds } = lc;
  const dk = theme === 'dark';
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
}

export function drawMountains(lc: LayerContext): void {
  const { x, P, g, s, px, viewBounds, geoM } = lc;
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
}

export function drawNeatline(
  lc: LayerContext,
  frameX: number,
  frameY: number,
  frameW: number,
  frameH: number,
): void {
  const { x, P, s, px, viewBounds, mapBounds, profile } = lc;
  x.fillStyle = P.outerTint;
  x.fillRect(-2000, -2000, MAP_W + 4000, frameY + 2000);
  x.fillRect(-2000, frameY + frameH, MAP_W + 4000, MAP_H + 2000 - (frameY + frameH));
  x.fillRect(-2000, frameY, frameX + 2000, frameH);
  x.fillRect(frameX + frameW, frameY, MAP_W + 2000 - (frameX + frameW), frameH);

  if (profile.showNeatlineGraduations) {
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
}

export function paintBase(
  x: CanvasRenderingContext2D,
  E: MapEngineState,
  deps: MapRuntimeDeps,
  patterns: PatternCache,
  s: number,
  ox: number,
  oy: number,
  w: number,
  h: number,
  ratio: number,
  profile: BaseRenderProfile,
  reportMapError: (scope: string, err: unknown) => void,
): void {
  if (!x || w <= 0 || h <= 0 || ratio <= 0) return;
  const g = E.geo;
  if (!g) return;
  const theme = E.theme;
  const P = PAL[theme] || PAL.light;
  const mg = deps.getMapGood();
  const mapBounds: Bounds = [16, 16, MAP_W - 16, MAP_H - 16];
  const viewBounds: Bounds =
    profile.bathymetryMode === 'mini'
      ? mapBounds
      : [
          Math.max(-80, (-ox) / s - 24),
          Math.max(-80, (-oy) / s - 24),
          Math.min(MAP_W + 80, (w - ox) / s + 24),
          Math.min(MAP_H + 80, (h - oy) / s + 24),
        ];

  const pxW =
    x.canvas && x.canvas.width > 0 ? x.canvas.width : Math.max(1, Math.round(w * ratio));
  const pxH =
    x.canvas && x.canvas.height > 0 ? x.canvas.height : Math.max(1, Math.round(h * ratio));
  const rx = pxW / w;
  const ry = pxH / h;
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalAlpha = 1;
  x.globalCompositeOperation = 'source-over';
  x.clearRect(0, 0, pxW, pxH);

  const px = (v: number) => v / s;
  const pats = patterns.getCtxPatterns(x);
  const tax = mg === MG.TAX;
  const dng = mg === MG.DANGER;
  const ws = dng ? new Set(deps.activeWars().flatMap((wr) => [wr.a, wr.b])) : null;
  const dk = theme === 'dark';
  const fillFor = (st: string) =>
    tax
      ? deps.taxHeat(st)
      : dng && ws && ws.has(st)
        ? '#a8402a'
        : muteColor((deps.STATES[st] || { c: '#888' }).c, dk);
  const opFor = (st: string) => (tax ? 0.48 : dng ? (ws && ws.has(st) ? 0.4 : 0.1) : P.tint);
  const geoM = mg === MG.GEO || mg === MG.CLIMATE;

  const landGrad = x.createRadialGradient(
    MAP_W * 0.45,
    MAP_H * 0.46,
    60,
    MAP_W * 0.45,
    MAP_H * 0.46,
    MAP_W * 0.62,
  );
  landGrad.addColorStop(0, P.landA);
  landGrad.addColorStop(0.62, P.landB);
  landGrad.addColorStop(1, P.landC);

  const lc: LayerContext = {
    x,
    P,
    g,
    deps,
    theme,
    mg,
    s,
    ox,
    oy,
    w,
    h,
    ratio,
    rx,
    ry,
    pxW,
    pxH,
    viewBounds,
    mapBounds,
    profile,
    px,
    fillFor,
    opFor,
    landGrad,
    wavePat: pats.wave,
    noisePat: pats.noise,
    geoM,
    tax,
    dng,
  };

  drawSeaBase(lc);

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

  if (pats.wave) {
    runStep('sea-wave', () => {
      const wavePat = pats.wave!;
      const waveMult =
        profile.bathymetryMode === 'mini' ? 0.45 : clamp(s * 2.1, 0.72, 1.32);
      const wsScaleX = rx * waveMult;
      const wsScaleY = ry * waveMult;
      const invSX = 1 / wsScaleX;
      const invSY = 1 / wsScaleY;
      const tx = ox * rx;
      const ty = oy * ry;
      x.setTransform(wsScaleX, 0, 0, wsScaleY, tx, ty);
      x.globalAlpha = theme === 'dark' ? 0.34 : 0.42;
      x.fillStyle = wavePat;
      x.fillRect(-tx * invSX - 2, -ty * invSY - 2, pxW * invSX + 4, pxH * invSY + 4);
    });
  }

  x.setTransform(s * rx, 0, 0, s * ry, ox * rx, oy * ry);
  const frameX = 16;
  const frameY = 16;
  const frameW = MAP_W - 32;
  const frameH = MAP_H - 32;

  x.save();
  try {
    x.beginPath();
    x.rect(frameX, frameY, frameW, frameH);
    x.clip();

    runStep('bathymetry', () => drawBathymetry(lc));
    runStep('land-fill', () => drawLandFill(lc));

    runStep('land-interior', () => {
      x.clip(g.land);

      if (pats.noise) {
        runStep('land-noise', () => {
          const pt = pats.noise!;
          const nsX = rx * 0.9;
          const nsY = ry * 0.9;
          const invNX = 1 / nsX;
          const invNY = 1 / nsY;
          const tx = ox * rx;
          const ty = oy * ry;
          x.setTransform(nsX, 0, 0, nsY, tx, ty);
          x.globalAlpha = theme === 'dark' ? 0.56 : 0.82;
          x.fillStyle = pt;
          x.fillRect(-tx * invNX - 2, -ty * invNY - 2, pxW * invNX + 4, pxH * invNY + 4);
        });
      }

      if (profile.showStipple) {
        runStep('coast-stipple', () => drawCoastStipple(lc));
      }
      if (!geoM) {
        runStep('territories', () => drawTerritories(lc));
      }
      if (profile.showGraticule) {
        runStep('graticule', () => drawGraticule(lc, frameX, frameY, frameW, frameH));
      }
      if (profile.showDunes && s > 0.13) {
        runStep('dunes', () => drawDunes(lc));
      }
      if (mg === MG.CLIMATE) {
        runStep('climate', () => drawClimateOverlay(lc));
      }
    });

    runStep('coastline', () => drawCoastline(lc));
    runStep('internal-seas', () => drawInternalSeas(lc, runStep));
    runStep('islands', () => drawIslands(lc));
    runStep('rivers-lakes', () => drawRiversAndLakes(lc));

    if (!dng && g.silkPath) {
      runStep('silk-road', () => drawSilkRoad(lc));
    }
    if (!geoM) {
      runStep('trade-roads', () => drawRoads(lc));
    }
    if (!geoM && profile.showHanSpots && s > 0.14 && g.hanSpots) {
      runStep('han-spots', () => drawHanSpots(lc));
    }
    if (profile.showMountains && s > 0.075) {
      runStep('mountains', () => drawMountains(lc));
    }
  } catch (err) {
    reportMapError('frame-clip', err);
  } finally {
    x.restore();
  }

  runStep('neatline-frame', () => drawNeatline(lc, frameX, frameY, frameW, frameH));
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalAlpha = 1;
}
