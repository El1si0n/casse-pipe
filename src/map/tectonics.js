/**
 * Rôle : Primitives de forme par archétype : lobes continentaux, golfes/fjords et arcs (vieux massifs érodés, la tectonique active vient de plates.js).
 * Exports : buildTectonicPrimitives.
 * Dépendances : src/map/tectonics-rugged.js, det-math.js.
 */

import * as DMath from '../core/det-math.js';
import { buildArchipelagoPrimitives, buildFjordsPrimitives } from './tectonics-rugged.js';

function pushBentRidge(pushMountainArc, x1, y1, x2, y2, bendAmt, w, h) {
  const mx = (x1 + x2) * 0.5 - (y2 - y1) * bendAmt;
  const my = (y1 + y2) * 0.5 + (x2 - x1) * bendAmt;
  pushMountainArc(x1, y1, mx, my, w, h);
  pushMountainArc(mx, my, x2, y2, w * 0.94, h * 0.96);
}

function buildContinentsPrimitives(aspect, rng, pushLobe, pushMountainArc, pushTrench, pushKinked) {
  const numCont = rng() < 0.55 ? 2 : 3;
  const baseAngle = rng() * Math.PI * 2;
  const centers = [];

  for (let c = 0; c < numCont; c++) {
    const ang = baseAngle + (c / numCont) * Math.PI * 2 + (rng() - 0.5) * 0.3;
    const rad = numCont === 2 ? 0.22 : 0.255;
    const cx = 0.5 + DMath.cos(ang) * rad * 1.12;
    const cy = 0.5 + DMath.sin(ang) * rad * 0.86;
    const scale = numCont === 2 ? 1.0 : 0.79;
    const spineAng = ang + Math.PI * 0.5 + (rng() - 0.5) * 0.95;
    const bend = (rng() < 0.5 ? -1 : 1) * (0.38 + rng() * 0.55);
    centers.push({ x: cx, y: cy, ang, spineAng, scale });

    // Asymmetrical bent continental craton (2 angled elongated plates)
    const off = 0.085 * scale;
    const xA = cx - DMath.cos(spineAng) * off * 0.7;
    const yA = cy - DMath.sin(spineAng) * off * 0.7;
    const xB = cx + DMath.cos(spineAng + bend * 0.45) * off * 0.85;
    const yB = cy + DMath.sin(spineAng + bend * 0.45) * off * 0.85;
    pushLobe(xA, yA, (0.2 + rng() * 0.045) * scale, (0.145 + rng() * 0.035) * scale, spineAng, 1.0);
    pushLobe(xB, yB, (0.18 + rng() * 0.045) * scale, (0.13 + rng() * 0.035) * scale, spineAng + bend, 0.94);

    // 2 projecting continental peninsulas (Iberia/Italy/Korea style)
    for (let p = 0; p < 2; p++) {
      const pSide = p === 0 ? 1 : -1;
      const pAng = spineAng + pSide * (0.7 + rng() * 0.75);
      const pDist = (0.12 + rng() * 0.05) * scale;
      pushLobe(
        cx + DMath.cos(pAng) * pDist,
        cy + DMath.sin(pAng) * pDist,
        (0.11 + rng() * 0.04) * scale,
        (0.055 + rng() * 0.025) * scale,
        pAng + (rng() - 0.5) * 0.45,
        0.86 + rng() * 0.06
      );
    }

    // 2 incised gulfs / coastal bays biting into continental flanks
    const gulfCount = numCont === 2 ? 3 : 2;
    for (let g = 0; g < gulfCount; g++) {
      const gAng = spineAng + (g % 2 === 0 ? 1 : -1) * (Math.PI * 0.5 + (rng() - 0.5) * 0.7) + g * 0.55;
      const gx1 = cx + DMath.cos(gAng) * 0.25 * scale;
      const gy1 = cy + DMath.sin(gAng) * 0.22 * scale;
      const dir = DMath.atan2(cy - gy1, cx - gx1) + (rng() - 0.5) * 0.4;
      pushKinked({
        x: gx1,
        y: gy1,
        angle: dir,
        length: (0.14 + rng() * 0.08) * scale,
        segments: 2,
        width: (0.032 + rng() * 0.015) * scale,
        depth: 0.64 + rng() * 0.14,
        branches: g === 0 ? 1 : 0,
      });
    }

    // Curved 2-segment alpine mountain chain along the continental backbone
    const mLen = (0.14 + rng() * 0.06) * scale;
    pushBentRidge(
      pushMountainArc,
      xA - DMath.cos(spineAng) * mLen * 0.45,
      yA - DMath.sin(spineAng) * mLen * 0.45,
      xB + DMath.cos(spineAng + bend) * mLen * 0.55,
      yB + DMath.sin(spineAng + bend) * mLen * 0.55,
      (rng() < 0.5 ? -1 : 1) * (0.14 + rng() * 0.16),
      (0.038 + rng() * 0.016) * scale,
      0.38 + rng() * 0.1
    );

    // 2 offshore continental islands (Britain/Sicily/Madagascar style)
    for (let s = 0; s < 2; s++) {
      const sAng = spineAng + (s === 0 ? 0.3 : Math.PI + 0.3) + (rng() - 0.5) * 0.9;
      const sDist = (0.25 + rng() * 0.07) * scale;
      const sx = Math.max(0.16, Math.min(0.84, cx + DMath.cos(sAng) * sDist));
      const sy = Math.max(0.17, Math.min(0.83, cy + DMath.sin(sAng) * sDist));
      const sr = (0.036 + rng() * 0.024) * scale;
      pushLobe(sx, sy, sr * (1.45 + rng() * 0.5), sr * (0.5 + rng() * 0.22), sAng + Math.PI * 0.45, 0.84);
    }
  }

  // Ensure clean navigable intercontinental channels separating every continent
  if (numCont === 2) {
    const midX = (centers[0].x + centers[1].x) * 0.5;
    const midY = (centers[0].y + centers[1].y) * 0.5;
    const perp = DMath.atan2(centers[1].y - centers[0].y, centers[1].x - centers[0].x) + Math.PI * 0.5;
    pushKinked({
      x: midX - DMath.cos(perp) * 0.34,
      y: midY - DMath.sin(perp) * 0.3,
      angle: perp + (rng() - 0.5) * 0.25,
      length: 0.66,
      segments: 3,
      width: 0.036 + rng() * 0.01,
      depth: 0.72,
      branches: 0,
    });
  } else {
    for (let c = 0; c < 3; c++) {
      const a = centers[c];
      const b = centers[(c + 1) % 3];
      const dir = DMath.atan2((a.y + b.y) * 0.5 - 0.5, (a.x + b.x) * 0.5 - 0.5);
      pushKinked({
        x: 0.5,
        y: 0.5,
        angle: dir + (rng() - 0.5) * 0.2,
        length: 0.42,
        segments: 2,
        width: 0.036 + rng() * 0.01,
        depth: 0.78,
        branches: 0,
      });
    }
  }
}

function buildPangeaPrimitives(aspect, rng, pushLobe, pushMountainArc, pushTrench, pushKinked) {
  const tilt = (rng() - 0.5) * 0.55;
  const cosT = DMath.cos(tilt);
  const sinT = DMath.sin(tilt);
  const rot = (u, v) => [0.5 + u * cosT - v * sinT, 0.5 + u * sinT + v * cosT];

  // Sweeping asymmetrical supercontinent craton + regional sub-plates
  const blocks = [
    { u: -0.04, v: 0.01, rx: 0.27, ry: 0.2, dA: 0.12, str: 1.0 },
    { u: -0.22, v: 0.06, rx: 0.2, ry: 0.135, dA: 0.42, str: 0.94 },
    { u: 0.21, v: -0.05, rx: 0.21, ry: 0.14, dA: -0.36, str: 0.95 },
    { u: -0.14, v: -0.16, rx: 0.18, ry: 0.11, dA: -0.45, str: 0.9 },
    { u: 0.15, v: 0.16, rx: 0.19, ry: 0.11, dA: 0.48, str: 0.91 },
    { u: 0.02, v: -0.19, rx: 0.15, ry: 0.095, dA: 0.25, str: 0.88 },
    { u: -0.17, v: 0.18, rx: 0.14, ry: 0.085, dA: -0.58, str: 0.86 },
  ];

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const [px, py] = rot(b.u + (rng() - 0.5) * 0.04, b.v + (rng() - 0.5) * 0.04);
    pushLobe(
      px, py,
      b.rx * (0.9 + rng() * 0.2), b.ry * (0.86 + rng() * 0.22),
      tilt + b.dA + (rng() - 0.5) * 0.28, b.str
    );
  }

  // Grand signature Tethys / Mediterranean gulf carving deeply into one side of Pangaea
  const tethysSide = rng() < 0.5 ? 1 : -1;
  const tethysAng = tilt + (tethysSide > 0 ? 0.12 : Math.PI + 0.12) + (rng() - 0.5) * 0.45;
  const tx = 0.5 + DMath.cos(tethysAng) * 0.41;
  const ty = 0.5 + DMath.sin(tethysAng) * 0.34;
  pushKinked({
    x: tx,
    y: ty,
    angle: DMath.atan2(0.5 - ty, 0.5 - tx) + (rng() - 0.5) * 0.28,
    length: 0.32 + rng() * 0.07,
    segments: 3,
    width: 0.048 + rng() * 0.014,
    depth: 0.82,
    branches: 2,
  });

  // 4 secondary coastal bays and estuaries around the supercontinent rim
  for (let g = 0; g < 4; g++) {
    const gAng = tethysAng + 1.1 + (g / 4) * (Math.PI * 2 - 1.6) + (rng() - 0.5) * 0.32;
    const gx = 0.5 + DMath.cos(gAng) * (0.37 + rng() * 0.05);
    const gy = 0.5 + DMath.sin(gAng) * (0.31 + rng() * 0.05);
    pushKinked({
      x: gx,
      y: gy,
      angle: DMath.atan2(0.5 - gy, 0.5 - gx) + (rng() - 0.5) * 0.42,
      length: 0.14 + rng() * 0.08,
      segments: 2,
      width: 0.026 + rng() * 0.013,
      depth: 0.72 + rng() * 0.12,
      branches: g < 2 ? 1 : 0,
    });
  }

  // 5 offshore rim islands (Madagascar / Japan / Greenland flank islands)
  for (let s = 0; s < 5; s++) {
    const ang = (s / 5) * Math.PI * 2 + rng() * 0.55;
    const dist = 0.34 + rng() * 0.06;
    const sx = Math.max(0.15, Math.min(0.85, 0.5 + DMath.cos(ang) * dist * 1.05));
    const sy = Math.max(0.16, Math.min(0.84, 0.5 + DMath.sin(ang) * dist * 0.83));
    const sr = 0.028 + rng() * 0.022;
    pushLobe(sx, sy, sr * (1.55 + rng() * 0.55), sr * (0.45 + rng() * 0.22), ang + Math.PI * 0.5 + (rng() - 0.5) * 0.4, 0.84);
  }

  // Grand curved continental mountain belts creating natural regions and passes
  const [m1x1, m1y1] = rot(-0.26, 0.08);
  const [m1x2, m1y2] = rot(0.08, -0.14);
  pushBentRidge(pushMountainArc, m1x1, m1y1, m1x2, m1y2, (rng() < 0.5 ? -1 : 1) * 0.18, 0.042, 0.42);

  const [m2x1, m2y1] = rot(0.02, 0.16);
  const [m2x2, m2y2] = rot(0.27, -0.02);
  pushBentRidge(pushMountainArc, m2x1, m2y1, m2x2, m2y2, (rng() < 0.5 ? -1 : 1) * 0.18, 0.038, 0.4);

  const [m3x1, m3y1] = rot(-0.18, -0.15);
  const [m3x2, m3y2] = rot(0.06, -0.2);
  pushMountainArc(m3x1, m3y1, m3x2, m3y2, 0.032, 0.34 + rng() * 0.08);
}

// spread : élargissement des lobes continentaux (paramètre « Part des terres »), sans effet sur les tirages rng()
export function buildTectonicPrimitives(archetype, aspect, rng, spread = 1) {
  const lobes = [];
  const bays = [];
  const mountainArcs = [];

  const pushLobe = (x, y, baseRx, baseRy, angle, strength) => {
    const rx = baseRx * spread;
    const ry = baseRy * spread;
    const cosA = DMath.cos(angle);
    const sinA = DMath.sin(angle);
    const rBound = Math.max(rx, ry) * 1.18;
    lobes.push({
      x, y, invRx: 1 / rx, invRy: 1 / ry, cosA, sinA, strength,
      minX: x - rBound, maxX: x + rBound, minY: y - rBound, maxY: y + rBound,
    });
  };

  const pushMountainArc = (x1, y1, x2, y2, w, h) => {
    const vx = x2 - x1;
    const vy = y2 - y1;
    mountainArcs.push({
      x1, y1, vx, vy,
      invLenSq: 1 / (vx * vx + vy * vy || 1e-6),
      maxD: w * 2.4, invMaxD: 1 / (w * 2.4), height: h,
    });
  };

  const pushTrench = (x1, y1, x2, y2, iw1, ow1, iw2, ow2, depth) => {
    const vx = x2 - x1;
    const vy = y2 - y1;
    const pad = Math.max(ow1, ow2) + 0.032;
    bays.push({
      isFjord: true, x1, y1, vx, vy, invLenSq: 1 / (vx * vx + vy * vy || 1e-6),
      innerW1: iw1, outerW1: ow1, innerW2: iw2, outerW2: ow2, depth,
      minX: Math.min(x1, x2) - pad, maxX: Math.max(x1, x2) + pad,
      minY: Math.min(y1, y2) - pad, maxY: Math.max(y1, y2) + pad,
    });
  };

  const pushKinked = (cfg) => {
    let cx = cfg.x;
    let cy = cfg.y;
    let dir = cfg.angle;
    let branches = cfg.branches;
    const segLen = cfg.length / cfg.segments;
    for (let s = 0; s < cfg.segments; s++) {
      const t0 = s / cfg.segments;
      const t1 = (s + 1) / cfg.segments;
      const w0 = cfg.width * (1.0 - t0 * 0.56);
      const w1 = cfg.width * (1.0 - t1 * 0.56);
      const nx = cx + DMath.cos(dir) * segLen;
      const ny = cy + DMath.sin(dir) * segLen;
      pushTrench(cx, cy, nx, ny, w0 * 0.3, w0 * 1.15, w1 * 0.24, w1 * 1.04, cfg.depth * (1 - t0 * 0.14));
      if (branches > 0 && s < cfg.segments - 1 && (s > 0 || rng() < 0.72)) {
        const bAng = dir + (rng() < 0.5 ? -1 : 1) * (0.58 + rng() * 0.55);
        const bLen = cfg.length * (0.34 + rng() * 0.24);
        const frac = 0.45 + rng() * 0.45;
        const bx1 = cx + (nx - cx) * frac;
        const by1 = cy + (ny - cy) * frac;
        const bw = w1 * (0.72 + rng() * 0.2);
        pushTrench(bx1, by1, bx1 + DMath.cos(bAng) * bLen, by1 + DMath.sin(bAng) * bLen, bw * 0.28, bw * 1.08, bw * 0.2, bw * 0.85, cfg.depth * 0.9);
        branches--;
      }
      cx = nx;
      cy = ny;
      dir += (rng() - 0.5) * 0.82;
    }
  };

  if (archetype === 'continents') {
    buildContinentsPrimitives(aspect, rng, pushLobe, pushMountainArc, pushTrench, pushKinked);
  } else if (archetype === 'pangea') {
    buildPangeaPrimitives(aspect, rng, pushLobe, pushMountainArc, pushTrench, pushKinked);
  } else if (archetype === 'archipelago') {
    buildArchipelagoPrimitives(aspect, rng, pushLobe, pushMountainArc, pushTrench);
  } else {
    buildFjordsPrimitives(aspect, rng, pushLobe, pushMountainArc, pushKinked);
  }

  return { lobes, bays, mountainArcs };
}
