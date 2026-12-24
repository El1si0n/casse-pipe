/**
 * Rôle : Modes de jeu proposés dans les paramètres : jeu de base (Original ou Complet) et modes à cumuler, décrits par les seuls réglages qu'ils changent.
 * Exports : GAME_BASES, GAME_MODES, OWN_MODES_MAX, MODE_NAME_MAX, MODE_NOTE_MAX.
 * Dépendances : aucune. Table de données : les clés de rules sont celles de match-rules.js.
 */

// isReady: false : annoncé dans le menu, mais pas encore jouable
export const GAME_BASES = [
  { id: 'original', label: 'Original', isReady: true },
  { id: 'full', label: 'Complet', isReady: false },
];

// isLoose : le mode reste actif quelle que soit la valeur choisie ensuite, tant qu'elle n'est pas celle de la partie classique
export const GAME_MODES = [
  {
    id: 'intel',
    label: 'Effectifs estimés',
    note: 'Les armées étrangères se devinent, vos espions les précisent',
    isReady: true,
    rules: { intel: true },
  },
  {
    // Seul : une nation. À plusieurs : la place de cette nation revient aux joueurs, il ne reste que des tribus
    id: 'rivals',
    label: 'Rivaux',
    note: 'Une seule nation contre vous, ou les joueurs entre eux, parmi les tribus',
    isReady: true,
    rules: { nations: 1, extraHumans: 'replace', alliances: false, victoryShare: 'lastNation' },
  },
  {
    id: 'fog',
    label: 'Brouillard de guerre',
    note: 'Un nuage cache la carte, vos expéditions la découvrent',
    isReady: true,
    rules: { fog: true, startMap: 'contour' },
  },
  {
    id: 'coalition',
    label: 'Coalition',
    note: 'Deux camps fixes, une victoire partagée. Leur nombre se règle dans Factions',
    isReady: true,
    isLoose: true,
    rules: { camps: 2 },
  },
];

// Modes enregistrés par le joueur
export const OWN_MODES_MAX = 12;
export const MODE_NAME_MAX = 28;
export const MODE_NOTE_MAX = 90;
