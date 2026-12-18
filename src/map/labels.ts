import { clamp, MAP_H, MAP_W, WorldPoint } from './projection.ts';

export interface MarkerMeta {
  isRoot: boolean;
  isCap: boolean;
  pri: number;
  isHub?: boolean;
  isPort?: boolean;
  hanLv?: number;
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

export type LabelTier = 0 | 1 | 2 | 3;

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
  tier?: LabelTier;
  isCapital?: boolean;
  isHub?: boolean;
  isPort?: boolean;
}

export interface LabelLayoutOptions {
  compactViewport?: boolean;
}

export function resolveLabelTier(spec: LabelSpec): LabelTier {
  if (spec.tier !== undefined) return spec.tier;
  if (spec.pri === 0 || spec.isSelected) return 0;
  if (spec.isCapital || spec.isMajor) return 1;
  if (spec.isHub || spec.isPort || spec.pri <= 2) return 2;
  return 3;
}

export function isLabelAllowedAtScale(
  spec: LabelSpec,
  s: number,
  compactViewport = false,
): boolean {
  const tier = resolveLabelTier(spec);
  if (tier === 0 || spec.isSelected || spec.pillText) return true;
  if (tier === 1) {
    if (s >= 0.14) return true;
    return spec.pri <= 1 || spec.minWorldDist * s >= (compactViewport ? 28 : 20);
  }
  if (tier === 2) {
    const midThresh = compactViewport ? 0.34 : 0.26;
    return s >= midThresh || (s >= 0.2 && spec.minWorldDist * s >= 44);
  }
  const highThresh = compactViewport ? 0.48 : 0.42;
  return s >= highThresh || (s >= 0.32 && spec.minWorldDist * s >= 50);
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

export function markerRadiusForScale(
  isRoot: boolean,
  isCap: boolean,
  s: number,
  isHub = false,
): number {
  const base = isRoot ? 8.8 : isCap ? 7.0 : isHub ? 5.5 : 4.1;
  const mult =
    isRoot || isCap
      ? clamp(0.46 + s * 1.25, 0.46, 1.02)
      : isHub
        ? clamp(0.42 + s * 1.18, 0.42, 0.98)
        : clamp(0.38 + s * 1.05, 0.38, 0.95);
  const minR = isRoot ? 3.8 : isCap ? 3.1 : isHub ? 2.5 : 2.0;
  return Math.max(minR, base * mult);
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
    const r = markerRadiusForScale(meta[i].isRoot, meta[i].isCap, s, !!meta[i].isHub);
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
function boxesOverlap(a: Box, b: Box, pad = 0): boolean {
  return a[0] - pad < b[2] && a[2] + pad > b[0] && a[1] - pad < b[3] && a[3] + pad > b[1];
}

/**
 * Places non-overlapping city labels in live s-scaled coordinates using exact
 * rendered marker positions as obstacles and zoom-tiered visibility.
 */
export function computeLabelLayout(
  markers: MarkerLayout[],
  specs: LabelSpec[],
  s: number,
  opts?: LabelLayoutOptions,
): PlacedLabel[] {
  const n = markers.length;
  const compactViewport = !!opts?.compactViewport;
  const lab: PlacedLabel[] = new Array(n);
  const order = Array.from({ length: n }, (_, i) => i).sort(
    (a, b) =>
      resolveLabelTier(specs[a]) - resolveLabelTier(specs[b]) ||
      specs[a].pri - specs[b].pri ||
      (specs[a].isMajor === specs[b].isMajor ? 0 : specs[a].isMajor ? -1 : 1) ||
      specs[b].minWorldDist - specs[a].minWorldDist ||
      a - b,
  );

  const mk: Box[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const padR = markers[i].r + 2.5;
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
  const labelPad =
    s < 0.22 ? (compactViewport ? 12 : 9) : s < 0.34 ? (compactViewport ? 7 : 5) : 2.2;

  for (const i of order) {
    const sp = specs[i];
    const mkInfo = markers[i];
    const w = sp.textWidthPx + 12;
    const hh = sp.pri <= 1 ? 19 : 16;
    const pw = sp.pillText ? sp.pillWidthPx + 12 : 0;
    const fullW = Math.max(w, pw);
    const fullH = hh + (sp.pillText ? 16 : 0);
    const r = mkInfo.r;
    const X = mkInfo.wsx;
    const Y = mkInfo.wsy;

    const cand: [number, number][] = [
      [r + 4, -hh / 2 - 1],
      [-r - 4 - fullW, -hh / 2 - 1],
      [-fullW / 2, -r - fullH - 3],
      [-fullW / 2, r + 3],
      [r + 3, -fullH + 1],
      [-r - 3 - fullW, -fullH + 1],
      [r + 3, 3],
      [-r - 3 - fullW, 3],
      [r + 4, -r - fullH - 1],
      [-r - 4 - fullW, -r - fullH - 1],
      [r + 4, r + 2],
      [-r - 4 - fullW, r + 2],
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

    const allowed = isLabelAllowedAtScale(sp, s, compactViewport);

    let chosen: { dx: number; dy: number; b: Box } | null = null;
    if (allowed) {
      for (const [dx, dy] of cand) {
        const b: Box = [X + dx, Y + dy, X + dx + fullW, Y + dy + fullH];
        if (b[0] < 2 || b[1] < 2 || b[2] > worldMaxX || b[3] > worldMaxY) {
          continue;
        }
        let hit = false;
        for (let j = 0; j < placedBoxes.length; j++) {
          if (boxesOverlap(b, placedBoxes[j], labelPad)) {
            hit = true;
            break;
          }
        }
        if (!hit) {
          for (let j = 0; j < n; j++) {
            if (j !== i && boxesOverlap(b, mk[j], 0.5)) {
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
      let bestCand = cand[0];
      let bestScore = Infinity;
      for (const [dx, dy] of cand) {
        const b: Box = [X + dx, Y + dy, X + dx + fullW, Y + dy + fullH];
        let score = 0;
        if (b[0] < 2 || b[1] < 2 || b[2] > worldMaxX || b[3] > worldMaxY) score += 100;
        for (let j = 0; j < placedBoxes.length; j++) {
          if (boxesOverlap(b, placedBoxes[j], 1)) score += 10;
        }
        for (let j = 0; j < n; j++) {
          if (j !== i && boxesOverlap(b, mk[j], 0)) score += 3;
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
