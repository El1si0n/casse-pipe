/**
 * Rôle : Notes de version affichées au clic sur le numéro de version de l'écran titre (principaux changements depuis la version publiée précédente).
 * Exports : PATCH_NOTES.
 * Dépendances : aucune.
 */

export const PATCH_NOTES = Object.freeze({
  previous: '0.10.48',
  sections: Object.freeze([
    {
      title: 'À plusieurs',
      items: [
        'Connexion perdue : le jeu se reconnecte seul et rattrape la partie.',
        'Page rechargée ou fermée : on peut revenir dans la partie en cours.',
        'Après 20 secondes d\'absence, l\'IA défend le pays jusqu\'au retour du joueur.',
        'Quitter volontairement la partie reste définitif.',
        'Si un ordinateur s\'écarte des autres, il recalcule sa partie.',
      ],
    },
  ]),
});
