/**
 * Rôle : Historique des notes de version de l'écran titre : une entrée par version publiée sur GitHub, de la plus récente à la plus ancienne.
 * Exports : PATCH_NOTES (isMajor : mise à jour majeure, annoncée par un indicateur plus visible).
 * Dépendances : aucune.
 */

export const PATCH_NOTES = Object.freeze([
  {
    version: '0.16.0',
    isMajor: true,
    date: '25 déc. 2026',
    sections: [
      {
        title: 'Pays et noms',
        items: [
          'Le titre d\'un pays suit sa taille, de la Seigneurie à l\'Empire, et chaque culture a son écriture sur la carte.',
          'Le lieu de la capitale décide de la culture d\'un pays : montagnards, marins, gens du désert…',
          'Les tribus ont un caractère et grandissent par poussées, sans taille maximale.',
        ],
      },
      {
        title: 'Monde',
        items: [
          'Continents, Pangée, Archipel et Fjords redessinés, avec sept silhouettes chacun.',
          'En hiver, la glace avance depuis les côtes et prend aussi les lacs, les fleuves et les rivières.',
          'Climat et fertilité revus : la pluie nourrit les plaines, déserts et glaciers coûtent plus cher.',
        ],
      },
      {
        title: 'Partie',
        items: [
          'Nouveau mode Seul contre tous : les joueurs face à toutes les nations liguées.',
          'Nouveaux réglages : taille des pays à la fondation, paix d\'ouverture, trêves plus longues, trahison impossible.',
          'Un point signale chaque réglage modifié, et un réglage sans effet dit pourquoi.',
        ],
      },
      {
        title: 'Interface',
        items: [
          'Chaque vue répond à une question : la force en Paysage, les relations en Politique, le terrain en Géographie.',
          'À plusieurs, les invités voient les réglages que l\'hôte a changés.',
        ],
      },
    ],
  },
  {
    version: '0.10.95',
    isMajor: true,
    date: '24 déc. 2026',
    sections: [
      {
        title: 'Modes de jeu',
        items: [
          'Nouvel onglet Modes dans les paramètres : Effectifs estimés, Rivaux, Brouillard de guerre et Coalition, à cumuler.',
          'Vos modes : enregistrez vos propres réglages sous le nom de votre choix.',
          'Brouillard de guerre : un nuage cache le monde, vos frontières, vos alliés et vos expéditions le découvrent.',
          'Coalition : de deux à quatre camps alliés jusqu\'au bout, pour une victoire partagée.',
        ],
      },
      {
        title: 'Combat',
        items: [
          'Deux offensives adverses menées côte à côte se heurtent par le flanc.',
          'Une région encerclée qui gagne du terrain ne se rend plus.',
          'Réduit à moins de 5 cases, un pays disparaît au profit de son dernier assaillant.',
        ],
      },
      {
        title: 'IA',
        items: [
          'Les nations surveillent leurs flancs, battent en retraite et secourent leurs régions coupées, avec des erreurs selon le niveau.',
        ],
      },
      {
        title: 'Téléphone',
        items: [
          'Notifications, journal et volets ne se recouvrent plus, et le jeu s\'ajoute à l\'écran d\'accueil.',
        ],
      },
    ],
  },
  {
    version: '0.10.75',
    isMajor: true,
    date: '23 déc. 2026',
    sections: [
      {
        title: 'Téléphone et tablette',
        items: [
          'Le jeu se joue au doigt : toucher pour attaquer, appui long pour le menu tactique, pincer pour zoomer.',
          'Menus et commandes adaptés aux petits écrans, droits ou couchés.',
        ],
      },
      {
        title: 'Combat',
        items: [
          'Encerclement : une région coupée du pays garde sa garnison, recrute et se bat seule jusqu\'à la jonction ou la reddition.',
          'Un contingent allié peut secourir une région encerclée.',
          'Aucun front n\'avance de plus de 6 cases par seconde : le surplus élargit l\'assaut.',
          'Débarquement : plus l\'armée est nombreuse, plus la tête de pont est large.',
        ],
      },
      {
        title: 'IA',
        items: [
          'Calme, Équilibrée et Impitoyable ont chacune leur façon de jouer, toujours sans bonus.',
        ],
      },
      {
        title: 'À plusieurs',
        items: [
          'Noms de joueur jusqu\'à 28 caractères.',
        ],
      },
    ],
  },
  {
    version: '0.10.60',
    date: '23 déc. 2026',
    sections: [
      {
        title: 'À plusieurs',
        items: [
          'Choix du départ : les drapeaux des autres joueurs se déplacent en direct sur la carte.',
          'Fenêtre du salon revue : code bien visible, joueurs, hôte et déconnectés mieux distingués.',
        ],
      },
      {
        title: 'Partie',
        items: [
          'Abandonner depuis le menu : l\'IA gouverne votre pays et vous pouvez observer la suite.',
          'L\'écran de fin se rouvre depuis le menu quand on continue ou observe.',
        ],
      },
    ],
  },
  {
    version: '0.10.55',
    date: '23 déc. 2026',
    sections: [
      {
        title: 'Interface',
        items: [
          'Paramètres : la fenêtre s\'ouvre juste au-dessus de la barre de choix de carte.',
          'À plusieurs : le salon devient une fenêtre compacte, déplaçable et refermable sans le quitter.',
          'Une fenêtre déplacée retrouve sa place à la réouverture.',
          'Notes de version : historique complet avec flèches et indicateur de nouveautés.',
        ],
      },
    ],
  },
  {
    version: '0.10.50',
    date: '23 déc. 2026',
    sections: [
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
    ],
  },
  {
    version: '0.10.48',
    isMajor: true,
    date: '23 déc. 2026',
    sections: [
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
    ],
  },
  {
    version: '0.10.43',
    isMajor: true,
    date: '23 déc. 2026',
    sections: [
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
    ],
  },
  {
    version: '0.10.30',
    isMajor: true,
    date: '22 déc. 2026',
    sections: [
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
    ],
  },
  {
    version: '0.10.11',
    isMajor: true,
    date: '21 déc. 2026',
    sections: [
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
    ],
  },
  {
    version: '0.1.25',
    isMajor: true,
    date: '21 déc. 2026',
    sections: [
      {
        title: 'Diplomatie',
        items: [
          'Les alliances se proposent par émissaire, qui peut être intercepté en territoire hostile.',
          'Les contingents bloqués ou devenus inutiles font demi-tour.',
        ],
      },
      {
        title: 'Interface',
        items: [
          'Fenêtre de statistiques en fin de partie, avec graphique d\'évolution et bilan.',
          'Dépêches à droite de l\'écran, avec noms de factions cliquables.',
          'Appui long pour abandonner une partie.',
        ],
      },
    ],
  },
  {
    version: '0.1.3',
    date: '20 déc. 2026',
    sections: [
      {
        title: 'Diplomatie et IA',
        items: [
          'Dilemmes d\'alliances : une nation alliée à deux ennemis doit choisir son camp.',
          'IA des nations et des tribus revue.',
        ],
      },
      {
        title: 'Interface',
        items: [
          'Icônes diplomatiques sur la carte.',
          'Classement cliquable.',
          'Numéro de version sur l\'écran titre.',
        ],
      },
    ],
  },
]);
