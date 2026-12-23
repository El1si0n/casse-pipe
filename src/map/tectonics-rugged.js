/**
 * Rôle : Primitives tectoniques découpées pour les archétypes Archipel et Fjords (sans formes rondes).
 * Exports : buildArchipelagoPrimitives, buildFjordsPrimitives.
 * Dépendances : src/core/det-math.js.
 */

import * as DMath from '../core/det-math.js';

function hasOverlap(placed, ix, iy, r, aspect, spacing) {
  for (let j = 0; j < placed.length; j++) {
    const other = placed[j];
    const dx = (ix - other.x) * aspect;
    const dy = iy - other.y;
    const minD = (r + other.r) * spacing;
    if (dx * dx + dy * dy < minD * minD) return true;
  }
  return false;
}

export function buildArchipelagoPrimitives(aspect, rng, pushLobe, pushMountainArc, pushTrench) {
  const majorTarget = 9 + Math.floor(rng() * 3);
  const placed = [];
  const arcs = [];
  for (let a = 0; a < 3; a++) {
    arcs.push({
      y0: 0.23 + a * 0.27 + (rng() - 0.5) * 0.09,
      amp: (0.08 + rng() * 0.1) * (rng() < 0.5 ? -1 : 1),
      phase: rng() * Math.PI * 2,
      slope: (rng() - 0.5) * 0.36,
    });
  }

  for (let attempt = 0; attempt < 340 && placed.length < majorTarget; attempt++) {
    let ix;
    let iy;
    let tangent;
    if (attempt < 150) {
      const arc = arcs[attempt % 3];
      const u = 0.17 + rng() * 0.66;
      const curveY = arc.y0 + (u - 0.5) * arc.slope + DMath.sin(u * Math.PI * 1.35 + arc.phase) * arc.amp;
      ix = u + (rng() - 0.5) * 0.05;
      iy = Math.max(0.18, Math.min(0.82, curveY + (rng() - 0.5) * 0.12));
      const dyDu = arc.slope + DMath.cos(u * Math.PI * 1.35 + arc.phase) * Math.PI * 1.35 * arc.amp;
      tangent = DMath.atan2(dyDu, 1) + (rng() - 0.5) * 0.95;
    } else {
      ix = 0.17 + rng() * 0.66;
      iy = 0.18 + rng() * 0.64;
      tangent = rng() * Math.PI;
    }

    const r = 0.056 + rng() * 0.04;
    if (hasOverlap(placed, ix, iy, r, aspect, 1.88)) continue;
    placed.push({ x: ix, y: iy, r, angle: tangent });

    const bend = (rng() < 0.5 ? -1 : 1) * (0.48 + rng() * 0.65);
    const off = r * (0.44 + rng() * 0.22);
    const xA = ix - DMath.cos(tangent) * off * 0.45;
    const yA = iy - DMath.sin(tangent) * off * 0.45;
    const xB = ix + DMath.cos(tangent + bend * 0.45) * off * 0.55;
    const yB = iy + DMath.sin(tangent + bend * 0.45) * off * 0.55;

    pushLobe(xA, yA, r * (1.18 + rng() * 0.36), r * (0.5 + rng() * 0.24), tangent, 0.96);
    pushLobe(xB, yB, r * (0.98 + rng() * 0.34), r * (0.44 + rng() * 0.22), tangent + bend, 0.91);

    const penCount = r > 0.072 ? 2 : 1;
    for (let p = 0; p < penCount; p++) {
      const pAng = tangent + (p === 0 ? (rng() < 0.5 ? -1 : 1) : -1) * (0.78 + rng() * 0.65);
      const pDist = r * (0.46 + rng() * 0.24);
      pushLobe(
        ix + DMath.cos(pAng) * pDist, iy + DMath.sin(pAng) * pDist,
        r * (0.74 + rng() * 0.34), r * (0.31 + rng() * 0.16),
        pAng + (rng() - 0.5) * 0.35, 0.85 + rng() * 0.08
      );
    }

    const coveAng = tangent + (rng() < 0.5 ? -1 : 1) * (Math.PI * 0.5 + (rng() - 0.5) * 0.45);
    const cw = r * (0.26 + rng() * 0.1);
    pushTrench(
      ix + DMath.cos(coveAng) * r * 1.12, iy + DMath.sin(coveAng) * r * 1.12,
      ix + DMath.cos(coveAng) * r * 0.14, iy + DMath.sin(coveAng) * r * 0.14,
      cw * 0.34, cw * 1.15, cw * 0.18, cw * 0.85, 0.64
    );

    if (r > 0.062) pushMountainArc(xA, yA, xB, yB, r * 0.3, 0.34 + rng() * 0.11);
  }

  let mediumCount = 0;
  for (let attempt = 0; attempt < 110 && mediumCount < 6; attempt++) {
    const mx = 0.16 + rng() * 0.68;
    const my = 0.18 + rng() * 0.64;
    const mr = 0.032 + rng() * 0.02;
    if (hasOverlap(placed, mx, my, mr, aspect, 1.62)) continue;
    placed.push({ x: mx, y: my, r: mr, angle: rng() * Math.PI });
    mediumCount++;

    const mang = rng() * Math.PI;
    const mbend = (rng() < 0.5 ? -1 : 1) * (0.58 + rng() * 0.55);
    pushLobe(mx, my, mr * 1.44, mr * 0.48, mang, 0.88);
    pushLobe(
      mx + DMath.cos(mang) * mr * 0.78, my + DMath.sin(mang) * mr * 0.78,
      mr * 1.08, mr * 0.4, mang + mbend, 0.84
    );
  }

  for (let s = 0; s < 14; s++) {
    const host = s < 9 && placed.length > 0 ? placed[s % placed.length] : null;
    const offAng = host ? host.angle + (rng() < 0.5 ? 0 : Math.PI) + (rng() - 0.5) * 1.2 : rng() * Math.PI;
    const dist = host ? host.r * (1.35 + rng() * 0.52) : 0;
    const sx = host ? Math.max(0.15, Math.min(0.85, host.x + DMath.cos(offAng) * dist)) : 0.16 + rng() * 0.68;
    const sy = host ? Math.max(0.17, Math.min(0.83, host.y + DMath.sin(offAng) * dist)) : 0.18 + rng() * 0.64;
    const sr = 0.017 + rng() * 0.015;
    pushLobe(sx, sy, sr * (1.48 + rng() * 0.62), sr * (0.42 + rng() * 0.24), offAng + (rng() - 0.5) * 0.55, 0.78);
  }
}

export function buildFjordsPrimitives(aspect, rng, pushLobe, pushMountainArc, pushKinked) {
  const tilt = (rng() - 0.5) * 0.56;
  const cosT = DMath.cos(tilt);
  const sinT = DMath.sin(tilt);

  const spineNodes = [
    { u: -0.23, v: 0.06, rx: 0.19, ry: 0.13, dA: 0.36, str: 0.95 },
    { u: -0.07, v: -0.05, rx: 0.22, ry: 0.145, dA: -0.22, str: 1.0 },
    { u: 0.08, v: 0.04, rx: 0.22, ry: 0.145, dA: 0.26, str: 1.0 },
    { u: 0.23, v: -0.05, rx: 0.185, ry: 0.12, dA: -0.34, str: 0.94 },
    { u: -0.14, v: -0.15, rx: 0.155, ry: 0.095, dA: 0.65, str: 0.89 },
    { u: 0.15, v: 0.16, rx: 0.165, ry: 0.1, dA: -0.58, str: 0.89 },
    { u: -0.02, v: 0.17, rx: 0.145, ry: 0.09, dA: 0.48, str: 0.87 },
  ];

  for (let i = 0; i < spineNodes.length; i++) {
    const n = spineNodes[i];
    const jU = n.u + (rng() - 0.5) * 0.045;
    const jV = n.v + (rng() - 0.5) * 0.04;
    pushLobe(
      0.5 + jU * cosT - jV * sinT, 0.5 + jU * sinT + jV * cosT,
      n.rx * (0.88 + rng() * 0.24), n.ry * (0.82 + rng() * 0.26),
      tilt + n.dA + (rng() - 0.5) * 0.3, n.str
    );
  }

  const soundAngle = tilt + Math.PI * 0.5 + (rng() < 0.5 ? -1 : 1) * (0.16 + rng() * 0.26);
  pushKinked({
    x: 0.5 + (rng() - 0.5) * 0.1 - DMath.cos(soundAngle) * 0.36,
    y: 0.5 + (rng() - 0.5) * 0.07 - DMath.sin(soundAngle) * 0.33,
    angle: soundAngle, length: 0.62 + rng() * 0.12, segments: 4,
    width: 0.024 + rng() * 0.007, depth: 0.88, branches: 2,
  });

  const fjordCount = 13 + Math.floor(rng() * 4);
  const faultBias = tilt + (rng() < 0.5 ? 0.45 : -0.45);
  for (let f = 0; f < fjordCount; f++) {
    const ang = (f / fjordCount) * Math.PI * 2 + (rng() - 0.5) * 0.24;
    const startR = 0.34 + rng() * 0.07;
    const sx = 0.5 + DMath.cos(ang) * startR * 1.08;
    const sy = 0.5 + DMath.sin(ang) * startR * 0.85;
    const inward = DMath.atan2(0.5 - sy, 0.5 - sx);
    const dir = inward + DMath.sin(inward - faultBias) * 0.28 + (rng() - 0.5) * 0.38;

    pushKinked({
      x: sx, y: sy, angle: dir, length: 0.19 + rng() * 0.14,
      segments: rng() < 0.55 ? 3 : 2, width: 0.019 + rng() * 0.01,
      depth: 0.82 + rng() * 0.14, branches: rng() < 0.72 ? 2 : 1,
    });
  }

  const skerryArcStart = rng() * Math.PI * 2;
  for (let s = 0; s < 12; s++) {
    const cluster = s < 6 ? skerryArcStart : skerryArcStart + Math.PI * (0.85 + rng() * 0.35);
    const ang = cluster + ((s % 6) - 2.5) * 0.34 + (rng() - 0.5) * 0.22;
    const dist = 0.32 + rng() * 0.07;
    const sr = 0.02 + rng() * 0.018;
    pushLobe(
      0.5 + DMath.cos(ang) * dist * 1.06, 0.5 + DMath.sin(ang) * dist * 0.83,
      sr * (1.75 + rng() * 0.65), sr * (0.36 + rng() * 0.18),
      ang + Math.PI * 0.5 + (rng() - 0.5) * 0.45, 0.79 + rng() * 0.1
    );
  }

  const ridges = [
    [-0.27, 0.06, -0.02, -0.05],
    [0.02, 0.04, 0.27, -0.05],
    [-0.16, -0.16, 0.1, -0.17],
    [-0.09, 0.17, 0.18, 0.15],
  ];
  for (let r = 0; r < ridges.length; r++) {
    const [u1, v1, u2, v2] = ridges[r];
    pushMountainArc(
      0.5 + u1 * cosT - v1 * sinT, 0.5 + u1 * sinT + v1 * cosT,
      0.5 + u2 * cosT - v2 * sinT, 0.5 + u2 * sinT + v2 * cosT,
      0.034 + rng() * 0.014, 0.38 + rng() * 0.1
    );
  }
}
