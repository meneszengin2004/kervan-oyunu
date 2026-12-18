export interface RouteEdge {
  to: number;
  sea: boolean;
}

export type RouteProfile = "fast" | "safe" | "cheap";

export const MAX_ROUTE_STOPS = 3;

export const ROUTE_PROFILE_LABELS: Record<RouteProfile, string> = {
  fast: "En Hızlı",
  safe: "En Güvenli",
  cheap: "En Ucuz",
};

export interface ShortestRoute {
  path: number[];
  seconds: number;
  hasSea: boolean;
}

export interface ShortestRouteOptions {
  nodeCount: number;
  from: number;
  to: number;
  neighbors: (node: number) => ReadonlyArray<RouteEdge>;
  edgeCost: (from: number, edge: RouteEdge) => { weight: number; seconds: number };
  allowEdge?: (from: number, edge: RouteEdge) => boolean;
}

/** Find a weighted route while preserving its travel time and sea-leg metadata. */
export function findShortestRoute(options: ShortestRouteOptions): ShortestRoute | null {
  const { nodeCount, from, to, neighbors, edgeCost, allowEdge } = options;
  if (!Number.isInteger(nodeCount) || nodeCount <= 0) return null;
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= nodeCount || to >= nodeCount) {
    return null;
  }
  if (from === to) return { path: [from], seconds: 0, hasSea: false };

  const distance = Array<number>(nodeCount).fill(Infinity);
  const travelSeconds = Array<number>(nodeCount).fill(0);
  const previous = Array<number>(nodeCount).fill(-1);
  const previousEdgeWasSea = Array<boolean>(nodeCount).fill(false);
  const visited = Array<boolean>(nodeCount).fill(false);
  distance[from] = 0;

  for (let step = 0; step < nodeCount; step++) {
    let current = -1;
    for (let node = 0; node < nodeCount; node++) {
      if (!visited[node] && (current === -1 || distance[node] < distance[current])) current = node;
    }
    if (current === -1 || !Number.isFinite(distance[current])) break;
    if (current === to) break;
    visited[current] = true;

    for (const edge of neighbors(current)) {
      if (allowEdge && !allowEdge(current, edge)) continue;
      const next = edge.to;
      if (!Number.isInteger(next) || next < 0 || next >= nodeCount || visited[next]) continue;
      const { weight, seconds } = edgeCost(current, edge);
      if (!Number.isFinite(weight) || weight < 0) continue;
      const candidate = distance[current] + weight;
      if (candidate < distance[next]) {
        distance[next] = candidate;
        travelSeconds[next] = travelSeconds[current] + seconds;
        previous[next] = current;
        previousEdgeWasSea[next] = edge.sea;
      }
    }
  }

  if (!Number.isFinite(distance[to])) return null;
  const path: number[] = [];
  for (let node = to; node !== -1; node = previous[node]) path.unshift(node);
  if (path[0] !== from) return null;
  const hasSea = path.slice(1).some(node => previousEdgeWasSea[node]);
  return { path, seconds: travelSeconds[to], hasSea };
}

export interface RouteLegSummary {
  from: number;
  to: number;
  path: number[];
  secs: number;
  days: number;
  km: number;
  risk: number;
  hasSea: boolean;
  passes: string[];
  tollCost: number;
  estimatedProfit: number;
}

export interface MultiStopRouteSummary {
  stops: number[];
  waypoints: number[];
  path: number[];
  legs: RouteLegSummary[];
  totalSecs: number;
  totalDays: number;
  totalKm: number;
  combinedRisk: number;
  hasSea: boolean;
  passes: string[];
  totalTollCost: number;
  estimatedProfit: number;
  reachable: boolean;
}

export interface ChainMultiStopParams {
  from: number;
  waypoints: ReadonlyArray<number>;
  maxStops?: number;
  secsPerDay?: number;
  findLeg: (from: number, to: number) => { path: number[]; secs: number; risk: number; hasSea: boolean };
  edgeKm: (a: number, b: number) => number;
  edgePass: (a: number, b: number) => { name: string; tollPct: number } | null;
  edgeToll: (a: number, b: number) => number;
  legProfit?: (from: number, to: number) => number;
}

/**
 * Chain up to `maxStops` (default 3) unique city waypoints from `from` and aggregate
 * travel days, distance, combined raid/weather risk, mountain pass tolls, and estimated profit.
 */
export function chainMultiStopRoute(params: ChainMultiStopParams): MultiStopRouteSummary {
  const maxStops = Math.max(1, Math.min(MAX_ROUTE_STOPS, Math.floor(params.maxStops ?? MAX_ROUTE_STOPS)));
  const secsPerDay = params.secsPerDay && params.secsPerDay > 0 ? params.secsPerDay : 24;

  const cleanWaypoints: number[] = [];
  const seen = new Set<number>([params.from]);
  for (const wp of params.waypoints) {
    if (!Number.isInteger(wp) || wp < 0 || seen.has(wp)) continue;
    cleanWaypoints.push(wp);
    seen.add(wp);
    if (cleanWaypoints.length >= maxStops) break;
  }

  const stops = [params.from, ...cleanWaypoints];
  const legs: RouteLegSummary[] = [];
  const fullPath: number[] = [params.from];
  const passSet = new Set<string>();

  let totalSecs = 0;
  let totalKm = 0;
  let totalTollCost = 0;
  let estimatedProfit = 0;
  let survivalProb = 1;
  let hasSea = false;
  let reachable = true;

  for (let i = 0; i < stops.length - 1; i++) {
    const legFrom = stops[i];
    const legTo = stops[i + 1];
    const leg = params.findLeg(legFrom, legTo);
    if (!leg || !Number.isFinite(leg.secs) || leg.path.length < 2) {
      reachable = false;
      legs.push({
        from: legFrom,
        to: legTo,
        path: [legFrom],
        secs: Infinity,
        days: 0,
        km: 0,
        risk: 0.65,
        hasSea: false,
        passes: [],
        tollCost: 0,
        estimatedProfit: 0,
      });
      continue;
    }

    let legKm = 0;
    let legToll = 0;
    const legPasses: string[] = [];
    const legPassSeen = new Set<string>();
    for (let k = 0; k < leg.path.length - 1; k++) {
      const a = leg.path[k];
      const b = leg.path[k + 1];
      legKm += Math.max(0, params.edgeKm(a, b));
      legToll += Math.max(0, params.edgeToll(a, b));
      const p = params.edgePass(a, b);
      if (p && !legPassSeen.has(p.name)) {
        legPassSeen.add(p.name);
        legPasses.push(p.name);
        passSet.add(p.name);
      }
    }

    const legDays = Math.max(1, Math.round(leg.secs / secsPerDay));
    const legRisk = Math.min(0.65, Math.max(0.01, leg.risk));
    const legProf = params.legProfit ? params.legProfit(legFrom, legTo) : 0;

    legs.push({
      from: legFrom,
      to: legTo,
      path: leg.path,
      secs: Math.round(leg.secs),
      days: legDays,
      km: Math.round(legKm),
      risk: legRisk,
      hasSea: leg.hasSea,
      passes: legPasses,
      tollCost: Math.round(legToll),
      estimatedProfit: Math.round(legProf),
    });

    for (let k = 1; k < leg.path.length; k++) fullPath.push(leg.path[k]);
    totalSecs += leg.secs;
    totalKm += legKm;
    totalTollCost += legToll;
    estimatedProfit += legProf;
    survivalProb *= 1 - legRisk;
    if (leg.hasSea) hasSea = true;
  }

  const combinedRisk = cleanWaypoints.length
    ? Math.min(0.65, Math.max(0.02, 1 - survivalProb))
    : 0;
  const totalDays = totalSecs > 0 && Number.isFinite(totalSecs) ? Math.max(1, Math.round(totalSecs / secsPerDay)) : 0;

  return {
    stops,
    waypoints: cleanWaypoints,
    path: fullPath,
    legs,
    totalSecs: reachable && Number.isFinite(totalSecs) ? Math.round(totalSecs) : Infinity,
    totalDays,
    totalKm: Math.round(totalKm),
    combinedRisk,
    hasSea,
    passes: [...passSet],
    totalTollCost: Math.round(totalTollCost),
    estimatedProfit: Math.round(estimatedProfit),
    reachable,
  };
}

export interface RouteProfileOption {
  mode: RouteProfile;
  label: string;
  path: number[];
  pathKey: string;
  secs: number;
  risk: number;
  tollCost: number;
  hasSea: boolean;
  isSameAsFast: boolean;
  deltaLabel: string;
  summary: string;
}

export interface CompareRouteProfilesParams {
  from: number;
  to: number;
  findByMode: (from: number, to: number, mode: RouteProfile) => {
    path: number[];
    secs: number;
    risk: number;
    hasSea: boolean;
  };
  edgeToll: (a: number, b: number) => number;
}

function sumPathToll(path: ReadonlyArray<number>, edgeToll: (a: number, b: number) => number): number {
  let sum = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const t = edgeToll(path[i], path[i + 1]);
    if (Number.isFinite(t) && t > 0) sum += t;
  }
  return Math.round(sum);
}

/**
 * Compare "En Hızlı" (fast), "En Güvenli" (safe), and "En Ucuz" (cheap) route variants
 * with Turkish delta summaries relative to the fastest route.
 */
export function compareRouteProfiles(params: CompareRouteProfilesParams): RouteProfileOption[] {
  const modes: RouteProfile[] = ["fast", "safe", "cheap"];
  const raw = modes.map((mode) => {
    const rt = params.findByMode(params.from, params.to, mode);
    const tollCost = sumPathToll(rt.path, params.edgeToll);
    return {
      mode,
      label: ROUTE_PROFILE_LABELS[mode],
      path: rt.path,
      pathKey: rt.path.join(","),
      secs: Number.isFinite(rt.secs) ? Math.round(rt.secs) : Infinity,
      risk: Math.min(0.65, Math.max(0, rt.risk)),
      tollCost,
      hasSea: rt.hasSea,
    };
  });

  const fast = raw[0];
  const minSecs = Math.min(...raw.map((r) => r.secs));
  const minRisk = Math.min(...raw.map((r) => r.risk));
  const minToll = Math.min(...raw.map((r) => r.tollCost));

  return raw.map((r) => {
    const isSameAsFast = r.mode !== "fast" && r.pathKey === fast.pathKey;
    const dSec = Number.isFinite(r.secs) && Number.isFinite(fast.secs) ? r.secs - fast.secs : 0;
    const dRiskPct = Math.round((r.risk - fast.risk) * 100);
    const dToll = r.tollCost - fast.tollCost;

    let deltaLabel: string;
    if (r.mode === "fast") {
      deltaLabel = r.secs === minSecs ? "Referans" : `${dSec > 0 ? "+" : ""}${dSec} sn`;
    } else if (isSameAsFast) {
      deltaLabel = "Aynı rota";
    } else if (r.mode === "safe") {
      if (dRiskPct < 0) deltaLabel = `${dRiskPct}% risk`;
      else if (dSec > 0) deltaLabel = `+${dSec} sn`;
      else deltaLabel = r.risk <= minRisk ? "En güvenli" : "Dengeli";
    } else {
      if (dToll < 0) deltaLabel = `${dToll} 🪙`;
      else if (dSec > 0) deltaLabel = `+${dSec} sn`;
      else deltaLabel = r.tollCost <= minToll ? "En ucuz" : "Dengeli";
    }

    const summary = Number.isFinite(r.secs)
      ? `${r.secs} sn · %${Math.round(r.risk * 100)} · ${r.tollCost} 🪙`
      : "Ulaşılamaz";

    return {
      ...r,
      isSameAsFast,
      deltaLabel,
      summary,
    };
  });
}
