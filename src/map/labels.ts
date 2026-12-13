import { clamp, MAP_H, MAP_W, WorldPoint } from './projection.ts';

export interface MarkerMeta {
  isRoot: boolean;
  isCap: boolean;
  pri: number;
}

export interface MarkerLayout {
  /** World X scaled to CSS px (wx * s + nudgeX) — invariant to pan */
  wsx: number;
  /** World Y scaled to CSS px (wy * s + nudgeY) — invariant to pan */
  wsy: number;
  /** Marker radius in CSS px */
  r: number;
  /** Screen nudge applied in CSS px (0 when s >= 0.34) */
  nudgeX: number;
  nudgeY: number;
}

export interface LabelSpec {
  pri: number;
  txt: string;
  textWidthPx: number;
  pillText: string | null;
  pillWidthPx: number;
  lbHint: [number, number, string];
  isMajor: boolean;
  isSelected: boolean;
  minWorldDist: number;
}

export interface PlacedLabel {
  dx: number;
  dy: number;
  w: number;
  hh: number;
  fullW: number;
  fullH: number;
  pw: number;
  txt: string;
  show: boolean;
}

export function markerRadiusForScale(isRoot: boolean, isCap: boolean, s: number): number {
  const base = isRoot ? 8.8 : isCap ? 7.2 : 5.0;
  const mult = clamp(0.46 + s * 1.35, 0.46, 1.02);
  return Math.max(2.3, base * mult);
}

/**
 * Computes pan-invariant marker positions in s-scaled world coordinates.
 * Guarantees NO cities are hidden, and applies gentle bounded screen-space separation
 * to tightly packed clusters when zoomed far out (decaying cleanly to 0 for s >= 0.34).
 */
export function computeMarkerPositions(
  xy: WorldPoint[],
  meta: MarkerMeta[],
  s: number,
): MarkerLayout[] {
  const n = xy.length;
  const out: MarkerLayout[] = new Array(n);
  const radii = new Float64Array(n);
  const wx = new Float64Array(n);
  const wy = new Float64Array(n);
  const sx = new Float64Array(n);
  const sy = new Float64Array(n);

  for (let i = 0; i < n; i++) {
    const r = markerRadiusForScale(meta[i].isRoot, meta[i].isCap, s);
    radii[i] = r;
    wx[i] = xy[i][0] * s;
    wy[i] = xy[i][1] * s;
    sx[i] = wx[i];
    sy[i] = wy[i];
  }

  // Smooth fade-out of micro-separation once cities naturally separate on screen
  const sepWeight = clamp((0.34 - s) / 0.14, 0, 1);
  if (sepWeight > 0.01) {
    const maxOffset = 4.6 * sepWeight;
    const minGap = 1.2 * sepWeight;
    for (let iter = 0; iter < 4; iter++) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const dx = sx[j] - sx[i];
          const dy = sy[j] - sy[i];
          const dist = Math.hypot(dx, dy);
          const req = radii[i] + radii[j] + minGap;
          if (dist < req) {
            const overlap = req - dist;
            let ux = 1;
            let uy = 0;
            if (dist > 0.001) {
              ux = dx / dist;
              uy = dy / dist;
            } else {
              const ang = ((i * 7 + j * 13) % 12) * (Math.PI / 6);
              ux = Math.cos(ang);
              uy = Math.sin(ang);
            }
            const push = overlap * 0.52;
            // Higher-priority (lower pri number) moves slightly less
            const wi = meta[i].pri < meta[j].pri ? 0.35 : meta[i].pri > meta[j].pri ? 0.65 : 0.5;
            const wj = 1 - wi;
            sx[i] -= ux * push * wi;
            sy[i] -= uy * push * wi;
            sx[j] += ux * push * wj;
            sy[j] += uy * push * wj;
          }
        }
      }
      // Enforce per-city maximum offset so geographic topology remains faithful
      for (let i = 0; i < n; i++) {
        const ox = sx[i] - wx[i];
        const oy = sy[i] - wy[i];
        const mag = Math.hypot(ox, oy);
        if (mag > maxOffset) {
          const f = maxOffset / mag;
          sx[i] = wx[i] + ox * f;
          sy[i] = wy[i] + oy * f;
        }
      }
    }
  }

  for (let i = 0; i < n; i++) {
    out[i] = {
      wsx: sx[i],
      wsy: sy[i],
      r: radii[i],
      nudgeX: sx[i] - wx[i],
      nudgeY: sy[i] - wy[i],
    };
  }
  return out;
}

type Box = [number, number, number, number];
function boxesOverlap(a: Box, b: Box): boolean {
  return a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
}

/**
 * Places non-overlapping city labels in live s-scaled coordinates using exact
 * rendered marker positions as obstacles.
 */
export function computeLabelLayout(
  markers: MarkerLayout[],
  specs: LabelSpec[],
  s: number,
): PlacedLabel[] {
  const n = markers.length;
  const lab: PlacedLabel[] = new Array(n);
  const order = Array.from({ length: n }, (_, i) => i).sort(
    (a, b) => specs[a].pri - specs[b].pri || a - b,
  );

  const mk: Box[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const padR = markers[i].r + 2;
    mk[i] = [
      markers[i].wsx - padR,
      markers[i].wsy - padR,
      markers[i].wsx + padR,
      markers[i].wsy + padR,
    ];
  }

  const placedBoxes: Box[] = [];
  const worldMaxX = MAP_W * s - 2;
  const worldMaxY = MAP_H * s - 2;

  for (const i of order) {
    const sp = specs[i];
    const mkInfo = markers[i];
    const w = sp.textWidthPx + 12;
    const hh = sp.pri <= 1 ? 18 : 16;
    const pw = sp.pillText ? sp.pillWidthPx + 10 : 0;
    const fullW = Math.max(w, pw);
    const fullH = hh + (sp.pillText ? 15 : 0);
    const r = mkInfo.r;
    const X = mkInfo.wsx;
    const Y = mkInfo.wsy;

    const cand: [number, number][] = [
      [r + 3, -hh / 2 - 1],
      [-r - 3 - fullW, -hh / 2 - 1],
      [-fullW / 2, -r - fullH - 2],
      [-fullW / 2, r + 2],
      [r + 2, -fullH + 2],
      [-r - 2 - fullW, -fullH + 2],
      [r + 2, 2],
      [-r - 2 - fullW, 2],
    ];
    if (sp.lbHint[2] === 'end') {
      [cand[0], cand[1]] = [cand[1], cand[0]];
    } else if (sp.lbHint[2] === 'middle') {
      const topFirst = sp.lbHint[1] < 0;
      const midA = topFirst ? cand[2] : cand[3];
      const midB = topFirst ? cand[3] : cand[2];
      cand.splice(2, 2);
      cand.unshift(midA, midB);
    }

    const allowed =
      sp.isMajor ||
      sp.isSelected ||
      s >= 0.36 ||
      sp.minWorldDist * s >= 44;

    let chosen: { dx: number; dy: number; b: Box } | null = null;
    if (allowed) {
      for (const [dx, dy] of cand) {
        const b: Box = [X + dx, Y + dy, X + dx + fullW, Y + dy + fullH];
        if (b[0] < 2 || b[1] < 2 || b[2] > worldMaxX || b[3] > worldMaxY) {
          continue;
        }
        let hit = false;
        for (let j = 0; j < placedBoxes.length; j++) {
          if (boxesOverlap(b, placedBoxes[j])) {
            hit = true;
            break;
          }
        }
        if (!hit) {
          for (let j = 0; j < n; j++) {
            if (j !== i && boxesOverlap(b, mk[j])) {
              hit = true;
              break;
            }
          }
        }
        if (!hit) {
          chosen = { dx, dy, b };
          break;
        }
      }
    }

    const force = sp.pri === 0 || sp.isSelected;
    if (!chosen && force) {
      // Pick candidate with fewest overlaps inside world bounds
      let bestCand = cand[0];
      let bestScore = Infinity;
      for (const [dx, dy] of cand) {
        const b: Box = [X + dx, Y + dy, X + dx + fullW, Y + dy + fullH];
        let score = 0;
        if (b[0] < 2 || b[1] < 2 || b[2] > worldMaxX || b[3] > worldMaxY) score += 100;
        for (let j = 0; j < placedBoxes.length; j++) {
          if (boxesOverlap(b, placedBoxes[j])) score += 10;
        }
        for (let j = 0; j < n; j++) {
          if (j !== i && boxesOverlap(b, mk[j])) score += 3;
        }
        if (score < bestScore) {
          bestScore = score;
          bestCand = [dx, dy];
        }
      }
      chosen = {
        dx: bestCand[0],
        dy: bestCand[1],
        b: [X + bestCand[0], Y + bestCand[1], X + bestCand[0] + fullW, Y + bestCand[1] + fullH],
      };
    }

    if (chosen) {
      placedBoxes.push(chosen.b);
      lab[i] = {
        dx: chosen.dx,
        dy: chosen.dy,
        w,
        hh,
        fullW,
        fullH,
        pw,
        txt: sp.txt,
        show: true,
      };
    } else {
      lab[i] = {
        show: false,
        txt: sp.txt,
        w,
        hh,
        fullW,
        fullH,
        pw,
        dx: cand[0][0],
        dy: cand[0][1],
      };
    }
  }

  return lab;
}
