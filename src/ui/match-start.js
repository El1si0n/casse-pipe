/**
 * Rôle : Ouverture d'une partie à l'écran : révélation des factions et cadrage pour choisir sa capitale, ou vol vers la capitale (choisie ou tirée au hasard).
 * Exports : createMatchStart.
 * Dépendances : aucune (moteur, rendu et caméra reçus en paramètres).
 */

export function createMatchStart({ app, engine, renderer, camera }) {
  function flyToCapital(duration = 0.95) {
    renderer.updateTerritoryOverlay(engine);
    camera.flyTo(engine.player.labelX, engine.player.labelY, Math.max(camera.zoom * 1.24, 3.0), duration);
  }

  // freshMap : la carte vient d'être générée, la caméra repart d'une vue d'ensemble
  function openSpawn({ freshMap = false } = {}) {
    const { width, height } = engine.map;
    const { width: viewW, height: viewH } = app.viewport;
    if (freshMap) camera.fitMap(width, height, viewW, viewH, true, true, 1.45, false);

    // Sans site viable (carte saturée), le joueur choisit lui-même
    if (engine.rules.capital === 'random' && engine.spawnAtRandom()) {
      flyToCapital(1.6);
      return;
    }
    renderer.updateTerritoryOverlay(engine);
    renderer.triggerSpawnReveal(engine);
    camera.fitMap(width, height, viewW, viewH, false, false, freshMap ? 1.25 : 1.45);
  }

  return { flyToCapital, openSpawn };
}
