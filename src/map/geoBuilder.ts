import { buildTaperedRiverPaths } from './cartography.ts';
import {
  DEFAULT_LAKE_LABELS,
  DEFAULT_REALMS,
  DEFAULT_SEA_LABELS,
} from './defaults.ts';
import {
  computePolyBounds,
  polyPtsD,
  smoothLandPolyD,
  smoothPolyD,
  smoothRiverD,
  WorldPoint,
  XYp,
} from './projection.ts';
import type {
  GeoCache,
  GeoDune,
  GeoEdgeLand,
  GeoEdgeSea,
  GeoHanSpot,
  GeoMountain,
  GeoPolygon,
  GeoRiver,
  MapRuntimeDeps,
} from './state.ts';

export interface BuiltGeometryResult {
  geo: GeoCache;
  minD: number[];
}

export function buildGeo(deps: MapRuntimeDeps): BuiltGeometryResult {
  const {
    C,
    SILK,
    SILK_CHAINS,
    HAN_SPOTS = [],
    DESERT_DUNES,
    RIVER_LABELS,
    LAND_E,
    SEA_E,
    BLACK_SEA,
    CASPIAN_SEA,
    MARMARA_SEA,
    PERSIAN_GULF,
    LAND_POLY,
    CYPRUS_POLY,
    AEGEAN_ISLS,
    TERR,
    RIVERS,
    lakes,
    MTN,
  } = deps;

  const P = (s: string) => new Path2D(s);
  const land = P(smoothLandPolyD(LAND_POLY));
  const seas: GeoPolygon[] = [BLACK_SEA, CASPIAN_SEA, MARMARA_SEA, PERSIAN_GULF].map((p) => ({
    path: P(smoothPolyD(p)),
    bounds: computePolyBounds(p, 24),
  }));
  const cyprus: GeoPolygon = {
    path: P(smoothPolyD(CYPRUS_POLY)),
    bounds: computePolyBounds(CYPRUS_POLY, 18),
  };
  const aegean: GeoPolygon[] = AEGEAN_ISLS.map((p) => ({
    path: P(smoothPolyD(p)),
    bounds: computePolyBounds(p, 16),
  }));
  const terrPoly: GeoPolygon[] = TERR.map((t) => ({
    path: t.isl ? P(smoothPolyD(t.pts)) : P(polyPtsD(t.pts)),
    bounds: computePolyBounds(t.pts, 18),
  }));
  const rivers: GeoRiver[] = RIVERS.map((r) => ({
    path: P(smoothRiverD(r)),
    segs: buildTaperedRiverPaths(r).map((d) => (d ? P(d) : null)),
    bounds: computePolyBounds(r, 18),
  }));
  const lakePolys: GeoPolygon[] = lakes.map((p) => ({
    path: P(smoothPolyD(p)),
    bounds: computePolyBounds(p, 14),
  }));
  const mtn: GeoMountain[] = MTN.map((m, i) => ({
    p: XYp(m[0], m[1]),
    sc: 0.86 + (i % 4) * 0.14,
  }));
  const dunes: GeoDune[] = DESERT_DUNES.map(([lo, la], i) => ({
    p: XYp(lo, la),
    sc: 0.85 + (i % 3) * 0.16,
  }));
  const xy: WorldPoint[] = C.map((_, i) => deps.XY(i));

  const cityByName = new Map<string, number>();
  for (let i = 0; i < C.length; i++) cityByName.set(C[i].n, i);

  const chains = SILK_CHAINS && SILK_CHAINS.length ? SILK_CHAINS : [SILK];
  const silkIdxSet = new Set<number>();
  const silkEdgeSet = new Set<string>();
  const silkPath = new Path2D();
  for (const chain of chains) {
    const idxChain: number[] = [];
    for (const name of chain) {
      const idx = cityByName.get(name);
      if (idx !== undefined && idx >= 0) idxChain.push(idx);
    }
    for (let i = 0; i < idxChain.length; i++) {
      const u = idxChain[i];
      silkIdxSet.add(u);
      const [ux, uy] = xy[u];
      if (i === 0) {
        silkPath.moveTo(ux, uy);
      } else {
        const prev = idxChain[i - 1];
        silkEdgeSet.add(Math.min(prev, u) + '-' + Math.max(prev, u));
        const lc = deps.landCtrl(prev, u);
        if (lc) silkPath.quadraticCurveTo(lc[0], lc[1], ux, uy);
        else silkPath.lineTo(ux, uy);
      }
    }
  }
  const silkIdx = [...silkIdxSet];
  const silk = silkIdx.map((i) => xy[i]);

  const hanSpots: GeoHanSpot[] = HAN_SPOTS.filter(
    ([a, b]) => a >= 0 && a < C.length && b >= 0 && b < C.length,
  ).map(([a, b]) => {
    const [ax, ay] = xy[a];
    const [bx, by] = xy[b];
    const lc = deps.landCtrl(a, b);
    const cx = lc ? lc[0] : (ax + bx) * 0.5;
    const cy = lc ? lc[1] : (ay + by) * 0.5;
    return {
      a,
      b,
      mx: 0.25 * ax + 0.5 * cx + 0.25 * bx,
      my: 0.25 * ay + 0.5 * cy + 0.25 * by,
      ang: Math.atan2(by - ay, bx - ax),
    };
  });

  const landE: GeoEdgeLand[] = LAND_E.map(([a, b]) => {
    const [x1, y1] = xy[a];
    const [x2, y2] = xy[b];
    const lc = deps.landCtrl(a, b);
    const pad = 28;
    const minX = Math.min(x1, x2, lc ? lc[0] : x1) - pad;
    const minY = Math.min(y1, y2, lc ? lc[1] : y1) - pad;
    const maxX = Math.max(x1, x2, lc ? lc[0] : x1) + pad;
    const maxY = Math.max(y1, y2, lc ? lc[1] : y1) + pad;
    const k = Math.min(a, b) + '-' + Math.max(a, b);
    return {
      a,
      b,
      lc,
      k,
      isSilk: silkEdgeSet.has(k),
      bounds: [minX, minY, maxX, maxY],
    };
  });

  const seaE: GeoEdgeSea[] = SEA_E.map(([a, b]) => {
    const [x1, y1] = xy[a];
    const [x2, y2] = xy[b];
    const [cx, cy] = deps.seaCurveCtrl(a, b);
    const pad = 28;
    return {
      a,
      b,
      cx,
      cy,
      k: Math.min(a, b) + '-' + Math.max(a, b),
      bounds: [
        Math.min(x1, x2, cx) - pad,
        Math.min(y1, y2, cy) - pad,
        Math.max(x1, x2, cx) + pad,
        Math.max(y1, y2, cy) + pad,
      ],
    };
  });

  const realmSource = deps.REALMS ?? DEFAULT_REALMS;
  const seaLabelSource = deps.SEA_LABELS ?? DEFAULT_SEA_LABELS;
  const lakeLabelSource = deps.LAKE_LABELS ?? DEFAULT_LAKE_LABELS;

  const realm = realmSource.map(([t, lo, la, st, curve]) => ({
    t,
    p: XYp(lo, la),
    st,
    curve,
  }));
  const seaLbl = seaLabelSource.map(([t, lo, la, rot, curve]) => ({
    t,
    p: XYp(lo, la),
    rot,
    curve,
  }));
  const lakeLbl = lakeLabelSource.map(([t, lo, la]) => ({
    t,
    p: XYp(lo, la),
    rot: 0,
  }));
  const riverLbl = RIVER_LABELS.map(([t, lo, la, rot]) => ({
    t: String(t),
    p: XYp(Number(lo), Number(la)),
    rot: Number(rot),
  }));

  const minD: number[] = new Array(C.length);
  for (let i = 0; i < C.length; i++) {
    let m = 1e9;
    for (let j = 0; j < C.length; j++) {
      if (i !== j) {
        const d = Math.hypot(xy[i][0] - xy[j][0], xy[i][1] - xy[j][1]);
        if (d < m) m = d;
      }
    }
    minD[i] = m;
  }

  return {
    geo: {
      land,
      seas,
      cyprus,
      aegean,
      terrPoly,
      rivers,
      lakes: lakePolys,
      mtn,
      dunes,
      xy,
      silkIdx,
      silk,
      silkEdgeSet,
      silkPath,
      hanSpots,
      landE,
      seaE,
      realm,
      seaLbl,
      lakeLbl,
      riverLbl,
    },
    minD,
  };
}
