/**
 * Rôle : Mise à jour des overlays pixels (territoires complets ou par blocs modifiés, poches encerclées hachurées, aplats et liserés de la vue Politique, chaleur combat, navires, contingents et émissaires).
 * Exports : paintTerritoryOverlay, createUnitTrace, paintUnitOverlay.
 * Dépendances : src/config/factions.js, src/core/format.js, src/state/vision-store.js, src/render/unit-sprites.js, src/render/political-marks.js.
 */

import { TRIBE_OUTLINE_POLITICAL } from '../config/factions.js';
import { packRGBA } from '../core/format.js';
import { CELL_SHIFT } from '../state/vision-store.js';
import { paintBoatSprite, paintEmissary, paintLandContingent } from './unit-sprites.js';
import { buildPoliticalMarks, politicalBorderColor, POLITICAL_HATCH_STEP } from './political-marks.js';

// Vue Politique : nations en aplats francs, tribus plus pâles à liseré pointillé
const POLITICAL_FILL_NATION = 214;
const POLITICAL_FILL_TRIBE = 180;
// Poche encerclée : une diagonale de la couleur de la bordure du pays toutes les 3 cases
const POCKET_HATCH_STEP = 3;

const COMBAT_HEAT_LUT = (() => {
  const stops = [
    [0.0, 254, 240, 138],
    [0.28, 250, 204, 21],
    [0.58, 251, 146, 60],
    [0.82, 239, 68, 68],
    [1.0, 210, 28, 36],
  ];
  const lut = new Uint32Array(16);
  for (let i = 0; i < 16; i++) {
    const v = i / 15;
    let r = 210, g = 28, b = 36;
    for (let s = 0; s < stops.length - 1; s++) {
      const [t0, r0, g0, b0] = stops[s];
      const [t1, r1, g1, b1] = stops[s + 1];
      if (v <= t1) {
        const k = (v - t0) / (t1 - t0);
        r = Math.round(r0 + (r1 - r0) * k);
        g = Math.round(g0 + (g1 - g0) * k);
        b = Math.round(b0 + (b1 - b0) * k);
        break;
      }
    }
    lut[i] = packRGBA(r, g, b, 255);
  }
  return lut;
})();

// Au-delà de cette part de blocs marqués, une repeinte complète (un seul envoi) coûte moins cher.
const PARTIAL_PAINT_MAX_SHARE = 0.55;

function buildTerritoryLUTs(engine) {
  let maxId = 1;
  for (let i = 0; i < engine.entities.length; i++) {
    if (engine.entities[i].id > maxId) maxId = engine.entities[i].id;
  }

  const fillLUT = new Uint32Array(maxId + 1);
  const borderLUT = new Uint32Array(maxId + 1);
  const waveLUT = new Uint32Array(maxId + 1);
  const tribeMask = new Uint8Array(maxId + 1);
  const isPolitical = engine.viewMode === 'political';

  for (let i = 0; i < engine.entities.length; i++) {
    const ent = engine.entities[i];
    const p = ent.palette;
    const isBot = ent.type === 'bot';
    const fillAlpha = isPolitical ? (isBot ? POLITICAL_FILL_TRIBE : POLITICAL_FILL_NATION) : isBot ? 40 : 56;
    const borderAlpha = isBot ? (isPolitical ? 230 : 182) : 248;
    fillLUT[ent.id] = packRGBA(p.fill[0], p.fill[1], p.fill[2], fillAlpha);
    const border = isBot && isPolitical ? TRIBE_OUTLINE_POLITICAL : p.border;
    borderLUT[ent.id] = packRGBA(border[0], border[1], border[2], borderAlpha);
    waveLUT[ent.id] = packRGBA(p.wave[0], p.wave[1], p.wave[2], 252);
    if (isBot) tribeMask[ent.id] = 1;
  }
  const political = isPolitical ? buildPoliticalMarks(engine, maxId, POLITICAL_FILL_NATION) : null;
  return { fillLUT, borderLUT, waveLUT, tribeMask, political };
}

// Liseré de la vue Politique : couleur diplomatique face à un voisin, pointillé pour les tribus
function politicalBorder(marks, owner, width, height, x, y, idx, id, tribeMask, luts) {
  let neighbor = 0;
  if (x > 0 && owner[idx - 1] !== id) neighbor = owner[idx - 1];
  if (!neighbor && x < width - 1 && owner[idx + 1] !== id) neighbor = owner[idx + 1];
  if (!neighbor && y > 0 && owner[idx - width] !== id) neighbor = owner[idx - width];
  if (!neighbor && y < height - 1 && owner[idx + width] !== id) neighbor = owner[idx + width];

  const base = tribeMask[id] && (x + y) & 1 ? luts.fillLUT[id] : luts.borderLUT[id];
  if (!neighbor) return base;
  return politicalBorderColor(marks, id, neighbor, x, y, base);
}

// Peint le rectangle [x0, x1) × [y0, y1) ; les pixels sans propriétaire sont remis à zéro.
// Limite réelle, et non simple lisière du nuage : au-delà d'une case inconnue, le pays se poursuit peut-être
function hasSeenBorder(fog, owner, width, x, y, idx, id) {
  return (owner[idx - 1] !== id && fog.isExplored(x - 1, y)) || (owner[idx + 1] !== id && fog.isExplored(x + 1, y))
    || (owner[idx - width] !== id && fog.isExplored(x, y - 1)) || (owner[idx + width] !== id && fog.isExplored(x, y + 1));
}

function paintTerritoryRect(map, engine, territoryU32, luts, x0, y0, x1, y1) {
  const { width, height } = map;
  const owner = engine.shownGrid;
  const { fog } = engine;
  const frontHeat = engine.frontHeat;
  const clashGrid = engine.clashGrid;
  const pocketGrid = engine.pockets.grid;
  const { fillLUT, borderLUT, waveLUT, tribeMask, political } = luts;

  for (let y = y0; y < y1; y++) {
    const row = y * width;
    for (let x = x0; x < x1; x++) {
      const idx = row + x;
      const id = owner[idx];
      if (id === 0) {
        territoryU32[idx] = 0;
        continue;
      }

      // Hors de vue dans le brouillard : ni combats ni poches, seulement les frontières dont on se souvient
      const isLive = !fog || fog.live[(y >> CELL_SHIFT) * fog.cols + (x >> CELL_SHIFT)] === 1;
      const clash = isLive ? clashGrid[idx] : 0;
      if (clash > 0) {
        territoryU32[idx] = COMBAT_HEAT_LUT[clash & 0x0f];
        continue;
      }

      const isEdge =
        x === 0 || x === width - 1 || y === 0 || y === height - 1 ||
        owner[idx - 1] !== id || owner[idx + 1] !== id ||
        owner[idx - width] !== id || owner[idx + width] !== id;
      const isBorder = isEdge && (!fog || hasSeenBorder(fog, owner, width, x, y, idx, id));

      const heat = isLive ? frontHeat[idx] : 0;
      if (heat > 120) territoryU32[idx] = waveLUT[id];
      else if (isBorder) {
        if (heat > 40) territoryU32[idx] = waveLUT[id];
        else if (political) territoryU32[idx] = politicalBorder(political, owner, width, height, x, y, idx, id, tribeMask, luts);
        else territoryU32[idx] = borderLUT[id];
      } else if (isLive && pocketGrid[idx] !== 0 && (x + y) % POCKET_HATCH_STEP === 0) {
        territoryU32[idx] = borderLUT[id];
      } else if (political && political.traitor[id] && (x + y) % POLITICAL_HATCH_STEP === 0) {
        territoryU32[idx] = political.hatchLUT[id];
      } else territoryU32[idx] = fillLUT[id];
    }
  }
}

function countDirtyBlocks(blocks) {
  let n = 0;
  for (let i = 0; i < blocks.length; i++) n += blocks[i];
  return n;
}

// region : null pour tout repeindre, sinon { blocks, cols, rows, shift } (blocs marqués à 1).
export function paintTerritoryOverlay(map, engine, territoryCtx, territoryImageData, territoryU32, region = null) {
  if (!map || !engine || !engine.ownerGrid) return;
  const { width, height } = map;
  const luts = buildTerritoryLUTs(engine);

  const usePartial =
    region && region.blocks && countDirtyBlocks(region.blocks) <= region.blocks.length * PARTIAL_PAINT_MAX_SHARE;

  if (!usePartial) {
    paintTerritoryRect(map, engine, territoryU32, luts, 0, 0, width, height);
    territoryCtx.putImageData(territoryImageData, 0, 0);
    return;
  }

  const { blocks, cols, rows, shift } = region;
  const size = 1 << shift;
  for (let by = 0; by < rows; by++) {
    let bx = 0;
    while (bx < cols) {
      if (!blocks[by * cols + bx]) {
        bx++;
        continue;
      }
      // Fusion des blocs consécutifs d'une même rangée en un seul envoi.
      const runStart = bx;
      while (bx < cols && blocks[by * cols + bx]) bx++;
      const x0 = runStart << shift;
      const y0 = by << shift;
      const x1 = Math.min(width, bx << shift);
      const y1 = Math.min(height, y0 + size);
      paintTerritoryRect(map, engine, territoryU32, luts, x0, y0, x1, y1);
      territoryCtx.putImageData(territoryImageData, 0, 0, x0, y0, x1 - x0, y1 - y0);
    }
  }
}

// Au-delà de ce nombre de zones, un seul envoi de tout le calque coûte moins cher
const UNIT_RECTS_MAX = 80;

/** Traces du calque des unités : pixels peints et rectangle de chaque unité (x0, y0, x1, y1), à effacer à l'image suivante. */
export function createUnitTrace() {
  return { pixels: [], rects: [] };
}

// Dernière position peinte de chaque unité, et l'instant où elle a changé
const lastSeen = new WeakMap();
// Un navire qui n'a pas bougé depuis ce temps de jeu est à l'arrêt (relevé, glaces) ; en pause l'horloge s'arrête, le sillage reste
const STILL_SECONDS = 0.4;

function isUnderWay(unit, now) {
  const last = lastSeen.get(unit);
  if (!last) {
    lastSeen.set(unit, { x: unit.x, y: unit.y, movedAt: now });
    return true;
  }
  if (last.x !== unit.x || last.y !== unit.y) {
    last.x = unit.x;
    last.y = unit.y;
    last.movedAt = now;
  }
  return now - last.movedAt < STILL_SECONDS;
}

export function paintUnitOverlay(map, ships, contingents, emissaries, unitCtx, unitImageData, unitU32, trace, now) {
  if (!map || !unitU32) return;
  const { width, height } = map;
  const dirtyPixels = trace.pixels;
  const oldRects = trace.rects;
  const rects = [];
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;

  for (let i = 0; i < dirtyPixels.length; i++) {
    unitU32[dirtyPixels[i]] = 0;
  }
  dirtyPixels.length = 0;

  const paintDot = (px, py, col) => {
    if (px < 0 || px >= width || py < 0 || py >= height) return;
    const idx = py * width + px;
    if (unitU32[idx] === 0) dirtyPixels.push(idx);
    unitU32[idx] = col;
    if (px < x0) x0 = px;
    if (px > x1) x1 = px;
    if (py < y0) y0 = py;
    if (py > y1) y1 = py;
  };
  // Clôt le rectangle de l'unité qui vient d'être peinte
  const endUnit = () => {
    if (x1 >= x0) rects.push([x0, y0, x1, y1]);
    x0 = width;
    y0 = height;
    x1 = -1;
    y1 = -1;
  };

  if (ships && ships.length > 0) {
    for (let i = 0; i < ships.length; i++) {
      const ship = ships[i];
      paintBoatSprite(
        paintDot, map, ship.x, ship.y,
        Math.cos(ship.heading || 0), Math.sin(ship.heading || 0),
        ship.troops, ship.palette, isUnderWay(ship, now)
      );
      endUnit();
    }
  }

  if (contingents && contingents.length > 0) {
    for (let i = 0; i < contingents.length; i++) {
      const c = contingents[i];
      if (c.mode === 'sea') {
        paintBoatSprite(paintDot, map, c.x, c.y, c.dirX || 1, c.dirY || 0, c.troops, c.palette, isUnderWay(c, now));
      } else {
        paintLandContingent(paintDot, map, c);
      }
      endUnit();
    }
  }

  if (emissaries && emissaries.length > 0) {
    for (let i = 0; i < emissaries.length; i++) {
      paintEmissary(paintDot, map, emissaries[i], isUnderWay(emissaries[i], now));
      endUnit();
    }
  }

  trace.rects = rects;
  if (oldRects.length + rects.length > UNIT_RECTS_MAX) {
    unitCtx.putImageData(unitImageData, 0, 0);
    return;
  }
  // Anciennes places à effacer et nouvelles à montrer : seules ces petites zones sont envoyées
  for (const list of [oldRects, rects]) {
    for (const [rx0, ry0, rx1, ry1] of list) {
      unitCtx.putImageData(unitImageData, 0, 0, rx0, ry0, rx1 - rx0 + 1, ry1 - ry0 + 1);
    }
  }
}
