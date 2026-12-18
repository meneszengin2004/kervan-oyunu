import { PlacedLabel } from './labels.ts';

export interface ScreenMarker {
  sx: number;
  sy: number;
  r: number;
}

/**
 * Exact tap/click selection matching rendered marker centers & visible label boxes.
 * 1) Direct marker hit: selects strictly closest city center (no higher-priority neighbor theft).
 * 2) Visible label rect hit: selects the city whose label was tapped.
 * 3) Coarse halo fallback: selects strictly closest city center within touch radius.
 */
export function hitTestCity(
  x: number,
  y: number,
  markers: ScreenMarker[],
  labs: (PlacedLabel | undefined)[] | null,
  pris: ArrayLike<number>,
  coarse: boolean,
): number {
  const n = markers.length;

  // Pass 1: direct hit on marker circle (with scale-aware touch padding)
  let bestDirect = -1;
  let bestDirectDist = Infinity;
  for (let i = 0; i < n; i++) {
    const m = markers[i];
    const directR = Math.max(m.r + (coarse ? 9 : 5), coarse ? 17 : 9.5);
    const d = Math.hypot(m.sx - x, m.sy - y);
    if (d <= directR) {
      if (
        d < bestDirectDist - 0.5 ||
        (Math.abs(d - bestDirectDist) <= 0.5 && (pris[i] ?? 3) < (pris[bestDirect] ?? 3))
      ) {
        bestDirectDist = d;
        bestDirect = i;
      }
    }
  }
  if (bestDirect >= 0) return bestDirect;

  // Pass 2: exact hit inside a visible label rectangle
  if (labs) {
    let bestLab = -1;
    let bestLabDist = Infinity;
    for (let i = 0; i < n; i++) {
      const L = labs[i];
      if (!L || !L.show) continue;
      const m = markers[i];
      const bx = m.sx + L.dx;
      const by = m.sy + L.dy;
      if (x >= bx - (coarse ? 5 : 2) && x <= bx + L.fullW + (coarse ? 5 : 2) && y >= by - (coarse ? 4 : 1) && y <= by + L.fullH + (coarse ? 4 : 1)) {
        const d = Math.hypot(m.sx - x, m.sy - y);
        if (d < bestLabDist) {
          bestLabDist = d;
          bestLab = i;
        }
      }
    }
    if (bestLab >= 0) return bestLab;
  }

  // Pass 3: touch halo fallback picking strictly closest marker center
  const haloR = coarse ? 30 : 15;
  let bestHalo = -1;
  let bestHaloDist = Infinity;
  for (let i = 0; i < n; i++) {
    const m = markers[i];
    const d = Math.hypot(m.sx - x, m.sy - y);
    if (d <= haloR && d < bestHaloDist) {
      bestHaloDist = d;
      bestHalo = i;
    }
  }
  return bestHalo;
}
