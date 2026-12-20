# CLAUDE.md — Casse-Pipe

Jeu de conquête territoriale temps réel (navigateur, cartes procédurales). **Ce fichier est la source de vérité unique** pour l'architecture, les règles et la carte des modules. `GEMINI.md` (Antigravity) est figé : ne jamais le modifier.

## Stack et contraintes techniques

- Jeu web statique local en **Vanilla HTML / CSS / ES Modules + Canvas 2D + Web Worker**.
- **Aucun bundler, aucun Node.js** : tous les imports JS doivent utiliser des chemins relatifs explicites se terminant par `.js`.
- Servi localement via `python -m http.server 8123` (voir `start.bat`).
- **Serveur de test local** : ne jamais laisser de processus `python -m http.server` tourner en arrière-plan après un test. Toujours réutiliser le port `8123` s'il écoute déjà, ou tuer systématiquement le serveur lancé dès la fin de la vérification.

## Règles strictes d'architecture

### 1. Séparation stricte en couches unidirectionnelles

| Couche | Dossier | Responsabilité | Interdictions |
| --- | --- | --- | --- |
| Configuration | `src/config/` | Constantes, tables de terrains, palettes, noms de factions, préréglages de cartes/difficulté | Zéro état mutable, zéro logique, zéro DOM |
| Utilitaires purs | `src/core/` | PRNG/bruit Simplex, files de priorité (`MinHeap`, `TypedMinHeap`), formatage pur | Zéro dépendance métier, zéro DOM |
| État | `src/state/` | Conteneurs de données (`GameState`, gestion élémentaire d'entités/tuiles, `AppStore`) | Zéro IA, zéro rendu Canvas, zéro DOM |
| Génération de carte | `src/map/` | Pipeline procédural exécutable dans un Web Worker + pont `MapService` | Zéro `window`/`document` hors `map-service.js` |
| Simulation métier | `src/game/` | Boucle 15 ticks/s, placement, frontières, ordres, combats, enclaves, naval A*, IA | Zéro accès DOM, zéro Canvas |
| Rendu Canvas 2D | `src/render/` | Caméra amortie, couches de relief/tactique, overlays pixels, labels, réticule, pastilles `A vs B` | Zéro manipulation du HUD HTML |
| Interface DOM | `src/ui/` | Contrôleurs DOM (écran titre, HUD, popovers, menu contextuel, toasts, entrées clavier/souris) | Zéro formule métier de combat/IA |
| Styles | `styles/` | Feuilles CSS modulaires chargées en ordre de cascade via `<link>` dans `index.html` | Aucun fichier monolithique |

Sens des dépendances autorisé :
`config` ← `core` ← `state` ← `map` / `game` ← `render` / `ui` ← `main.js`.

### 2. Limite anti-monolithe

Le critère principal est **une seule responsabilité claire par module** ; le nombre de lignes n'est qu'un signal.

- **Cible : 300 lignes maximum** par fichier source (`.js` et `.css`), idéalement 80 à 240.
- **Zone de vigilance (300 à 400 lignes)** : autorisée tant que le fichier garde une seule responsabilité. Si deux responsabilités distinctes y cohabitent, extraire la seconde dans un module dédié.
- **Plafond dur : 400 lignes**, à ne jamais dépasser, sauf exceptions ci-dessous.
- **Découper par responsabilité, jamais par compteur** : ne pas couper un mécanisme cohérent en plusieurs fichiers uniquement pour passer sous une limite, et ne pas compacter le code (lignes longues, logique entassée) pour gagner des lignes.
- **Exceptions explicites** (à justifier en une phrase dans l'en-tête du fichier) : tables de données de `src/config/`, et algorithme d'un seul tenant dont le découpage nuirait à la lisibilité ou au déterminisme (ordre des appels `rng()`).

### 3. En-tête de commentaire obligatoire (3 à 5 lignes max)

Tout fichier `.js` et `.css` doit commencer dès la ligne 1 par un bloc d'en-tête de **3 à 5 lignes maximum** :

```js
/**
 * Rôle : Description précise de la responsabilité unique du module.
 * Exports : symbolesPrincipauxExportés.
 * Dépendances : modules clés importés (ou aucune).
 */
```

En CSS, remplacer `Exports :` par `Portée :` et `Dépendances :` par les variables ou feuilles associées.
Dans `index.html`, `<!DOCTYPE html>` doit impérativement rester en **ligne 1** (suivi en lignes 2 à 4 d'un court commentaire HTML décrivant la structure de la page).

### 4. Maintenance continue

- Toute création, suppression, renommage ou modification structurelle doit mettre à jour :
  1. l'en-tête de commentaire des fichiers concernés,
  2. la carte d'arborescence ci-dessous.
- **Gestion de version obligatoire** : après toute modification fonctionnelle, visuelle ou corrective, incrémenter `GAME_VERSION` dans `src/config/constants.js` (affiché automatiquement dans l'écran titre) et reporter la même valeur par défaut dans `#app-version` de `index.html`.

### 5. Zéro régression et charte graphique

- Ne jamais altérer les formules de gameplay, le déterminisme des graines de carte ni l'ordre des appels `rng()` lors d'un refactor.
- Conserver strictement la direction artistique Apple Dark minimaliste :
  - `Syne` (700) pour le titre `Casse-Pipe` et `Victoire / Défaite`, police système pour le reste de l'UI.
  - États actifs en monochrome blanc/ivoire (`#f5f5f7`, texte sombre `#090c11`).
  - Pas d'effets néon bleus, pas d'émojis, pas de tirets cadratins (`—`) dans l'interface, pas de modales génériques centrées.

## Carte d'architecture finale

```text
casse-pipe/
├── index.html                  # Point d'entrée HTML et ordre de cascade CSS
├── favicon.ico                 # Favicon multi-tailles (16/32/48 px)
├── favicon.png                 # Favicon haute définition et Apple Touch Icon (192×192)
├── README.md                   # Présentation, subtilités du gameplay et guide Coolify / Cloudflare
├── Dockerfile                  # Image Nginx Alpine légère avec healthcheck pour Coolify
├── nginx.conf                  # Configuration Nginx (ES Modules, Web Worker, revalidation cache, /health)
├── .dockerignore               # Exclusions du contexte de build Docker
├── .gitignore                  # Exclusions Git (OS, IDE, logs, variables locales)
├── start.bat                   # Lancement serveur local Python (port 8123)
├── CLAUDE.md                   # Règles d'architecture et carte des modules (source de vérité)
├── GEMINI.md                   # Ancienne version Antigravity, figée, ne plus modifier
├── styles/
│   ├── tokens.css              # Variables CSS Apple Dark (couleurs, rayons, typographie)
│   ├── base.css                # Reset, canvas plein écran, boutons et verre dépoli
│   ├── title.css               # Écran titre plein écran, version, puce graine et boutons principaux
│   ├── atlas-dock.css          # Dock atlas, onglets géographie à curseur glissant et sélecteurs taille/IA
│   ├── color-picker.css        # Sélecteur de couleur joueur replié et déployable au survol
│   ├── hud-top.css             # Barre haute gauche/centre, invite de placement et contrôles
│   ├── hud-inspector.css       # Inspecteur contextuel en haut à droite
│   ├── popovers.css            # Menu compact, classement et menu clic droit
│   ├── hold-confirm.css        # Calque de remplissage d'appui long et indicateur de la touche R
│   ├── sound.css               # Volumes du menu en partie et bouton sourdine de l'écran titre (masqués, sans son pour l'instant)
│   ├── legend.css              # Panneau de légende à 2 onglets (Terrains, Commandes)
│   ├── diplomacy.css           # Cartes de décision diplomatique (barre de temps), boutons trahir et badges classement
│   ├── notices.css             # Colonne de notifications à droite, dépêches, noms cliquables et retour curseur
│   ├── hud-dock.css            # Dock bas, jauge d'efficacité et curseur offensif
│   ├── match-log.css           # Zone de log transparente en bas à gauche (sans scrollbar, coupe à mi-ligne)
│   ├── outcome.css             # Écran de fin sobre (actions, graine en bas à droite) et media queries
│   ├── stats-window.css        # Fenêtre flottante des statistiques (onglets glissants, agrandissement animé, défilement discret)
│   ├── stats-chart.css         # Onglet Évolution : filtres d'événements, graphique, courbes activables, infobulle
│   └── stats-summary.css       # Onglet Bilan : chiffres clés, balance des tuiles, colonnes thématiques
└── src/
    ├── main.js                 # Bootstrap et boucle requestAnimationFrame
    ├── config/
    │   ├── constants.js        # Version du jeu, constantes simulation, seuils et voisinages
    │   ├── terrain.js          # Types de terrains, modificateurs et palettes
    │   ├── map-presets.js      # Tailles de cartes et ratios terre/mer par archétype
    │   ├── factions.js         # Difficultés, palettes et noms des nations/tribus
    │   └── diplomacy.js        # Constantes d'alliances, trêves, statut traître, relations et émissaires
    ├── core/
    │   ├── noise.js            # PRNG déterministe, bruit Simplex 2D, FBM, helpers maths
    │   ├── min-heap.js         # MinHeap objet et TypedMinHeap sans allocation
    │   └── format.js           # Formatage effectifs/chrono et packing RGBA
    ├── state/
    │   ├── entity-store.js     # Création, reset, tuiles, stats et alertes d'entités
    │   ├── match-record.js     # Conteneur du compte rendu de partie (séries, compteurs du joueur, repères datés)
    │   ├── diplomacy-store.js  # Conteneur relations, alliances, trêves, traîtres, offres et dilemmes
    │   ├── game-state.js       # État mutable central d'une partie (GameState) et blocs 32 px à repeindre
    │   └── app-store.js        # État client/UI séparé de la simulation et réglages du menu mémorisés
    ├── map/
    │   ├── tectonics.js        # Primitives tectoniques par archétype
    │   ├── tectonics-rugged.js # Primitives tectoniques découpées (Archipel, Fjords)
    │   ├── coastline.js        # Synthèse du champ terrestre de base et côtes fractales
    │   ├── elevation.js        # Champs basse résolution, élévation et distance côtière
    │   ├── hydrology.js        # Priority-Flood, flux D8, rivières et lacs
    │   ├── classify.js         # Classification des tuiles, ombrage et composantes terrestres
    │   ├── base-layers.js      # Pré-calcul hors DOM des tampons RGBA Relief et Tactique (Worker)
    │   ├── generator.js        # Orchestration du pipeline de génération
    │   ├── worker.js           # Web Worker hors thread principal (zero-copy)
    │   └── map-service.js      # Pont client vers le Web Worker avec repli synchrone
    ├── game/
    │   ├── world-setup.js      # Peuplement initial des nations/tribus et placement joueur
    │   ├── labels.js           # Ancrage des noms au pôle d'inaccessibilité
    │   ├── frontiers.js        # Notation des tuiles et découpage en secteurs (grille 3 px)
    │   ├── front-split.js      # Scission des fronts continus trop longs ou pliés en fronts distincts
    │   ├── player-fronts.js    # Résumés tactiques nets (+X / 0 / -X) par secteur actif du joueur
    │   ├── player-alerts.js    # Dépêches d'attaque contre le joueur (agresseur et direction du front)
    │   ├── match-report.js     # Échantillons et faits du joueur pendant la partie, synthèse du bilan de fin
    │   ├── orders.js           # Lancement et annulation d'expansions/offensives
    │   ├── enclaves.js         # Absorption d'enclaves, encerclements, éliminations, victoire
    │   ├── combat-clash.js     # Chaleur combat jaune→rouge, consolidation sectorielle et chocs
    │   ├── combat.js           # Avancée tactique des vagues (terrain, densité locale, multi-fronts)
    │   ├── naval-coasts.js     # Recherche des côtes d'embarquement et d'accostage
    │   ├── naval-grid.js       # Grille océanique 3×3, bassins et visibilité sur mer
    │   ├── naval-pathfinder.js # Pathfinding océanique A* lissé et façade NavalNavigator
    │   ├── naval-arrival.js    # Arrivée des navires (cible revérifiée, renfort de tête de pont, accostage voisin) et retours visibles
    │   ├── amphibious.js       # Résolution des débarquements et têtes de pont (1.35× sur côte ennemie)
    │   ├── ships.js            # Inspection cible navale, lancement (vitesse selon charge) et transit aller/retour
    │   ├── diplomacy.js        # Évaluation, verdict des propositions, signatures, trahisons et offres d'alliance
    │   ├── diplomacy-dilemma.js # Délibération et résolution probabiliste des dilemmes de triangle d'alliances
    │   ├── diplomacy-events.js # Inspection UI (cible, alliances à renouveler), réactions guerre et érosion
    │   ├── contingent-endpoints.js # Hostilité territoriale, départ frontalier/côtier et ciblage sûr
    │   ├── contingent-path.js  # Pathfinding A* pondéré terre/mer/diplomatie pour les contingents
    │   ├── diplomacy-aid.js    # Envoi, suivi de route A*, transit et attrition diplomatique des contingents
    │   ├── emissaries.js       # Émissaires d'alliance : envoi, trajet discret terre/mer, interception, verdict à l'arrivée
    │   ├── contingent-fate.js  # Livraison, demi-tour visible, nation disparue, alliance rompue, blocage et rappel des contingents
    │   ├── diplomacy-ai.js     # Dissuasion alliée, défense mutuelle et diplomatie autonome IA
    │   ├── ai-borders.js       # Agitation IA, scan des frontières, menaces actives et rappel d'offensives
    │   ├── ai-bot.js           # Contrôleur décisionnel des tribus neutres (défense et expansion)
    │   ├── ai-profiles.js      # Archétypes de joueurs IA, estimation humaine et paliers 5 %
    │   ├── ai-naval.js         # Choix autonome de colonisation/assauts navals IA symétriques
    │   ├── ai.js               # Contrôleur IA symétrique (orchestration et nations humaines)
    │   └── engine.js           # Façade coordinatrice GameEngine (15 ticks/s)
    ├── render/
    │   ├── camera-framing.js   # Calculs purs de cadrage terrestre, dérive menu et panoramique souris borné
    │   ├── camera.js           # Caméra amortie (pan, zoom ancré, vols fluides, vue menu réactive)
    │   ├── terrain-layers.js   # Transfert zero-copy des tampons Relief et Tactique vers les canvas
    │   ├── fog-textures.js     # Génération/cache des sprites FBM et rendu des couches nuageuses
    │   ├── fog-transition.js   # Banc de brume opaque traversant l'écran de gauche à droite
    │   ├── pixel-overlays.js   # Overlays territoires (complets ou par blocs modifiés), chaleur combat et unités pixels
    │   ├── unit-sprites.js     # Sprites pixel 8 directions (navires + sillage en ligne), colonnes terrestres et émissaires
    │   ├── diplomacy-overlay.js # Surbrillance pixel des alliés, offres et trêves post-trahison
    │   ├── spawn-reveal.js     # Apparition organique aléatoire (rythme Poisson + éclosion radiale) des factions
    │   ├── label-icons.js      # Icônes vectorielles sur carte (couronne leader, alliance, guerre, trahison)
    │   ├── hud-canvas.js       # Prévisualisation spawn, labels (+ icônes diplomatiques) et réticule naval
    │   ├── frontline-pills.js  # Pastilles tactiques légères (+X / -X, masquées à 0, anti-chevauchement, remplissage d'appui long, zones cliquables)
    │   └── map-renderer.js     # Orchestrateur Canvas 2D MapRenderer
    └── ui/
        ├── dom.js              # Centralisation des références DOM
        ├── hold-to-confirm.js  # Appui long (bouton ou touche R) avec remplissage accéléré pour abandonner la partie
        ├── toast.js            # Aiguillage des messages : retour curseur, dépêche ou journal
        ├── dispatches.js       # Pile de dépêches à droite (durée selon gravité, regroupement, figée en pause/survol)
        ├── cursor-hint.js      # Retour d'action bref près du curseur, non journalisé
        ├── entity-links.js     # Noms de factions cliquables dans les notifications (localisation, surbrillance)
        ├── sound-settings.js   # Volumes musique/effets et sourdine, inactif en attendant un moteur audio
        ├── match-log.js        # Journal de partie en bas à gauche (texte préfixé par ">", agrandi en pause)
        ├── legend.js           # Contrôleur du panneau de légende à 2 onglets (Terrains, Commandes)
        ├── popovers.js         # Menu compact, bascule légende et classement cliquable (+ badges allié/trêve)
        ├── diplomacy-ui.js     # Cartes de décision : offres, renouvellements et alliances en fin de course
        ├── context-menu.js     # Menu contextuel clic droit (contingent, alliances, trahison, bateau)
        ├── title-screen.js     # Contrôleurs de l'écran titre
        ├── sliding-pill.js     # Curseur glissant élastique animé en transform (menu principal, statistiques)
        ├── hud.js              # Synchronisation HUD, inspecteur contextuel et contrôles du dock
        ├── outcome-screen.js   # Écran de fin sobre et fenêtre de statistiques sur données figées (bouton Actualiser)
        ├── floating-window.js  # Fenêtre flottante générique (déplacement en transform, redimensionnement, agrandissement FLIP)
        ├── outcome-chart.js    # Graphique SVG : axes, courbes activables et surlignables, infobulle
        ├── outcome-events.js   # Catégories à icône, filtres et frise d'événements regroupés sous le graphique
        ├── outcome-summary.js  # Bilan : chiffres clés, balance des tuiles, colonnes conquête, mer, diplomatie
        └── input.js            # Pointeur (dont appui long sur pastille de front), molette, raccourcis clavier et pan ZQSD/flèches
```


## Notes de travail propres à Claude

### Langue et ton
- Code, commentaires, en-têtes, messages de commit et textes d'interface : **en français**, comme l'existant.
- Commits au format de l'historique : `vX.Y.Z : résumé court des changements` quand la version change.

### Avant de modifier
- Lire l'en-tête (lignes 1 à 5) des modules concernés, puis la carte d'arborescence ci-dessous, pour placer le code dans la bonne couche (`config` ← `core` ← `state` ← `map`/`game` ← `render`/`ui` ← `main.js`).
- Respecter le sens des dépendances : un module `game/` n'importe jamais `render/` ni `ui/` ; `render/` ne touche jamais au HUD HTML.
- Taille des fichiers (règle 2 ci-dessus) : cible 300, plafond dur 400, découpage par responsabilité. Vérifier avant d'ajouter du code :
  ```bash
  wc -l $(git ls-files '*.js' '*.css') | sort -n | tail -15
  ```
  Un fichier qui passe 300 lignes avec une seule responsabilité n'a pas à être découpé ; ne jamais scinder un mécanisme cohérent juste pour le compteur.

### Après chaque modification (checklist)
1. En-tête 3 à 5 lignes à jour dans chaque fichier touché (Rôle / Exports / Dépendances, ou Portée en CSS).
2. Nouveau fichier, renommage ou suppression : mettre à jour la carte d'arborescence **dans ce fichier** (jamais dans `GEMINI.md`).
3. Nouvelle feuille CSS : ajouter le `<link>` dans `index.html` au bon rang de cascade.
4. Nouveau fichier ou dossier à la racine servi au navigateur : l'ajouter aux `COPY` du `Dockerfile`.
5. Changement fonctionnel, visuel ou correctif : incrémenter `GAME_VERSION` dans `src/config/constants.js` **et** la valeur par défaut de `#app-version` dans `index.html` (les deux doivent être identiques).
6. Si une règle de gameplay chiffrée change (constantes, seuils), mettre à jour la section correspondante du `README.md`.

### Vérification
- Aucun test automatisé ni build : la vérification se fait en lançant le jeu.
- Serveur local : configuration `casse-pipe` dans `.claude/launch.json` (port 8123), à démarrer avec l'outil de preview du navigateur intégré. Ne jamais lancer `python -m http.server` en tâche de fond via le shell ; arrêter le serveur à la fin de la vérification.
- Contrôler la console du navigateur (erreurs d'import ES Modules : chemins relatifs avec extension `.js` obligatoire).
- Le déterminisme des cartes compte : pour un refactor de `src/map/` ou `src/core/noise.js`, comparer une même graine avant/après (l'ordre des appels `rng()` ne doit pas changer).

### Pièges connus
- La génération de carte tourne dans un Web Worker (`src/map/worker.js`) : aucun accès `window`/`document` dans `src/map/` hors `map-service.js`, et les tampons sont transférés sans copie.
- Simulation à 15 ticks/s dans `src/game/engine.js` : éviter les allocations dans les boucles chaudes (voir `TypedMinHeap`).
- Charte graphique stricte (voir règle 5 ci-dessus) : pas d'émojis, pas de tirets cadratins `—` dans l'interface, pas de modale centrée générique, états actifs en blanc/ivoire.
