import { computeScaleBar } from './cartography.ts';
import { palFor, roundRect, seljukStar, TAU } from './drawPrimitives.ts';
import { MAP_H, MAP_W, miniViewportRect } from './projection.ts';
import { MapEngineState, MapRuntimeDeps } from './state.ts';

export function drawCompassAndScale(
  ctx: CanvasRenderingContext2D,
  E: MapEngineState,
  s: number,
  W: number,
  H: number,
  sheetOpen = false,
): void {
  const dk = E.theme === 'dark';
  const P = palFor(E);
  const miniVis = E.mini && E.mini.style.display !== 'none';
  const mobilePortrait = W < 768 && H > 600;

  const bar = computeScaleBar(s);
  const bx = mobilePortrait && sheetOpen ? 12 : miniVis ? (W >= 768 ? 186 : 148) : 14;
  const by = mobilePortrait && sheetOpen ? H - 24 : H - 22;
  if (bx + bar.widthPx + 90 < (sheetOpen && W >= 768 ? W - 410 : W - 75)) {
    ctx.save();
    const boxW = Math.max(bar.widthPx + 18, 96);
    const px = bx - 8;
    const py = by - 26;
    roundRect(ctx, px, py, boxW, 31, 4.5);
    ctx.fillStyle = dk ? 'rgba(18,22,28,.84)' : 'rgba(249,240,214,.92)';
    ctx.fill();
    ctx.strokeStyle = P.frameGold;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    roundRect(ctx, px + 2, py + 2, boxW - 4, 27, 3);
    ctx.strokeStyle = dk ? 'rgba(225,205,160,.16)' : 'rgba(92,64,34,.18)';
    ctx.lineWidth = 0.6;
    ctx.stroke();

    const subs = Math.max(2, bar.subdivisions);
    const segW = bar.widthPx / subs;
    const barY = by - 9;
    const barH = 4.5;
    for (let k = 0; k < subs; k++) {
      const sx0 = bx + k * segW;
      ctx.fillStyle = k % 2 === 0 ? P.ink : P.frameGold;
      ctx.fillRect(sx0, barY, segW, barH);
    }
    ctx.strokeStyle = P.ink;
    ctx.lineWidth = 0.9;
    ctx.strokeRect(bx, barY, bar.widthPx, barH);

    ctx.beginPath();
    ctx.moveTo(bx, barY - 2);
    ctx.lineTo(bx, barY + barH + 1);
    ctx.moveTo(bx + bar.widthPx, barY - 2);
    ctx.lineTo(bx + bar.widthPx, barY + barH + 1);
    ctx.stroke();

    ctx.font = '600 10.5px "Fira Sans",system-ui,sans-serif';
    ctx.fillStyle = P.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(bar.label, bx + 1, barY - 2.5);
    ctx.restore();
  }

  if (W >= 540 && (!sheetOpen || W >= 768)) {
    const cx = W >= 768 ? 44 : 36;
    const cy = H <= 600 ? 80 : 118;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = 0.92;

    const R = 24;
    ctx.fillStyle = dk ? 'rgba(18,24,32,.80)' : 'rgba(249,240,214,.88)';
    ctx.strokeStyle = P.frameGold;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = dk ? 'rgba(225,205,160,.36)' : 'rgba(114,82,42,.42)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.arc(0, 0, R - 4.5, 0, TAU);
    ctx.stroke();

    for (let d = 0; d < 36; d++) {
      const a = (d * TAU) / 36;
      const maj = d % 9 === 0;
      const mid = d % 3 === 0;
      const rIn = maj ? R - 5.5 : mid ? R - 4.2 : R - 2.8;
      ctx.strokeStyle = maj ? P.frameGold : P.frameInk;
      ctx.lineWidth = maj ? 1.1 : 0.6;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
      ctx.lineTo(Math.cos(a) * (R - 0.8), Math.sin(a) * (R - 0.8));
      ctx.stroke();
    }

    for (let k = 0; k < 4; k++) {
      ctx.save();
      ctx.rotate(Math.PI / 4 + (k * Math.PI) / 2);
      ctx.fillStyle = dk ? '#7d6b47' : '#bfa166';
      ctx.beginPath();
      ctx.moveTo(0, -13.5);
      ctx.lineTo(2.2, 0);
      ctx.lineTo(0, -1.8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = dk ? '#4d412c' : '#8a6c3c';
      ctx.beginPath();
      ctx.moveTo(0, -13.5);
      ctx.lineTo(-2.2, 0);
      ctx.lineTo(0, -1.8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    for (let k = 0; k < 4; k++) {
      ctx.save();
      ctx.rotate((k * Math.PI) / 2);
      ctx.fillStyle = k === 0 ? '#a8402a' : P.ink;
      ctx.beginPath();
      ctx.moveTo(0, -18.5);
      ctx.lineTo(3.6, 0);
      ctx.lineTo(0, -2.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = P.frameGold;
      ctx.beginPath();
      ctx.moveTo(0, -18.5);
      ctx.lineTo(-3.6, 0);
      ctx.lineTo(0, -2.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    seljukStar(ctx, 0, 0, 4.2, P.frameGold, dk ? '#1b1a14' : '#4a3216');
    ctx.fillStyle = '#a8402a';
    ctx.beginPath();
    ctx.arc(0, 0, 1.8, 0, TAU);
    ctx.fill();

    ctx.font = '700 8.5px Cardo,Georgia,serif';
    ctx.fillStyle = '#a8402a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('K', 0, -R - 1.5);
    ctx.restore();
  }
}

export function drawMinimapOverlay(
  x: CanvasRenderingContext2D,
  E: MapEngineState,
  deps: MapRuntimeDeps,
  w: number,
  h: number,
  dpr: number,
  scaleNow: number,
): void {
  if (!E.geo || w <= 0 || h <= 0) return;
  const { C, CAPS, MAJOR_HUBS } = deps;
  const rx = x.canvas && x.canvas.width > 0 ? x.canvas.width / w : dpr;
  const ry = x.canvas && x.canvas.height > 0 ? x.canvas.height / h : dpr;
  x.setTransform(rx, 0, 0, ry, 0, 0);

  const sx = w / MAP_W;
  const sy = h / MAP_H;
  const dk = E.theme === 'dark';
  const P = palFor(E);

  x.strokeStyle = dk ? 'rgba(156,126,60,.55)' : 'rgba(130,96,42,.55)';
  x.lineWidth = 1;
  x.strokeRect(1.5, 1.5, w - 3, h - 3);
  x.strokeStyle = P.frameGold;
  x.lineWidth = 1.4;
  const br = 6;
  x.beginPath();
  x.moveTo(2, 2 + br);
  x.lineTo(2, 2);
  x.lineTo(2 + br, 2);
  x.moveTo(w - 2 - br, 2);
  x.lineTo(w - 2, 2);
  x.lineTo(w - 2, 2 + br);
  x.moveTo(2, h - 2 - br);
  x.lineTo(2, h - 2);
  x.lineTo(2 + br, h - 2);
  x.moveTo(w - 2 - br, h - 2);
  x.lineTo(w - 2, h - 2);
  x.lineTo(w - 2, h - 2 - br);
  x.stroke();

  for (let i = 0; i < C.length; i++) {
    const [a, b] = E.geo.xy[i];
    const cap = i === 0 || CAPS.has(C[i].n);
    const hub = !cap && MAJOR_HUBS.has(C[i].n);
    if (cap || hub) {
      x.fillStyle = cap ? '#e5b84b' : '#c89b3c';
      x.fillRect(a * sx - 1.1, b * sy - 1.1, 2.2, 2.2);
    } else {
      x.fillStyle = dk ? 'rgba(235,220,180,.62)' : 'rgba(58,42,24,.60)';
      x.fillRect(a * sx - 0.6, b * sy - 0.6, 1.2, 1.2);
    }
  }

  const S = deps.getState();
  const me = E.me || E.geo.xy[S.at];
  x.fillStyle = '#8c2b2b';
  x.strokeStyle = '#f4e8c8';
  x.lineWidth = 1.1;
  x.beginPath();
  x.arc(me[0] * sx, me[1] * sy, 3.2, 0, TAU);
  x.fill();
  x.stroke();

  const mc = deps.getMapCenter();
  const vr = miniViewportRect(mc[0], mc[1], scaleNow, E.W, E.H, w, h);
  x.strokeStyle = dk ? '#e5b84b' : '#8a3b2b';
  x.lineWidth = 1.4;
  x.fillStyle = dk ? 'rgba(229,184,75,.14)' : 'rgba(138,59,43,.14)';
  x.beginPath();
  x.rect(vr.x + 0.7, vr.y + 0.7, Math.max(2, vr.w - 1.4), Math.max(2, vr.h - 1.4));
  x.fill();
  x.stroke();
}
