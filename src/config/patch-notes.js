/**
 * Rôle : Notes de version affichées au clic sur le numéro de version de l'écran titre (principaux changements depuis la version publiée précédente).
 * Exports : PATCH_NOTES.
 * Dépendances : aucune.
 */

export const PATCH_NOTES = Object.freeze({
  previous: '0.10.43',
  sections: Object.freeze([
    {
      title: 'À plusieurs',
      items: [
        'Salons privés de 2 à 8 joueurs, à rejoindre avec un code de 5 caractères.',
        'Nations et tribus de l\'IA partagent la carte avec les joueurs.',
        'L\'hôte choisit la carte, la pause et la vitesse pour tous.',
        'Le pays d\'un joueur qui part, ou perd sa connexion, passe à l\'IA.',
      ],
    },
    {
      title: 'Espions (option)',
      items: [
        'L\'effectif relevé n\'est connu qu\'au retour de l\'espion.',
        'Risque d\'être démasqué à la frontière : 30 à 70\u00a0% selon la relation.',
        'Les hommes engagés sont rendus si l\'espion rentre vivant.',
      ],
    },
  ]),
});
