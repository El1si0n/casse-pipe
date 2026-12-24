/**
 * Rôle : Description des paramètres de partie choisis par le joueur (onglets, rubriques, valeurs admises, défauts, libellés).
 * Exports : RULE_GROUPS, MATCH_RULES, MAP_RULE_KEYS.
 * Dépendances : aucune. Table de données : une partie est décrite par un simple objet { clé : valeur }.
 */

// kind 'choice' : une valeur parmi options ; kind 'count' : 'auto' (selon la taille de carte) ou un nombre de 0 à max
// shapesMap : le réglage change la carte elle-même, qui doit être générée de nouveau
export const RULE_GROUPS = [
  {
    id: 'factions',
    label: 'Factions',
    sections: [
      {
        label: 'Peuplement',
        rules: [
          { key: 'nations', label: 'Nations', kind: 'count', max: 40, step: 1, def: 'auto' },
          {
            key: 'extraHumans',
            label: 'Joueurs supplémentaires',
            note: 'À plusieurs, avec un nombre de nations choisi',
            kind: 'choice',
            def: 'add',
            inertWhen: { key: 'nations', value: 'auto' },
            options: [
              { value: 'add', label: 'En plus des nations' },
              { value: 'replace', label: 'À leur place' },
            ],
          },
          { key: 'tribes', label: 'Tribus', kind: 'count', max: 150, step: 5, def: 'auto' },
          {
            key: 'tribeVigor',
            label: 'Vigueur des tribus',
            note: 'Croissance, expansion et raids',
            kind: 'choice',
            def: 'normal',
            options: [
              { value: 'passive', label: 'Passives' },
              { value: 'normal', label: 'Normales' },
              { value: 'fierce', label: 'Féroces' },
            ],
          },
          {
            key: 'spacing',
            label: 'Espacement des départs',
            note: 'Distance entre les nations',
            kind: 'choice',
            def: 'normal',
            options: [
              { value: 'tight', label: 'Serré' },
              { value: 'normal', label: 'Normal' },
              { value: 'wide', label: 'Large' },
            ],
          },
        ],
      },
      {
        label: 'Intelligence artificielle',
        rules: [
          {
            key: 'aggression',
            label: 'Agressivité',
            note: "Envie d'attaquer, sans changer l'habileté",
            kind: 'choice',
            def: 'level',
            options: [
              { value: 'low', label: 'Faible' },
              { value: 'level', label: 'Selon le niveau' },
              { value: 'high', label: 'Forte' },
            ],
          },
          {
            key: 'temper',
            label: 'Tempérament dominant',
            kind: 'choice',
            def: 'varied',
            options: [
              { value: 'varied', label: 'Varié' },
              { value: 'cautious', label: 'Prudent' },
              { value: 'impulsive', label: 'Impulsif' },
              { value: 'expansionist', label: 'Expansionniste' },
            ],
          },
          {
            key: 'mixedLevels',
            label: 'Niveaux mélangés',
            note: 'Chaque nation tire son niveau',
            kind: 'choice',
            def: false,
            options: [
              { value: false, label: 'Non' },
              { value: true, label: 'Oui' },
            ],
          },
        ],
      },
      {
        label: 'Diplomatie',
        rules: [
          {
            key: 'camps',
            label: 'Camps',
            note: 'Alliés jusqu’au bout, victoire partagée',
            kind: 'choice',
            def: 'none',
            options: [
              { value: 'none', label: 'Aucun' },
              { value: 'humans', label: 'Joueurs alliés' },
              { value: 2, label: '2' },
              { value: 3, label: '3' },
              { value: 4, label: '4' },
            ],
          },
          {
            key: 'alliances',
            label: 'Alliances',
            kind: 'choice',
            def: true,
            options: [
              { value: false, label: 'Non' },
              { value: true, label: 'Oui' },
            ],
          },
          {
            key: 'alliesMax',
            label: 'Alliés maximum',
            kind: 'choice',
            def: 2,
            inertWhen: { key: 'alliances', value: false },
            options: [
              { value: 1, label: '1' },
              { value: 2, label: '2' },
              { value: 3, label: '3' },
              { value: 4, label: '4' },
            ],
          },
          {
            key: 'allianceSeconds',
            label: 'Durée d’une alliance',
            kind: 'choice',
            def: 150,
            inertWhen: { key: 'alliances', value: false },
            options: [
              { value: 90, label: '1 min 30' },
              { value: 150, label: '2 min 30' },
              { value: 300, label: '5 min' },
              { value: 'endless', label: 'Illimitée' },
            ],
          },
          {
            key: 'betrayal',
            label: 'Poids d’une trahison',
            note: 'Marque de traître et rancune des nations',
            kind: 'choice',
            def: 'normal',
            inertWhen: { key: 'alliances', value: false },
            options: [
              { value: 'light', label: 'Léger' },
              { value: 'normal', label: 'Normal' },
              { value: 'heavy', label: 'Lourd' },
            ],
          },
          {
            key: 'truces',
            label: 'Trêves négociées',
            kind: 'choice',
            def: true,
            options: [
              { value: false, label: 'Non' },
              { value: true, label: 'Oui' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'world',
    label: 'Monde',
    sections: [
      {
        label: 'Carte',
        rules: [
          {
            key: 'landShare',
            label: 'Part des terres',
            note: 'Autour de la géographie choisie',
            kind: 'choice',
            shapesMap: true,
            def: 'normal',
            options: [
              { value: 'ocean', label: 'Océanique' },
              { value: 'normal', label: 'Normale' },
              { value: 'continental', label: 'Continentale' },
            ],
          },
          {
            key: 'climate',
            label: 'Climat',
            note: 'Biomes, neiges et mers froides',
            kind: 'choice',
            shapesMap: true,
            def: 'natural',
            options: [
              { value: 'glacial', label: 'Glaciaire' },
              { value: 'cold', label: 'Froid' },
              { value: 'natural', label: 'Naturel' },
              { value: 'warm', label: 'Chaud' },
              { value: 'arid', label: 'Aride' },
            ],
          },
          {
            key: 'soil',
            label: 'Fertilité des sols',
            note: 'Troupes nourries par les terres irriguées',
            kind: 'choice',
            shapesMap: true,
            def: 'normal',
            options: [
              { value: 'poor', label: 'Pauvre' },
              { value: 'normal', label: 'Normale' },
              { value: 'rich', label: 'Riche' },
            ],
          },
        ],
      },
      {
        label: 'Saisons',
        rules: [
          {
            key: 'startSeason',
            label: 'Saison de départ',
            kind: 'choice',
            def: 'random',
            options: [
              { value: 'random', label: 'Hasard' },
              { value: 'spring', label: 'Printemps' },
              { value: 'summer', label: 'Été' },
              { value: 'autumn', label: 'Automne' },
              { value: 'winter', label: 'Hiver' },
            ],
          },
          {
            key: 'yearMinutes',
            label: "Durée de l'année",
            note: 'En temps de jeu',
            kind: 'choice',
            def: 25,
            options: [
              { value: 10, label: '10 min' },
              { value: 15, label: '15 min' },
              { value: 25, label: '25 min' },
              { value: 40, label: '40 min' },
              { value: 'frozen', label: 'Figée' },
            ],
          },
          {
            key: 'severity',
            label: 'Rigueur',
            note: 'Neige, mousson, saison sèche',
            kind: 'choice',
            def: 'normal',
            options: [
              { value: 'none', label: 'Aucune' },
              { value: 'mild', label: 'Douce' },
              { value: 'normal', label: 'Normale' },
              { value: 'extreme', label: 'Extrême' },
            ],
          },
          {
            key: 'seaIce',
            label: 'Banquise',
            note: "Les mers froides gèlent l'hiver",
            kind: 'choice',
            def: true,
            inertWhen: { key: 'severity', value: 'none' },
            options: [
              { value: false, label: 'Non' },
              { value: true, label: 'Oui' },
            ],
          },
        ],
      },
      {
        label: 'Mer',
        rules: [
          {
            key: 'landings',
            label: 'Débarquements',
            note: 'Sans eux, seules les terres reliées sont prenables',
            kind: 'choice',
            def: true,
            options: [
              { value: false, label: 'Non' },
              { value: true, label: 'Oui' },
            ],
          },
          {
            key: 'shipsMax',
            label: 'Navires par faction',
            note: 'En mer au même moment',
            kind: 'choice',
            def: 3,
            inertWhen: { key: 'landings', value: false },
            options: [
              { value: 1, label: '1' },
              { value: 3, label: '3' },
              { value: 5, label: '5' },
              { value: 8, label: '8' },
            ],
          },
          {
            key: 'seaPerils',
            label: 'Tempêtes et naufrages',
            note: 'Navires, contingents et émissaires',
            kind: 'choice',
            def: 'normal',
            options: [
              { value: 'none', label: 'Aucun' },
              { value: 'rare', label: 'Rares' },
              { value: 'normal', label: 'Normaux' },
              { value: 'frequent', label: 'Fréquents' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'match',
    label: 'Règles',
    sections: [
      {
        label: 'Réalisme',
        rules: [
          {
            key: 'intel',
            label: 'Effectifs étrangers',
            note: 'Estimés, sauf ceux des alliés : émissaires et espions les précisent',
            kind: 'choice',
            def: false,
            options: [
              { value: false, label: 'Exacts' },
              { value: true, label: 'Estimés' },
            ],
          },
        ],
      },
      {
        label: 'Brouillard de guerre',
        rules: [
          {
            key: 'fog',
            label: 'Brouillard',
            note: 'Un nuage cache tout ce qui est loin de vous et de vos alliés',
            kind: 'choice',
            def: false,
            options: [
              { value: false, label: 'Non' },
              { value: true, label: 'Oui' },
            ],
          },
          {
            key: 'sight',
            label: 'Portée de la vue',
            note: 'Au-delà de vos frontières',
            kind: 'choice',
            def: 'normal',
            inertWhen: { key: 'fog', value: false },
            options: [
              { value: 'short', label: 'Courte' },
              { value: 'normal', label: 'Normale' },
              { value: 'far', label: 'Longue' },
            ],
          },
          {
            key: 'expeditions',
            label: 'Expéditions',
            note: 'Hommes engagés pour découvrir la carte',
            kind: 'choice',
            def: 'normal',
            inertWhen: { key: 'fog', value: false },
            options: [
              { value: 'none', label: 'Interdites' },
              { value: 'light', label: 'Abordables' },
              { value: 'normal', label: 'Coûteuses' },
              { value: 'steep', label: 'Ruineuses' },
            ],
          },
        ],
      },
      {
        label: 'Départ',
        rules: [
          {
            key: 'capital',
            label: 'Capitale',
            note: 'Au hasard, la partie démarre aussitôt',
            kind: 'choice',
            def: 'chosen',
            options: [
              { value: 'chosen', label: 'Choisie' },
              { value: 'random', label: 'Au hasard' },
            ],
          },
          {
            key: 'startMap',
            label: 'Carte de départ',
            note: 'Ce que montrent le menu et le choix de la capitale',
            kind: 'choice',
            def: 'relief',
            options: [
              { value: 'relief', label: 'Complète' },
              { value: 'contour', label: 'Contour' },
            ],
          },
          {
            key: 'startTroops',
            label: 'Troupes de départ',
            note: 'Joueur et nations',
            kind: 'choice',
            def: 1000,
            options: [
              { value: 500, label: '500' },
              { value: 1000, label: '1 000' },
              { value: 1500, label: '1 500' },
              { value: 2000, label: '2 000' },
            ],
          },
          {
            key: 'growth',
            label: 'Croissance des troupes',
            note: 'Pour toutes les factions',
            kind: 'choice',
            def: 1,
            options: [
              { value: 0.75, label: '0,75×' },
              { value: 1, label: '1×' },
              { value: 1.5, label: '1,5×' },
              { value: 2, label: '2×' },
            ],
          },
        ],
      },
      {
        label: 'Fin de partie',
        rules: [
          {
            key: 'victoryShare',
            label: 'Victoire',
            note: 'Terres à tenir ou dernier en lice',
            kind: 'choice',
            def: 0.9,
            options: [
              { value: 0.5, label: '50 %' },
              { value: 0.6, label: '60 %' },
              { value: 0.75, label: '75 %' },
              { value: 0.9, label: '90 %' },
              { value: 'last', label: 'Dernière faction' },
              { value: 'lastNation', label: 'Dernière nation' },
            ],
          },
          {
            key: 'timeLimit',
            label: 'Limite de temps',
            note: "La plus grande faction l'emporte",
            kind: 'choice',
            def: 'none',
            options: [
              { value: 'none', label: 'Aucune' },
              { value: 5, label: '5 min' },
              { value: 15, label: '15 min' },
              { value: 30, label: '30 min' },
              { value: 45, label: '45 min' },
            ],
          },
        ],
      },
    ],
  },
];

export const MATCH_RULES = RULE_GROUPS.flatMap((g) => g.sections.flatMap((s) => s.rules));
export const MAP_RULE_KEYS = MATCH_RULES.filter((rule) => rule.shapesMap).map((rule) => rule.key);
