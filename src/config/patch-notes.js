/**
 * Rôle : Notes de version affichées au clic sur le numéro de version de l'écran titre (principaux changements depuis la version publiée précédente).
 * Exports : PATCH_NOTES.
 * Dépendances : aucune.
 */

export const PATCH_NOTES = Object.freeze({
  previous: '0.1.25',
  sections: Object.freeze([
    {
      title: 'Monde',
      items: [
        'Relief né de la tectonique des plaques : cordillères, rifts, arcs volcaniques et vieux massifs.',
        'Érosion et fleuves : vallées, gorges, fleuves jusqu\'à 3 tuiles de large, deltas, lacs, fjords et rias.',
        'Fonds marins réalistes : plateau continental, talus, plaines abyssales, fosses et dorsales.',
        'Climat et biomes : steppe, taïga, toundra, désert, jungle, marais et glacier.',
      ],
    },
    {
      title: 'Gameplay',
      items: [
        'Fertilité : les terres proches de l\'eau douce nourrissent jusqu\'à 70 % de troupes en plus.',
        'Saisons : l\'hiver et la mousson ralentissent les vagues et usent les colonnes.',
        'Usure par biome pour les contingents et les escortes d\'émissaires.',
        'Périls de la mer : vitesse selon les fonds, tempêtes et naufrages au large.',
        'Lacs et fleuves navigables pour débarquer sur l\'autre rive.',
      ],
    },
    {
      title: 'Diplomatie et IA',
      items: [
        'Trêves négociées par émissaire, selon le bilan de la guerre.',
        'Émissaires escortés qui reviennent au pays et se rappellent d\'un clic.',
        'L\'IA lit le terrain : secteur praticable, contournement des barrières, terres riches, bévues rares.',
      ],
    },
    {
      title: 'Interface',
      items: [
        'Vues Paysage, Politique et Géographie (V), six lectures de la Géographie (Maj+V).',
        'Inspecteur enrichi : effets chiffrés de la tuile, climat et saison en cours.',
        'Génération plus rapide, climat calculé en parallèle.',
        'Notes de version au clic sur le numéro de version.',
      ],
    },
  ]),
});
