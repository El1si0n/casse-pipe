/**
 * Rôle : Dimensions de carte, libellés des archétypes, ratios cibles terre/mer et effets des paramètres du monde (part des terres, climat, sols).
 * Exports : MAP_PRESETS, ARCHETYPE_LABELS, LAND_SHARES, CLIMATE_SHIFTS, SOIL_YIELDS, getTargetLandRatio.
 * Dépendances : aucune.
 */

export const MAP_PRESETS = {
  compact: { width: 850, height: 544, label: 'Compacte' },
  standard: { width: 1100, height: 704, label: 'Standard' },
  large: { width: 1400, height: 896, label: 'Vaste' },
  huge: { width: 1700, height: 1088, label: 'Immense' },
};

export const ARCHETYPE_LABELS = {
  continents: 'Continents',
  archipelago: 'Archipel',
  pangea: 'Pangée',
  fjords: 'Fjords',
};

// Paramètre « Part des terres » : spread élargit les lobes continentaux ; emerged est la part des terres naturelles
// qui reste hors de l'eau quand la mer monte (côtes basses noyées, îles et détroits)
export const LAND_SHARES = {
  ocean: { spread: 1, emerged: 0.62 },
  normal: { spread: 1, emerged: 1 },
  continental: { spread: 1.25, emerged: 1 },
};

// Paramètre « Climat », sur l'échelle 0 à 1 des températures de la carte (le relief et les côtes ne changent pas).
// Température = scale × température naturelle + offset : le froid pèse surtout sur les tropiques (les pôles restent
// jouables), la chaleur surtout sur les pôles (l'équateur ne devient pas plus brûlant qu'il ne l'est).
// dryness : exposant appliqué au rang d'humidité (au-delà de 1, les terres sèches gagnent du terrain)
export const CLIMATE_SHIFTS = {
  glacial: { scale: 0.6, offset: -0.02, dryness: 1 },
  cold: { scale: 0.8, offset: -0.01, dryness: 1 },
  natural: { scale: 1, offset: 0, dryness: 1 },
  warm: { scale: 0.65, offset: 0.35, dryness: 1 },
  arid: { scale: 0.8, offset: 0.2, dryness: 2.2 },
};

// Paramètre « Fertilité des sols » : multiplicateur de la fertilité de chaque tuile, plafonnée à 1
export const SOIL_YIELDS = { poor: 0.4, normal: 1, rich: 1.7 };

export function getTargetLandRatio(archetype) {
  if (archetype === 'archipelago') return 0.25;
  if (archetype === 'fjords') return 0.32;
  if (archetype === 'pangea') return 0.41;
  return 0.34;
}
