import { computeGraticuleTicks } from './cartography.ts';
import {
  Bounds,
  boundsIntersect,
  clamp,
  MAP_H,
  MAP_W,
  XYp,
} from './projection.ts';
import type {
  GeoCache,
  MapRuntimeDeps,
  MapTheme,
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

export interface LayerContext {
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

export function drawGraticule(
  lc: LayerContext,
  frameX: number,
  frameY: number,
  frameW: number,
  frameH: number,
): void {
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
