<div align="center">

# Casse-Pipe

**Jeu de conquête territoriale en temps réel, dans le navigateur, sur cartes procédurales.**

[![Jouer](https://img.shields.io/badge/Jouer-en%20ligne-f5f5f7?style=for-the-badge&labelColor=090c11)](https://el1si0n.github.io/casse-pipe/)
![Version](https://img.shields.io/badge/version-0.1.25-f5f5f7?style=for-the-badge&labelColor=090c11)
![Stack](https://img.shields.io/badge/Vanilla%20JS-sans%20build-f5f5f7?style=for-the-badge&labelColor=090c11)

</div>

Placez votre capitale, gérez votre croissance, exploitez le relief, lancez des débarquements et jouez la diplomatie pour contrôler **90 %** des terres ou éliminer toutes les autres factions.

## Fonctionnalités

- **4 archétypes** (Continents, Archipel, Pangée, Fjords), **3 tailles**, graine partageable : même graine, même carte.
- **Départ équitable** : 135 tuiles et 1 000 troupes pour tous, sans bonus caché pour l'IA.
- **Tectonique des plaques** : chaînes de collision et hauts plateaux, cordillères sur les côtes que leur continent fait avancer, rifts, arcs d'îles volcaniques et vieux massifs érodés, avec une majorité de basses terres comme sur Terre.
- **Érosion et fleuves** : les cours d'eau creusent vallées et gorges ; les grands fleuves s'élargissent jusqu'à 3 tuiles vers l'aval (lignes de défense) et finissent en deltas marécageux sur les côtes basses.
- **Océans, côtes et climat** : circulation atmosphérique en 3 cellules (déserts tropicaux, ceintures pluvieuses équatoriales et tempérées), courants froids et chauds sur les façades océaniques, fonds marins réalistes (plateau continental large sur les marges calmes et devant les grands fleuves, étroit au pied des cordillères, talus, plaines abyssales, fosses de subduction, dorsales, monts et canyons sous-marins), fjords sous les hautes latitudes montagneuses, rias, lacs nés des cuvettes du relief.
- **Vue Géographie** (`V`) : six lectures de la carte (`Maj+V` ou le sélecteur sous la barre). Biomes : aplats, hachures sur les terrains qui usent les troupes (désert, jungle, marais, toundra, glacier), semis de points clairs sur les terres fertiles, mers froides ou chaudes. Altitude : teintes du rivage aux neiges, courbes de niveau, ombrage marqué et fonds marins en mètres avec isobathes (200, 1 000, 2 000, 5 000 et 6 500 m). Température (isothermes) et Humidité (isohyètes). Vents : vents dominants des 3 cellules et courants côtiers (froids en bleu, chauds en ocre), seule lecture à dessiner ces flèches. Plaques : frontières de convergence, divergence ou coulissement et sens de déplacement. L'inspecteur y donne le climat de la tuile (et son altitude en lecture Altitude), son bonus de fertilité, l'effet de la saison en cours et ses effets chiffrés (défense, vitesse de marche, usure). Les archipels ont un climat maritime tropical, dominé par la jungle.
- **Climat et biomes** : latitude, altitude, vents dominants et ombre pluviométrique dessinent forêts, steppes, déserts, jungles, marais, taïga, toundra et glaciers, chacun avec sa défense, sa capacité, sa vitesse et son usure.
- **Fertilité et saisons** : les plaines alluviales, deltas et oasis nourrissent davantage de troupes ; hiver, mousson et saison sèche rythment l'année et décident du bon moment pour attaquer.
- **Combat** : curseur offensif, chocs frontaux, enclaves absorbées, capitulation par encerclement.
- **Guerre navale** : navires, têtes de pont, débarquements sur côte libre ou ennemie. La mer a ses périls : les fonds règlent la vitesse, et tempêtes et naufrages guettent navires, contingents et émissaires au large.
- **Diplomatie** : émissaires escortés (3 % des troupes, de 40 à 600 hommes, rendus s'ils rentrent vivants), alliances, trêves, trahisons, contingents de renfort, relations dynamiques. L'émissaire remet sa demande puis revient au pays (un clic dessus le rappelle avant la remise, un second clic le renvoie), exposé à l'aller comme au retour aux interceptions, à l'usure du terrain, au front et à la mer.
- **IA** à 3 difficultés et 4 tempéraments, qui lit le terrain : elle attaque par le secteur le plus praticable, contourne montagnes et grands fleuves (au besoin par la mer), s'étend vers les terres riches et riposte avec moins de troupes derrière une barrière naturelle. Comme un humain, elle se trompe parfois : environ 13 % des lectures en Calme, 7 % en Équilibrée et 3 % en Impitoyable (davantage chez les impulsifs, moins chez les prudents).
- **Statistiques de fin de partie** : évolution, frise d'événements, bilan, rejeu de la graine.

## Jouer

En ligne : **https://el1si0n.github.io/casse-pipe/**

En local, sans bundler ni Node.js :

```bash
python -m http.server 8123
```

Puis ouvrir `http://localhost:8123` (sous Windows, `start.bat`).

## Règles clés

| Sujet | Valeur |
| :--- | :--- |
| Victoire | 90 % des terres ou dernière faction |
| Vitesse | 0.5×, 1×, 2× et pause |
| Plafond d'effectifs | 2 000 + 9 par tuile pondérée par le terrain |
| Zone de croissance optimale | 40 % à 50 % du plafond |
| Offensive | 10 % à 90 % des troupes, minimum 25 |
| Navires | 60 troupes minimum, 3 simultanés par faction |
| Alliances | 2 maximum, 150 s, renouvelables dans les 30 dernières secondes |
| Trahison | marque de Traître pendant 60 s |
| Trêve | demandée par émissaire en guerre ou dans les 30 s après les combats, 45 s ; on ne redemande la paix au même ennemi qu'après 90 s (depuis l'envoi ou le refus), même délai pour le joueur et les IA |

### Cartes

| Taille | Dimensions | Nations | Tribus |
| :--- | :---: | :---: | :---: |
| Compacte | 660 × 424 | 9 | 36 |
| Standard | 850 × 544 | 13 | 54 |
| Vaste | 1100 × 704 | 18 | 76 |

### Terrains

Le coût de progression ralentit les vagues d'assaut et consomme leurs troupes. La marche règle la vitesse des contingents et des émissaires, le coût de route oriente leur itinéraire, et l'usure retire une part des troupes d'un contingent ou d'une escorte d'émissaire chaque seconde passée sur le biome.

| Terrain | Défense | Capacité | Coût de progression | Marche | Coût de route | Usure /s |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Steppe | ×0.85 | ×0.9 | ×0.85 | ×1.1 | ×0.95 | 0 |
| Plaine | ×1.0 | ×1.15 | ×1.0 | ×1.0 | ×1.0 | 0 |
| Littoral | ×0.9 | ×1.05 | ×1.0 | ×1.0 | ×1.0 | 0 |
| Forêt | ×1.25 | ×1.0 | ×1.2 | ×0.82 | ×1.18 | 0 |
| Taïga | ×1.35 | ×0.7 | ×1.45 | ×0.72 | ×1.35 | 0,4 % |
| Toundra | ×0.95 | ×0.45 | ×1.3 | ×0.8 | ×1.3 | 1 % |
| Désert | ×0.8 | ×0.4 | ×1.5 | ×0.78 | ×1.8 | 2 % |
| Collines | ×1.7 | ×0.85 | ×1.85 | ×0.62 | ×1.45 | 0 |
| Jungle | ×1.6 | ×0.75 | ×2.2 | ×0.5 | ×2.0 | 0,8 % |
| Marais | ×1.4 | ×0.65 | ×2.4 | ×0.46 | ×2.2 | 1,2 % |
| Rivière | ×1.8 | ×1.1 | ×2.6 | ×0.52 | ×1.6 | 0 |
| Glacier | ×1.3 | ×0.2 | ×3.4 | ×0.4 | ×4.0 | 3 % |
| Montagne | ×3.0 | ×0.55 | ×4.0 | ×0.38 | ×2.6 | 0 |
| Sommet alpin, lac, fleuve | infranchissable | 0 | bloqué | | | |

Les lacs et les fleuves (rivières de 3 px de large) sont de l'eau navigable : on y envoie des navires pour débarquer sur l'autre rive, mais ils ne se capturent pas.

Les nations s'installent de préférence sur les terres fertiles et praticables (plaine, forêt, littoral), et l'IA évite de coloniser par la mer les déserts et les glaciers.

### Fertilité

Chaque tuile terrestre a une fertilité de 0 à 1. Elle vient surtout de l'eau douce : les terres à moins de 7 tuiles d'une rivière, d'un fleuve ou d'un lac sont des plaines de crue, très fertiles en plaine, marais, steppe et oasis, beaucoup moins en forêt, en colline, en taïga ou en montagne. Les plaines, steppes et forêts bien arrosées gagnent aussi un peu de fertilité grâce à la pluie. Le froid annule la fertilité.

Une terre pleinement fertile apporte **jusqu'à +70 %** de sa capacité au plafond de troupes de son propriétaire. Les grands fleuves deviennent ainsi des berceaux de civilisation que l'on se dispute. L'IA en tient compte quand elle choisit où s'étendre et où débarquer.

### Mer

La profondeur de chaque case de mer découle des plaques : plateau continental large sur une marge calme (et plus encore devant un grand fleuve), étroit sur une marge active, puis talus, glacis et plaine abyssale, fosses de subduction et dorsales. Les eaux côtières s'arrêtent au rebord du plateau (200 m).

| Zone | Profondeur | Vitesse en mer | Tempête par 100 px | Naufrage par 100 px |
| --- | --- | --- | --- | --- |
| Plateau continental | jusqu'à 200 m | ×0.85 | 0.2 % | 0 |
| Talus | 200 à 2 500 m | ×1 | 1.2 % | 0.15 % |
| Haute mer | au-delà de 2 500 m | ×1.15 | 2.6 % | 0.45 % |
| Au-dessus des fosses | au-delà de 5 500 m | ×1.15 | 3.6 % | 0.7 % |

Une tempête emporte 10 à 30 % des troupes d'un navire ou d'un contingent ; un naufrage les perd tous. L'escorte d'un émissaire subit aussi les tempêtes ; un naufrage emporte émissaire et escorte. Les risques montent jusqu'à ×2.6 en hiver sur les mers froides et ×2.3 à la saison des pluies sur les mers tropicales. Navires et colonnes embarquées vont aussi vite que la mer le permet et préfèrent le large pour les longues traversées ; l'IA estime (imparfaitement) le risque d'une route et renonce aux traversées trop périlleuses. Lacs et fleuves restent des eaux calmes.

### Saisons

Une année dure 15 minutes, soit 3 min 45 s par saison. La saison d'ouverture est tirée au hasard à chaque partie (même en rejouant une graine) et annoncée au journal. Les effets montent et retombent progressivement autour du cœur de chaque saison, et dépendent du climat de chaque tuile :

| Saison | Terres touchées | Coût de progression des vagues | Marche des colonnes | Usure /s |
| --- | --- | --- | --- | --- |
| Hiver | froides (taïga, toundra, hautes latitudes) | jusqu'à ×1.9 | jusqu'à -35 % | jusqu'à +1.2 % |
| Hiver (saison sèche) | chaudes et arides | | | jusqu'à +1 % |
| Été (mousson) | chaudes et humides (jungle, marais tropicaux) | jusqu'à ×1.5 | jusqu'à -25 % | |

La neige recouvre peu à peu les terres froides en hiver et les tropiques s'assombrissent sous la mousson. Le journal annonce chaque changement de saison, et l'IA évite de s'étendre dans la neige ou la boue.

### Difficulté de l'IA

| Difficulté | Erreur d'estimation |
| :--- | :---: |
| Calme | ±28 % |
| Équilibrée | ±16 % |
| Impitoyable | ±6 % |

## Commandes

| Action | Commande |
| :--- | :--- |
| Attaquer, s'étendre, stopper l'expansion | `Clic gauche` |
| Menu tactique (bateau, alliance, trêve, contingent, trahir) | `Clic droit` |
| Rappeler ou relancer un bateau ou contingent | `Clic gauche` sur l'unité |
| Caméra | `Glisser` ou `Z Q S D` / `Flèches`, `Molette` pour zoomer |
| Ratio offensif (±10 %) | `T` / `Y` |
| Pause | `Espace` ou `P` |
| Vitesse | `1` / `2` / `3` |
| Paysage / Politique / Géographie | `V` |
| Lecture de la géographie (biomes, altitude, température, humidité, vents, plaques) | `Maj+V` |
| Classement | `Tab` |
| Centrer sur son territoire | `C` |
| Nouvelle carte (maintenir en partie) | `R` |
| Fermer les panneaux, menu | `Échap` |

## Architecture

Vanilla HTML, CSS et ES Modules, Canvas 2D, génération de carte dans un Web Worker. Couches unidirectionnelles :

`config` ← `core` ← `state` ← `map` / `game` ← `render` / `ui` ← `main.js`

Les règles et la carte complète des modules sont dans [CLAUDE.md](CLAUDE.md).

## Déploiement

- **GitHub Pages** : publié depuis la branche `main` (racine), mis à jour à chaque push.
- **Docker / Coolify** : `Dockerfile` (`nginx:alpine`) et `nginx.conf` fournis, port `80`, endpoint `/health`, `Cache-Control: no-cache` avec `ETag` sur `.html`, `.js` et `.css`. Dans Coolify, ressource de type dépôt, build pack **Dockerfile**, port exposé `80`.
