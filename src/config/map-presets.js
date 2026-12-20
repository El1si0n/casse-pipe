/**
 * Rôle : Préréglages de dimensions de carte et ratios cibles terre/mer par archétype.
 * Exports : MAP_PRESETS, getTargetLandRatio.
 * Dépendances : aucune.
 */

export const MAP_PRESETS = {
  compact: { width: 660, height: 424, label: 'Compacte' },
  standard: { width: 850, height: 544, label: 'Standard' },
  large: { width: 1100, height: 704, label: 'Vaste' },
};

export function getTargetLandRatio(archetype) {
  if (archetype === 'archipelago') return 0.25;
  if (archetype === 'fjords') return 0.32;
  if (archetype === 'pangea') return 0.41;
  return 0.34;
}
