/**
 * Rôle : Alimentation du compte rendu de partie (échantillons, faits du joueur) et synthèse finale pour l'écran de fin.
 * Exports : sampleMatchRecord, recordPlayerOffensive, recordLanding, recordContingent, recordBetrayal, recordElimination, buildMatchReport.
 * Dépendances : state/match-record.js, state/diplomacy-store.js, camps.js, core/french.js.
 */

import { agree, TheName, theName } from '../core/french.js';
import { getAllyIds } from '../state/diplomacy-store.js';
import { noteMatchEvent } from '../state/match-record.js';
import { leadingSide, sideTiles, theCamp } from './camps.js';

// Au-delà, les séries sont décimées de moitié et le pas doublé : la mémoire reste bornée.
const MAX_SAMPLES = 1200;

function compactSeries(arr) {
  let j = 0;
  for (let i = 0; i < arr.length; i += 2) arr[j++] = arr[i];
  arr.length = j;
}

function compactRecord(rec) {
  compactSeries(rec.times);
  compactSeries(rec.playerTiles);
  compactSeries(rec.playerTroops);
  for (const series of rec.nations.values()) {
    compactSeries(series.tiles);
    compactSeries(series.troops);
  }
  rec.sampleInterval *= 2;
}

function syncAlliances(state, rec, now) {
  const player = state.player;
  // L'alliance d'un camp n'a rien d'un événement : elle dure toute la partie
  const current = player && player.alive && player.camp === 0 ? getAllyIds(state.diplomacy, player.id) : [];
  for (const id of current) {
    if (rec.openAlliances.has(id)) continue;
    rec.openAlliances.set(id, now);
    const ally = state.getEntity(id);
    noteMatchEvent(rec, now, 'alliance', `Alliance avec ${ally ? theName(ally) : 'une nation'}`);
  }
  for (const [id, start] of rec.openAlliances) {
    if (current.includes(id)) continue;
    const ent = state.getEntity(id);
    rec.closedAlliances.push({ name: ent ? theName(ent) : 'une nation', start, end: now });
    rec.openAlliances.delete(id);
  }
}

export function sampleMatchRecord(state) {
  const rec = state.record;
  const now = state.elapsedSeconds;
  if (now < rec.nextSampleAt) return;
  rec.nextSampleAt = now + rec.sampleInterval;

  const player = state.player;
  const pTiles = player && player.alive ? player.tileCount : 0;
  const pTroops = player && player.alive ? Math.round(player.troops) : 0;
  rec.times.push(now);
  rec.playerTiles.push(pTiles);
  rec.playerTroops.push(pTroops);
  if (pTiles > rec.peakTiles) {
    rec.peakTiles = pTiles;
    rec.peakTilesAt = now;
    rec.peakName = player.name;
  }
  if (pTroops > rec.peakTroops) rec.peakTroops = pTroops;

  for (let i = 0; i < state.entities.length; i++) {
    const ent = state.entities[i];
    if (ent.type === 'bot' || ent.isPlayer) continue;
    let series = rec.nations.get(ent.id);
    if (!series) {
      series = { id: ent.id, name: ent.name, hex: ent.palette.hex, tiles: [], troops: [], peak: 0 };
      // Nation apparue en cours de partie : séries complétées par des zéros
      for (let k = 0; k < rec.times.length - 1; k++) {
        series.tiles.push(0);
        series.troops.push(0);
      }
      rec.nations.set(ent.id, series);
    }
    const tiles = ent.alive ? ent.tileCount : 0;
    series.tiles.push(tiles);
    series.troops.push(ent.alive ? Math.round(ent.troops) : 0);
    // Au bilan, chaque pays porte le titre de son apogée, pas celui de ses dernières heures
    if (tiles > series.peak) {
      series.peak = tiles;
      series.name = ent.name;
    }
  }

  syncAlliances(state, rec, now);
  if (rec.times.length >= MAX_SAMPLES) compactRecord(rec);
}

export function recordPlayerOffensive(state, troops, target) {
  const rec = state.record;
  if (!target || (rec.biggestOffensive && rec.biggestOffensive.troops >= troops)) return;
  rec.biggestOffensive = { troops, name: theName(target), t: state.elapsedSeconds };
}

export function recordLanding(state, troops, tiles, target) {
  const rec = state.record;
  const now = state.elapsedSeconds;
  if (tiles === 0) {
    rec.landingsRepelled++;
    noteMatchEvent(rec, now, 'landing-failed', 'Débarquement repoussé');
    return;
  }
  rec.landings++;
  const where = target ? `contre ${theName(target)}` : 'sur une côte libre';
  noteMatchEvent(rec, now, 'landing', `Débarquement ${where}`);
  if (!rec.biggestLanding || troops > rec.biggestLanding.troops) {
    rec.biggestLanding = { troops, tiles, name: target ? theName(target) : null, t: now };
  }
}

export function recordContingent(state, troops) {
  state.record.contingentsSent++;
  state.record.troopsSent += troops;
}

export function recordBetrayal(state, betrayer, victim) {
  const rec = state.record;
  const now = state.elapsedSeconds;
  if (betrayer.isPlayer) {
    rec.betrayalsCommitted++;
    noteMatchEvent(rec, now, 'betrayal', `Vous trahissez ${theName(victim)}`);
  } else if (victim.isPlayer) {
    rec.betrayalsSuffered++;
    noteMatchEvent(rec, now, 'betrayed', `${TheName(betrayer)} vous trahit`);
  }
}

// Échantillon immédiat : un repère daté après le dernier échantillon sortirait de l'axe du graphique
function sampleNow(state) {
  state.record.nextSampleAt = 0;
  sampleMatchRecord(state);
}

export function recordElimination(state, defender, attacker) {
  const rec = state.record;
  const now = state.elapsedSeconds;
  if (defender.isPlayer) {
    noteMatchEvent(rec, now, 'defeat', `Conquis par ${attacker ? theName(attacker) : 'un rival'}`);
    sampleNow(state);
    return;
  }
  if (!attacker || !attacker.isPlayer) return;
  if (defender.type === 'bot') {
    rec.tribesAnnexed++;
    return;
  }
  rec.nationsEliminated.push(defender.id);
  noteMatchEvent(rec, now, 'elimination', `${TheName(defender)} ${agree(defender, 'vaincu')}`);
  sampleNow(state);
}

// Nom porté par une faction au plus grand de son étendue
function peakName(rec, ent) {
  const series = rec.nations.get(ent.id);
  return series ? series.name : ent.name;
}

function pickWorstEnemy(state, rec) {
  let best = null;
  for (const [id, tiles] of rec.lostTo) {
    if (best && tiles <= best.tiles) continue;
    const ent = state.getEntity(id);
    if (ent) best = { name: peakName(rec, ent), hex: ent.palette.hex, tiles };
  }
  return best;
}

function pickLongestAlliance(state, rec, now) {
  let best = null;
  const consider = (name, start, end) => {
    const seconds = end - start;
    if (seconds >= 4 && (!best || seconds > best.seconds)) best = { name, seconds };
  };
  for (const a of rec.closedAlliances) consider(a.name, a.start, a.end);
  for (const [id, start] of rec.openAlliances) {
    const ent = state.getEntity(id);
    consider(ent ? theName(ent) : 'une nation', start, now);
  }
  return best;
}

// Rivaux proposés sur les courbes : les nations au plus haut pic de territoire (3 affichées par défaut)
function pickRivals(rec, count) {
  return Array.from(rec.nations.values())
    .filter((s) => s.peak > 0)
    .sort((a, b) => b.peak - a.peak)
    .slice(0, count);
}

export function buildMatchReport(state) {
  sampleMatchRecord(state);
  const rec = state.record;
  const now = state.elapsedSeconds;
  const totalLand = Math.max(1, state.map ? state.map.totalPassableLand : 1);
  const player = state.player;
  const leader = leadingSide(state);
  const inCamps = Boolean(player && player.camp > 0);

  return {
    outcome: state.matchOutcome,
    endReason: state.endReason,
    playerAlive: Boolean(player && player.alive),
    leaderName: !leader ? '' : leader.ent.camp > 0 ? theCamp(leader.ent.camp, state.rules) : theName(leader.ent), // article compris, en milieu de phrase
    leaderPct: leader ? (leader.tiles / totalLand) * 100 : 0,
    campPct: inCamps ? (sideTiles(state, player) / totalLand) * 100 : null, // null hors coalition
    seed: state.map ? state.map.seed : '',
    settings: { archetype: state.map ? state.map.archetype : '', sizeKey: state.sizeKey, difficulty: state.difficulty, rules: state.rules },
    elapsed: now,
    totalLand,
    territoryPct: player && player.alive ? (player.tileCount / totalLand) * 100 : 0,
    peakPct: (rec.peakTiles / totalLand) * 100,
    peakAt: rec.peakTilesAt,
    peakTroops: rec.peakTroops,
    times: rec.times,
    player: { name: state.table || state.playerName ? rec.peakName || player.name : 'Vous', hex: player ? player.palette.hex : '#f5f5f7', tiles: rec.playerTiles, troops: rec.playerTroops },
    rivals: pickRivals(rec, 12),
    markers: rec.markers,
    tilesExpanded: rec.tilesExpanded,
    tilesConquered: rec.tilesConquered,
    tilesLost: rec.tilesLost,
    nationsEliminated: rec.nationsEliminated.map((id) => state.getEntity(id)).filter(Boolean).map((ent) => ({ name: peakName(rec, ent), hex: ent.palette.hex })),
    tribesAnnexed: rec.tribesAnnexed,
    biggestOffensive: rec.biggestOffensive,
    biggestLanding: rec.biggestLanding,
    landings: rec.landings,
    landingsRepelled: rec.landingsRepelled,
    contingentsSent: rec.contingentsSent,
    troopsSent: rec.troopsSent,
    betrayalsCommitted: rec.betrayalsCommitted,
    betrayalsSuffered: rec.betrayalsSuffered,
    worstEnemy: pickWorstEnemy(state, rec),
    longestAlliance: pickLongestAlliance(state, rec, now),
    alliancesSigned: rec.closedAlliances.length + rec.openAlliances.size,
  };
}
