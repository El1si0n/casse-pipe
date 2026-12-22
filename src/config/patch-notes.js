/**
 * Rôle : Notes de version affichées au clic sur le numéro de version de l'écran titre (principaux changements depuis la version publiée précédente).
 * Exports : PATCH_NOTES.
 * Dépendances : aucune.
 */

export const PATCH_NOTES = Object.freeze({
  previous: '0.10.30',
  sections: Object.freeze([
    {
      title: 'Gameplay',
      items: [
        'Siège : une poche encerclée ne reçoit plus de renforts, s\'épuise puis capitule.',
        'Lassitude de guerre : un long conflit freine la croissance et affaiblit les défenses.',
        'Offensives réglables de 5 à 95 % des troupes.',
      ],
    },
    {
      title: 'Renseignement (option)',
      items: [
        'Effectifs étrangers estimés : seuls ceux des alliés restent exacts.',
        'Espions à envoyer au cœur d\'un pays pour connaître ses forces.',
      ],
    },
    {
      title: 'Diplomatie et IA',
      items: [
        'Appel à l\'aide : un allié agressé compte sur vous et retient votre inaction.',
        'Alliances : mêmes chances et mêmes délais pour le joueur et les IA.',
        'En Calme, les nations attendent environ 6 minutes avant de s\'attaquer entre elles.',
        'Chaque IA garde un avis durable, parfois faux, sur les forces de ses adversaires.',
      ],
    },
    {
      title: 'Technique et interface',
      items: [
        'Génération des cartes partagée entre les cœurs du processeur.',
        'Préparation de la partie et vues Géographie calculées à l\'avance.',
        'Écran de fin épuré : l\'interface s\'efface devant la carte.',
      ],
    },
  ]),
});
