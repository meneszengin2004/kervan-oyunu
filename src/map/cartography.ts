import { Bounds, LonLat, MAP_H, MAP_W, XYp } from './projection.ts';

export interface ScaleBarInfo {
  widthPx: number;
  km: number;
  fersah: number;
  subdivisions: number;
  label: string;
}

// The world width spans lon -10..135 across MAP_W at mid-lat ~35°N (~1.44 km/world unit)
const KM_PER_WORLD_UNIT = 1.44;
const KM_PER_FERSAH = 5.6;

export function computeScaleBar(scalePxPerWorld: number): ScaleBarInfo {
  const safeScale = Math.max(0.05, scalePxPerWorld);
  const targetPx = 92;
  const rawKm = (targetPx / safeScale) * KM_PER_WORLD_UNIT;
  const steps = [20, 40, 50, 100, 150, 200, 300, 500, 750, 1000, 1500];
  let km = steps[steps.length - 1];
  for (const s of steps) {
    if (s >= rawKm * 0.72) {
      km = s;
      break;
    }
  }
  const widthPx = Math.max(36, Math.min(148, (km / KM_PER_WORLD_UNIT) * safeScale));
  const fersah = Math.max(1, Math.round(km / KM_PER_FERSAH));
  const subdivisions = km >= 500 || km === 100 || km === 200 || km === 40 || km === 20 ? 4 : 3;
  return {
    widthPx: Math.round(widthPx),
    km,
    fersah,
    subdivisions,
    label: `${km} km · ${fersah} fersah`,
  };
}

export interface GraticuleData {
  lons: { deg: number; x: number; label: string }[];
  lats: { deg: number; y: number; label: string }[];
}

export function computeGraticuleTicks(viewBounds: Bounds, stepDeg = 5): GraticuleData {
  const lons: { deg: number; x: number; label: string }[] = [];
  const lats: { deg: number; y: number; label: string }[] = [];

  for (let lon = -10; lon <= 135; lon += stepDeg) {
    const [x] = XYp(lon, 35);
    if (x >= Math.max(16, viewBounds[0] - 80) && x <= Math.min(MAP_W - 16, viewBounds[2] + 80)) {
      lons.push({ deg: lon, x, label: lon > 0 ? `${lon}°D` : lon < 0 ? `${-lon}°B` : '0°' });
    }
  }

  for (let lat = -10; lat <= 50; lat += stepDeg) {
    const [, y] = XYp(45, lat);
    if (y >= Math.max(16, viewBounds[1] - 80) && y <= Math.min(MAP_H - 16, viewBounds[3] + 80)) {
      lats.push({ deg: lat, y, label: lat > 0 ? `${lat}°K` : lat < 0 ? `${-lat}°G` : '0°' });
    }
  }

  return { lons, lats };
}

/**
 * Splits a river polyline into 3 smoothly connected SVG path strings
 * (headwaters, midstream, lower course/delta) matching smoothRiverD geometry
 * so the river can be rendered with natural downstream tapering.
 */
export function buildTaperedRiverPaths(pts: LonLat[]): [string, string, string] {
  const raw = pts.map((p) => XYp(p[0], p[1]));
  if (raw.length < 2) return ['', '', ''];

  // Subdivide short polylines so even 2-3 point rivers taper smoothly
  let P = raw;
  if (P.length === 2) {
    const [x0, y0] = P[0];
    const [x1, y1] = P[1];
    P = [
      [x0, y0],
      [x0 + (x1 - x0) * 0.34, y0 + (y1 - y0) * 0.34],
      [x0 + (x1 - x0) * 0.67, y0 + (y1 - y0) * 0.67],
      [x1, y1],
    ];
  } else if (P.length === 3) {
    P = [
      P[0],
      [(P[0][0] + P[1][0]) * 0.5, (P[0][1] + P[1][1]) * 0.5],
      P[1],
      [(P[1][0] + P[2][0]) * 0.5, (P[1][1] + P[2][1]) * 0.5],
      P[2],
    ];
  }

  const n = P.length;
  const i1 = Math.max(1, Math.floor((n - 1) / 3));
  const i2 = Math.max(i1 + 1, Math.min(n - 2, Math.floor(((n - 1) * 2) / 3)));
  const mid = (i: number): [number, number] => [
    (P[i][0] + P[i + 1][0]) * 0.5,
    (P[i][1] + P[i + 1][1]) * 0.5,
  ];

  let d1 = `M${P[0][0].toFixed(1)} ${P[0][1].toFixed(1)}`;
  for (let i = 1; i <= i1; i++) {
    const [mx, my] = mid(i);
    d1 += ` Q${P[i][0].toFixed(1)} ${P[i][1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }

  const [s2x, s2y] = mid(i1);
  let d2 = `M${s2x.toFixed(1)} ${s2y.toFixed(1)}`;
  for (let i = i1 + 1; i <= i2; i++) {
    const [mx, my] = mid(i);
    d2 += ` Q${P[i][0].toFixed(1)} ${P[i][1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }

  const [s3x, s3y] = mid(i2);
  let d3 = `M${s3x.toFixed(1)} ${s3y.toFixed(1)}`;
  for (let i = i2 + 1; i < n - 1; i++) {
    const [mx, my] = mid(i);
    d3 += ` Q${P[i][0].toFixed(1)} ${P[i][1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  const last = P[n - 1];
  d3 += ` L${last[0].toFixed(1)} ${last[1].toFixed(1)}`;

  return [d1, d2, d3];
}

export interface WeatherParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
}

export function createWeatherPool(count: number, w: number, h: number): WeatherParticle[] {
  const safeW = Math.max(120, w);
  const safeH = Math.max(120, h);
  const pool: WeatherParticle[] = [];
  for (let i = 0; i < count; i++) {
    const s = ((i * 9301 + 49297) % 233280) / 233280;
    const s2 = (((i + 7) * 9301 + 49297) % 233280) / 233280;
    pool.push({
      x: s * safeW,
      y: s2 * safeH,
      vx: -0.4 + s * 0.8,
      vy: 0.8 + s2 * 1.6,
      size: 1.4 + (i % 3) * 0.9,
      alpha: 0.28 + (i % 4) * 0.14,
      phase: i * 0.7,
    });
  }
  return pool;
}

export function stepWeatherParticles(
  pool: WeatherParticle[],
  seasonIdx: number,
  w: number,
  h: number,
  dtMs: number,
): void {
  const dt = Math.min(0.08, Math.max(0.008, dtMs / 1000));
  const safeW = Math.max(120, w);
  const safeH = Math.max(120, h);
  // 0: Bahar (soft rain), 1: Yaz (warm shimmering dust), 2: Güz (drifting leaves), 3: Kış (snow)
  const windX = seasonIdx === 0 ? -38 : seasonIdx === 2 ? 26 : seasonIdx === 3 ? -16 : 8;
  const fallY = seasonIdx === 0 ? 150 : seasonIdx === 2 ? 32 : seasonIdx === 3 ? 44 : -10;

  for (let i = 0; i < pool.length; i++) {
    const p = pool[i];
    p.phase += dt * 2.2;
    const sway = seasonIdx === 3 || seasonIdx === 2 ? Math.sin(p.phase) * 14 : 0;
    p.x += (windX + sway + p.vx * 14) * dt;
    p.y += (fallY + p.vy * 14) * dt;

    if (p.x < -12) p.x += safeW + 24;
    if (p.x > safeW + 12) p.x -= safeW + 24;
    if (p.y < -12) p.y += safeH + 24;
    if (p.y > safeH + 12) p.y -= safeH + 24;
  }
}
