import assert from "node:assert/strict";
import test from "node:test";
import {
  chainMultiStopRoute,
  compareRouteProfiles,
  findShortestRoute,
  type RouteEdge,
} from "./routing.ts";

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

test("chainMultiStopRoute chains up to 3 unique stops and aggregates days, km, risk, passes, tolls, and profit", () => {
  const legsMap: Record<string, { path: number[]; secs: number; risk: number; hasSea: boolean }> = {
    "0-1": { path: [0, 1], secs: 24, risk: 0.1, hasSea: false },
    "1-2": { path: [1, 4, 2], secs: 48, risk: 0.2, hasSea: true },
    "2-3": { path: [2, 3], secs: 24, risk: 0.15, hasSea: false },
  };
  const summary = chainMultiStopRoute({
    from: 0,
    waypoints: [0, 1, 1, 2, 3, 5],
    secsPerDay: 24,
    findLeg: (a, b) => legsMap[`${a}-${b}`] || { path: [a], secs: Infinity, risk: 0.65, hasSea: false },
    edgeKm: (a, b) => (a === 1 && b === 4 ? 120 : 80),
    edgePass: (a, b) => (a === 0 && b === 1 ? { name: "Kilikya Kapıları", tollPct: 0.05 } : null),
    edgeToll: (a, b) => (a === 4 && b === 2 ? 28 : 12),
    legProfit: (a, b) => (a === 0 && b === 1 ? 100 : a === 1 && b === 2 ? 180 : 60),
  });

  assert.equal(summary.reachable, true);
  assert.deepEqual(summary.waypoints, [1, 2, 3], "Origin/duplicates stripped and capped at 3 stops");
  assert.deepEqual(summary.path, [0, 1, 4, 2, 3]);
  assert.equal(summary.totalSecs, 96);
  assert.equal(summary.totalDays, 4);
  assert.equal(summary.totalKm, 360);
  assert.equal(summary.hasSea, true);
  assert.deepEqual(summary.passes, ["Kilikya Kapıları"]);
  assert.equal(summary.totalTollCost, 64);
  assert.equal(summary.estimatedProfit, 340);
  assert.ok(summary.combinedRisk > 0.3 && summary.combinedRisk <= 0.65);

  const bad = chainMultiStopRoute({
    from: 0,
    waypoints: [9],
    findLeg: () => ({ path: [0], secs: Infinity, risk: 0.65, hasSea: false }),
    edgeKm: () => 0,
    edgePass: () => null,
    edgeToll: () => 0,
  });
  assert.equal(bad.reachable, false);
  assert.equal(bad.totalSecs, Infinity);
});

test("compareRouteProfiles compares En Hızlı, En Güvenli, and En Ucuz with Turkish delta labels", () => {
  const byMode = {
    fast: { path: [0, 1, 3], secs: 20, risk: 0.3, hasSea: false },
    safe: { path: [0, 2, 3], secs: 28, risk: 0.14, hasSea: false },
    cheap: { path: [0, 4, 3], secs: 32, risk: 0.22, hasSea: true },
  };
  const opts = compareRouteProfiles({
    from: 0,
    to: 3,
    findByMode: (_a, _b, m) => byMode[m],
    edgeToll: (a, b) => (a === 0 && b === 1 ? 30 : a === 0 && b === 4 ? 5 : 10),
  });

  assert.equal(opts.length, 3);
  assert.equal(opts[0].label, "En Hızlı");
  assert.equal(opts[0].deltaLabel, "Referans");
  assert.equal(opts[1].label, "En Güvenli");
  assert.equal(opts[1].deltaLabel, "-16% risk");
  assert.equal(opts[2].label, "En Ucuz");
  assert.equal(opts[2].deltaLabel, "-25 🪙");

  const sameOpts = compareRouteProfiles({
    from: 0,
    to: 3,
    findByMode: () => byMode.fast,
    edgeToll: () => 10,
  });
  assert.equal(sameOpts[1].isSameAsFast, true);
  assert.equal(sameOpts[1].deltaLabel, "Aynı rota");
  assert.equal(sameOpts[2].isSameAsFast, true);
  assert.equal(sameOpts[2].deltaLabel, "Aynı rota");
});

