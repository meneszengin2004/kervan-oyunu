import { hitTestCity, ScreenMarker } from './hitTest.ts';
import { MarkerLayout } from './labels.ts';
import { getUnitWorldPos } from './overlay.ts';
import {
  clamp,
  clampCenter,
  fitScale,
  miniPointToWorld,
  s2w,
  w2s,
  WorldPoint,
  zMinForViewport,
} from './projection.ts';
import { MapEngineState, MapRuntimeDeps, UnitKind, UnitRef } from './state.ts';
import { createBrowserViewportAdapter, ViewportAdapter } from './viewport.ts';

export const ZMAX = 9;

export interface InteractionController {
  baseScale: () => number;
  scale: () => number;
  zMin: () => number;
  clampViewCenter: () => void;
  w2sNow: (x: number, y: number) => [number, number];
  s2wNow: (x: number, y: number) => [number, number];
  onViewChange: () => void;
  isZoomingNow: () => boolean;
  isMoving: () => boolean;
  hitUnit: (
    x: number,
    y: number,
    forceCoarse?: boolean,
  ) => { kind: UnitKind; idx: number; dist: number } | null;
  hitTest: (x: number, y: number, forceCoarse?: boolean) => number;
  hitRoad: (x: number, y: number, forceCoarse?: boolean) => [number, number] | null;
  stepAnims: (ts: number) => void;
  flyTo: (x: number, y: number, z?: number | null, dur?: number) => void;
  flyToAnchored: (wp: WorldPoint, ox: number, oy: number, z1: number, dur?: number) => void;
  zoomBy: (d: number, ax?: number, ay?: number) => void;
  panBy: (dxPx: number, dyPx: number) => void;
  setView: (x: number, y: number, z?: number | null) => void;
  bindGestures: () => void;
  bindMiniGestures: (cv: HTMLCanvasElement) => void;
}

export function createInteractionController(
  E: MapEngineState,
  deps: MapRuntimeDeps,
  ensureMarkers: (s: number) => MarkerLayout[],
  request: () => void,
  viewport: ViewportAdapter = createBrowserViewportAdapter(),
): InteractionController {
  const baseScale = () => fitScale(E.W, E.H);
  const scale = () => baseScale() * deps.getMapZoom();
  const zMin = () => zMinForViewport(E.W, E.H);

  function clampViewCenter(): void {
    if (!(E.W > 0 && E.H > 0)) return;
    const c = deps.getMapCenter();
    deps.setMapCenter(clampCenter(c[0], c[1], scale(), E.W, E.H));
  }

  const w2sNow = (x: number, y: number): [number, number] => {
    const c = deps.getMapCenter();
    return w2s(x, y, c[0], c[1], scale(), E.W, E.H);
  };

  const s2wNow = (x: number, y: number): [number, number] => {
    const c = deps.getMapCenter();
    return s2w(x, y, c[0], c[1], scale(), E.W, E.H);
  };

  function onViewChange(): void {
    const zl = viewport.getElementById('mapZoomLbl');
    if (zl) {
      const t = deps.getMapZoom().toFixed(1) + '×';
      if (zl.textContent !== t) zl.textContent = t;
    }
  }

  const isZoomingNow = (): boolean =>
    !!(E.pinch || E.pz || E.fly || viewport.now() - E.wheelT < 180);

  const isMoving = (): boolean =>
    !!(E.drag || E.pinch || E.inertia || E.fly || E.pz || viewport.now() - E.wheelT < 180);

  function hitUnit(
    x: number,
    y: number,
    forceCoarse?: boolean,
  ): { kind: UnitKind; idx: number; dist: number } | null {
    const units = E.screenUnits;
    if (!units || !units.length) return null;
    const coarse = !!forceCoarse || viewport.isCoarsePointer();
    const pad = coarse ? 9 : 4;
    for (let k = units.length - 1; k >= 0; k--) {
      const u = units[k];
      const d = Math.hypot(x - u.sx, y - u.sy);
      if (d <= u.r + pad) return { kind: u.kind, idx: u.idx, dist: d };
    }
    return null;
  }

  function hitTest(x: number, y: number, forceCoarse?: boolean): number {
    if (!E.geo) return -1;
    const s = scale();
    const mc = deps.getMapCenter();
    const ox = -mc[0] * s + E.W / 2;
    const oy = -mc[1] * s + E.H / 2;
    const markers = ensureMarkers(s);
    const screenM: ScreenMarker[] = markers.map((m) => ({
      sx: m.wsx + ox,
      sy: m.wsy + oy,
      r: m.r,
    }));
    const coarse = !!forceCoarse || viewport.isCoarsePointer();
    return hitTestCity(x, y, screenM, E.lab, E.pri, coarse);
  }

  function hitRoad(x: number, y: number, forceCoarse?: boolean): [number, number] | null {
    const g = E.geo;
    if (!g) return null;
    const s = scale();
    const coarse = !!forceCoarse || viewport.isCoarsePointer();
    let best: [number, number] | null = null;
    let bd = coarse ? 20 : 12;
    const mc = deps.getMapCenter();
    const X = (wx: number) => (wx - mc[0]) * s + E.W / 2;
    const Y = (wy: number) => (wy - mc[1]) * s + E.H / 2;
    const dseg = (x1: number, y1: number, x2: number, y2: number) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const l2 = dx * dx + dy * dy || 1;
      let t = ((x - x1) * dx + (y - y1) * dy) / l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
    };
    const testEdge = (e: { a: number; b: number }, cx: number, cy: number) => {
      const [ax, ay] = g.xy[e.a];
      const [bx, by] = g.xy[e.b];
      let px = X(ax);
      let py = Y(ay);
      for (let k = 1; k <= 10; k++) {
        const t = k / 10;
        const u = 1 - t;
        const qx = X(u * u * ax + 2 * u * t * cx + t * t * bx);
        const qy = Y(u * u * ay + 2 * u * t * cy + t * t * by);
        const d = dseg(px, py, qx, qy);
        if (d < bd) {
          bd = d;
          best = [e.a, e.b];
        }
        px = qx;
        py = qy;
      }
    };
    for (const e of g.landE) {
      testEdge(
        e,
        e.lc ? e.lc[0] : (g.xy[e.a][0] + g.xy[e.b][0]) / 2,
        e.lc ? e.lc[1] : (g.xy[e.a][1] + g.xy[e.b][1]) / 2,
      );
    }
    for (const e of g.seaE) {
      testEdge(e, e.cx, e.cy);
    }
    return best;
  }

  function flyTo(x: number, y: number, z?: number | null, dur?: number): void {
    E.inertia = 0;
    const zTarget = clamp(z == null ? deps.getMapZoom() : z, zMin(), ZMAX);
    const clampedTarget = clampCenter(x, y, baseScale() * zTarget, E.W, E.H);
    const mc = deps.getMapCenter();
    E.fly = {
      x0: mc[0],
      y0: mc[1],
      z0: deps.getMapZoom(),
      x1: clampedTarget[0],
      y1: clampedTarget[1],
      z1: zTarget,
      t0: viewport.now(),
      dur: dur || 380,
    };
    request();
  }

  function flyToAnchored(
    wp: WorldPoint,
    ox: number,
    oy: number,
    z1: number,
    dur?: number,
  ): void {
    const s1 = baseScale() * z1;
    const x1 = wp[0] - (ox - E.W / 2) / s1;
    const y1 = wp[1] - (oy - E.H / 2) / s1;
    flyTo(x1, y1, z1, dur);
  }

  function zoomBy(d: number, ax?: number, ay?: number): void {
    const ox = ax == null ? E.W / 2 : ax;
    const oy = ay == null ? E.H / 2 : ay;
    const before = s2wNow(ox, oy);
    const z1 = clamp(+(deps.getMapZoom() + d).toFixed(3), zMin(), ZMAX);
    flyToAnchored(before, ox, oy, z1, 220);
  }

  function panBy(dxPx: number, dyPx: number): void {
    const s = scale();
    const c = deps.getMapCenter();
    deps.setMapCenter([c[0] + dxPx / s, c[1] + dyPx / s]);
    clampViewCenter();
    onViewChange();
    request();
  }

  function setView(x: number, y: number, z?: number | null): void {
    deps.setMapCenter([x, y]);
    if (z != null) deps.setMapZoom(clamp(z, zMin(), ZMAX));
    clampViewCenter();
    E.fly = null;
    E.inertia = 0;
    onViewChange();
    request();
  }

  function stepAnims(ts: number): void {
    const dtSmooth = Math.min(48, Math.max(8, ts - (E.lastTs || ts - 16)));
    if (E.pinch) {
      const p = E.pinch;
      const cur = deps.getMapZoom();
      const alpha = 1 - Math.exp(-dtSmooth / 34);
      let next = cur + (p.zt - cur) * alpha;
      if (Math.abs(p.zt - next) < 0.002) next = p.zt;
      deps.setMapZoom(next);
      const s = scale();
      deps.setMapCenter([p.wp[0] - (p.mx - E.W / 2) / s, p.wp[1] - (p.my - E.H / 2) / s]);
      clampViewCenter();
      onViewChange();
      if (Math.abs(p.zt - next) > 0.002) request();
    }
    if (E.pz) {
      const p = E.pz;
      const cur = deps.getMapZoom();
      const alpha = 1 - Math.exp(-dtSmooth / 46);
      let next = cur + (p.zt - cur) * alpha;
      if (Math.abs(p.zt - next) < 0.002) {
        next = p.zt;
        E.pz = null;
      }
      deps.setMapZoom(next);
      const s = scale();
      deps.setMapCenter([p.wp[0] - (p.x - E.W / 2) / s, p.wp[1] - (p.y - E.H / 2) / s]);
      clampViewCenter();
      onViewChange();
    }
    if (E.inertia) {
      const dt = Math.min(40, ts - (E.inertiaT || ts));
      E.inertiaT = ts;
      const f = Math.exp(-dt / 260);
      E.vx *= f;
      E.vy *= f;
      const s = scale();
      const c = deps.getMapCenter();
      deps.setMapCenter([c[0] - (E.vx * dt) / s, c[1] - (E.vy * dt) / s]);
      clampViewCenter();
      if (Math.hypot(E.vx, E.vy) < 0.015) E.inertia = 0;
      onViewChange();
    }
    if (E.fly) {
      const f = E.fly;
      const t = clamp((ts - f.t0) / f.dur, 0, 1);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      deps.setMapZoom(f.z0 + (f.z1 - f.z0) * e);
      deps.setMapCenter([f.x0 + (f.x1 - f.x0) * e, f.y0 + (f.y1 - f.y0) * e]);
      clampViewCenter();
      if (t >= 1) E.fly = null;
      onViewChange();
    }
    if (E.trackUnit && !E.drag && !E.pinch && !E.fly && !E.inertia) {
      const wp = getUnitWorldPos(deps, E.trackUnit.kind, E.trackUnit.idx, viewport.epochNow());
      if (wp) {
        const mc = deps.getMapCenter();
        deps.setMapCenter([mc[0] + (wp[0] - mc[0]) * 0.22, mc[1] + (wp[1] - mc[1]) * 0.22]);
        clampViewCenter();
      } else {
        E.trackUnit = null;
      }
    }
  }

  function tap(x: number, y: number, isTouch = false): void {
    const uHit = hitUnit(x, y, isTouch);
    const hit = hitTest(x, y, isTouch);
    const now = viewport.now();
    if (
      !uHit &&
      now - E.lastTapTs < 320 &&
      Math.hypot(x - E.lastTapXY[0], y - E.lastTapXY[1]) < 24 &&
      hit < 0
    ) {
      const z = deps.getMapZoom();
      zoomBy(z < 5 ? z * 0.9 : -z * 0.6, x, y);
      E.lastTapTs = 0;
      return;
    }
    E.lastTapTs = now;
    E.lastTapXY = [x, y];
    const S = deps.getState();

    // Doğrudan birim tıklamalarını önceliklendir (dokunmatik cihazlarda da takip ve ipucu sabitleme için)
    if (uHit) {
      E.pinnedUnit = { kind: uHit.kind, idx: uHit.idx };
      E.trackUnit = { kind: uHit.kind, idx: uHit.idx };
      if (deps.getSelRoad()) deps.setSelRoad(null);
      deps.beep(520, 0.04);
      const wp = getUnitWorldPos(deps, uHit.kind, uHit.idx, viewport.epochNow());
      if (wp) flyTo(wp[0], wp[1], Math.max(deps.getMapZoom(), 2.6), 340);
      deps.refreshMapUI();
      request();
      return;
    }

    E.pinnedUnit = null;
    E.trackUnit = null;
    if (hit >= 0) {
      deps.pick(hit);
    } else {
      const rd = !S.trip ? hitRoad(x, y, isTouch) : null;
      if (rd) {
        deps.setSelRoad(rd);
        deps.setSel(null);
        deps.beep(440, 0.03);
        deps.refreshMapUI();
      } else if (deps.getSelRoad()) {
        deps.setSelRoad(null);
        deps.refreshMapUI();
      } else if (deps.getSel() !== null && !S.trip) {
        deps.setSel(null);
        deps.refreshMapUI();
      } else {
        request();
      }
    }
  }

  function bindGestures(): void {
    const el = E.cv;
    if (!el) return;
    el.style.touchAction = 'none';
    if (!el.hasAttribute('tabindex')) el.tabIndex = 0;
    el.style.outline = 'none';
    const pos = (e: PointerEvent | WheelEvent | MouseEvent): [number, number] => {
      const r = el.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };

    el.onpointerdown = (e: PointerEvent) => {
      try {
        if (typeof el.setPointerCapture === 'function') el.setPointerCapture(e.pointerId);
      } catch {
        // yoksay
      }
      const [x, y] = pos(e);
      if (E.ptrs.size >= 2 && !E.ptrs.has(e.pointerId)) E.ptrs.clear();
      E.ptrs.set(e.pointerId, { x, y });
      E.inertia = 0;
      E.fly = null;
      E.pz = null;
      E.moved = false;
      if (E.ptrs.size === 1) {
        const now = viewport.now();
        E.drag = { x, y, t: now, sx: x, sy: y, lx: x, ly: y, lt: now };
        E.vx = E.vy = 0;
      } else if (E.ptrs.size === 2) {
        const [a, b] = [...E.ptrs.values()];
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        E.pinch = {
          d0: Math.hypot(a.x - b.x, a.y - b.y) || 1,
          z0: deps.getMapZoom(),
          wp: s2wNow(mx, my),
          mx,
          my,
          zt: deps.getMapZoom(),
        };
        E.drag = null;
        E.vx = E.vy = 0;
        E.moved = true;
        E.trackUnit = null;
      }
      request();
    };

    el.onpointermove = (e: PointerEvent) => {
      const [x, y] = pos(e);
      if (!E.ptrs.has(e.pointerId)) {
        if (e.pointerType !== 'touch') {
          const hit = hitTest(x, y, false);
          const uHit = hitUnit(x, y, false);
          let nextUnit: UnitRef | null = null;
          let nextCity: number | null = hit >= 0 ? hit : null;
          if (uHit) {
            if (nextCity === null) {
              nextUnit = { kind: uHit.kind, idx: uHit.idx };
            } else if (E.screenMarkers[nextCity]) {
              const cm = E.screenMarkers[nextCity];
              const dCity = Math.hypot(x - cm.sx, y - cm.sy);
              if (uHit.dist <= dCity + 1) {
                nextUnit = { kind: uHit.kind, idx: uHit.idx };
                nextCity = null;
              }
            }
          }
          const S = deps.getState();
          const rd = nextCity === null && !nextUnit && !S.trip ? hitRoad(x, y, false) : null;
          const changed =
            nextCity !== E.hoverCity ||
            (nextUnit?.kind ?? '') !== (E.hoverUnit?.kind ?? '') ||
            (nextUnit?.idx ?? -1) !== (E.hoverUnit?.idx ?? -1) ||
            (rd?.[0] ?? -1) !== (E.hoverRoad?.[0] ?? -1) ||
            (rd?.[1] ?? -1) !== (E.hoverRoad?.[1] ?? -1);
          E.hoverUnit = nextUnit;
          E.hoverCity = nextCity;
          E.hoverRoad = rd;
          E.hoverXY = [x, y];
          el.style.cursor = nextUnit || nextCity !== null || rd ? 'pointer' : 'grab';
          if (changed || rd || nextCity !== null || nextUnit) request();
        }
        return;
      }
      E.ptrs.set(e.pointerId, { x, y });
      if (E.pinch && E.ptrs.size >= 2) {
        const [a, b] = [...E.ptrs.values()];
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        E.pinch.zt = clamp((E.pinch.z0 * d) / E.pinch.d0, zMin(), ZMAX);
        E.pinch.mx = mx;
        E.pinch.my = my;
        request();
        return;
      }
      const d = E.drag;
      if (!d) return;
      const dx = x - d.lx;
      const dy = y - d.ly;
      const tn = viewport.now();
      if (!E.moved && Math.hypot(x - d.sx, y - d.sy) > 6) {
        E.moved = true;
        E.trackUnit = null;
        E.hoverUnit = null;
        E.hoverCity = null;
        E.hoverRoad = null;
      }
      if (E.moved) {
        const s = scale();
        const c = deps.getMapCenter();
        deps.setMapCenter([c[0] - dx / s, c[1] - dy / s]);
        clampViewCenter();
        const dtm = Math.max(1, tn - d.lt);
        E.vx = E.vx * 0.45 + (dx / dtm) * 0.55;
        E.vy = E.vy * 0.45 + (dy / dtm) * 0.55;
        d.lx = x;
        d.ly = y;
        d.lt = tn;
        request();
      }
    };

    el.onpointerleave = () => {
      if (E.hoverCity !== null || E.hoverRoad !== null || E.hoverUnit !== null) {
        E.hoverUnit = null;
        E.hoverCity = null;
        E.hoverRoad = null;
        E.hoverXY = null;
        el.style.cursor = 'grab';
        request();
      }
    };

    const end = (e: PointerEvent) => {
      if (!E.ptrs.has(e.pointerId)) return;
      const [x, y] = pos(e);
      E.ptrs.delete(e.pointerId);
      if (E.pinch) {
        if (E.ptrs.size < 2) {
          E.pinch = null;
          E.vx = E.vy = 0;
          if (E.ptrs.size === 1) {
            const [p] = [...E.ptrs.values()];
            const now = viewport.now();
            E.drag = { x: p.x, y: p.y, t: now, sx: p.x, sy: p.y, lx: p.x, ly: p.y, lt: now };
            E.moved = true;
          }
        }
        request();
        return;
      }
      const d = E.drag;
      E.drag = null;
      if (d && !E.moved && e.type === 'pointerup') {
        tap(x, y, e.pointerType === 'touch' || e.pointerType === 'pen');
        return;
      }
      if (
        d &&
        E.moved &&
        e.type === 'pointerup' &&
        viewport.now() - d.lt < 120 &&
        Math.hypot(E.vx, E.vy) > 0.05
      ) {
        E.inertia = 1;
        E.inertiaT = viewport.now();
      }
      request();
    };

    el.onpointerup = end;
    el.onpointercancel = end;
    el.onlostpointercapture = end;

    el.onwheel = (e: WheelEvent) => {
      e.preventDefault();
      E.wheelT = viewport.now();
      E.inertia = 0;
      E.fly = null;
      E.trackUnit = null;
      const [x, y] = pos(e);
      const zBase = E.pz ? E.pz.zt : deps.getMapZoom();
      const zt = clamp(zBase * Math.exp(-e.deltaY * 0.0016), zMin(), ZMAX);
      const wp = E.pz && Math.hypot(E.pz.x - x, E.pz.y - y) < 12 ? E.pz.wp : s2wNow(x, y);
      E.pz = { zt, wp, x, y };
      request();
    };

    el.ondblclick = (e: MouseEvent) => {
      const [x, y] = pos(e);
      const z = deps.getMapZoom();
      zoomBy(z < 5 ? z * 0.9 : -z * 0.6, x, y);
    };

    const smoothPan = (dxPx: number, dyPx: number) => {
      E.trackUnit = null;
      E.fly = null;
      panBy(dxPx * 0.4, dyPx * 0.4);
      E.vx = -dxPx * 0.0045;
      E.vy = -dyPx * 0.0045;
      E.inertia = 1;
      E.inertiaT = viewport.now();
      request();
    };

    el.onkeydown = (e: KeyboardEvent) => {
      const k = e.key;
      if (k === '+' || k === '=') {
        e.preventDefault();
        e.stopPropagation();
        zoomBy(0.5);
      } else if (k === '-' || k === '_') {
        e.preventDefault();
        e.stopPropagation();
        zoomBy(-0.5);
      } else if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        e.preventDefault();
        e.stopPropagation();
        smoothPan(-90, 0);
      } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        e.preventDefault();
        e.stopPropagation();
        smoothPan(90, 0);
      } else if (k === 'ArrowUp' || k === 'w' || k === 'W') {
        e.preventDefault();
        e.stopPropagation();
        smoothPan(0, -90);
      } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
        e.preventDefault();
        e.stopPropagation();
        smoothPan(0, 90);
      } else if (k === 'Escape') {
        const searchBox = viewport.getElementById('mxSearch');
        const searchOpen = !!(searchBox && !searchBox.hidden);
        const hadUnit = !!(E.pinnedUnit || E.trackUnit);
        E.pinnedUnit = null;
        E.trackUnit = null;
        E.hoverUnit = null;
        E.hoverCity = null;
        E.hoverRoad = null;
        if (searchOpen) {
          e.preventDefault();
          e.stopPropagation();
          if (deps.closeSearch) deps.closeSearch();
          else if (searchBox) searchBox.hidden = true;
          request();
        } else if (deps.getSelRoad() !== null || deps.getSel() !== null || hadUnit) {
          e.preventDefault();
          e.stopPropagation();
          deps.setSelRoad(null);
          deps.setSel(null);
          deps.refreshMapUI();
          request();
        }
      }
    };

    const sheetEl = viewport.getElementById('mxSheet');
    if (sheetEl && deps.setSheetCollapsed) {
      let sy0: number | null = null;
      sheetEl.ontouchstart = (ev: TouchEvent) => {
        if (E.W >= 768 || ev.touches.length !== 1) return;
        const target = ev.target instanceof HTMLElement ? ev.target : null;
        if (sheetEl.scrollTop <= 2 || (target && target.closest('.sh-mob-bar'))) {
          sy0 = ev.touches[0].clientY;
        } else {
          sy0 = null;
        }
      };
      sheetEl.ontouchend = (ev: TouchEvent) => {
        if (sy0 === null || E.W >= 768) {
          sy0 = null;
          return;
        }
        const y1 = ev.changedTouches[0]?.clientY ?? sy0;
        const dy = y1 - sy0;
        sy0 = null;
        if (dy > 44) deps.setSheetCollapsed?.(true);
        else if (dy < -40) deps.setSheetCollapsed?.(false);
      };
    }
  }

  function bindMiniGestures(cv: HTMLCanvasElement): void {
    const pan = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const [wx, wy] = miniPointToWorld((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
      setView(wx, wy);
    };
    let dn = false;
    cv.onpointerdown = (e) => {
      e.stopPropagation();
      dn = true;
      try {
        cv.setPointerCapture(e.pointerId);
      } catch {
        // yoksay
      }
      pan(e);
    };
    cv.onpointermove = (e) => {
      if (dn) {
        e.stopPropagation();
        pan(e);
      }
    };
    cv.onpointerup = cv.onpointercancel = () => {
      dn = false;
    };
  }

  return {
    baseScale,
    scale,
    zMin,
    clampViewCenter,
    w2sNow,
    s2wNow,
    onViewChange,
    isZoomingNow,
    isMoving,
    hitUnit,
    hitTest,
    hitRoad,
    stepAnims,
    flyTo,
    flyToAnchored,
    zoomBy,
    panBy,
    setView,
    bindGestures,
    bindMiniGestures,
  };
}
