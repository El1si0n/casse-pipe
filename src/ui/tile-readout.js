/**
 * Rôle : Contenu de l'inspecteur pour une case, une seule question par vue : Paysage (qui est là, avec quelle force), Politique (quelles relations), Géographie (que vaut ce terrain, sans aucun pays).
 * Exports : describeTile.
 * Dépendances : src/config/terrain.js, src/core/format.js, src/game/intel.js, src/ui/atlas-readout.js, src/ui/political-readout.js.
 */

import { getClimateColor, getTerrainMeta, isMeltingGround, isNavigableOcean } from '../config/terrain.js';
import { formatTroops } from '../core/format.js';
import { troopsLabel } from '../game/intel.js';
import { describeAtlasTile, describeTerrain } from './atlas-readout.js';
import { describeNation, playerRelation } from './political-readout.js';

// Gris des terres sans maître, celui de la vue Politique et de sa légende
const FREE_LAND_SWATCH = 'rgb(94, 96, 98)';

// Partie de pays encerclée : la garnison n'est chiffrée que pour son propre pays
function describePocket(engine, ent, idx) {
  if (ent.cutTiles === 0) return '';
  const garrison = engine.pockets.garrisonAt(ent, idx);
  if (garrison === ent) return '';
  return ent.isPlayer ? `Encerclée, ${formatTroops(garrison.troops)} troupes` : 'Encerclée';
}

// Vue Paysage : la force du pays, et seulement ce qui change la décision de l'attaquer
function describeForce(engine, ent, idx, isLive) {
  const relation = playerRelation(engine, ent);
  return [
    isLive ? troopsLabel(engine.world, ent) : 'Hors de vue',
    relation && relation.isBinding ? relation.label : '',
    describePocket(engine, ent, idx),
  ];
}

function describeFreeTile(engine, idx, meta) {
  const isPolitical = engine.viewMode === 'political';
  if (isNavigableOcean(engine.map.terrain[idx]) || (isPolitical && !meta.passable)) return null;
  // Le temps de choisir sa capitale, les boutons de vue sont cachés : le terrain se lit alors en Paysage
  if (engine.state === 'SPAWN' && !isPolitical) {
    const [name, ...stats] = describeTerrain({ map: engine.map, idx, meta, world: engine.world });
    return { swatch: meta.swatch, name, stats };
  }
  const name = !meta.passable ? 'Infranchissable' : isMeltingGround(meta.id) ? 'Eaux gelées' : 'Terres libres';
  return { swatch: FREE_LAND_SWATCH, name, stats: [] };
}

function describeGround(engine, idx, meta) {
  const ctx = { map: engine.map, idx, meta, season: engine.season, world: engine.world };
  const [name, ...stats] = describeAtlasTile(engine.climateLens, ctx);
  if (!name) return null;
  // Seule la lecture Biomes a une couleur par terrain ; ailleurs, une pastille ne voudrait rien dire
  const swatch = engine.climateLens === 'biomes' ? `rgb(${getClimateColor(meta.id).join(',')})` : null;
  return { swatch, name, stats };
}

/** Case idx tenue par ent (ou null) : { swatch, name, stats, rows }, rows pour la seule fiche Politique ; null quand la vue n'a rien à en dire. */
export function describeTile(engine, idx, ent, isLive) {
  const meta = getTerrainMeta(engine.map.terrain[idx]);
  if (engine.viewMode === 'climate') return describeGround(engine, idx, meta);
  if (!ent) return describeFreeTile(engine, idx, meta);
  const head = { swatch: ent.palette.hex, name: engine.nameOf(ent.id) };
  if (engine.viewMode === 'political') return { ...head, ...describeNation(engine, ent, isLive) };
  return { ...head, stats: describeForce(engine, ent, idx, isLive) };
}
