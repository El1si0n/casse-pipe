/**
 * Rôle : Champs basse résolution, retouche tectonique des terres, relief (plaques, vieux massifs, hypsométrie), distance côtière, champ des plaques et fonds tectoniques exposés.
 * Exports : buildHalfResFields, synthesizeElevationAndCoasts, computeCoastDistance.
 * Dépendances : src/config/constants.js, src/config/map-presets.js, src/core/noise.js, coastline.js, plates.js, margins.js.
 */

import { DX4, DY4, SEA_LEVEL } from '../config/constants.js';
import { getTargetLandRatio } from '../config/map-presets.js';
import { clamp01, fbm, ridgedFbm, smoothstep } from '../core/noise.js';
import { synthesizeBaseLand } from './coastline.js';
import { addActiveMarginRanges } from './margins.js';
import { buildPlates, computePlateBoundaryRelief, PLATE_PROFILES } from './plates.js';

// Gains du relief tectonique (chaînes de collision/subduction, plateaux) appliqués au-dessus des basses terres
const OROGENY_GAIN = 0.75;
const PLATEAU_GAIN = 0.22;
const ROLLING_HILLS = 0.35;
// Montée des basses terres vers l'intérieur : faible, comme les grandes plaines terrestres
const PLAIN_RISE = 0.112;

// Valeur du champ terrestre sous laquelle se trouve la part de mer visée (percentile)
function computeSeaPivot(baseLandArr, targetLandRatio) {
  const bins = new Int32Array(256);
  const size = baseLandArr.length;
  for (let i = 0; i < size; i++) {
    bins[Math.min(255, Math.max(0, (baseLandArr[i] * 255) | 0))]++;
  }
  const targetWater = Math.floor(size * (1 - targetLandRatio));
  let acc = 0;
  for (let b = 0; b < 256; b++) {
    acc += bins[b];
    if (acc >= targetWater) return Math.max(1, b);
  }
  return 107;
}

// Part des cases que les lobes continentaux font émerger, avant toute montée des eaux
function measureLandShare(baseLandArr) {
  let land = 0;
  for (let i = 0; i < baseLandArr.length; i++) if (baseLandArr[i] > 0) land++;
  return land / baseLandArr.length;
}

// Plaques tectoniques : retouche du champ terrestre (arcs d'îles, rifts, fosses) et champs de relief demi-résolution
function buildTectonicFields({ width, height, aspect, archetype, seedNum, baseLandArr, halfFields, noises, landRatio }) {
  const hw = (width >> 1) + 2;
  const hh = (height >> 1) + 2;
  const pivot0 = computeSeaPivot(baseLandArr, landRatio) / 255;
  const landHalf = new Uint8Array(hw * hh);
  for (let hy = 0; hy < hh; hy++) {
    const y = Math.min(height - 1, hy * 2);
    for (let hx = 0; hx < hw; hx++) {
      const x = Math.min(width - 1, hx * 2);
      landHalf[hy * hw + hx] = baseLandArr[y * width + x] > pivot0 ? 1 : 0;
    }
  }

  const plates = buildPlates(seedNum, archetype, aspect);
  const fields = computePlateBoundaryRelief({
    hw, hh, width, height, aspect, plates,
    halfWarpX: halfFields.halfWarpX, halfWarpY: halfFields.halfWarpY,
    landHalf, detailNoise: noises.detailNoise,
  });
  addActiveMarginRanges({ hw, hh, height, landHalf, plateId: fields.plateId, plates, orogeny: fields.orogeny });

  // Les ajouts de terre (arcs d'îles) reçoivent un contour fractal plein résolution au lieu d'un fondu lisse
  const { sampleHalf } = halfFields;
  const { detailNoise } = noises;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    const ny = y / height;
    for (let x = 0; x < width; x++) {
      let delta = sampleHalf(fields.landDelta, x, y);
      if (delta === 0) continue;
      if (delta > 0) {
        const nx = (x / width) * aspect;
        const grain = detailNoise(nx * 38 + 1.7, ny * 38 - 4.2) * 0.55 + detailNoise(nx * 90 - 3.3, ny * 90 + 8.1) * 0.25;
        delta *= Math.max(0, 0.75 + grain);
      }
      baseLandArr[row + x] = Math.max(0, baseLandArr[row + x] + delta);
    }
  }
  return { plates, hw, ...fields };
}

export function buildHalfResFields(width, height, aspect, noises) {
  const { warpXNoise, warpYNoise, beltNoise, forestNoise, meanderNoise } = noises;
  const invW = 1 / width;
  const invH = 1 / height;
  const hw = (width >> 1) + 2;
  const hh = (height >> 1) + 2;
  const hSize = hw * hh;

  const halfWarpX = new Float32Array(hSize);
  const halfWarpY = new Float32Array(hSize);
  const halfBelt = new Float32Array(hSize);
  const halfForest = new Float32Array(hSize);
  const halfMeander = new Float32Array(hSize);

  for (let hy = 0; hy < hh; hy++) {
    const ny = Math.min(1, hy * 2 * invH);
    const row = hy * hw;
    for (let hx = 0; hx < hw; hx++) {
      const nx = Math.min(1, hx * 2 * invW);
      const wx = fbm(warpXNoise, nx * 2.8, ny * 2.8, 2) * 0.045;
      const wy = fbm(warpYNoise, nx * 2.8, ny * 2.8, 2) * 0.045;
      const sx = (nx + wx) * aspect;
      const sy = ny + wy;
      const idx = row + hx;
      halfWarpX[idx] = wx;
      halfWarpY[idx] = wy;
      halfBelt[idx] = Math.max(0, fbm(beltNoise, sx * 2.8, sy * 2.8, 2) - 0.12) * 0.22;
      halfForest[idx] = fbm(forestNoise, sx * 3.8 + 13.7, sy * 3.8 - 8.2, 3, 2.05, 0.52) * 0.5 + 0.5;
      halfMeander[idx] = fbm(meanderNoise, nx * aspect * 5.4, ny * 5.4, 2) * 0.032;
    }
  }

  const sampleHalf = (arr, x, y) => {
    const fx = x * 0.5;
    const fy = y * 0.5;
    const ix = fx | 0;
    const iy = fy | 0;
    const tx = fx - ix;
    const ty = fy - iy;
    const row0 = iy * hw + ix;
    const row1 = row0 + hw;
    const a = arr[row0] + (arr[row0 + 1] - arr[row0]) * tx;
    const b = arr[row1] + (arr[row1 + 1] - arr[row1]) * tx;
    return a + (b - a) * ty;
  };

  return { halfWarpX, halfWarpY, halfBelt, halfForest, halfMeander, sampleHalf };
}

export function synthesizeElevationAndCoasts({
  width,
  height,
  aspect,
  archetype,
  seedNum,
  emerged = 1,
  primitives,
  halfFields,
  noises,
}) {
  const { mountainArcs } = primitives;
  const { halfBelt, halfForest, sampleHalf } = halfFields;
  const { ridgeNoise, detailNoise } = noises;

  const size = width * height;
  const invW = 1 / width;
  const invH = 1 / height;
  const elevation = new Float32Array(size);
  const moisture = new Float32Array(size);
  const detail = new Float32Array(size);
  const coastDist = new Uint8Array(size);

  const { baseLandArr, pnxArr, pnyArr } = synthesizeBaseLand({
    width,
    height,
    aspect,
    archetype,
    primitives,
    halfFields,
    noises,
  });
  const arcLen = mountainArcs.length;
  const landRatio = emerged < 1 ? measureLandShare(baseLandArr) * emerged : getTargetLandRatio(archetype);
  const tectonics = buildTectonicFields({
    width, height, aspect, archetype, seedNum, baseLandArr, halfFields, noises, landRatio,
  });
  const oldBeltWeight = (PLATE_PROFILES[archetype] || PLATE_PROFILES.continents).oldBelt;

  const pivot = computeSeaPivot(baseLandArr, landRatio);
  const seaShift = SEA_LEVEL - pivot / 255;

  const invAboveRange = 1 / (1 - SEA_LEVEL);
  for (let y = 0; y < height; y++) {
    const ny = y * invH;
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      const nx = x * invW;
      const shifted = clamp01(baseLandArr[idx] + seaShift);
      if (shifted <= SEA_LEVEL) {
        elevation[idx] = shifted;
        continue;
      }

      const pnx = pnxArr[idx];
      const pny = pnyArr[idx];
      const sx = pnx * aspect;
      const sy = pny;

      let beltInfluence = 0;
      for (let i = 0; i < arcLen; i++) {
        const m = mountainArcs[i];
        let t = ((pnx - m.x1) * m.vx + (pny - m.y1) * m.vy) * m.invLenSq;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const dx = pnx - (m.x1 + t * m.vx);
        const dy = pny - (m.y1 + t * m.vy);
        const dSq = dx * dx + dy * dy;
        if (dSq < m.maxD * m.maxD) {
          const u = 1 - Math.sqrt(dSq) * m.invMaxD;
          const inf = u * u * m.height;
          if (inf > beltInfluence) beltInfluence = inf;
        }
      }

      const secondaryHills = sampleHalf(halfBelt, x, y);
      const ridge = ridgedFbm(ridgeNoise, sx * 4.8, sy * 4.8, 4, 2.15, 0.52);
      const sharpRidge = ridge * ridge;
      const rockMicro =
        detailNoise(nx * aspect * 18, ny * 18) * 0.044 +
        detailNoise(nx * aspect * 36 + 21, ny * 36 - 13) * 0.024;

      // Relief : chaînes et plateaux tectoniques, vieux massifs érodés (arcs de l'archétype), collines douces
      const oro = Math.min(1.2, sampleHalf(tectonics.orogeny, x, y));
      const plat = sampleHalf(tectonics.plateau, x, y);
      const tectonic = oro * (0.3 + 0.9 * sharpRidge) * OROGENY_GAIN + plat * (0.8 + 0.3 * ridge) * PLATEAU_GAIN;
      const mRaw = beltInfluence * oldBeltWeight * (0.3 + 0.7 * sharpRidge) + secondaryHills * ridge * ROLLING_HILLS;
      const above = (shifted - SEA_LEVEL) * invAboveRange;
      const inlandSpan =
        archetype === 'fjords'
          ? 0.12
          : archetype === 'archipelago'
            ? 0.17
            : archetype === 'continents'
              ? 0.18
              : 0.19;
      const inlandFade = smoothstep(0.0, inlandSpan, above);
      const plainElev = SEA_LEVEL + Math.pow(above, 0.8) * PLAIN_RISE;

      // Les cordillères tectoniques montent presque depuis le rivage, le reste s'estompe vers la côte
      const coastFade = smoothstep(0.0, 0.035, above);
      elevation[idx] = clamp01(plainElev + tectonic * coastFade + mRaw * inlandFade + rockMicro * inlandFade);
      detail[idx] = rockMicro;
      moisture[idx] = clamp01(sampleHalf(halfForest, x, y) + rockMicro * 1.1);
    }
  }

  const bfsQ = new Int32Array(size);
  const totalLandPixels = computeCoastDistance(width, height, elevation, coastDist, bfsQ);

  // Carte des plaques demi-résolution conservée pour la lecture Plaques de la vue Atlas et la bathymétrie
  const plateField = { hw: tectonics.hw, hh: (height >> 1) + 2, ids: tectonics.plateId, plates: tectonics.plates };
  // Fosses et dorsales demi-résolution, creusées ou relevées par la bathymétrie une fois les côtes définitives
  const seafloor = { trench: tectonics.trench, ridge: tectonics.ridge };
  return { elevation, moisture, detail, coastDist, totalLandPixels, bfsQ, plates: tectonics.plates, plateField, seafloor };
}

// Distance des cases de mer à la côte (plafonnée à 14) ; renvoie le nombre de pixels terrestres
export function computeCoastDistance(width, height, elevation, coastDist, bfsQ) {
  const MAX_COAST = 14;
  coastDist.fill(255);
  let qHead = 0;
  let qTail = 0;
  let totalLandPixels = 0;

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      if (elevation[idx] > SEA_LEVEL) {
        totalLandPixels++;
        coastDist[idx] = 0;
        if (
          (x > 0 && elevation[idx - 1] <= SEA_LEVEL) ||
          (x < width - 1 && elevation[idx + 1] <= SEA_LEVEL) ||
          (y > 0 && elevation[idx - width] <= SEA_LEVEL) ||
          (y < height - 1 && elevation[idx + width] <= SEA_LEVEL)
        ) {
          bfsQ[qTail++] = idx;
        }
      }
    }
  }

  while (qHead < qTail) {
    const cur = bfsQ[qHead++];
    const d0 = coastDist[cur];
    if (d0 >= MAX_COAST) continue;
    const cx = cur % width;
    const cy = (cur / width) | 0;
    for (let d = 0; d < 4; d++) {
      const nx = cx + DX4[d];
      const ny = cy + DY4[d];
      if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
        const nIdx = ny * width + nx;
        if (coastDist[nIdx] === 255 && elevation[nIdx] <= SEA_LEVEL) {
          coastDist[nIdx] = d0 + 1;
          bfsQ[qTail++] = nIdx;
        }
      }
    }
  }
  return totalLandPixels;
}
