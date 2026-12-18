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

export type WeatherGeoZone = 'mtn' | 'des' | 'sea' | 'land';
export type WeatherParticleKind = 'rain' | 'snow' | 'dust' | 'leaf' | 'storm';

export interface WeatherParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  zone?: WeatherGeoZone;
  kind?: WeatherParticleKind;
}

export function worldToLonLat(wx: number, wy: number): [number, number] {
  const lon = ((wx - 40) / 8160) * 145 - 10;
  const lat = 50 - ((wy - 40) / 3250) * 61;
  return [lon, lat];
}

export function classifyWeatherGeoZone(
  wx: number,
  wy: number,
  tzZones: readonly (readonly (string | number)[])[],
  seaCenters?: readonly [number, number][],
): WeatherGeoZone {
  const [lon, lat] = worldToLonLat(wx, wy);
  for (let i = 0; i < tzZones.length; i++) {
    const z = tzZones[i];
    const kind = String(z[7] || '');
    if (kind !== 'mtn') continue;
    const pad = 0.7;
    if (lon >= Number(z[1]) - pad && lon <= Number(z[2]) + pad && lat >= Number(z[3]) - pad && lat <= Number(z[4]) + pad) {
      return 'mtn';
    }
  }
  for (let i = 0; i < tzZones.length; i++) {
    const z = tzZones[i];
    if (String(z[7] || '') !== 'des') continue;
    if (lon >= Number(z[1]) && lon <= Number(z[2]) && lat >= Number(z[3]) && lat <= Number(z[4])) {
      return 'des';
    }
  }
  if (seaCenters && seaCenters.length) {
    const maxSq = 72 * 72;
    for (let i = 0; i < seaCenters.length; i++) {
      const dx = wx - seaCenters[i][0];
      const dy = wy - seaCenters[i][1];
      if (dx * dx + dy * dy <= maxSq) return 'sea';
    }
  }
  return 'land';
}

export function resolveParticleKind(seasonIdx: number, zone: WeatherGeoZone): WeatherParticleKind {
  if (seasonIdx === 3) {
    return zone === 'sea' ? 'storm' : 'snow';
  }
  if (seasonIdx === 1) {
    return 'dust';
  }
  if (seasonIdx === 2) {
    return zone === 'sea' ? 'storm' : 'leaf';
  }
  return 'rain';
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
      zone: 'land',
      kind: 'rain',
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
  reducedMotion = false,
  sampleZone?: (x: number, y: number) => WeatherGeoZone,
): void {
  const dt = Math.min(0.08, Math.max(0.008, dtMs / 1000));
  const safeW = Math.max(120, w);
  const safeH = Math.max(120, h);

  for (let i = 0; i < pool.length; i++) {
    const p = pool[i];
    const zone: WeatherGeoZone = sampleZone ? sampleZone(p.x, p.y) : p.zone || 'land';
    p.zone = zone;
    p.kind = resolveParticleKind(seasonIdx, zone);

    if (reducedMotion) continue;

    let windX = seasonIdx === 0 ? -34 : seasonIdx === 2 ? 26 : seasonIdx === 3 ? -18 : 10;
    let fallY = seasonIdx === 0 ? 128 : seasonIdx === 2 ? 32 : seasonIdx === 3 ? 44 : -8;

    if (seasonIdx === 3 && zone === 'mtn') {
      // Kış Tipisi: dağ geçitlerinde yoğun çapraz tipi
      windX = -56;
      fallY = 74;
    } else if (seasonIdx === 3 && zone === 'sea') {
      windX = -62;
      fallY = 132;
    } else if (seasonIdx === 1 && zone === 'des') {
      // Yaz Kum Fırtınası: çöl koridorlarında savrulan kum taneleri
      windX = 86;
      fallY = 10;
    } else if (seasonIdx === 2 && zone === 'sea') {
      // Sonbahar Fırtınası: deniz yolunda sert sağanak ve rüzgar
      windX = -48;
      fallY = 142;
    } else if (seasonIdx === 0 && (zone === 'sea' || zone === 'mtn')) {
      windX = -38;
      fallY = 152;
    }

    p.phase += dt * 2.2;
    const sway =
      p.kind === 'snow' || p.kind === 'leaf'
        ? Math.sin(p.phase) * (zone === 'mtn' && seasonIdx === 3 ? 20 : 14)
        : 0;
    p.x += (windX + sway + p.vx * 14) * dt;
    p.y += (fallY + p.vy * 14) * dt;

    if (p.x < -12) p.x += safeW + 24;
    if (p.x > safeW + 12) p.x -= safeW + 24;
    if (p.y < -12) p.y += safeH + 24;
    if (p.y > safeH + 12) p.y -= safeH + 24;
  }
}
