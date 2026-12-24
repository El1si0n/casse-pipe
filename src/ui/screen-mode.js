/**
 * Rôle : Nature de l'écran et du pointeur : petit écran (mêmes seuils que styles/menu-compact.css, hud-compact.css et overlays-compact.css), appareil tactile, marges imposées par l'encoche et la barre du système.
 * Exports : isCompactScreen, isTouchDevice, isTouch, safeInsets.
 * Dépendances : aucune (DOM navigateur, variables --safe-* de styles/tokens.css).
 */

const compactQuery = window.matchMedia('(max-width: 640px), (max-height: 500px)');
const coarseQuery = window.matchMedia('(pointer: coarse)');

/** Téléphone, tenu droit ou couché (ou fenêtre aussi petite). */
export function isCompactScreen() {
  return compactQuery.matches;
}

/** Appareil dont le doigt est le pointeur principal. */
export function isTouchDevice() {
  return coarseQuery.matches;
}

/** Geste au doigt. Un stylet compte comme un doigt sur une tablette, comme une souris sur une tablette graphique. */
export function isTouch(e) {
  return e.pointerType === 'touch' || (e.pointerType === 'pen' && coarseQuery.matches);
}

export function safeInsets() {
  const style = getComputedStyle(document.documentElement);
  const read = (side) => parseFloat(style.getPropertyValue(`--safe-${side}`)) || 0;
  return { top: read('top'), right: read('right'), bottom: read('bottom'), left: read('left') };
}
