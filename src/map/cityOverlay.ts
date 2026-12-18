import { muteColor, TextWidthCache } from './cache.ts';
import {
  C_GOOD,
  C_HOT,
  C_WARM,
  DEG,
  drawSpacedArcText,
  LBL_FONT,
  LBL_FONT_B,
  palFor,
  PILL_FONT,
  polygonPath,
  roundRect,
  seljukStar,
  TAU,
} from './drawPrimitives.ts';
import { ScreenMarker } from './hitTest.ts';
import { MarkerLayout, PlacedLabel } from './labels.ts';
import { clamp } from './projection.ts';
import { MapEngineState, MapRuntimeDeps, MG } from './state.ts';

export type MicroStatusKind = 'war' | 'fair' | 'holding' | 'risk';

export interface CityMicroStatusInput {
  hasWar: boolean;
  hasFair: boolean;
  hasHolding: boolean;
  maxEdgeRisk: number;
  zoomScale: number;
  markerRadius: number;
  geoMode: boolean;
}

/**
 * Determines which compact micro-status badges should render next to a city marker
 * at the current zoom scale while keeping low-zoom views decluttered.
 */
export function computeCityMicroStatusKinds(input: CityMicroStatusInput): MicroStatusKind[] {
  if (input.geoMode || input.zoomScale < 0.14 || input.markerRadius < 2.6) {
    return [];
  }
  const items: MicroStatusKind[] = [];
  if (input.hasWar) items.push('war');
  if (input.hasFair) items.push('fair');
  if (input.hasHolding) items.push('holding');
  if (!input.hasWar && input.maxEdgeRisk >= 0.22 && input.zoomScale >= 0.29) {
    items.push('risk');
  }
  const maxBadges = input.zoomScale < 0.26 || input.markerRadius < 3.4 ? 2 : 3;
  return items.slice(0, maxBadges);
}

/**
 * Picks a collision-free base angle along the city marker orbit so micro-badges
 * never cover the placed city label plate or top caravanserai diamonds.
 */
export function resolveMicroStatusBaseAngle(
  label: PlacedLabel | null | undefined,
  hasHanDiamonds: boolean,
  markerR: number,
  orbitR: number,
): number {
  const candidates = [
    Math.PI * 0.25,
    -Math.PI * 0.75,
    Math.PI * 0.75,
    -Math.PI * 0.25,
    Math.PI * 0.5,
    0,
    Math.PI,
  ];
  if (!label || !label.show) {
    return candidates[0];
  }
  const lx0 = label.dx - 3;
  const ly0 = label.dy - 2;
  const lx1 = label.dx + label.fullW + 3;
  const ly1 = label.dy + label.fullH + 2;

  for (const ang of candidates) {
    if (
      hasHanDiamonds &&
      Math.abs(Math.atan2(Math.sin(ang + Math.PI / 2), Math.cos(ang + Math.PI / 2))) < 0.58
    ) {
      continue;
    }
    const cx = Math.cos(ang) * orbitR;
    const cy = Math.sin(ang) * orbitR;
    const pad = Math.max(4, markerR * 0.9);
    const hitsLabel = cx + pad > lx0 && cx - pad < lx1 && cy + pad > ly0 && cy - pad < ly1;
    if (!hitsLabel) return ang;
  }
  return Math.PI * 0.5;
}

function drawMicroStatusBadges(
  ctx: CanvasRenderingContext2D,
  dk: boolean,
  X: number,
  Y: number,
  rr: number,
  s: number,
  kinds: MicroStatusKind[],
  label: PlacedLabel | null | undefined,
  hasHanDiamonds: boolean,
): void {
  if (!kinds.length) return;
  const badgeR = clamp(2.2 + (rr - 2.8) * 0.3, 2.2, 3.6);
  const orbitR = rr + badgeR + 2.2;
  const baseAng = resolveMicroStatusBaseAngle(label, hasHanDiamonds, rr, orbitR);
  const stepRad = clamp((badgeR * 2.35) / orbitR, 0.42, 0.72);
  const rim = dk ? '#14110b' : '#fbf2d4';

  ctx.save();
  try {
    for (let idx = 0; idx < kinds.length; idx++) {
      const ang = baseAng + (idx - (kinds.length - 1) / 2) * stepRad;
      const bx = X + Math.cos(ang) * orbitR;
      const by = Y + Math.sin(ang) * orbitR;
      const kind = kinds[idx];

      if (kind === 'war') {
        ctx.fillStyle = '#b83226';
        ctx.strokeStyle = rim;
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(bx, by - badgeR);
        ctx.lineTo(bx + badgeR, by);
        ctx.lineTo(bx, by + badgeR);
        ctx.lineTo(bx - badgeR, by);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (kind === 'fair') {
        const inner = badgeR * 0.42;
        ctx.fillStyle = '#e5b84b';
        ctx.strokeStyle = dk ? '#261d0e' : '#4a3216';
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.moveTo(bx, by - badgeR);
        ctx.lineTo(bx + inner, by - inner);
        ctx.lineTo(bx + badgeR, by);
        ctx.lineTo(bx + inner, by + inner);
        ctx.lineTo(bx, by + badgeR);
        ctx.lineTo(bx - inner, by + inner);
        ctx.lineTo(bx - badgeR, by);
        ctx.lineTo(bx - inner, by - inner);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (kind === 'holding') {
        const half = badgeR * 0.85;
        ctx.fillStyle = dk ? '#3dc9d4' : '#14949e';
        ctx.strokeStyle = rim;
        ctx.lineWidth = 0.8;
        roundRect(ctx, bx - half, by - half, half * 2, half * 2, 1.4);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = '#d97a26';
        ctx.strokeStyle = rim;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(bx, by - badgeR * 0.95);
        ctx.lineTo(bx + badgeR * 0.95, by + badgeR * 0.85);
        ctx.lineTo(bx - badgeR * 0.95, by + badgeR * 0.85);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
  } finally {
    ctx.restore();
  }
}

export function drawWorldLabels(
  ctx: CanvasRenderingContext2D,
  E: MapEngineState,
  deps: MapRuntimeDeps,
  textCache: TextWidthCache,
  ensureMarkers: (s: number) => MarkerLayout[],
  ensureLabels: (ctx: CanvasRenderingContext2D, s: number) => PlacedLabel[],
  s: number,
  vx: (x: number) => number,
  vy: (y: number) => number,
  W: number,
  H: number,
): void {
  const g = E.geo;
  if (!g) return;
  const P = palFor(E);
  const mg = deps.getMapGood();
  const { C, STATES, TAXS, ORIG } = deps;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';

  ctx.fillStyle = P.seaLbl;
  for (const l of g.seaLbl) {
    const X = vx(l.p[0]);
    const Y = vy(l.p[1]);
    if (X < -240 || X > W + 240 || Y < -220 || Y > H + 220) continue;
    const sfs =
      l.t === 'ADALAR DENİZİ' || l.t === 'BATI AKDENİZ' || l.t === 'ATLAS OKYANUSU'
        ? clamp(s * 38, 9, 17)
        : clamp(s * 60, 11, 29);
    const font = `italic 400 ${sfs}px Cardo,Georgia,serif`;
    ctx.font = font;
    ctx.save();
    ctx.translate(X, Y);
    if (l.rot) ctx.rotate(l.rot * DEG);
    drawSpacedArcText(ctx, textCache, font, sfs, l.t, 0, 0, l.curve || 0, sfs * 0.08, false);
    ctx.restore();
  }

  if (s > 0.28) {
    const rfs = clamp(s * 29, 10, 14.5);
    ctx.font = `italic 400 ${rfs}px Cardo,Georgia,serif`;
    ctx.lineWidth = 3;
    ctx.strokeStyle = P.realmHalo;
    ctx.fillStyle = E.theme === 'dark' ? '#9ec6d4' : '#3d6373';
    for (const l of g.riverLbl.concat(g.lakeLbl)) {
      const X = vx(l.p[0]);
      const Y = vy(l.p[1]);
      if (X < -70 || X > W + 70 || Y < -40 || Y > H + 40) continue;
      ctx.save();
      ctx.translate(X, Y);
      if (l.rot) ctx.rotate(l.rot * DEG);
      ctx.strokeText(l.t, 0, 0);
      ctx.fillText(l.t, 0, 0);
      ctx.restore();
    }
  }

  const alpha = s > 0.42 ? clamp(0.84 - (s - 0.42) * 1.9, 0, 0.84) : 0.84;
  if (alpha >= 0.05 && mg !== MG.GEO && mg !== MG.CLIMATE) {
    const markers = ensureMarkers(s);
    const lab = ensureLabels(ctx, s);
    const ox = vx(0);
    const oy = vy(0);

    const cityObs: [number, number, number, number][] = [];
    for (let i = 0; i < C.length; i++) {
      const m = markers[i];
      const mx = m.wsx + ox;
      const my = m.wsy + oy;
      if (mx < -180 || mx > W + 180 || my < -80 || my > H + 80) continue;
      const mr = m.r + 2;
      cityObs.push([mx - mr, my - mr, mx + mr, my + mr]);
      const L = lab[i];
      if (L && L.show) {
        cityObs.push([
          mx + L.dx - 3,
          my + L.dy - 2,
          mx + L.dx + L.fullW + 3,
          my + L.dy + L.fullH + 2,
        ]);
      }
    }

    const fs = clamp(s * 50, 10, 20);
    const spc = fs * 0.17;
    const realmFont = `400 ${fs}px Cardo,Georgia,serif`;
    ctx.font = realmFont;
    ctx.lineWidth = Math.max(2.6, fs * 0.22);
    ctx.strokeStyle = P.realmHalo;
    ctx.fillStyle = P.realmInk;

    const placed: [number, number, number, number][] = [];
    const hitsBox = (
      a: [number, number, number, number],
      list: [number, number, number, number][],
    ) => list.some((p) => a[0] < p[2] && a[2] > p[0] && a[1] < p[3] && a[3] > p[1]);

    for (const r of g.realm) {
      const st = deps.cur(r.st);
      const def = STATES[st];
      if (!def) continue;
      let t = String(r.t);
      if (st !== r.st || (ORIG.st[st] && def.sn !== ORIG.st[st].sn)) {
        t = String(def.sn).toLocaleUpperCase('tr-TR');
      }
      if (mg === MG.TAX && TAXS[st]) t += ' %' + Math.round(deps.taxSt(st) * 100);

      const X = vx(r.p[0]);
      const Y = vy(r.p[1]);
      const w = textCache.measureSpacedWidth(ctx, realmFont, t, spc);
      if (X + w / 2 < 0 || X - w / 2 > W || Y < -40 || Y > H + 40) continue;

      const yOffsets = [0, -fs * 1.45, fs * 1.45, -fs * 2.4, fs * 2.4];
      let chosenY: number | null = null;
      let chosenBox: [number, number, number, number] | null = null;
      for (const dy of yOffsets) {
        const yy = Y + dy;
        const sag = r.curve ? Math.min(10, (w * Math.abs(r.curve)) / 8) : 0;
        const box: [number, number, number, number] = [
          X - w / 2 - 4,
          yy - fs * 0.6 - (r.curve < 0 ? sag : 0),
          X + w / 2 + 4,
          yy + fs * 0.6 + (r.curve > 0 ? sag : 0),
        ];
        if (!hitsBox(box, placed) && !hitsBox(box, cityObs)) {
          chosenY = yy;
          chosenBox = box;
          break;
        }
      }
      if (chosenY === null || !chosenBox) continue;
      placed.push(chosenBox);
      ctx.globalAlpha = alpha;
      drawSpacedArcText(ctx, textCache, realmFont, fs, t, X, chosenY, r.curve || 0, spc, true);
    }
  }
  ctx.globalAlpha = 1;
}

function markerBody(
  ctx: CanvasRenderingContext2D,
  E: MapEngineState,
  deps: MapRuntimeDeps,
  i: number,
  X: number,
  Y: number,
  rr: number,
  stc: string,
  mode: number,
  portsSet: ReadonlySet<number>,
): void {
  const { C, CAPS, MAJOR_HUBS } = deps;
  const isRoot = i === 0;
  const cap = isRoot || CAPS.has(C[i].n);
  const hub = !cap && MAJOR_HUBS.has(C[i].n);
  const isPort = portsSet.has(i);
  const S = deps.getState();
  const hanLv = (S.ks && S.ks[i]) || 0;

  const dk = E.theme === 'dark';
  const ink = dk ? '#e6d8b6' : '#3a2a18';
  const paper = dk ? '#2a261e' : '#f7edd3';
  const gold = dk ? '#e5b84b' : '#b8861c';
  const fill =
    mode === 1
      ? '#e2b546'
      : mode === 2
        ? dk
          ? '#6b3a2e'
          : '#f0d9b8'
        : mode === 3
          ? dk
            ? '#4a4126'
            : '#ead49a'
          : paper;

  const rimStroke = mode === 2 ? '#8a3b2b' : cap ? (isRoot ? gold : ink) : ink;
  const strokeScale = rr < 3.4 ? 0.78 : rr < 4.8 ? 0.9 : 1.0;

  if (isPort && rr >= 3.6) {
    ctx.save();
    ctx.strokeStyle = dk ? '#62bac4' : '#1b7a85';
    ctx.lineWidth = rr < 4.4 ? 1.05 : 1.3;
    ctx.beginPath();
    ctx.arc(X, Y, rr + (rr < 4.4 ? 1.6 : 2.0), Math.PI * 0.18, Math.PI * 0.82);
    ctx.stroke();
    ctx.restore();
  }

  ctx.lineWidth = (cap ? 1.55 : hub ? 1.35 : 1.05) * strokeScale;
  ctx.fillStyle = fill;
  ctx.strokeStyle = rimStroke;

  if (cap) {
    ctx.beginPath();
    ctx.arc(X, Y, rr, 0, TAU);
    ctx.fill();
    ctx.stroke();
    seljukStar(
      ctx,
      X,
      Y,
      rr * 0.66,
      mode === 1 ? '#3a2a18' : isRoot ? '#b8861c' : muteColor(stc, dk),
    );
    ctx.fillStyle = isRoot ? '#fbf2d4' : mode === 1 ? '#e2b546' : paper;
    ctx.beginPath();
    ctx.arc(X, Y, Math.max(1.15, rr * 0.24), 0, TAU);
    ctx.fill();
  } else if (hub) {
    polygonPath(ctx, X, Y, rr + 0.2, 8, Math.PI / 8);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = gold;
    ctx.lineWidth = rr < 4.5 ? 0.68 : 0.82;
    ctx.beginPath();
    ctx.arc(X, Y, Math.max(1.4, rr * 0.6), 0, TAU);
    ctx.stroke();
    ctx.fillStyle = muteColor(stc, dk);
    ctx.beginPath();
    ctx.arc(X, Y, Math.max(1.2, rr * 0.36), 0, TAU);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(X, Y, rr, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = muteColor(stc, dk);
    ctx.beginPath();
    ctx.arc(X, Y, Math.max(1.0, rr * 0.4), 0, TAU);
    ctx.fill();
  }

  if (hanLv > 0 && rr >= 3.6) {
    ctx.save();
    const spread = 0.42;
    const startA = -Math.PI / 2 - ((hanLv - 1) * spread) / 2;
    const dHalf = rr < 4.5 ? 1.4 : 1.7;
    for (let h = 0; h < hanLv; h++) {
      const a = startA + h * spread;
      const hx = X + Math.cos(a) * (rr + 2.1);
      const hy = Y + Math.sin(a) * (rr + 2.1);
      ctx.fillStyle = '#e5b84b';
      ctx.strokeStyle = dk ? '#1d1810' : '#4a3216';
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.moveTo(hx, hy - dHalf);
      ctx.lineTo(hx + dHalf, hy);
      ctx.lineTo(hx, hy + dHalf);
      ctx.lineTo(hx - dHalf, hy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawLabelPlate(
  ctx: CanvasRenderingContext2D,
  E: MapEngineState,
  i: number,
  L: PlacedLabel,
  bx: number,
  by: number,
  focus: boolean,
  a: number,
): void {
  const pri = E.pri[i];
  const dk = E.theme === 'dark';
  const P = palFor(E);
  ctx.globalAlpha = a;
  const strong = focus || pri <= 1;
  ctx.font = strong ? LBL_FONT_B : LBL_FONT;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  if (focus) {
    roundRect(ctx, bx + 1, by, L.w - 2, L.hh, 3.5);
    ctx.fillStyle = dk ? 'rgba(26,22,16,.96)' : 'rgba(251,243,216,.97)';
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = dk ? '#d4a234' : '#b8861c';
    ctx.stroke();
    ctx.fillStyle = P.ink;
    ctx.fillText(L.txt, bx + 6, by + L.hh / 2 + 0.5);
  } else {
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = P.halo;
    ctx.strokeText(L.txt, bx + 6, by + L.hh / 2 + 0.5);
    ctx.fillStyle = P.ink;
    ctx.fillText(L.txt, bx + 6, by + L.hh / 2 + 0.5);
  }
  const pl = E.pill[i];
  if (pl) {
    const py = by + L.hh + 1.5;
    roundRect(ctx, bx + 2, py, L.pw, 14, 3.5);
    ctx.fillStyle = pl.c;
    ctx.fill();
    ctx.strokeStyle = dk ? 'rgba(18,14,9,.85)' : 'rgba(250,240,208,.94)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.font = PILL_FONT;
    ctx.fillStyle = '#fbf3dc';
    ctx.textAlign = 'center';
    ctx.fillText(pl.t, bx + 2 + L.pw / 2, py + 7.4);
    ctx.textAlign = 'left';
  }
  ctx.globalAlpha = 1;
}

export function drawHighlights(
  ctx: CanvasRenderingContext2D,
  E: MapEngineState,
  deps: MapRuntimeDeps,
  vx: (x: number) => number,
  vy: (y: number) => number,
  now: number,
  reducedMotion = false,
): void {
  const g = E.geo;
  if (!g) return;
  const S = deps.getState();
  const T = S.trip;
  const mg = deps.getMapGood();
  const selRoad = deps.getSelRoad();

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (!T && E.nbrs && E.nbrs.size && mg !== MG.DANGER) {
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(176,120,24,.9)';
    for (const e of g.landE) {
      if (e.a !== E.a && e.b !== E.a) continue;
      if (E.pathSet.has(e.a) && E.pathSet.has(e.b)) continue;
      const [x1, y1] = g.xy[e.a];
      const [x2, y2] = g.xy[e.b];
      ctx.beginPath();
      ctx.moveTo(vx(x1), vy(y1));
      if (e.lc) ctx.quadraticCurveTo(vx(e.lc[0]), vy(e.lc[1]), vx(x2), vy(y2));
      else ctx.lineTo(vx(x2), vy(y2));
      ctx.stroke();
    }
    ctx.setLineDash([2, 6]);
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = 'rgba(252,246,226,.95)';
    for (const e of g.seaE) {
      if (e.a !== E.a && e.b !== E.a) continue;
      const [x1, y1] = g.xy[e.a];
      const [x2, y2] = g.xy[e.b];
      ctx.beginPath();
      ctx.moveTo(vx(x1), vy(y1));
      ctx.quadraticCurveTo(vx(e.cx), vy(e.cy), vx(x2), vy(y2));
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  if (E.hoverRoad && !T) {
    const [ra, rb] = E.hoverRoad;
    const isAlreadySel =
      selRoad &&
      ((selRoad[0] === ra && selRoad[1] === rb) || (selRoad[0] === rb && selRoad[1] === ra));
    if (!isAlreadySel) {
      const [x1, y1] = g.xy[ra];
      const [x2, y2] = g.xy[rb];
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(240,194,74,.65)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(vx(x1), vy(y1));
      if (deps.isSeaEdge(ra, rb)) {
        const [cx, cy] = deps.seaCurveCtrl(ra, rb);
        ctx.quadraticCurveTo(vx(cx), vy(cy), vx(x2), vy(y2));
      } else {
        const lc = deps.landCtrl(ra, rb);
        if (lc) ctx.quadraticCurveTo(vx(lc[0]), vy(lc[1]), vx(x2), vy(y2));
        else ctx.lineTo(vx(x2), vy(y2));
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  if (selRoad) {
    const [ra, rb] = selRoad;
    const [x1, y1] = g.xy[ra];
    const [x2, y2] = g.xy[rb];
    const trR = () => {
      ctx.beginPath();
      ctx.moveTo(vx(x1), vy(y1));
      if (deps.isSeaEdge(ra, rb)) {
        const [cx, cy] = deps.seaCurveCtrl(ra, rb);
        ctx.quadraticCurveTo(vx(cx), vy(cy), vx(x2), vy(y2));
      } else {
        const lc = deps.landCtrl(ra, rb);
        if (lc) ctx.quadraticCurveTo(vx(lc[0]), vy(lc[1]), vx(x2), vy(y2));
        else ctx.lineTo(vx(x2), vy(y2));
      }
      ctx.stroke();
    };
    ctx.save();
    ctx.lineCap = 'round';
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(20,16,8,.55)';
    ctx.lineWidth = 7;
    trR();
    ctx.strokeStyle = '#f0c24a';
    ctx.lineWidth = 3.6;
    trR();
    ctx.restore();
  }

  const traceRoute = (rPath: number[]) => {
    ctx.beginPath();
    for (let k = 0; k < rPath.length - 1; k++) {
      const u = rPath[k];
      const v = rPath[k + 1];
      const [x1, y1] = g.xy[u];
      const [x2, y2] = g.xy[v];
      if (k === 0) ctx.moveTo(vx(x1), vy(y1));
      if (deps.isSeaEdge(u, v)) {
        const [cx, cy] = deps.seaCurveCtrl(u, v);
        ctx.quadraticCurveTo(vx(cx), vy(cy), vx(x2), vy(y2));
      } else {
        const lc = deps.landCtrl(u, v);
        if (lc) ctx.quadraticCurveTo(vx(lc[0]), vy(lc[1]), vx(x2), vy(y2));
        else ctx.lineTo(vx(x2), vy(y2));
      }
    }
  };

  const alts =
    E.altPaths && E.altPaths.length > 0
      ? E.altPaths
      : E.altPath && E.altPath.length > 1
        ? [{ mode: E.altMode, path: E.altPath }]
        : [];
  if (!T && alts.length > 0) {
    const dk = E.theme === 'dark';
    for (const alt of alts) {
      if (!alt.path || alt.path.length < 2) continue;
      const halo =
        alt.mode === 'safe'
          ? dk
            ? 'rgba(84,184,132,.16)'
            : 'rgba(34,118,86,.16)'
          : alt.mode === 'cheap'
            ? dk
              ? 'rgba(104,178,208,.18)'
              : 'rgba(34,110,142,.16)'
            : dk
              ? 'rgba(229,184,75,.16)'
              : 'rgba(184,122,28,.16)';
      const stroke =
        alt.mode === 'safe'
          ? dk
            ? 'rgba(104,204,158,.62)'
            : 'rgba(34,118,86,.56)'
          : alt.mode === 'cheap'
            ? dk
              ? 'rgba(128,204,232,.66)'
              : 'rgba(28,112,148,.58)'
            : dk
              ? 'rgba(235,190,82,.62)'
              : 'rgba(184,116,24,.56)';
      const dash = alt.mode === 'cheap' ? [4, 5] : [7, 6];
      ctx.save();
      ctx.setLineDash([]);
      ctx.strokeStyle = halo;
      ctx.lineWidth = 5;
      traceRoute(alt.path);
      ctx.stroke();

      ctx.setLineDash(dash);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.4;
      traceRoute(alt.path);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  const path = E.path;
  if (path && path.length > 1) {
    const phase = reducedMotion ? 0 : (now / 60) % 22;
    const trace = () => traceRoute(path);
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(50,34,16,.45)';
    ctx.lineWidth = 6.4;
    trace();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(250,242,218,.92)';
    ctx.lineWidth = 4.4;
    trace();
    ctx.stroke();
    ctx.setLineDash([9, 7]);
    ctx.lineDashOffset = -phase;
    ctx.strokeStyle = T ? '#8c2b2b' : '#b5651d';
    ctx.lineWidth = 3;
    trace();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;

    ctx.fillStyle = T ? '#8c2b2b' : '#b5651d';
    ctx.strokeStyle = '#faf2da';
    ctx.lineWidth = 1.3;
    for (let k = 0; k < path.length - 1; k++) {
      const u = path[k];
      const v = path[k + 1];
      const [ax, ay] = g.xy[u];
      const [bx, by] = g.xy[v];
      let cx = (ax + bx) / 2;
      let cy = (ay + by) / 2;
      if (deps.isSeaEdge(u, v)) [cx, cy] = deps.seaCurveCtrl(u, v);
      else {
        const lc = deps.landCtrl(u, v);
        if (lc) [cx, cy] = lc;
      }
      const mx = vx(0.25 * ax + 0.5 * cx + 0.25 * bx);
      const my = vy(0.25 * ay + 0.5 * cy + 0.25 * by);
      const ang = Math.atan2(vy(bx) - vy(ax), vx(bx) - vx(ax));
      if (Math.hypot(vx(bx) - vx(ax), vy(bx) - vy(ax)) < 26) continue;
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(5, 0);
      ctx.lineTo(-4, -3.5);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-4, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

}

export function drawWaypointPins(
  ctx: CanvasRenderingContext2D,
  E: MapEngineState,
  deps: MapRuntimeDeps,
  vx: (x: number) => number,
  vy: (y: number) => number,
): void {
  const g = E.geo;
  const T = deps.getState().trip;
  if (!g || T || !E.waypoints || E.waypoints.length === 0) return;

  ctx.save();
  ctx.font = '700 10.5px system-ui,-apple-system,sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let wi = 0; wi < E.waypoints.length; wi++) {
    const ci = E.waypoints[wi];
    if (ci < 0 || ci >= g.xy.length) continue;
    const [wx, wy] = g.xy[ci];
    const px = vx(wx);
    const py = vy(wy) - 16;
    ctx.beginPath();
    ctx.arc(px, py + 1.2, 9.6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(20,16,8,0.34)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(px, py, 9, 0, Math.PI * 2);
    ctx.fillStyle = wi === E.waypoints.length - 1 ? '#0b7a84' : '#b5651d';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#fbf3dc';
    ctx.stroke();
    ctx.fillStyle = '#fbf3dc';
    ctx.fillText(String(wi + 1), px, py + 0.5);
  }
  ctx.restore();
}

export function drawCitiesAndLabels(
  ctx: CanvasRenderingContext2D,
  E: MapEngineState,
  deps: MapRuntimeDeps,
  portsSet: ReadonlySet<number>,
  ensureMarkers: (s: number) => MarkerLayout[],
  ensureLabels: (ctx: CanvasRenderingContext2D, s: number) => PlacedLabel[],
  s: number,
  ox: number,
  oy: number,
  W: number,
  H: number,
  now: number,
  reducedMotion = false,
): void {
  const { C, STATES } = deps;
  const markers = ensureMarkers(s);
  const lab = ensureLabels(ctx, s);
  const mg = deps.getMapGood();
  const S = deps.getState();
  const T = S.trip;
  const sel = deps.getSel();
  const screenM: ScreenMarker[] = new Array(C.length);

  for (let i = 0; i < C.length; i++) {
    screenM[i] = {
      sx: markers[i].wsx + ox,
      sy: markers[i].wsy + oy,
      r: markers[i].r,
    };
  }
  E.screenMarkers = screenM;

  const dayNow = deps.day();
  const evByCity = new Map<number, { c: number; m: number; until: number }>();
  for (const ev of S.ev || []) {
    if (ev && ev.until >= dayNow) evByCity.set(ev.c, ev);
  }
  const worldEvByCity = new Map<number, { untilDay: number; city?: number; kind?: string }>();
  for (const we of S.worldEv || []) {
    if (we && we.untilDay >= dayNow && typeof we.city === 'number') worldEvByCity.set(we.city, we);
  }
  const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(now / 380);
  const geoMode = mg === MG.GEO || mg === MG.CLIMATE;

  for (const i of E.order) {
    const m = screenM[i];
    if (m.sx < -30 || m.sx > W + 30 || m.sy < -30 || m.sy > H + 30) continue;
    const c = C[i];
    const stc = (STATES[c.st] || { c: '#777' }).c;
    const rr = m.r;
    const compactRing = rr < 4.2;
    const ringOff = compactRing ? 2.7 : 4.2;
    const ringLw = compactRing ? 1.0 : 1.3;
    const isMajorOrFocus = E.pri[i] <= 1 || i === E.a || i === E.dest || i === sel;
    const showMinorRings = isMajorOrFocus || (s >= 0.3 && rr >= 2.75);
    const pl = E.pill[i];
    if (pl && mg === MG.RADAR && pl.c === C_GOOD) {
      ctx.fillStyle = 'rgba(74,122,92,.20)';
      ctx.strokeStyle = '#4a7a5c';
      ctx.lineWidth = ringLw;
      ctx.beginPath();
      ctx.arc(m.sx, m.sy, rr + ringOff + 0.6, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    const isWarCity = !!deps.warAt(i);
    if (mg === MG.DANGER && isWarCity) {
      ctx.fillStyle = 'rgba(168,64,42,.20)';
      ctx.strokeStyle = '#a8402a';
      ctx.lineWidth = ringLw + 0.1;
      ctx.setLineDash([4, 2]);
      ctx.beginPath();
      ctx.arc(m.sx, m.sy, rr + ringOff + 0.6, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (!geoMode && mg !== MG.DANGER && isWarCity && showMinorRings) {
      ctx.strokeStyle = 'rgba(168,64,42,.72)';
      ctx.lineWidth = compactRing ? 0.95 : 1.25;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(m.sx, m.sy, rr + ringOff + pulse * (compactRing ? 0.9 : 1.3), 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (mg === MG.INVENTORY && pl) {
      ctx.fillStyle = 'rgba(212,162,44,.22)';
      ctx.strokeStyle = '#d4a22c';
      ctx.lineWidth = compactRing ? 1.15 : 1.45;
      ctx.beginPath();
      ctx.arc(m.sx, m.sy, rr + ringOff + 0.6, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    if (mg === MG.ECONOMY) {
      const L = deps.lv(i);
      const vol = (S.vol && S.vol[i]) || 0;
      if (L > 0 || vol >= 15) {
        const haloR =
          rr +
          (compactRing ? 2.8 : 4) +
          L * (compactRing ? 1.8 : 2.5) +
          Math.min(6, vol / 45);
        const grad = ctx.createRadialGradient(m.sx, m.sy, rr * 0.4, m.sx, m.sy, haloR + 4);
        const haloRgb = L >= 3 ? '74,142,102' : '202,148,40';
        grad.addColorStop(0, `rgba(${haloRgb},${(0.24 + L * 0.06).toFixed(2)})`);
        grad.addColorStop(1, `rgba(${haloRgb},0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(m.sx, m.sy, haloR + 4, 0, TAU);
        ctx.fill();

        ctx.strokeStyle = L >= 3 ? '#4a8e66' : '#c89228';
        ctx.lineWidth = L >= 2 ? 1.3 : 1.0;
        ctx.beginPath();
        ctx.arc(m.sx, m.sy, haloR, 0, TAU);
        ctx.stroke();
      }
    }
    if (!geoMode) {
      if (deps.isFair(i)) {
        ctx.strokeStyle = `rgba(229,184,75,${(0.45 + pulse * 0.45).toFixed(2)})`;
        ctx.lineWidth = compactRing ? 1.25 : 1.65;
        ctx.beginPath();
        ctx.arc(m.sx, m.sy, rr + ringOff + 0.6 + pulse * (compactRing ? 2.6 : 4.0), 0, TAU);
        ctx.stroke();
      }
      const cev = evByCity.get(i);
      if (cev && showMinorRings) {
        const isShort = cev.m > 1;
        ctx.strokeStyle = isShort
          ? `rgba(212,112,38,${(0.42 + pulse * 0.4).toFixed(2)})`
          : `rgba(54,146,112,${(0.42 + pulse * 0.4).toFixed(2)})`;
        ctx.lineWidth = compactRing ? 1.0 : 1.35;
        ctx.beginPath();
        ctx.arc(
          m.sx,
          m.sy,
          rr + (compactRing ? 2.2 : 3.4) + pulse * (compactRing ? 2.0 : 3.0),
          0,
          TAU,
        );
        ctx.stroke();
      }
      const we = worldEvByCity.get(i);
      if (we) {
        const goodEv = we.kind === 'revival' || we.kind === 'privilege';
        ctx.strokeStyle = goodEv ? '#3e9c74' : '#b83c2a';
        ctx.lineWidth = compactRing ? 1.1 : 1.4;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.arc(m.sx, m.sy, rr + ringOff + 1.1, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    markerBody(ctx, E, deps, i, m.sx, m.sy, rr, stc, 0, portsSet);
    if (!geoMode && rr >= 3.7) {
      const cev = evByCity.get(i);
      if (cev) {
        const bx = m.sx + rr * 0.85;
        const by = m.sy - rr * 0.85;
        ctx.fillStyle = cev.m > 1 ? '#d47026' : '#2e8b6a';
        ctx.strokeStyle = '#fbf2d4';
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        if (cev.m > 1) {
          ctx.moveTo(bx, by - 2.6);
          ctx.lineTo(bx + 2.3, by + 1.7);
          ctx.lineTo(bx - 2.3, by + 1.7);
        } else {
          ctx.moveTo(bx, by + 2.6);
          ctx.lineTo(bx + 2.3, by - 1.7);
          ctx.lineTo(bx - 2.3, by - 1.7);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
    const adjList = deps.ADJ[i] || [];
    let maxAdjRisk = 0;
    for (let ai = 0; ai < adjList.length; ai++) {
      const er = deps.edgeRisk(i, adjList[ai].to);
      if (er > maxAdjRisk) maxAdjRisk = er;
    }
    const hasHolding =
      ((S.wh && S.wh[i] && S.wh[i]!.lv > 0) ||
        (S.ports && S.ports[i] > 0) ||
        (S.iqta && S.iqta[i] > 0)) ??
      false;
    const microKinds = computeCityMicroStatusKinds({
      hasWar: isWarCity,
      hasFair: !!deps.isFair(i),
      hasHolding: !!hasHolding,
      maxEdgeRisk: maxAdjRisk,
      zoomScale: s,
      markerRadius: rr,
      geoMode,
    });
    if (microKinds.length) {
      drawMicroStatusBadges(
        ctx,
        E.theme === 'dark',
        m.sx,
        m.sy,
        rr,
        s,
        microKinds,
        lab[i],
        !!(S.ks && S.ks[i] > 0),
      );
    }
  }

  if (E.nbrs && E.nbrs.size) {
    ctx.strokeStyle = 'rgba(150,104,30,.72)';
    for (const i of E.nbrs) {
      if (i === E.dest) continue;
      const m = screenM[i];
      if (!m || m.sx < -30 || m.sx > W + 30 || m.sy < -30 || m.sy > H + 30) continue;
      ctx.lineWidth = m.r < 4.2 ? 0.95 : 1.25;
      ctx.beginPath();
      ctx.arc(m.sx, m.sy, m.r + (m.r < 4.2 ? 2.5 : 3.5), 0, TAU);
      ctx.stroke();
    }
  }

  for (const i of E.spec) {
    const m = screenM[i];
    if (!m || m.sx < -30 || m.sx > W + 30 || m.sy < -30 || m.sy > H + 30) continue;
    const stc = (STATES[C[i].st] || { c: '#777' }).c;
    const rr = m.r;
    const cur_ = i === E.a && !T;
    const isDest = i === E.dest && !T && i !== E.a;
    const onWay = E.pathSet.has(i);
    if (cur_) {
      ctx.strokeStyle = 'rgba(196,140,28,' + (0.85 - pulse * 0.5) + ')';
      ctx.lineWidth = rr < 4.2 ? 1.5 : 1.85;
      ctx.beginPath();
      ctx.arc(m.sx, m.sy, rr + (rr < 4.2 ? 3.2 : 4) + pulse * 5, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = '#b8861c';
      ctx.lineWidth = rr < 4.2 ? 1.15 : 1.35;
      ctx.beginPath();
      ctx.arc(m.sx, m.sy, rr + (rr < 4.2 ? 3.6 : 4.6), 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (isDest || (i === sel && !T)) {
      ctx.setLineDash([6, 3]);
      ctx.strokeStyle = '#8a3b2b';
      ctx.lineWidth = rr < 4.2 ? 1.4 : 1.65;
      ctx.beginPath();
      ctx.arc(m.sx, m.sy, rr + (rr < 4.2 ? 4.2 : 5.4), 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    markerBody(
      ctx,
      E,
      deps,
      i,
      m.sx,
      m.sy,
      rr + 0.3,
      stc,
      cur_ ? 1 : isDest || (i === sel && !T) ? 2 : onWay ? 3 : 0,
      portsSet,
    );
  }

  if (E.hoverCity !== null && screenM[E.hoverCity]) {
    const hm = screenM[E.hoverCity];
    ctx.save();
    ctx.strokeStyle = 'rgba(226,181,80,.92)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(hm.sx, hm.sy, hm.r + 5, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  for (const i of E.order) {
    const L = lab[i];
    if (!L || !L.show) continue;
    const m = screenM[i];
    if (m.sx < -160 || m.sx > W + 160 || m.sy < -60 || m.sy > H + 60) continue;
    drawLabelPlate(
      ctx,
      E,
      i,
      L,
      m.sx + L.dx,
      m.sy + L.dy,
      E.pri[i] === 0 || (i === sel && !T),
      E.pri[i] >= 3 ? 0.94 : 1,
    );
  }

  for (const i of E.spec) {
    const L = lab[i];
    if (!L) continue;
    const focus = (i === E.a && !T) || i === E.dest || (i === sel && !T);
    if (!focus) continue;
    const m = screenM[i];
    if (!m || m.sx < -160 || m.sx > W + 160 || m.sy < -60 || m.sy > H + 60) continue;
    drawLabelPlate(ctx, E, i, L, m.sx + L.dx, m.sy + L.dy, true, 1);
  }
}
