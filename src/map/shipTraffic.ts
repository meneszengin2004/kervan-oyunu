import { WorldPoint } from './projection.ts';
import { GeoEdgeSea, MapEngineState, MapFleetUnit, MapRuntimeDeps, MapWarInfo } from './state.ts';

export interface LiveSeaVessel {
  edgeKey: string;
  p: WorldPoint;
  f: 1 | -1;
  alpha: number;
  bob: number;
  sway: number;
  isPlayerBacked: boolean;
}

export interface LiveSeaVesselParams {
  seaE: readonly GeoEdgeSea[];
  xy: readonly WorldPoint[];
  cities?: readonly { st: string }[];
  ports?: Record<number, number>;
  fleet?: readonly MapFleetUnit[];
  wars?: readonly MapWarInfo[];
  now: number;
  reducedMotion?: boolean;
  maxVessels?: number;
}

function edgePairKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

function hashEdge(a: number, b: number): number {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  return ((lo * 73856093) ^ (hi * 19349663)) >>> 0;
}

/**
 * Gerçek `SEA_E` deniz ticaret hatları (ve aktif oyuncu filosu / liman yatırımları)
 * boyunca ilerleyen canlı ticaret gemilerini hesaplar.
 * Oyuncu filosu yoksa `SEA_E` deniz yollarında dengeli çevre ticareti trafiği üretir;
 * `prefers-reduced-motion` etkinse gemileri rota üzerinde sabit konumda tutar.
 */
export function computeLiveSeaVessels(params: LiveSeaVesselParams): LiveSeaVessel[] {
  const {
    seaE,
    xy,
    cities,
    ports,
    fleet,
    wars,
    now,
    reducedMotion = false,
    maxVessels = 22,
  } = params;
  if (!seaE.length || !xy.length || maxVessels <= 0) return [];

  const activeFleetPairs = new Set<string>();
  const activeFleetCities = new Set<number>();
  if (fleet) {
    for (const sh of fleet) {
      if (!sh || sh.mode === 'flagship') continue;
      if (sh.path && sh.path.length >= 2) {
        for (let i = 0; i < sh.path.length - 1; i++) {
          activeFleetPairs.add(edgePairKey(sh.path[i], sh.path[i + 1]));
        }
      }
      if (typeof sh.at === 'number' && typeof sh.to === 'number' && sh.at !== sh.to) {
        activeFleetPairs.add(edgePairKey(sh.at, sh.to));
      }
      if (typeof sh.at === 'number') activeFleetCities.add(sh.at);
      if (typeof sh.to === 'number') activeFleetCities.add(sh.to);
    }
  }

  const warStates = new Set<string>();
  if (wars) {
    for (const w of wars) {
      if (w.a) warStates.add(w.a);
      if (w.b) warStates.add(w.b);
    }
  }

  interface RankedEdge {
    edge: GeoEdgeSea;
    key: string;
    seed: number;
    midX: number;
    midY: number;
    arcLen: number;
    isPlayerBacked: boolean;
    score: number;
  }

  const ranked: RankedEdge[] = [];
  for (const edge of seaE) {
    const p0 = xy[edge.a];
    const p1 = xy[edge.b];
    if (!p0 || !p1) continue;
    const key = edgePairKey(edge.a, edge.b);
    const seed = hashEdge(edge.a, edge.b);
    const midX = 0.25 * p0[0] + 0.5 * edge.cx + 0.25 * p1[0];
    const midY = 0.25 * p0[1] + 0.5 * edge.cy + 0.25 * p1[1];
    const arcLen =
      Math.hypot(edge.cx - p0[0], edge.cy - p0[1]) +
      Math.hypot(p1[0] - edge.cx, p1[1] - edge.cy);
    if (arcLen < 24) continue;

    const portBoost = ((ports && ports[edge.a]) || 0) + ((ports && ports[edge.b]) || 0);
    const hasFleetPair = activeFleetPairs.has(key);
    const hasFleetPort = activeFleetCities.has(edge.a) || activeFleetCities.has(edge.b);
    const isPlayerBacked = hasFleetPair || portBoost > 0 || hasFleetPort;

    let warPenalty = 0;
    if (cities && warStates.size > 0) {
      const stA = cities[edge.a]?.st;
      const stB = cities[edge.b]?.st;
      if (stA && warStates.has(stA)) warPenalty += 120;
      if (stB && warStates.has(stB)) warPenalty += 120;
    }

    const score =
      (hasFleetPair ? 900 : 0) +
      portBoost * 180 +
      (hasFleetPort ? 140 : 0) +
      Math.min(260, arcLen * 0.65) -
      warPenalty +
      (seed % 61);

    ranked.push({
      edge,
      key,
      seed,
      midX,
      midY,
      arcLen,
      isPlayerBacked,
      score,
    });
  }

  ranked.sort((a, b) => b.score - a.score);

  const selected: RankedEdge[] = [];
  const selectedKeys = new Set<string>();
  const minSpacing = 128;

  // İlk geçiş: haritaya dengeli dağılmış ana deniz ticaret damarları
  for (const cand of ranked) {
    if (selected.length >= maxVessels) break;
    if (selectedKeys.has(cand.key)) continue;
    const tooClose = selected.some(
      (s) => Math.hypot(s.midX - cand.midX, s.midY - cand.midY) < (cand.isPlayerBacked ? 72 : minSpacing),
    );
    if (!tooClose) {
      selected.push(cand);
      selectedKeys.add(cand.key);
    }
  }

  // İkinci geçiş: hedef gemi sayısını tamamla
  for (const cand of ranked) {
    if (selected.length >= maxVessels) break;
    if (selectedKeys.has(cand.key)) continue;
    selected.push(cand);
    selectedKeys.add(cand.key);
  }

  const vessels: LiveSeaVessel[] = [];
  for (let i = 0; i < selected.length; i++) {
    const item = selected[i];
    const { edge, seed, arcLen, isPlayerBacked } = item;
    const p0 = xy[edge.a];
    const p1 = xy[edge.b];

    const phase = (seed % 1000) / 1000;
    let t: number;
    let dir: 1 | -1;

    if (reducedMotion) {
      t = 0.26 + (seed % 5) * 0.11;
      dir = seed % 2 === 0 ? 1 : -1;
    } else {
      // Yaklaşık 18-32 saniyelik doğal deniz geçiş süresi; gidiş-dönüş döngüsü
      const cycleMs = clampRange(arcLen * 115, 16000, 34000);
      const rawCycles = phase * 2 + now / cycleMs;
      const cycleIdx = Math.floor(rawCycles);
      const frac = rawCycles - cycleIdx;
      dir = cycleIdx % 2 === 0 ? 1 : -1;
      t = dir === 1 ? frac : 1 - frac;
    }

    const u = 1 - t;
    const wx = u * u * p0[0] + 2 * u * t * edge.cx + t * t * p1[0];
    const wy = u * u * p0[1] + 2 * u * t * edge.cy + t * t * p1[1];

    // Kuadratik Bézier teğeti: B'(t) = 2(1-t)(C-P0) + 2t(P1-C)
    const tx = 2 * u * (edge.cx - p0[0]) + 2 * t * (p1[0] - edge.cx);
    const vx = tx * dir;
    const f: 1 | -1 = vx >= 0 ? 1 : -1;

    // Liman uçlarına yaklaşırken yumuşak belirme/solma; azaltılmış harekette sabit opaklık
    const endFade = reducedMotion ? 1 : Math.min(1, t * 7, (1 - t) * 7);
    const baseAlpha = isPlayerBacked ? 0.8 : 0.62;
    const alpha = +(baseAlpha * Math.max(0.18, endFade)).toFixed(3);

    const bob = reducedMotion ? 0 : Math.sin(now / 850 + i * 1.4) * 1.4;
    const sway = reducedMotion ? 0 : Math.cos(now / 1200 + i) * 1.1;

    vessels.push({
      edgeKey: item.key,
      p: [wx, wy],
      f,
      alpha,
      bob,
      sway,
      isPlayerBacked,
    });
  }

  return vessels;
}

function clampRange(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function drawShips(
  ctx: CanvasRenderingContext2D,
  E: MapEngineState,
  deps: MapRuntimeDeps,
  s: number,
  vx: (x: number) => number,
  vy: (y: number) => number,
  W: number,
  H: number,
  now: number,
  reducedMotion = false,
): void {
  if (s <= 0.2 || !E.geo || !E.geo.seaE.length) return;
  const S = deps.getState();
  const vessels = computeLiveSeaVessels({
    seaE: E.geo.seaE,
    xy: E.geo.xy,
    cities: deps.C,
    ports: S?.ports,
    fleet: S?.fleet,
    wars: deps.activeWars ? deps.activeWars() : undefined,
    now,
    reducedMotion,
  });

  for (const sh of vessels) {
    const X = vx(sh.p[0]) + sh.sway;
    const Y = vy(sh.p[1]) + sh.bob;
    if (X < -22 || X > W + 22 || Y < -22 || Y > H + 22) continue;

    ctx.save();
    ctx.globalAlpha = sh.alpha;
    ctx.translate(X, Y);

    ctx.strokeStyle = sh.isPlayerBacked ? 'rgba(245,220,148,.56)' : 'rgba(255,250,235,.42)';
    ctx.lineWidth = sh.isPlayerBacked ? 1.05 : 0.9;
    ctx.beginPath();
    ctx.moveTo(-10 * sh.f, 5.5);
    ctx.quadraticCurveTo(-4 * sh.f, 7, 2 * sh.f, 5.5);
    ctx.stroke();

    ctx.scale(sh.f * (sh.isPlayerBacked ? 0.98 : 0.9), sh.isPlayerBacked ? 0.98 : 0.9);
    ctx.fillStyle = sh.isPlayerBacked ? '#5b3914' : '#6b4a1e';
    ctx.beginPath();
    ctx.moveTo(-7, 1);
    ctx.lineTo(7, 1);
    ctx.lineTo(5, 5);
    ctx.lineTo(-5, 5);
    ctx.fill();

    ctx.fillStyle = sh.isPlayerBacked ? '#fff5dc' : '#faf0d7';
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.lineTo(0, -9);
    ctx.lineTo(6, -2);
    ctx.lineTo(0, -2);
    ctx.fill();

    if (sh.isPlayerBacked) {
      ctx.fillStyle = '#e2b546';
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(-3.4, -7.8);
      ctx.lineTo(0, -6.6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
