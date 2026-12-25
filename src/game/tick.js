/**
 * Rôle : Un pas de la simulation (1/15 s) : ordre fixe des mécanismes, le même sur toutes les machines.
 * Exports : advanceTick.
 * Dépendances : constants.js, entity-store.js, capitals, seasons, sea-ice, ships, combat*, contacts, siege, diplomacy-*, opening-peace, emissary-transit, player-alerts, vision, enclaves, labels, titles, outcome, match-report.
 */

import { TICK_STEP } from '../config/constants.js';
import { cleanStaleAlerts, growPockets, recomputeEntityStats } from '../state/entity-store.js';
import { advancePlacement } from './capitals.js';
import { decayFrontHeat, resolveFrontlineClashes } from './combat-clash.js';
import { advanceAllWaves } from './combat.js';
import { updateContacts } from './contacts.js';
import { updateContingents } from './diplomacy-aid.js';
import { updateDiplomacy } from './diplomacy-events.js';
import { updateEmissaries } from './emissary-transit.js';
import { dissolveRemnants } from './enclaves.js';
import { refreshDirtyLabels } from './labels.js';
import { sampleMatchRecord } from './match-report.js';
import { announceOpeningPeace } from './opening-peace.js';
import { checkMatchOutcome } from './outcome.js';
import { updatePlayerAlerts } from './player-alerts.js';
import { updateSeaIce } from './sea-ice.js';
import { updateSeason } from './seasons.js';
import { updateShips } from './ships.js';
import { updateSieges } from './siege.js';
import { updateTitles } from './titles.js';
import { updateVision } from './vision.js';

const VISION_PERIOD = 5; // en pas : trois fois par seconde de partie

export function advanceTick(w, ai, toast, onOutcome) {
  if (w.state === 'SPAWN') {
    advancePlacement(w, toast);
    if (w.player.alive && w.placementTicks % VISION_PERIOD === 0) updateVision(w);
    return;
  }
  // L'horloge de la partie n'avance qu'ici, par pas fixes : elle ne dépend jamais du rythme d'affichage de la machine
  w._simTick++;
  w.elapsedSeconds += TICK_STEP;
  updateSeason(w, toast);
  announceOpeningPeace(w, toast);
  const iceChanged = updateSeaIce(w, toast);

  let heatChanged = decayFrontHeat(w);

  for (let i = 0; i < w.entities.length; i++) {
    const ent = w.entities[i];
    if (!ent.alive) continue;
    recomputeEntityStats(w, ent);
    ent.troops = Math.min(ent.maxTroops, ent.troops + ent.growthPerSec * TICK_STEP);
  }
  growPockets(w, TICK_STEP);

  ai.update(w, TICK_STEP, toast);
  let anyTileChanged = updateShips(w, TICK_STEP, toast) || iceChanged;

  if (resolveFrontlineClashes(w)) heatChanged = true;
  if (advanceAllWaves(w, toast)) anyTileChanged = true;
  if (updateSieges(w, toast)) anyTileChanged = true;
  if (dissolveRemnants(w, toast)) anyTileChanged = true;

  updateTitles(w, toast);
  updateDiplomacy(w, TICK_STEP, toast);
  updateContingents(w, TICK_STEP, toast);
  updateEmissaries(w, TICK_STEP, toast);
  updateContacts(w);
  cleanStaleAlerts(w);

  // Les blocs touchés sont déjà marqués par assignTile et les écritures de chaleur.
  if (anyTileChanged || heatChanged) w.territoryPartialDirty = true;
  if (anyTileChanged) w.updateLeader();
  refreshDirtyLabels(w);

  // Pour le joueur de cet écran seulement : rien ici ne change le cours de la partie
  if (w._simTick % VISION_PERIOD === 0) updateVision(w);
  updatePlayerAlerts(w, toast);
  checkMatchOutcome(w, anyTileChanged, onOutcome);
  sampleMatchRecord(w);
}
