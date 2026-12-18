import { muteColor, PatternCache } from './cache.ts';
import { Bounds, clamp, MAP_H, MAP_W } from './projection.ts';
import { MapEngineState, MapRuntimeDeps, MG, PAL } from './state.ts';
import {
  BaseRenderProfile,
  drawBathymetry,
  drawClimateOverlay,
  drawCoastline,
  drawCoastStipple,
  drawDunes,
  drawGraticule,
  drawLandFill,
  drawNeatline,
  drawSeaBase,
  drawTerritories,
  FULL_BASE_PROFILE,
  LayerContext,
  MINI_BASE_PROFILE,
} from './terrainLayers.ts';
import {
  drawHanSpots,
  drawInternalSeas,
  drawIslands,
  drawMountains,
  drawRiversAndLakes,
  drawRoads,
  drawSilkRoad,
} from './waterRouteLayers.ts';

export { buildGeo } from './geoBuilder.ts';
export type { BuiltGeometryResult } from './geoBuilder.ts';
export {
  drawBathymetry,
  drawClimateOverlay,
  drawCoastline,
  drawCoastStipple,
  drawDunes,
  drawGraticule,
  drawLandFill,
  drawNeatline,
  drawSeaBase,
  drawTerritories,
  FULL_BASE_PROFILE,
  MINI_BASE_PROFILE,
} from './terrainLayers.ts';
export type { BaseRenderProfile, LayerContext } from './terrainLayers.ts';
export {
  drawHanSpots,
  drawInternalSeas,
  drawIslands,
  drawMountains,
  drawRiversAndLakes,
  drawRoads,
  drawSilkRoad,
} from './waterRouteLayers.ts';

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

    if (!dng && mg !== MG.FLOW && g.silkPath) {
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
