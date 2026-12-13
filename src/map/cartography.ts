import { Bounds, MAP_H, MAP_W, XYp } from './projection.ts';

export interface ScaleBarInfo {
  widthPx: number;
  km: number;
  fersah: number;
  label: string;
}

// The 3400 world width spans lon 21°..78° at mid-lat ~35°N (~4900 km total width -> ~1.44 km/world unit)
const KM_PER_WORLD_UNIT = 1.44;
const KM_PER_FERSAH = 5.6;

export function computeScaleBar(scalePxPerWorld: number): ScaleBarInfo {
  const safeScale = Math.max(0.05, scalePxPerWorld);
  const targetPx = 88;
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
  return {
    widthPx: Math.round(widthPx),
    km,
    fersah,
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
