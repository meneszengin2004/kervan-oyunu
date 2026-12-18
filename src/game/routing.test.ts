import assert from "node:assert/strict";
import test from "node:test";
import { findShortestRoute, type RouteEdge } from "./routing.ts";

test("findShortestRoute finds shortest land path and preserves total seconds", () => {
  const graph: RouteEdge[][] = [
    [{ to: 1, sea: false }, { to: 2, sea: false }],
    [{ to: 3, sea: false }],
    [{ to: 3, sea: false }],
    [],
  ];
  const weights: Record<string, number> = {
    "0-1": 10,
    "1-3": 12,
    "0-2": 8,
    "2-3": 20,
  };

  const res = findShortestRoute({
    nodeCount: 4,
    from: 0,
    to: 3,
    neighbors: (u) => graph[u],
    edgeCost: (u, ed) => {
      const secs = weights[`${u}-${ed.to}`];
      return { weight: secs, seconds: secs };
    },
  });

  assert.deepEqual(res, { path: [0, 1, 3], seconds: 22, hasSea: false });
});

test("findShortestRoute marks hasSea only when a sea edge is part of the chosen path", () => {
  const graph: RouteEdge[][] = [
    [{ to: 1, sea: false }, { to: 2, sea: true }],
    [{ to: 3, sea: false }],
    [{ to: 3, sea: true }],
    [],
  ];
  const costs: Record<string, number> = {
    "0-1": 25,
    "1-3": 25,
    "0-2": 9,
    "2-3": 11,
  };

  const seaPreferred = findShortestRoute({
    nodeCount: 4,
    from: 0,
    to: 3,
    neighbors: (u) => graph[u],
    edgeCost: (u, ed) => ({ weight: costs[`${u}-${ed.to}`], seconds: costs[`${u}-${ed.to}`] }),
  });
  assert.deepEqual(seaPreferred, { path: [0, 2, 3], seconds: 20, hasSea: true });

  const landOnly = findShortestRoute({
    nodeCount: 4,
    from: 0,
    to: 3,
    neighbors: (u) => graph[u],
    allowEdge: (_u, ed) => !ed.sea,
    edgeCost: (u, ed) => ({ weight: costs[`${u}-${ed.to}`], seconds: costs[`${u}-${ed.to}`] }),
  });
  assert.deepEqual(landOnly, { path: [0, 1, 3], seconds: 50, hasSea: false });
});

test("findShortestRoute handles war-edge weighting and avoidance via higher weights or allowEdge", () => {
  // Path 0 -> 1 -> 3 is shortest in seconds (10 + 10 = 20s) but crosses a war zone (edge 1->3)
  // Path 0 -> 2 -> 3 is slightly slower (14 + 14 = 28s) and peaceful
  const graph: RouteEdge[][] = [
    [{ to: 1, sea: false }, { to: 2, sea: false }],
    [{ to: 3, sea: false }],
    [{ to: 3, sea: false }],
    [],
  ];
  const secs: Record<string, number> = { "0-1": 10, "1-3": 10, "0-2": 14, "2-3": 14 };
  const warEdges = new Set(["1-3"]);

  const safeWeighted = findShortestRoute({
    nodeCount: 4,
    from: 0,
    to: 3,
    neighbors: (u) => graph[u],
    edgeCost: (u, ed) => {
      const s = secs[`${u}-${ed.to}`];
      const warPenalty = warEdges.has(`${u}-${ed.to}`) ? 50 : 0;
      return { weight: s + warPenalty, seconds: s };
    },
  });
  assert.deepEqual(safeWeighted, { path: [0, 2, 3], seconds: 28, hasSea: false });

  const embargoBlocked = findShortestRoute({
    nodeCount: 4,
    from: 0,
    to: 3,
    neighbors: (u) => graph[u],
    allowEdge: (u, ed) => !warEdges.has(`${u}-${ed.to}`),
    edgeCost: (u, ed) => {
      const s = secs[`${u}-${ed.to}`];
      return { weight: s, seconds: s };
    },
  });
  assert.deepEqual(embargoBlocked, { path: [0, 2, 3], seconds: 28, hasSea: false });
});

test("findShortestRoute returns null for disconnected graphs, invalid inputs, and skips negative/NaN edges", () => {
  const graph: RouteEdge[][] = [
    [{ to: 1, sea: false }],
    [],
    [{ to: 3, sea: false }],
    [],
  ];

  // Disconnected
  assert.equal(
    findShortestRoute({
      nodeCount: 4,
      from: 0,
      to: 3,
      neighbors: (u) => graph[u],
      edgeCost: () => ({ weight: 5, seconds: 5 }),
    }),
    null,
  );

  // Same node
  assert.deepEqual(
    findShortestRoute({
      nodeCount: 4,
      from: 2,
      to: 2,
      neighbors: (u) => graph[u],
      edgeCost: () => ({ weight: 5, seconds: 5 }),
    }),
    { path: [2], seconds: 0, hasSea: false },
  );

  // Invalid indices / nodeCount
  assert.equal(
    findShortestRoute({
      nodeCount: 0,
      from: 0,
      to: 0,
      neighbors: () => [],
      edgeCost: () => ({ weight: 1, seconds: 1 }),
    }),
    null,
  );
  assert.equal(
    findShortestRoute({
      nodeCount: 4,
      from: -1,
      to: 1,
      neighbors: (u) => graph[u],
      edgeCost: () => ({ weight: 1, seconds: 1 }),
    }),
    null,
  );
  assert.equal(
    findShortestRoute({
      nodeCount: 4,
      from: 0,
      to: 99,
      neighbors: (u) => graph[u],
      edgeCost: () => ({ weight: 1, seconds: 1 }),
    }),
    null,
  );

  // Negative or non-finite edge weights are ignored rather than corrupting Dijkstra
  const badWeightGraph: RouteEdge[][] = [
    [{ to: 1, sea: false }, { to: 2, sea: false }],
    [{ to: 3, sea: false }],
    [{ to: 3, sea: false }],
    [],
  ];
  const validBypass = findShortestRoute({
    nodeCount: 4,
    from: 0,
    to: 3,
    neighbors: (u) => badWeightGraph[u],
    edgeCost: (u, ed) => {
      if (u === 0 && ed.to === 1) return { weight: -5, seconds: 1 };
      if (u === 1 && ed.to === 3) return { weight: Number.NaN, seconds: 1 };
      return { weight: 10, seconds: 10 };
    },
  });
  assert.deepEqual(validBypass, { path: [0, 2, 3], seconds: 20, hasSea: false });
});
