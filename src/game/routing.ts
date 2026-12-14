export interface RouteEdge {
  to: number;
  sea: boolean;
}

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
