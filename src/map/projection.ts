export const MAP_W = 3400;
export const MAP_H = 1960;

export type LonLat = [number, number];
export type WorldPoint = [number, number];
export type Bounds = [number, number, number, number]; // [minX, minY, maxX, maxY]

export function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}

export function XYp(lon: number, lat: number): WorldPoint {
  return [
    40 + ((lon - 19.2) / 59.0) * 3320,
    40 + ((47.8 - lat) / 35.3) * 1880,
  ];
}

export function polyPtsD(pts: LonLat[]): string {
  if (!pts || pts.length < 3) return '';
  return (
    'M' +
    pts
      .map((p) =>
        XYp(p[0], p[1])
          .map((v) => v.toFixed(1))
          .join(' '),
      )
      .join(' L') +
    ' Z'
  );
}

export function smoothPolyD(pts: LonLat[]): string {
  if (!pts || pts.length < 3) return '';
  const xy = pts.map((p) => XYp(p[0], p[1]));
  const n = xy.length;
  const mx = (i: number, j: number): WorldPoint => [
    (xy[i][0] + xy[j][0]) / 2,
    (xy[i][1] + xy[j][1]) / 2,
  ];
  const mStart = mx(n - 1, 0);
  let d = `M${mStart[0].toFixed(1)} ${mStart[1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const m = mx(i, (i + 1) % n);
    d += ` Q${xy[i][0].toFixed(1)} ${xy[i][1].toFixed(1)} ${m[0].toFixed(1)} ${m[1].toFixed(1)}`;
  }
  return d + ' Z';
}

/**
 * LAND_POLY starts with 4 outer frame vertices (NW, NE, SE, SW) followed by the
 * natural Eurasian/African coastline from idx 4..n-1.
 * Rounding the first 4 outer corners bends the NE & SE edges inward and throws
 * cities like Kasgar/Delhi and Issik Lake into the ocean. Keep frame corners straight
 * and smooth only the organic coastline vertices.
 */
export function smoothLandPolyD(pts: LonLat[]): string {
  if (!pts || pts.length < 6) return smoothPolyD(pts);
  const xy = pts.map((p) => XYp(p[0], p[1]));
  const n = xy.length;
  const mx = (i: number, j: number): WorldPoint => [
    (xy[i][0] + xy[j][0]) / 2,
    (xy[i][1] + xy[j][1]) / 2,
  ];

  // Straight outer frame: NW(0) -> NE(1) -> SE(2) -> SW(3) -> start of Red Sea/Africa coast(4)
  let d = `M${xy[0][0].toFixed(1)} ${xy[0][1].toFixed(1)}`;
  d += ` L${xy[1][0].toFixed(1)} ${xy[1][1].toFixed(1)}`;
  d += ` L${xy[2][0].toFixed(1)} ${xy[2][1].toFixed(1)}`;
  d += ` L${xy[3][0].toFixed(1)} ${xy[3][1].toFixed(1)}`;
  d += ` L${xy[4][0].toFixed(1)} ${xy[4][1].toFixed(1)}`;

  const firstMid = mx(4, 5);
  d += ` L${firstMid[0].toFixed(1)} ${firstMid[1].toFixed(1)}`;
  for (let i = 5; i < n - 1; i++) {
    const m = mx(i, i + 1);
    d += ` Q${xy[i][0].toFixed(1)} ${xy[i][1].toFixed(1)} ${m[0].toFixed(1)} ${m[1].toFixed(1)}`;
  }
  d += ` L${xy[n - 1][0].toFixed(1)} ${xy[n - 1][1].toFixed(1)}`;
  return d + ' Z';
}

export function smoothRiverD(pts: LonLat[]): string {
  const P = pts.map((p) => XYp(p[0], p[1]));
  if (P.length < 2) return '';
  if (P.length === 2) {
    return `M${P[0][0].toFixed(1)} ${P[0][1].toFixed(1)} L${P[1][0].toFixed(1)} ${P[1][1].toFixed(1)}`;
  }
  let d = `M${P[0][0].toFixed(1)} ${P[0][1].toFixed(1)}`;
  for (let i = 1; i < P.length - 1; i++) {
    const mx = (P[i][0] + P[i + 1][0]) / 2;
    const my = (P[i][1] + P[i + 1][1]) / 2;
    d += ` Q${P[i][0].toFixed(1)} ${P[i][1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  const last = P[P.length - 1];
  return d + ` L${last[0].toFixed(1)} ${last[1].toFixed(1)}`;
}

export function computePolyBounds(pts: LonLat[], pad = 12): Bounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = XYp(pts[i][0], pts[i][1]);
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return [minX - pad, minY - pad, maxX + pad, maxY + pad];
}

export function boundsIntersect(a: Bounds, b: Bounds): boolean {
  return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
}

/**
 * Scale at zoom=1.0 so the entire 3400x1960 map fits inside the viewport without clipping.
 */
export function fitScale(W: number, H: number): number {
  if (!(W > 0 && H > 0)) return 1;
  return W / H >= MAP_W / MAP_H ? H / MAP_H : W / MAP_W;
}

/**
 * Minimum allowed zoom is always 1.0 so any device (portrait mobile, landscape mobile,
 * tablet, or desktop) can zoom all the way out to view the entire map cleanly.
 */
export function zMinForViewport(_W: number, _H: number): number {
  return 1;
}

/**
 * Computes an ergonomic initial zoom for a given viewport when opening the map.
 * Respects non-default user preferences, otherwise picks a comfortable regional scale.
 */
export function defaultZoomForViewport(W: number, H: number, prefZoom?: number): number {
  if (typeof prefZoom === 'number' && prefZoom > 0 && Math.abs(prefZoom - 2.65) > 0.05) {
    return clamp(prefZoom, 1, 9);
  }
  if (!(W > 0 && H > 0)) return 2.2;
  const fit = fitScale(W, H);
  // Target a clear regional physical scale (CSS px per world unit)
  const targetScale = W < 600 ? 0.34 : H < 520 ? 0.42 : 0.62;
  return clamp(Number((targetScale / fit).toFixed(2)), 1.35, 3.4);
}

/**
 * Clamps mapCenter so panning never pushes blank void inside the viewport.
 * When the zoomed viewport is wider/taller than the map (e.g., 1.0x portrait/ultrawide),
 * centers that axis on MAP_W/2 or MAP_H/2.
 */
export function clampCenter(
  cx: number,
  cy: number,
  s: number,
  W: number,
  H: number,
): WorldPoint {
  if (!(W > 0 && H > 0 && s > 0)) return [cx, cy];
  const vw = W / s;
  const vh = H / s;
  const minX = vw >= MAP_W ? MAP_W / 2 : vw / 2;
  const maxX = vw >= MAP_W ? MAP_W / 2 : MAP_W - vw / 2;
  const minY = vh >= MAP_H ? MAP_H / 2 : vh / 2;
  const maxY = vh >= MAP_H ? MAP_H / 2 : MAP_H - vh / 2;
  return [clamp(cx, minX, maxX), clamp(cy, minY, maxY)];
}

export function w2s(
  wx: number,
  wy: number,
  cx: number,
  cy: number,
  s: number,
  W: number,
  H: number,
): [number, number] {
  return [(wx - cx) * s + W / 2, (wy - cy) * s + H / 2];
}

export function s2w(
  sx: number,
  sy: number,
  cx: number,
  cy: number,
  s: number,
  W: number,
  H: number,
): [number, number] {
  return [(sx - W / 2) / s + cx, (sy - H / 2) / s + cy];
}

export interface MiniRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function miniViewportRect(
  cx: number,
  cy: number,
  s: number,
  W: number,
  H: number,
  miniW: number,
  miniH: number,
): MiniRect {
  const sx = miniW / MAP_W;
  const sy = miniH / MAP_H;
  const vw = W / s;
  const vh = H / s;
  const x0 = clamp((cx - vw / 2) * sx, 0, miniW);
  const y0 = clamp((cy - vh / 2) * sy, 0, miniH);
  const x1 = clamp((cx + vw / 2) * sx, 0, miniW);
  const y1 = clamp((cy + vh / 2) * sy, 0, miniH);
  return {
    x: x0,
    y: y0,
    w: Math.max(3, x1 - x0),
    h: Math.max(3, y1 - y0),
  };
}

export function miniPointToWorld(fx: number, fy: number): WorldPoint {
  return [clamp(fx, 0, 1) * MAP_W, clamp(fy, 0, 1) * MAP_H];
}
