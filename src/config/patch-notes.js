/**
 * Rôle : Notes de version affichées au clic sur le numéro de version de l'écran titre (principaux changements depuis la version publiée précédente).
 * Exports : PATCH_NOTES.
 * Dépendances : aucune.
 */

export const PATCH_NOTES = Object.freeze({
  previous: '0.10.11',
  sections: Object.freeze([
    {
      title: 'Paramètres de partie',
      items: [
        'Nouvelle fenêtre Paramètres : factions, IA, diplomatie, monde, mer, départ et fin de partie.',
        'Nations et tribus au choix, saison de départ, durée de l\'année et rigueur du climat.',
        'Victoire de 50 à 90 % des terres, limite de temps, capitale au hasard.',
        'Réglages mémorisés et rappelés dans le bilan de fin.',
      ],
    },
    {
      title: 'Monde',
      items: [
        'Cartes agrandies et nouvelle taille Immense.',
        'Part des terres, climat et fertilité des sols réglables.',
        'Banquise : l\'hiver, détroits, fjords et baies des mers froides gèlent et se traversent à pied.',
        'Année allongée à 25 minutes, neige qui gagne les terres tuile par tuile.',
      ],
    },
    {
      title: 'Gameplay et IA',
      items: [
        'Fronts plus stables : ils ne se scindent et ne fusionnent plus sans cesse.',
        'Une autre faction peut gagner la partie en atteignant le seuil de victoire.',
        'Trêves plus rares : chaque nation a sa fierté.',
        'Plus de 750 noms de nations et de tribus.',
      ],
    },
    {
      title: 'Interface',
      items: [
        'Étiquettes de front plus fluides, toujours ramenées dans le champ visible.',
        'Jouer pendant une génération attend la bonne carte.',
      ],
    },
  ]),
});
