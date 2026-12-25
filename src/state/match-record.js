/**
 * Rôle : Conteneur du compte rendu de partie (séries temporelles, compteurs du joueur, repères datés).
 * Exports : createMatchRecord, noteTileTransfer, noteMatchEvent, MATCH_SAMPLE_INTERVAL.
 * Dépendances : aucune (données pures, alimentées par game/ et lues par game/match-report.js).
 */

// Pas initial d'échantillonnage des courbes de fin de partie, en secondes de jeu (doublé si la partie s'allonge)
export const MATCH_SAMPLE_INTERVAL = 2;

export function createMatchRecord() {
  return {
    sampleInterval: MATCH_SAMPLE_INTERVAL,
    nextSampleAt: 0,
    times: [],
    playerTiles: [],
    playerTroops: [],
    // id -> { id, name, hex, tiles: [], troops: [] }, séries alignées sur times
    nations: new Map(),
    markers: [],
    tilesExpanded: 0,
    tilesConquered: 0,
    tilesLost: 0,
    lostTo: new Map(),
    peakTiles: 0,
    peakTilesAt: 0,
    peakName: '', // nom complet du pays du joueur au plus grand de son étendue
    peakTroops: 0,
    biggestOffensive: null,
    landings: 0,
    landingsRepelled: 0,
    biggestLanding: null,
    contingentsSent: 0,
    troopsSent: 0,
    betrayalsCommitted: 0,
    betrayalsSuffered: 0,
    nationsEliminated: [], // identifiants
    tribesAnnexed: 0,
    // id allié -> instant de signature, puis alliances closes { name, start, end }
    openAlliances: new Map(),
    closedAlliances: [],
  };
}

// Appelé à chaque changement de propriétaire de tuile ; playerId est le joueur de cet écran.
export function noteTileTransfer(record, prevId, newOwner, playerId) {
  if (newOwner.isPlayer) {
    if (prevId === 0) record.tilesExpanded++;
    else record.tilesConquered++;
  } else if (prevId === playerId) {
    record.tilesLost++;
    record.lostTo.set(newOwner.id, (record.lostTo.get(newOwner.id) || 0) + 1);
  }
}

// Repère daté affiché sur les courbes (alliance, trahison, élimination, débarquement)
export function noteMatchEvent(record, time, kind, label) {
  record.markers.push({ t: time, kind, label });
}
