/**
 * Rôle : Synthèse des résumés tactiques nets (différence de troupes par secteur) impliquant le joueur.
 * Exports : getPlayerFronts.
 * Dépendances : src/game/front-sectors.js.
 */

import { assignWaveToSector, getCanonicalSectors, getTrackedSectors } from './front-sectors.js';

const MIN_FRONT_TROOPS = 1.5;

// Les secteurs du dernier tick servent tels quels (étiquettes et combats parlent du même front),
// sauf si un ordre vient d'ouvrir une offensive que la simulation n'a pas encore rattachée.
function resolveSectors(state, player, enemy, playerWaves, enemyWaves) {
  const tracked = getTrackedSectors(state, player, enemy);
  if (tracked) {
    const sectorOf = (w) => tracked.sectors.findIndex((s) => s.id === w.sectorId);
    if (playerWaves.every((w) => sectorOf(w) >= 0) && enemyWaves.every((w) => sectorOf(w) >= 0)) {
      return { sectors: tracked.sectors, sectorOf };
    }
  }
  const { sectors, aIsSideA } = getCanonicalSectors(state, player, enemy);
  const sectorOf = (w, isPlayer) =>
    assignWaveToSector(w, sectors, isPlayer ? aIsSideA : !aIsSideA, state.map.width);
  return { sectors, sectorOf };
}

export function getPlayerFronts(state) {
  if (!state.player || !state.player.alive || !state.player.isHuman || !state.map) return [];
  const player = state.player;
  const results = [];
  const combatByEnemy = new Map();
  let waveSig = player.waves.length * 131 + Math.round(player.troops);

  for (let i = 0; i < player.waves.length; i++) {
    const w = player.waves[i];
    if (w.remainingTroops < MIN_FRONT_TROOPS) continue;
    waveSig = (waveSig * 31 + w.id * 17 + Math.round(w.remainingTroops)) | 0;
    if (w.targetOwnerId === 0) {
      results.push({ type: 'expansion', waveId: w.id, troops: w.remainingTroops });
      continue;
    }
    const enemy = state.getEntity(w.targetOwnerId);
    if (!enemy || !enemy.alive) continue;
    let entry = combatByEnemy.get(enemy.id);
    if (!entry) {
      entry = { enemy, playerWaves: [], enemyWaves: [] };
      combatByEnemy.set(enemy.id, entry);
    }
    entry.playerWaves.push(w);
  }

  for (let i = 0; i < state.entities.length; i++) {
    const ent = state.entities[i];
    if (!ent.alive || ent.isPlayer || ent.waves.length === 0) continue;
    for (let wi = 0; wi < ent.waves.length; wi++) {
      const ew = ent.waves[wi];
      if (ew.targetOwnerId !== player.id || ew.remainingTroops < MIN_FRONT_TROOPS) continue;
      waveSig = (waveSig * 31 + ew.id * 19 + Math.round(ew.remainingTroops)) | 0;
      let entry = combatByEnemy.get(ent.id);
      if (!entry) {
        entry = { enemy: ent, playerWaves: [], enemyWaves: [] };
        combatByEnemy.set(ent.id, entry);
      }
      entry.enemyWaves.push(ew);
    }
  }

  if (combatByEnemy.size === 0) {
    state._frontCache = null;
    return results;
  }

  const cache = state._frontCache;
  if (cache && cache.map === state.map && cache.tick === state._simTick && cache.sig === waveSig) {
    return cache.results;
  }

  for (const { enemy, playerWaves, enemyWaves } of combatByEnemy.values()) {
    const { sectors, sectorOf } = resolveSectors(state, player, enemy, playerWaves, enemyWaves);
    if (sectors.length === 0) continue;

    const buckets = [];
    for (let s = 0; s < sectors.length; s++) {
      buckets.push({ playerWave: 0, enemyWave: 0, playerWaveId: null, playerWaveIds: [], firstWaveId: 0, flankFoe: 0 });
    }

    for (let i = 0; i < playerWaves.length; i++) {
      const pw = playerWaves[i];
      const sIdx = sectorOf(pw, true);
      if (sIdx < 0) continue;
      buckets[sIdx].playerWave += pw.remainingTroops;
      if (buckets[sIdx].playerWaveId === null) buckets[sIdx].playerWaveId = pw.id;
      buckets[sIdx].playerWaveIds.push(pw.id);
      if (pw.inClash && pw.isFlankClash) buckets[sIdx].flankFoe += pw.clashOpponent.remainingTroops;
    }

    for (let i = 0; i < enemyWaves.length; i++) {
      const ew = enemyWaves[i];
      const sIdx = sectorOf(ew, false);
      if (sIdx < 0) continue;
      buckets[sIdx].enemyWave += ew.remainingTroops;
      if (!buckets[sIdx].firstWaveId) buckets[sIdx].firstWaveId = ew.id;
      if (ew.inClash && ew.isFlankClash) buckets[sIdx].flankFoe += ew.clashOpponent.remainingTroops;
    }

    for (let s = 0; s < sectors.length; s++) {
      const b = buckets[s];
      const hasPlayerWave = b.playerWave >= MIN_FRONT_TROOPS;
      const hasEnemyWave = b.enemyWave >= MIN_FRONT_TROOPS;
      if (!hasPlayerWave && !hasEnemyWave) continue;

      // Offensive retenue de flanc par une voisine : la pastille montre l'écart avec elle, sinon on la croirait libre d'avancer
      const isClash = (hasPlayerWave && hasEnemyWave) || b.flankFoe > 0;
      const pWave = hasPlayerWave ? b.playerWave : b.flankFoe;
      const eWave = hasEnemyWave ? b.enemyWave : b.flankFoe;
      const netDiff = pWave - eWave;
      const isBalanced = isClash && Math.abs(netDiff) <= Math.max(15, (pWave + eWave) * 0.04);
      const status = isBalanced ? 'clash' : netDiff > 0 ? 'winning' : 'losing';

      results.push({
        type: 'combat',
        key: sectors[s].id ? `${enemy.id}:${sectors[s].id}` : `${enemy.id}:v${b.playerWaveId || b.firstWaveId}`,
        enemyId: enemy.id,
        enemyName: enemy.name,
        enemyColor: enemy.palette.hex,
        playerWaveId: b.playerWaveId,
        playerWaveIds: b.playerWaveIds,
        playerWave: pWave,
        enemyWave: eWave,
        netDiff,
        isClash,
        isBalanced,
        status,
        anchorX: sectors[s].x + 0.5,
        anchorY: sectors[s].y + 0.5,
        points: sectors[s].points,
      });
    }
  }

  state._frontCache = { map: state.map, tick: state._simTick, sig: waveSig, results };
  return results;
}
