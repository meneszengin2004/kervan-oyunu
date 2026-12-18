import { TextWidthCache } from './cache.ts';
import { MapEngineState, MapRuntimeDeps, PAL, Palette } from './state.ts';

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export const LBL_FONT = '400 13px Cardo,Georgia,serif';
export const LBL_FONT_B = '700 13.5px Cardo,Georgia,serif';
export const PILL_FONT = '700 10.5px "Fira Sans",system-ui,sans-serif';
export const C_GOOD = '#4a7a5c';
export const C_BAD = '#8a3b2b';
export const C_WARM = '#9a6b1c';
export const C_HOT = '#8c2f25';

export const palFor = (E: MapEngineState): Palette => PAL[E.theme] || PAL.light;

export function seljukStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  fill: string,
  stroke?: string,
): void {
  // Klasik 8 köşeli Selçuklu yıldızı (Rub el Hizb)
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = fill;
  for (let pass = 0; pass < 2; pass++) {
    ctx.save();
    if (pass === 1) ctx.rotate(Math.PI / 4);
    const side = r * 1.38;
    ctx.beginPath();
    ctx.rect(-side * 0.5, -side * 0.5, side, side);
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

export function polygonPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  sides: number,
  rot = 0,
): void {
  ctx.beginPath();
  for (let k = 0; k < sides; k++) {
    const a = rot + (k * TAU) / sides;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawErrorBadge(
  ctx: CanvasRenderingContext2D,
  E: MapEngineState,
  W: number,
  nowPerf?: number,
): void {
  const nowT =
    nowPerf !== undefined
      ? nowPerf
      : typeof performance !== 'undefined'
        ? performance.now()
        : Date.now();
  if (!E.lastErr || nowT >= E.errUntil) return;
  ctx.save();
  ctx.font = '600 11px "Fira Sans",system-ui,sans-serif';
  const raw = `⚠ Harita uyarısı: ${E.lastErr}`;
  const maxW = Math.max(120, W - 28);
  let txt = raw;
  if (ctx.measureText(txt).width > maxW - 18) {
    while (txt.length > 16 && ctx.measureText(txt + '…').width > maxW - 18) {
      txt = txt.slice(0, -1);
    }
    txt += '…';
  }
  const bw = Math.min(maxW, ctx.measureText(txt).width + 18);
  const bx = Math.max(10, (W - bw) / 2);
  const by = 56;
  roundRect(ctx, bx, by, bw, 24, 6);
  ctx.fillStyle = 'rgba(122,28,22,.92)';
  ctx.fill();
  ctx.strokeStyle = '#f2c464';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#fff4dc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(txt, bx + bw / 2, by + 12.5);
  ctx.restore();
}

export function drawSeasonTint(
  ctx: CanvasRenderingContext2D,
  deps: MapRuntimeDeps,
  w: number,
  h: number,
): void {
  const k = deps.ssnIdx();
  const col = [
    'rgba(130,170,110,.035)',
    'rgba(214,176,90,.04)',
    'rgba(190,120,60,.045)',
    'rgba(170,195,215,.06)',
  ][k];
  if (!col) return;
  ctx.fillStyle = col;
  ctx.fillRect(0, 0, w, h);
}

/**
 * Kavisli ve harf aralıklı deniz/devlet yazısı çizer.
 * Karakter genişlikleri `TextWidthCache` üzerinden önbelleklenir; böylece her karede
 * harf başına `ctx.measureText` çağrısı tekrarlanmaz.
 */
export function drawSpacedArcText(
  ctx: CanvasRenderingContext2D,
  textCache: TextWidthCache,
  font: string,
  fontSizePx: number,
  text: string,
  cx: number,
  cy: number,
  curve: number,
  spacePx: number,
  strokeHalo: boolean,
): [number, number, number, number] {
  const { chars, widths, sumW } = textCache.getArcLayout(ctx, font, text);
  const totalW = sumW + Math.max(0, chars.length - 1) * spacePx;
  const halfW = totalW * 0.5;
  const fs = fontSizePx || 14;

  if (Math.abs(curve) < 0.02 || chars.length < 3 || totalW < 18) {
    let x = cx - halfW;
    for (let i = 0; i < chars.length; i++) {
      const w = widths[i];
      const mx = x + w * 0.5;
      if (strokeHalo) ctx.strokeText(chars[i], mx, cy);
      ctx.fillText(chars[i], mx, cy);
      x += w + spacePx;
    }
    return [cx - halfW, cy - fs * 0.55, cx + halfW, cy + fs * 0.55];
  }

  const absC = Math.min(0.42, Math.abs(curve));
  const R = Math.max(115, totalW / absC);
  const sag = R * (1 - Math.cos(halfW / R));

  let curPos = -halfW;
  for (let i = 0; i < chars.length; i++) {
    const w = widths[i];
    const midArc = curPos + w * 0.5;
    const theta = midArc / R;
    ctx.save();
    if (curve > 0) {
      const ang = -Math.PI / 2 + theta;
      ctx.translate(cx + Math.cos(ang) * R, cy + R + Math.sin(ang) * R);
      ctx.rotate(theta);
    } else {
      const ang = Math.PI / 2 - theta;
      ctx.translate(cx + Math.cos(ang) * R, cy - R + Math.sin(ang) * R);
      ctx.rotate(-theta);
    }
    if (strokeHalo) ctx.strokeText(chars[i], 0, 0);
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();
    curPos += w + spacePx;
  }

  return curve > 0
    ? [cx - halfW, cy - fs * 0.55, cx + halfW, cy + sag + fs * 0.55]
    : [cx - halfW, cy - sag - fs * 0.55, cx + halfW, cy + fs * 0.55];
}
