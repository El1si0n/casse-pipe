# GEMINI.md — Architecture et règles de maintenance de Casse-Pipe

Ce document définit l'architecture modulaire et les règles strictes que tout agent ou contributeur doit respecter lors des évolutions futures de **Casse-Pipe**.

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

- **Maximum absolu : 300 lignes** par fichier source (`.js` et `.css`).
- Cible idéale : **80 à 240 lignes**, **une seule responsabilité claire** par module.
- Si une évolution fait dépasser 300 lignes, découper immédiatement la nouvelle responsabilité dans un module dédié.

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
  2. la carte d'arborescence ci-dessous dans `GEMINI.md`.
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
├── GEMINI.md                   # Règles d'architecture et carte des modules
├── styles/
│   ├── tokens.css              # Variables CSS Apple Dark (couleurs, rayons, typographie)
│   ├── base.css                # Reset, canvas plein écran, boutons et verre dépoli
│   ├── title.css               # Écran titre plein écran, version, puce graine et boutons principaux
│   ├── atlas-dock.css          # Dock atlas, onglets géographie glissants et sélecteurs taille/IA
│   ├── color-picker.css        # Sélecteur de couleur joueur replié et déployable au survol
│   ├── hud-top.css             # Barre haute gauche/centre, invite de placement et contrôles
│   ├── hud-inspector.css       # Inspecteur contextuel en haut à droite
│   ├── popovers.css            # Menu compact, classement et menu clic droit
│   ├── legend.css              # Panneau de légende à 2 onglets (Terrains, Commandes)
│   ├── diplomacy.css           # Offres d'alliance entrantes, boutons trahir et badges classement
│   ├── hud-dock.css            # Dock bas, jauge d'efficacité et curseur offensif
│   ├── match-log.css           # Zone de log transparente en bas à gauche (sans scrollbar, coupe à mi-ligne)
│   └── outcome.css             # Toast, écran de fin (Victoire/Défaite) et media queries
└── src/
    ├── main.js                 # Bootstrap et boucle requestAnimationFrame
    ├── config/
    │   ├── constants.js        # Version du jeu, constantes simulation, seuils et voisinages
    │   ├── terrain.js          # Types de terrains, modificateurs et palettes
    │   ├── map-presets.js      # Tailles de cartes et ratios terre/mer par archétype
    │   ├── factions.js         # Difficultés, palettes et noms des nations/tribus
    │   └── diplomacy.js        # Constantes d'alliances, trêves, statut traître et relations
    ├── core/
    │   ├── noise.js            # PRNG déterministe, bruit Simplex 2D, FBM, helpers maths
    │   ├── min-heap.js         # MinHeap objet et TypedMinHeap sans allocation
    │   └── format.js           # Formatage effectifs/chrono et packing RGBA
    ├── state/
    │   ├── entity-store.js     # Création, reset, tuiles, stats et alertes d'entités
    │   ├── diplomacy-store.js  # Conteneur relations, alliances, trêves, traîtres, offres et dilemmes
    │   ├── game-state.js       # État mutable central d'une partie (GameState)
    │   └── app-store.js        # État client/UI séparé de la simulation
    ├── map/
    │   ├── tectonics.js        # Primitives tectoniques par archétype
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
    │   ├── player-fronts.js    # Résumés tactiques nets (+X / 0 / -X) par secteur actif du joueur
    │   ├── orders.js           # Lancement et annulation d'expansions/offensives
    │   ├── enclaves.js         # Absorption d'enclaves, encerclements, éliminations, victoire
    │   ├── combat-clash.js     # Chaleur combat jaune→rouge, consolidation sectorielle et chocs
    │   ├── combat.js           # Avancée tactique des vagues (terrain, densité locale, multi-fronts)
    │   ├── naval-coasts.js     # Recherche des côtes d'embarquement et d'accostage
    │   ├── naval-grid.js       # Grille océanique 3×3, bassins et visibilité sur mer
    │   ├── naval-pathfinder.js # Pathfinding océanique A* lissé et façade NavalNavigator
    │   ├── amphibious.js       # Résolution des débarquements et têtes de pont (1.35× sur côte ennemie)
    │   ├── ships.js            # Inspection cible navale, lancement (vitesse selon charge) et transit
    │   ├── diplomacy.js        # Évaluation, propositions, signatures, trahisons et offres d'alliance
    │   ├── diplomacy-dilemma.js # Délibération et résolution probabiliste des dilemmes de triangle d'alliances
    │   ├── diplomacy-events.js # Inspection UI, réactions guerre (ennemi commun, triangle) et érosion
    │   ├── contingent-endpoints.js # Hostilité territoriale, départ frontalier/côtier et ciblage sûr
    │   ├── contingent-path.js  # Pathfinding A* pondéré terre/mer/diplomatie pour les contingents
    │   ├── diplomacy-aid.js    # Envoi, suivi de route A*, attrition diplomatique et livraison des contingents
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
    │   ├── pixel-overlays.js   # Overlays territoires, chaleur combat et unités pixels
    │   ├── unit-sprites.js     # Sprites pixel 8 directions (navires + sillage en ligne) et colonnes terrestres
    │   ├── diplomacy-overlay.js # Surbrillance pixel des alliés, offres et trêves post-trahison
    │   ├── spawn-reveal.js     # Apparition organique aléatoire (rythme Poisson + éclosion radiale) des factions
    │   ├── label-icons.js      # Icônes vectorielles sur carte (couronne leader, alliance, guerre, trahison)
    │   ├── hud-canvas.js       # Prévisualisation spawn, labels (+ icônes diplomatiques) et réticule naval
    │   ├── frontline-pills.js  # Pastilles tactiques nettes (+X / -X, masquées à 0, anti-chevauchement)
    │   └── map-renderer.js     # Orchestrateur Canvas 2D MapRenderer
    └── ui/
        ├── dom.js              # Centralisation des références DOM
        ├── toast.js            # Notifications éphémères à durée uniforme avec icônes et relais log
        ├── match-log.js        # Journal de partie en bas à gauche (texte seul préfixé par ">")
        ├── legend.js           # Contrôleur du panneau de légende à 2 onglets (Terrains, Commandes)
        ├── popovers.js         # Menu compact, bascule légende et classement cliquable (+ badges allié/trêve)
        ├── diplomacy-ui.js     # Cartes d'offres diplomatiques entrantes (Accepter / Refuser)
        ├── context-menu.js     # Menu contextuel clic droit (contingent, alliances, trahison, bateau)
        ├── title-screen.js     # Contrôleurs de l'écran titre
        ├── hud.js              # Synchronisation HUD, inspecteur diplomatique et écran de fin
        └── input.js            # Pointeur, molette, raccourcis clavier et pan ZQSD/flèches
```
