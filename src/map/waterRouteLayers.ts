import { Bounds, boundsIntersect, clamp, MAP_H } from './projection.ts';
import { MG } from './state.ts';
import type { LayerContext } from './terrainLayers.ts';

const TAU = Math.PI * 2;

export function drawInternalSeas(
  lc: LayerContext,
  runStep: (name: string, fn: () => void) => void,
): void {
  const { x, P, g, theme, px, pxW, pxH, viewBounds, profile, wavePat } = lc;
  const internalSeaGrad = x.createLinearGradient(0, 0, 0, MAP_H);
  internalSeaGrad.addColorStop(0, P.seaTop);
  internalSeaGrad.addColorStop(0.5, P.seaMid);
  internalSeaGrad.addColorStop(1, P.seaBot);
  for (const q of g.seas) {
    if (!boundsIntersect(viewBounds, q.bounds)) continue;
    runStep('internal-sea', () => {
      x.save();
      try {
        x.clip(q.path);
        x.fillStyle = internalSeaGrad;
        x.fill(q.path);

        if (wavePat) {
          x.save();
          try {
            const waveMult =
              profile.bathymetryMode === 'mini' ? 0.45 : clamp(lc.s * 2.1, 0.72, 1.32);
            const wsScaleX = lc.rx * waveMult;
            const wsScaleY = lc.ry * waveMult;
            const invSX = 1 / wsScaleX;
            const invSY = 1 / wsScaleY;
            const tx = lc.ox * lc.rx;
            const ty = lc.oy * lc.ry;
            x.setTransform(wsScaleX, 0, 0, wsScaleY, tx, ty);
            x.globalAlpha = theme === 'dark' ? 0.34 : 0.42;
            x.fillStyle = wavePat;
            x.fillRect(-tx * invSX - 2, -ty * invSY - 2, pxW * invSX + 4, pxH * invSY + 4);
          } finally {
            x.restore();
          }
        }

        x.strokeStyle = P.bathy1;
        x.lineWidth = px(28);
        x.stroke(q.path);
        x.strokeStyle = P.bathy2;
        x.lineWidth = px(16);
        x.stroke(q.path);
        x.strokeStyle = P.bathy3;
        x.lineWidth = px(8);
        x.stroke(q.path);
        if (profile.showSeaWavesAndRipples) {
          x.strokeStyle = P.ripple;
          x.lineWidth = px(4.8);
          x.setLineDash([px(9), px(4.5)]);
          x.stroke(q.path);
          x.setLineDash([]);
        }
      } finally {
        x.restore();
      }

      if (profile.showStipple) {
        x.save();
        try {
          x.strokeStyle = P.coastStipple;
          x.lineWidth = px(3.4);
          x.globalAlpha = 0.45;
          x.setLineDash([px(0.9), px(2.5)]);
          x.stroke(q.path);
        } finally {
          x.restore();
        }
      }

      x.strokeStyle = P.coast;
      x.lineWidth = px(1.55);
      x.stroke(q.path);
    });
  }
}

export function drawIslands(lc: LayerContext): void {
  const { x, P, g, deps, px, viewBounds, profile, landGrad, geoM, fillFor, opFor } = lc;
  const drawIsl = (path: Path2D, bounds: Bounds, st: string) => {
    if (!boundsIntersect(viewBounds, bounds)) return;
    x.fillStyle = landGrad;
    x.fill(path);
    if (!geoM) {
      x.globalAlpha = opFor(st);
      x.fillStyle = fillFor(st);
      x.fill(path);
      if (profile.showIslandTintBand) {
        x.save();
        try {
          x.clip(path);
          x.strokeStyle = fillFor(st);
          x.globalAlpha = 0.25;
          x.lineWidth = px(6);
          x.stroke(path);
        } finally {
          x.restore();
        }
      }
      x.globalAlpha = 1;
    }
    x.strokeStyle = P.coast;
    x.lineWidth = px(1.4);
    x.stroke(path);
  };

  const hasTerrCyprus = deps.TERR.some((t) => t.isl && t.st === 'cyprus');
  if (!hasTerrCyprus) {
    drawIsl(g.cyprus.path, g.cyprus.bounds, 'cyprus');
  }
  for (let i = 0; i < deps.TERR.length; i++) {
    const t = deps.TERR[i];
    if (t.isl) drawIsl(g.terrPoly[i].path, g.terrPoly[i].bounds, t.st);
  }
  for (const q of g.aegean) {
    if (!boundsIntersect(viewBounds, q.bounds)) continue;
    x.fillStyle = landGrad;
    x.fill(q.path);
    x.strokeStyle = P.coast;
    x.lineWidth = px(1.1);
    x.stroke(q.path);
  }
}

export function drawRiversAndLakes(lc: LayerContext): void {
  const { x, P, g, px, viewBounds, profile, geoM } = lc;
  x.lineCap = 'round';
  x.lineJoin = 'round';
  const glowW = geoM ? [2.9, 4.1, 5.3] : [2.1, 3.1, 4.1];
  const inkW = geoM ? [1.25, 2.0, 2.85] : [0.95, 1.5, 2.2];
  for (const r of g.rivers) {
    if (!boundsIntersect(viewBounds, r.bounds)) continue;
    const segs = r.segs;
    for (let si = 0; si < 3; si++) {
      const seg = segs[si];
      if (!seg) continue;
      x.strokeStyle = P.riverGlow;
      x.lineWidth = px(glowW[si]);
      x.stroke(seg);
    }
    for (let si = 0; si < 3; si++) {
      const seg = segs[si];
      if (!seg) continue;
      x.strokeStyle = P.river;
      x.lineWidth = px(inkW[si]);
      x.stroke(seg);
    }
  }
  for (const l of g.lakes) {
    if (!boundsIntersect(viewBounds, l.bounds)) continue;
    x.fillStyle = P.lake;
    x.fill(l.path);
    if (profile.showLakeRipple) {
      x.save();
      try {
        x.clip(l.path);
        x.strokeStyle = P.ripple;
        x.lineWidth = px(3.2);
        x.stroke(l.path);
      } finally {
        x.restore();
      }
    }
    x.strokeStyle = P.lakeLine;
    x.lineWidth = px(1.15);
    x.stroke(l.path);
  }
}

export function drawSilkRoad(lc: LayerContext): void {
  const { x, P, g, px } = lc;
  x.lineCap = 'round';
  x.lineJoin = 'round';
  x.strokeStyle = P.silkAura;
  x.lineWidth = px(6.2);
  x.stroke(g.silkPath);
  x.strokeStyle = P.silkCase;
  x.lineWidth = px(3.4);
  x.stroke(g.silkPath);
  x.strokeStyle = P.silkGold;
  x.lineWidth = px(2.1);
  x.stroke(g.silkPath);
  x.strokeStyle = P.silkBraid;
  x.lineWidth = px(1.25);
  x.setLineDash([px(3.5), px(3.5)]);
  x.stroke(g.silkPath);
}

export function drawRoads(lc: LayerContext): void {
  const { x, P, g, deps, theme, mg, px, viewBounds } = lc;
  const dng = mg === MG.DANGER;
  const econ = mg === MG.ECONOMY;
  const S = deps.getState();
  const dk = theme === 'dark';
  const riskCol = (r: number) => (r >= 0.22 ? '#b23a2a' : r >= 0.12 ? '#c98a2a' : '#4f8a5e');

  for (const e of g.landE) {
    if (!boundsIntersect(viewBounds, e.bounds)) continue;
    if (!dng && !econ && e.isSilk) continue;
    const [x1, y1] = g.xy[e.a];
    const [x2, y2] = g.xy[e.b];
    if (dng) {
      const r = deps.edgeRisk(e.a, e.b);
      const war = deps.isWarEdge(e.a, e.b);
      x.strokeStyle = war ? '#a8281c' : riskCol(r);
      x.globalAlpha = war || r >= 0.22 ? 0.95 : 0.8;
      x.lineWidth = px(war || r >= 0.22 ? 3 : 2.2);
      x.setLineDash(war ? [px(8), px(3)] : [px(5), px(4)]);
      x.beginPath();
      x.moveTo(x1, y1);
      if (e.lc) x.quadraticCurveTo(e.lc[0], e.lc[1], x2, y2);
      else x.lineTo(x2, y2);
      x.stroke();
    } else if (econ) {
      const volScore =
        deps.lv(e.a) +
        deps.lv(e.b) +
        ((S.ks?.[e.a] || 0) + (S.ks?.[e.b] || 0)) * 1.4 +
        (e.isSilk ? 2 : 0) +
        (((S.vol?.[e.a] || 0) + (S.vol?.[e.b] || 0)) / 90);
      if (volScore >= 1.5) {
        x.beginPath();
        x.moveTo(x1, y1);
        if (e.lc) x.quadraticCurveTo(e.lc[0], e.lc[1], x2, y2);
        else x.lineTo(x2, y2);
        x.setLineDash([]);
        x.strokeStyle = dk ? 'rgba(84,184,132,.24)' : 'rgba(42,138,94,.20)';
        x.globalAlpha = clamp(0.45 + volScore * 0.08, 0.45, 0.92);
        x.lineWidth = px(clamp(2.8 + volScore * 0.55, 3.0, 6.8));
        x.stroke();
        x.strokeStyle = volScore >= 4.5 ? '#e5b84b' : dk ? '#5ec290' : '#2d7a56';
        x.globalAlpha = clamp(0.55 + volScore * 0.08, 0.55, 0.96);
        x.lineWidth = px(clamp(1.5 + volScore * 0.3, 1.6, 3.6));
        x.stroke();
      } else if (!e.isSilk) {
        x.beginPath();
        x.moveTo(x1, y1);
        if (e.lc) x.quadraticCurveTo(e.lc[0], e.lc[1], x2, y2);
        else x.lineTo(x2, y2);
        x.strokeStyle = P.roadL;
        x.globalAlpha = 0.55;
        x.lineWidth = px(1.0);
        x.setLineDash([px(4), px(4)]);
        x.stroke();
      }
    } else {
      x.beginPath();
      x.moveTo(x1, y1);
      if (e.lc) x.quadraticCurveTo(e.lc[0], e.lc[1], x2, y2);
      else x.lineTo(x2, y2);
      x.strokeStyle = P.roadCase;
      x.globalAlpha = 0.75;
      x.lineWidth = px(2.3);
      x.setLineDash([]);
      x.stroke();
      x.strokeStyle = P.roadL;
      x.globalAlpha = 1;
      x.lineWidth = px(1.2);
      x.setLineDash([px(4.2), px(3.8)]);
      x.stroke();
    }
  }

  for (const e of g.seaE) {
    if (!boundsIntersect(viewBounds, e.bounds)) continue;
    const [x1, y1] = g.xy[e.a];
    const [x2, y2] = g.xy[e.b];
    if (dng) {
      const r = deps.edgeRisk(e.a, e.b);
      const war = deps.isWarEdge(e.a, e.b);
      x.strokeStyle = war || r >= 0.22 ? '#b23a2a' : r >= 0.12 ? '#c98a2a' : '#4f8a5e';
      x.globalAlpha = 0.9;
      x.lineWidth = px(war || r >= 0.22 ? 3 : 2.2);
      x.setLineDash([px(3.5), px(4.5)]);
    } else if (econ) {
      const seaVol =
        deps.lv(e.a) + deps.lv(e.b) + ((S.ports?.[e.a] || 0) + (S.ports?.[e.b] || 0)) * 1.5;
      x.strokeStyle = seaVol >= 2 ? (dk ? '#76d4dc' : '#0b7a84') : P.roadS;
      x.globalAlpha = seaVol >= 2 ? 0.92 : 0.62;
      x.lineWidth = px(seaVol >= 2 ? clamp(1.8 + seaVol * 0.35, 2.0, 3.6) : 1.1);
      x.setLineDash([px(7.5), px(3.2), px(1.2), px(3.2)]);
    } else {
      x.strokeStyle = P.roadS;
      x.globalAlpha = 0.92;
      x.lineWidth = px(1.25);
      x.setLineDash([px(7.5), px(3.2), px(1.2), px(3.2)]);
    }
    x.beginPath();
    x.moveTo(x1, y1);
    x.quadraticCurveTo(e.cx, e.cy, x2, y2);
    x.stroke();
  }
  x.setLineDash([]);
  x.globalAlpha = 1;
}

export function drawHanSpots(lc: LayerContext): void {
  const { x, P, g, theme, s, px, viewBounds } = lc;
  const dk = theme === 'dark';
  const hs = clamp(s * 4.4, 0.55, 0.95);
  for (const hSpot of g.hanSpots) {
    const { mx, my, ang } = hSpot;
    if (
      mx < viewBounds[0] - 20 ||
      mx > viewBounds[2] + 20 ||
      my < viewBounds[1] - 20 ||
      my > viewBounds[3] + 20
    ) {
      continue;
    }
    const u = hs / s;
    x.save();
    try {
      x.translate(mx, my);
      x.rotate(ang);
      x.scale(u, u);
      x.fillStyle = dk ? '#261f14' : '#f9efd4';
      x.strokeStyle = P.silkGold;
      x.lineWidth = px(1.2) / u;
      x.beginPath();
      x.moveTo(0, -4.6);
      x.lineTo(4.6, 0);
      x.lineTo(0, 4.6);
      x.lineTo(-4.6, 0);
      x.closePath();
      x.fill();
      x.stroke();
      x.fillStyle = dk ? '#e5b858' : '#8a5216';
      x.beginPath();
      x.arc(0, 0, 1.5, 0, TAU);
      x.fill();
    } finally {
      x.restore();
    }
  }
}

export function drawMountains(lc: LayerContext): void {
  const { x, P, g, s, px, viewBounds, geoM } = lc;
  const ms = clamp(s * 5.2, 0.52, 0.96) * (geoM ? 1.32 : 1);
  for (const m of g.mtn) {
    const [mx, my] = m.p;
    if (
      mx < viewBounds[0] - 32 ||
      mx > viewBounds[2] + 32 ||
      my < viewBounds[1] - 32 ||
      my > viewBounds[3] + 32
    ) {
      continue;
    }
    const u = (m.sc * ms) / s;
    x.save();
    try {
      x.translate(mx, my);
      x.scale(u, u);
      x.fillStyle = P.mtnShadow;
      x.beginPath();
      x.ellipse(1.2, 5.4, 9.6, 2.2, 0, 0, TAU);
      x.fill();

      x.globalAlpha = 0.85;
      x.fillStyle = P.mtnA;
      x.beginPath();
      x.moveTo(-9.5, 5);
      x.lineTo(0, -7.6);
      x.lineTo(1.2, 5);
      x.closePath();
      x.fill();

      x.fillStyle = P.mtnB;
      x.globalAlpha = 0.72;
      x.beginPath();
      x.moveTo(0, -7.6);
      x.lineTo(9.5, 5);
      x.lineTo(1.0, 5);
      x.closePath();
      x.fill();

      x.globalAlpha = 0.85;
      x.strokeStyle = P.mtnHachure;
      x.lineWidth = px(0.85) / u;
      x.beginPath();
      x.moveTo(0.8, -4.5);
      x.lineTo(3.6, 4.6);
      x.moveTo(2.4, -1.6);
      x.lineTo(5.6, 4.6);
      x.moveTo(4.2, 1.0);
      x.lineTo(7.4, 4.6);
      x.stroke();

      x.globalAlpha = 0.9;
      x.strokeStyle = P.mtnLine;
      x.lineWidth = px(1.1) / u;
      x.beginPath();
      x.moveTo(-9.5, 5);
      x.lineTo(0, -7.6);
      x.lineTo(9.5, 5);
      x.moveTo(0, -7.6);
      x.lineTo(1.0, 5);
      x.stroke();
    } finally {
      x.restore();
    }
  }
}
