import { createWeatherPool, stepWeatherParticles } from './cartography.ts';
import { muteColor } from './cache.ts';
import { PILL_FONT, roundRect, TAU } from './drawPrimitives.ts';
import { clamp, WorldPoint } from './projection.ts';
import { CityHoverInfo, MapEngineState, MapRuntimeDeps, ScreenUnit, UnitKind } from './state.ts';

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
  reducedMotion = false,
): void {
  const S = deps.getState();
  if (!S || S.fx !== 1 || reducedMotion) return;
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

export function drawHoverTooltip(
  ctx: CanvasRenderingContext2D,
  E: MapEngineState,
  deps: MapRuntimeDeps,
  W: number,
  H: number,
  now = Date.now(),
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
