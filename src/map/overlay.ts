import {
  computeScaleBar,
  createWeatherPool,
  stepWeatherParticles,
} from './cartography.ts';
import { muteColor, TextWidthCache } from './cache.ts';
import { ScreenMarker } from './hitTest.ts';
import { MarkerLayout, PlacedLabel } from './labels.ts';
import { clamp, MAP_H, MAP_W, miniViewportRect, WorldPoint } from './projection.ts';
import {
  CityHoverInfo,
  MapEngineState,
  MapRuntimeDeps,
  MG,
  PAL,
  Palette,
  ScreenUnit,
  UnitKind,
} from './state.ts';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

export const LBL_FONT = '400 13px Cardo,Georgia,serif';
export const LBL_FONT_B = '700 13.5px Cardo,Georgia,serif';
export const PILL_FONT = '700 10.5px "Fira Sans",system-ui,sans-serif';
export const C_GOOD = '#4a7a5c';
export const C_BAD = '#8a3b2b';
export const C_WARM = '#9a6b1c';
export const C_HOT = '#8c2f25';

const palFor = (E: MapEngineState): Palette => PAL[E.theme] || PAL.light;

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
): void {
  const nowT = typeof performance !== 'undefined' ? performance.now() : Date.now();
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

/**
 * Denizlerdeki statik gemi figürlerini çizer.
 * NOT: Bu gemilerin `seaE` deniz ticaret yolu kenarları veya oyuncu filosu (`S.fleet`)
 * ile herhangi bir oyun mekaniği ilişkisi yoktur; yalnızca haritaya atmosfer katan
 * dekoratif bir animasyondur.
 * TODO: İleride gerçek deniz ticaretine bağlanacaksa `geoData.ts` içindeki `SHIPS`
 * ([lon, lat] dizisi) yerine `seaE` hatları üzerindeki dinamik sefer noktaları
 * veya bölge deniz yoğunluğu verisi kaynak olarak kullanılmalıdır.
 */
export function drawShips(
  ctx: CanvasRenderingContext2D,
  E: MapEngineState,
  s: number,
  vx: (x: number) => number,
  vy: (y: number) => number,
  W: number,
  H: number,
  now: number,
): void {
  if (s <= 0.2 || !E.geo) return;
  ctx.globalAlpha = 0.62;
  let idx = 0;
  for (const sh of E.geo.ships) {
    const bob = Math.sin(now / 850 + idx * 1.4) * 1.4;
    const sway = Math.cos(now / 1200 + idx) * 1.2;
    idx++;
    const X = vx(sh.p[0]) + sway;
    const Y = vy(sh.p[1]) + bob;
    if (X < -20 || X > W + 20 || Y < -20 || Y > H + 20) continue;
    ctx.save();
    ctx.translate(X, Y);
    ctx.strokeStyle = 'rgba(255,250,235,.42)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-10 * sh.f, 5.5);
    ctx.quadraticCurveTo(-4 * sh.f, 7, 2 * sh.f, 5.5);
    ctx.stroke();

    ctx.scale(sh.f * 0.92, 0.92);
    ctx.fillStyle = '#6b4a1e';
    ctx.beginPath();
    ctx.moveTo(-7, 1);
    ctx.lineTo(7, 1);
    ctx.lineTo(5, 5);
    ctx.lineTo(-5, 5);
    ctx.fill();
    ctx.fillStyle = '#faf0d7';
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.lineTo(0, -9);
    ctx.lineTo(6, -2);
    ctx.lineTo(0, -2);
    ctx.fill();
    ctx.restore();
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

  if (!T && E.altPath && E.altPath.length > 1) {
    const dk = E.theme === 'dark';
    const isAltSafe = E.altMode === 'safe';
    ctx.save();
    ctx.setLineDash([]);
    ctx.strokeStyle = isAltSafe
      ? dk
        ? 'rgba(84,184,132,.16)'
        : 'rgba(34,118,86,.16)'
      : dk
        ? 'rgba(229,184,75,.16)'
        : 'rgba(184,122,28,.16)';
    ctx.lineWidth = 5;
    traceRoute(E.altPath);
    ctx.stroke();

    ctx.setLineDash([7, 6]);
    ctx.strokeStyle = isAltSafe
      ? dk
        ? 'rgba(104,204,158,.58)'
        : 'rgba(34,118,86,.52)'
      : dk
        ? 'rgba(235,190,82,.58)'
        : 'rgba(184,116,24,.52)';
    ctx.lineWidth = 2.4;
    traceRoute(E.altPath);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  const path = E.path;
  if (path && path.length > 1) {
    const phase = (now / 60) % 22;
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
  const pulse = 0.5 + 0.5 * Math.sin(now / 380);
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
    const showMinorRings = isMajorOrFocus || (s >= 0.30 && rr >= 2.75);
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
        const haloR = rr + (compactRing ? 2.8 : 4) + L * (compactRing ? 1.8 : 2.5) + Math.min(6, vol / 45);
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
        ctx.arc(m.sx, m.sy, rr + (compactRing ? 2.2 : 3.4) + pulse * (compactRing ? 2.0 : 3.0), 0, TAU);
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

export function getUnitWorldPos(
  deps: MapRuntimeDeps,
  kind: UnitKind,
  idx: number,
  now = Date.now(),
): WorldPoint | null {
  const S = deps.getState();
  if (!S) return null;
  if (kind === 'trip' && S.trip) {
    const T = S.trip;
    return deps.posOnPath(T.path || [T.from, T.to], T.legs, T.start, T.end, now);
  }
  if (kind === 'cv' && S.cv?.[idx]) {
    const c = S.cv[idx];
    return c.paused
      ? deps.XY(c.at)
      : deps.posOnPath(c.path || [c.at, c.to], null, c.start || now, c.end, now);
  }
  if (kind === 'fleet' && S.fleet?.[idx]) {
    const sh = S.fleet[idx];
    if (sh.mode === 'flagship') return null;
    return sh.paused
      ? deps.XY(sh.at)
      : deps.posOnPath(sh.path || [sh.at, sh.to], null, sh.start || now, sh.end, now);
  }
  if (kind === 'npc' && S.npc?.[idx]) {
    const n = S.npc[idx];
    return deps.posOnPath(n.path || [n.a, n.b], null, n.start, n.end, now);
  }
  return null;
}

export function drawUnits(
  ctx: CanvasRenderingContext2D,
  E: MapEngineState,
  deps: MapRuntimeDeps,
  vx: (x: number) => number,
  vy: (y: number) => number,
  now: number,
): void {
  const W = E.W;
  const H = E.H;
  const S = deps.getState();
  const { RIV } = deps;
  const units: ScreenUnit[] = [];
  const hu = E.hoverUnit;
  const pu = E.pinnedUnit;
  const drawUnitHoverRing = (X: number, Y: number, r: number, pinned = false) => {
    ctx.save();
    ctx.strokeStyle = pinned ? '#f4d37e' : 'rgba(240,194,74,.95)';
    ctx.lineWidth = pinned ? 2.4 : 2;
    if (pinned) ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(X, Y, r + 4.5, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  };
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  interface RawUnit {
    kind: 'npc' | 'cv' | 'fleet';
    idx: number;
    bx: number;
    by: number;
    sx: number;
    sy: number;
    r: number;
    col?: string;
  }
  const raw: RawUnit[] = [];

  const npcList = S.npc || [];
  for (let ni = 0; ni < npcList.length; ni++) {
    const n = npcList[ni];
    const [x, y] = deps.posOnPath(n.path || [n.a, n.b], null, n.start, n.end, now);
    const X = vx(x);
    const Y = vy(y);
    if (X < -24 || X > W + 24 || Y < -24 || Y > H + 24) continue;
    raw.push({
      kind: 'npc',
      idx: ni,
      bx: X,
      by: Y,
      sx: X,
      sy: Y,
      r: 8,
      col: (RIV[(n.i || 0) % RIV.length] || { c: '#4f5c5e' }).c,
    });
  }

  const cvList = S.cv || [];
  for (let ci = 0; ci < cvList.length; ci++) {
    const c = cvList[ci];
    const [x, y] = c.paused
      ? deps.XY(c.at)
      : deps.posOnPath(c.path || [c.at, c.to], null, c.start || now, c.end, now);
    const X = vx(x);
    const Y = vy(y);
    if (X < -24 || X > W + 24 || Y < -24 || Y > H + 24) continue;
    raw.push({ kind: 'cv', idx: ci, bx: X, by: Y, sx: X, sy: Y, r: 10 });
  }

  const fleetList = S.fleet || [];
  for (let fi = 0; fi < fleetList.length; fi++) {
    const sh = fleetList[fi];
    if (sh.mode === 'flagship') continue;
    const [x, y] = sh.paused
      ? deps.XY(sh.at)
      : deps.posOnPath(sh.path || [sh.at, sh.to], null, sh.start || now, sh.end, now);
    const X = vx(x);
    const Y = vy(y);
    if (X < -24 || X > W + 24 || Y < -24 || Y > H + 24) continue;
    raw.push({ kind: 'fleet', idx: fi, bx: X, by: Y, sx: X, sy: Y, r: 10 });
  }

  const visited = new Uint8Array(raw.length);
  const stackBadges: { x: number; y: number; n: number }[] = [];
  for (let i = 0; i < raw.length; i++) {
    if (visited[i]) continue;
    visited[i] = 1;
    const cluster = [raw[i]];
    for (let j = i + 1; j < raw.length; j++) {
      if (visited[j]) continue;
      if (Math.hypot(raw[j].bx - raw[i].bx, raw[j].by - raw[i].by) <= 13) {
        visited[j] = 1;
        cluster.push(raw[j]);
      }
    }
    if (cluster.length > 1) {
      let cx = 0;
      let cy = 0;
      for (const u of cluster) {
        cx += u.bx;
        cy += u.by;
      }
      cx /= cluster.length;
      cy /= cluster.length;
      const spreadR = cluster.length === 2 ? 9.5 : clamp(9 + cluster.length * 1.4, 10, 15);
      for (let k = 0; k < cluster.length; k++) {
        const ang = -Math.PI / 4 + (k * TAU) / cluster.length;
        cluster[k].sx = cx + Math.cos(ang) * spreadR;
        cluster[k].sy = cy + Math.sin(ang) * spreadR;
      }
      stackBadges.push({ x: cx + spreadR + 4, y: cy - spreadR - 4, n: cluster.length });
    }
  }

  for (const u of raw) {
    const X = u.sx;
    const Y = u.sy;
    units.push({ kind: u.kind, idx: u.idx, sx: X, sy: Y, r: u.r });
    const isHover = !!(hu && hu.kind === u.kind && hu.idx === u.idx);
    const isPinned = !!(pu && pu.kind === u.kind && pu.idx === u.idx);
    if (isHover || isPinned) drawUnitHoverRing(X, Y, u.r - 1, isPinned && !isHover);

    if (u.kind === 'npc') {
      const col = u.col || '#4f5c5e';
      roundRect(ctx, X - 6, Y - 6, 12, 12, 3);
      ctx.fillStyle = '#3a2a18';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = muteColor(col, false);
      ctx.stroke();
      ctx.fillStyle = muteColor(col, false);
      ctx.beginPath();
      ctx.arc(X, Y, 2.4, 0, TAU);
      ctx.fill();
    } else if (u.kind === 'cv') {
      roundRect(ctx, X - 8, Y - 8, 16, 16, 5);
      ctx.fillStyle = '#3a2a18';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#c9a24a';
      ctx.stroke();
      ctx.font = "11px system-ui,'Noto Color Emoji',sans-serif";
      ctx.fillStyle = '#fff';
      ctx.fillText('🐪', X, Y + 0.5);
    } else {
      roundRect(ctx, X - 8, Y - 8, 16, 16, 5);
      ctx.fillStyle = '#144058';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#70b4d8';
      ctx.stroke();
      ctx.font = "11px system-ui,'Noto Color Emoji',sans-serif";
      ctx.fillStyle = '#fff';
      ctx.fillText('⛵', X, Y + 0.5);
    }
  }

  for (const sb of stackBadges) {
    const txt = '×' + sb.n;
    ctx.font = '700 9.5px "Fira Sans",system-ui,sans-serif';
    const bw = Math.max(17, ctx.measureText(txt).width + 6);
    roundRect(ctx, sb.x - bw / 2, sb.y - 6.5, bw, 13, 6);
    ctx.fillStyle = 'rgba(26,20,12,.92)';
    ctx.fill();
    ctx.strokeStyle = '#e5b84b';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.fillStyle = '#f4e8c8';
    ctx.fillText(txt, sb.x, sb.y + 0.4);
  }

  const T = S.trip;
  if (T) {
    const [x, y] = deps.posOnPath(T.path || [T.from, T.to], T.legs, T.start, T.end, now);
    const X = vx(x);
    const Y = vy(y);
    E.me = [x, y];
    units.push({ kind: 'trip', idx: 0, sx: X, sy: Y, r: 13 });
    const isHoverT = !!(hu && hu.kind === 'trip');
    const isPinnedT = !!(pu && pu.kind === 'trip');
    if (isHoverT || isPinnedT) drawUnitHoverRing(X, Y, 12, isPinnedT && !isHoverT);
    ctx.fillStyle = 'rgba(140,43,43,.25)';
    ctx.beginPath();
    ctx.arc(X, Y, 16 + 2 * Math.sin(now / 250), 0, TAU);
    ctx.fill();
    roundRect(ctx, X - 10, Y - 10, 20, 20, 6);
    ctx.fillStyle = '#8c2b2b';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#f4e8c8';
    ctx.stroke();
    ctx.font = "13px system-ui,'Noto Color Emoji',sans-serif";
    ctx.fillStyle = '#fff';
    ctx.fillText(T.hasSea ? '⛵' : '🐪', X, Y + 0.5);
    const sec = Math.max(0, Math.ceil((T.end - now) / 1000)) + 's';
    ctx.font = PILL_FONT;
    const tw = ctx.measureText(sec).width + 10;
    roundRect(ctx, X - tw / 2, Y + 14, tw, 14, 6);
    ctx.fillStyle = 'rgba(40,28,14,.92)';
    ctx.fill();
    ctx.strokeStyle = '#c9a24a';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.fillStyle = '#e8c870';
    ctx.fillText(sec, X, Y + 21.5);
  } else if (E.geo) {
    E.me = E.geo.xy[S.at];
  }
  E.screenUnits = units;
  if (pu && !units.some((u) => u.kind === pu.kind && u.idx === pu.idx)) {
    if (!getUnitWorldPos(deps, pu.kind, pu.idx, now)) {
      E.pinnedUnit = null;
      if (E.trackUnit && E.trackUnit.kind === pu.kind && E.trackUnit.idx === pu.idx) {
        E.trackUnit = null;
      }
    }
  }
}

export function drawWeather(
  ctx: CanvasRenderingContext2D,
  E: MapEngineState,
  deps: MapRuntimeDeps,
  W: number,
  H: number,
  now: number,
): void {
  const S = deps.getState();
  if (!S || S.fx !== 1) return;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion:reduce)').matches) {
    return;
  }
  const ssn = deps.ssnIdx();
  if (!E.weatherPool) E.weatherPool = createWeatherPool(36, W, H);
  const dt = E.weatherTs ? Math.min(160, now - E.weatherTs) : 32;
  E.weatherTs = now;
  stepWeatherParticles(E.weatherPool, ssn, W, H, dt);

  ctx.save();
  for (const p of E.weatherPool) {
    ctx.globalAlpha = p.alpha;
    if (ssn === 0) {
      ctx.strokeStyle = E.theme === 'dark' ? '#a6d2e4' : '#e6f4f8';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - 3.5, p.y + 9);
      ctx.stroke();
    } else if (ssn === 2) {
      ctx.fillStyle = p.phase % 2 > 1 ? '#d89238' : '#b86228';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size * 1.4, p.size * 0.75, p.phase, 0, TAU);
      ctx.fill();
    } else if (ssn === 3) {
      ctx.fillStyle = '#f8fbff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 0.95, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = '#fce7a2';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 0.75, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawCompassAndScale(
  ctx: CanvasRenderingContext2D,
  E: MapEngineState,
  s: number,
  W: number,
  H: number,
): void {
  const dk = E.theme === 'dark';
  const P = palFor(E);
  const sheetOpen = !!document.getElementById('mxSheet')?.classList.contains('open');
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

export function drawHoverTooltip(
  ctx: CanvasRenderingContext2D,
  E: MapEngineState,
  deps: MapRuntimeDeps,
  W: number,
  H: number,
): void {
  if (E.drag || E.pinch) return;
  const { C, G, RIV } = deps;
  let info: CityHoverInfo | null = null;
  let ax = 0;
  let ay = 0;

  const unitTarget = E.hoverUnit || (E.hoverCity === null && !E.hoverRoad ? E.pinnedUnit : null);
  const isPinnedView = !E.hoverUnit && E.hoverCity === null && !E.hoverRoad && !!E.pinnedUnit;

  if (unitTarget) {
    const su = E.screenUnits.find((u) => u.kind === unitTarget.kind && u.idx === unitTarget.idx);
    if (su) {
      ax = su.sx;
      ay = su.sy - su.r - 10;
      if (deps.getHoverUnitInfo) {
        info = deps.getHoverUnitInfo(unitTarget.kind, unitTarget.idx);
      } else {
        const S = deps.getState();
        const now = Date.now();
        if (su.kind === 'trip' && S.trip) {
          const sec = Math.max(0, Math.ceil((S.trip.end - now) / 1000));
          info = {
            line1: `${S.trip.hasSea ? '⛵' : '🐪'} ${C[S.trip.from]?.n} → ${C[S.trip.to]?.n}`,
            line2: `Kalan ${sec} sn`,
          };
        } else if (su.kind === 'cv' && S.cv?.[su.idx]) {
          const c = S.cv[su.idx];
          const sec = Math.max(0, Math.ceil((c.end - now) / 1000));
          info = {
            line1: `🐪 ${c.name || 'Otonom Kervan'} · ${C[c.at]?.n} → ${C[c.to]?.n}`,
            line2: c.paused ? 'Beklemede' : `Kalan ${sec} sn`,
          };
        } else if (su.kind === 'fleet' && S.fleet?.[su.idx]) {
          const sh = S.fleet[su.idx];
          const sec = Math.max(0, Math.ceil((sh.end - now) / 1000));
          info = {
            line1: `⛵ ${sh.name || 'Ticaret Gemisi'} · ${C[sh.at]?.n} → ${C[sh.to]?.n}`,
            line2: sh.paused ? 'Limanda' : `Kalan ${sec} sn`,
          };
        } else if (su.kind === 'npc' && S.npc?.[su.idx]) {
          const n = S.npc[su.idx];
          const R = RIV[(n.i || 0) % RIV.length] || { n: 'Rakip Tüccar', e: '🐪' };
          const sec = Math.max(0, Math.ceil((n.end - now) / 1000));
          info = {
            line1: `${R.e} ${R.n} · ${C[n.a]?.n} → ${C[n.b]?.n}`,
            line2: `${G[n.g]?.[0] || ''} · ${sec} sn`,
          };
        }
      }
      if (info && isPinnedView) {
        info = { line1: `📌 ${info.line1}`, line2: info.line2 };
      }
    }
  } else if (E.hoverCity !== null && E.screenMarkers[E.hoverCity]) {
    const m = E.screenMarkers[E.hoverCity];
    ax = m.sx;
    ay = m.sy - m.r - 12;
    info = deps.getHoverCityInfo
      ? deps.getHoverCityInfo(E.hoverCity)
      : { line1: C[E.hoverCity].n };
  } else if (E.hoverRoad && E.hoverXY) {
    ax = E.hoverXY[0];
    ay = E.hoverXY[1] - 14;
    info = deps.getHoverRoadInfo
      ? deps.getHoverRoadInfo(E.hoverRoad[0], E.hoverRoad[1])
      : { line1: `${C[E.hoverRoad[0]].n} ⇄ ${C[E.hoverRoad[1]].n}` };
  }

  if (!info) return;
  const dk = E.theme === 'dark';
  ctx.save();
  ctx.font = '700 12.5px "Fira Sans",system-ui,sans-serif';
  const w1 = ctx.measureText(info.line1).width;
  ctx.font = '500 11.5px "Fira Sans",system-ui,sans-serif';
  const w2 = info.line2 ? ctx.measureText(info.line2).width : 0;
  const boxW = Math.min(W - 24, Math.max(w1, w2) + 22);
  const boxH = info.line2 ? 44 : 26;
  const bx = clamp(ax - boxW / 2, 12, W - boxW - 12);
  let by = ay - boxH;
  if (by < 58) by = Math.min(H - boxH - 12, ay + 28);

  roundRect(ctx, bx, by, boxW, boxH, 8);
  ctx.fillStyle = dk ? 'rgba(20,30,40,.95)' : 'rgba(255,250,240,.96)';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = dk ? 'rgba(229,181,80,.48)' : '#b8861c';
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = '700 12.5px "Fira Sans",system-ui,sans-serif';
  ctx.fillStyle = dk ? '#f4e8c8' : '#1c2a2d';
  ctx.fillText(info.line1, bx + 11, by + 6);
  if (info.line2) {
    ctx.font = '500 11.5px "Fira Sans",system-ui,sans-serif';
    ctx.fillStyle = dk ? '#9bc2c8' : '#0b7a84';
    ctx.fillText(info.line2, bx + 11, by + 23);
  }
  ctx.restore();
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
