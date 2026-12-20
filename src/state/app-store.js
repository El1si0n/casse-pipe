/**
 * Rôle : État de session client/UI (configuration de partie, viewport, survol, pointeur, clavier).
 * Exports : createAppStore.
 * Dépendances : aucune.
 */

function loadSavedPlayerColor() {
  try {
    return window.localStorage.getItem('casse-pipe:playerColor') || 'blue';
  } catch {
    return 'blue';
  }
}

export function createAppStore(initialSeed) {
  return {
    config: {
      archetype: 'continents',
      size: 'standard',
      difficulty: 'normal',
      seed: initialSeed,
      playerColor: loadSavedPlayerColor(),
    },
    viewport: {
      width: 1280,
      height: 720,
      dpr: 1,
    },
    hoverTile: null,
    hoveredOfferEntityId: 0,
    activeContextTarget: null,
    contextMarker: null,
    keysPressed: new Set(),
    pointer: {
      down: false,
      button: 0,
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
      moved: false,
    },
  };
}
