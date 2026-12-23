<div align="center">

# Casse-Pipe

**Jeu de conquête territoriale en temps réel, dans le navigateur, sur cartes procédurales.**

[![Jouer](https://img.shields.io/badge/Jouer-en%20ligne-f5f5f7?style=for-the-badge&labelColor=090c11)](https://cassepipe.elision.dev/)
![Version](https://img.shields.io/badge/version-0.10.60-f5f5f7?style=for-the-badge&labelColor=090c11)
![Stack](https://img.shields.io/badge/Vanilla%20JS-sans%20build-f5f5f7?style=for-the-badge&labelColor=090c11)

</div>

Placez votre capitale, gérez votre croissance, exploitez le relief, lancez des débarquements et jouez la diplomatie pour contrôler **90 %** des terres ou éliminer toutes les autres factions.

## Fonctionnalités

- **4 archétypes** (Continents, Archipel, Pangée, Fjords), **4 tailles**, graine partageable : même graine et mêmes réglages du monde, même carte.
- **Départ équitable** : 135 tuiles et 1 000 troupes pour tous, sans bonus caché pour l'IA.
- **Tectonique des plaques** : chaînes de collision et hauts plateaux, cordillères sur les côtes que leur continent fait avancer, rifts, arcs d'îles volcaniques et vieux massifs érodés, avec une majorité de basses terres comme sur Terre.
- **Érosion et fleuves** : les cours d'eau creusent vallées et gorges ; les grands fleuves s'élargissent jusqu'à 3 tuiles vers l'aval (lignes de défense) et finissent en deltas marécageux sur les côtes basses.
- **Océans, côtes et climat** : circulation atmosphérique en 3 cellules (déserts tropicaux, ceintures pluvieuses équatoriales et tempérées), courants froids et chauds sur les façades océaniques, fonds marins réalistes (plateau continental large sur les marges calmes et devant les grands fleuves, étroit au pied des cordillères, talus, plaines abyssales, fosses de subduction, dorsales, monts et canyons sous-marins), fjords sous les hautes latitudes montagneuses, rias, lacs nés des cuvettes du relief.
- **Vue Géographie** (`V`) : six lectures de la carte (`Maj+V` ou le sélecteur sous la barre). Biomes : aplats, hachures sur les terrains qui usent les troupes (désert, jungle, marais, toundra, glacier), semis de points clairs sur les terres fertiles, mers froides ou chaudes. Altitude : teintes du rivage aux neiges, courbes de niveau, ombrage marqué et fonds marins en mètres avec isobathes (200, 1 000, 2 000, 5 000 et 6 500 m). Température (isothermes) et Humidité (isohyètes). Vents : vents dominants des 3 cellules et courants côtiers (froids en bleu, chauds en ocre), seule lecture à dessiner ces flèches. Plaques : frontières de convergence, divergence ou coulissement et sens de déplacement. L'inspecteur y donne le climat de la tuile (et son altitude en lecture Altitude), son bonus de fertilité, l'effet de la saison en cours et ses effets chiffrés (défense, vitesse de marche, usure). Les archipels ont un climat maritime tropical, dominé par la jungle.
- **Climat et biomes** : latitude, altitude, vents dominants et ombre pluviométrique dessinent forêts, steppes, déserts, jungles, marais, taïga, toundra et glaciers, chacun avec sa défense, sa capacité, sa vitesse et son usure.
- **Fertilité et saisons** : les plaines alluviales, deltas et oasis nourrissent davantage de troupes ; hiver, mousson et saison sèche rythment l'année et décident du bon moment pour attaquer.
- **Combat** : curseur offensif, chocs frontaux, enclaves absorbées, siège puis capitulation des poches encerclées, lassitude des peuples en guerre.
- **Guerre navale** : navires, têtes de pont, débarquements sur côte libre ou ennemie. La mer a ses périls : les fonds règlent la vitesse, et tempêtes et naufrages guettent navires, contingents et émissaires au large.
- **Diplomatie** : émissaires escortés (3 % des troupes, de 40 à 600 hommes, rendus s'ils rentrent vivants), alliances, trêves, trahisons, contingents de renfort, devoir d'assistance entre alliés, relations dynamiques. L'émissaire remet sa demande puis revient au pays (un clic dessus le rappelle avant la remise, un second clic le renvoie), exposé à l'aller comme au retour aux interceptions, à l'usure du terrain, au front et à la mer.
- **IA** à 3 difficultés et 4 tempéraments, qui lit le terrain : elle attaque par le secteur le plus praticable, contourne montagnes et grands fleuves (au besoin par la mer), s'étend vers les terres riches et riposte avec moins de troupes derrière une barrière naturelle. Comme un humain, elle se trompe parfois : environ 13 % des lectures en Calme, 7 % en Équilibrée et 3 % en Impitoyable (davantage chez les impulsifs, moins chez les prudents). En Calme, les nations attendent environ 6 minutes avant de s'attaquer entre elles, joueur compris, exigent un plus gros avantage et évitent de s'acharner à plusieurs sur la même cible.
- **À plusieurs** : salons privés de 2 à 8 joueurs, ouverts et rejoints par un code de 5 caractères, avec nations et tribus de l'IA sur la même carte.
- **Statistiques de fin de partie** : évolution, frise d'événements, bilan, rejeu de la graine. L'écran de fin se rouvre depuis le menu quand on continue ou observe.
- **Abandon** : « Abandonner » dans le menu en partie (appui long) mène à l'écran de fin. L'IA gouverne alors le pays, et l'on peut observer la suite ; à plusieurs, la partie continue pour les autres et l'abandon est définitif.

## Jouer

En ligne : **https://cassepipe.elision.dev/**

En local, sans bundler ni Node.js :

```bash
python serveur.py
```

Puis ouvrir `http://localhost:8123` (sous Windows, `start.bat` lance le serveur et ouvre la page).

### À plusieurs

« À plusieurs » sur l'écran titre ouvre un salon et donne son code à partager. L'hôte règle la carte et lance la partie ; les invités voient ses réglages.

- Chacun a 45 secondes pour poser sa capitale, sinon elle est placée au hasard. En attendant, le drapeau de chaque joueur, à sa couleur et avec son nom, se déplace en direct sur la carte des autres. Il n'y a qu'un vainqueur.
- En nombre automatique, chaque joueur en plus prend la place d'une nation.
- L'hôte seul règle la pause et la vitesse, qui valent pour tous. S'il part, le joueur suivant le remplace.
- Après une coupure ou un rechargement de la page, le joueur revient de lui-même dans la partie. Si l'absence dépasse 20 secondes, l'IA gouverne son pays jusqu'à son retour. Celui qui quitte volontairement ne peut pas revenir.
- Après un rechargement, le navigateur recalcule la partie depuis le début : environ 30 secondes pour 10 minutes de jeu, selon l'ordinateur.
- Toutes les 10 secondes de jeu, les machines comparent leur partie. Celle qui s'écarte des autres la recalcule.

Chaque navigateur calcule toute la partie : seuls les ordres passent par le relais. En local, le salon se partage entre les onglets d'un même navigateur, sans relais en ligne.

## Règles clés

| Sujet | Valeur |
| :--- | :--- |
| Victoire | 90 % des terres ou dernière faction (seuil réglable) ; une autre faction qui atteint le seuil la première l'emporte |
| Vitesse | 0.5×, 1×, 2× et pause |
| Plafond d'effectifs | 2 000 + 9 par tuile pondérée par le terrain |
| Zone de croissance optimale | 40 % à 50 % du plafond |
| Offensive | 5 % à 95 % des troupes, minimum 25 |
| Encerclement | une faction de 360 tuiles ou moins, attaquée et enfermée par un seul voisin sans accès à la mer, est assiégée : plus de croissance, 2,5 % des troupes perdues par seconde ; elle capitule sous 150 troupes + 1,2 par tuile. Une poche plus faible que ce seuil tombe aussitôt |
| Lassitude de guerre | monte tant qu'une nation combat une autre nation (pleine en 7 min pour une guerre à l'équilibre, plus vite sur plusieurs fronts ou en recul), retombe en 75 s de paix ; à son maximum : croissance −40 %, défense −20 %, plus grande envie de trêve |
| Navires | 60 troupes minimum, 3 simultanés par faction (réglable) |
| Alliances | 2 maximum, 150 s (réglables), renouvelables dans les 30 dernières secondes ; même tirage selon les chances estimées et même délai de 30 s après un refus pour le joueur et les IA |
| Appel à l'aide | un allié agressé compte sur vous pendant 35 s : attaquer l'agresseur, faire voile contre lui ou envoyer un contingent (un toutes les 15 s vers le même allié). Ne rien faire coûte 12 points de relation, sauf si vous êtes vous-même attaqué par une nation ou sous 30 % de vos effectifs |
| Trahison | marque de Traître pendant 60 s (réglable) |
| Trêve | demandée par émissaire en guerre ou dans les 30 s après les combats, 45 s ; on ne redemande la paix au même ennemi qu'après 90 s (depuis l'envoi ou le refus), même délai pour le joueur et les IA ; chaque nation IA est fière (45 %), mesurée (40 %) ou conciliante (15 %) : une fière demande et accepte beaucoup moins souvent la paix |

### Paramètres de partie

Le bouton à curseurs, à droite du dock de l'écran titre, ouvre la fenêtre des paramètres de partie. Les choix sont mémorisés et conservés par « Nouvelle carte » et « Rejouer la graine ». Les valeurs en gras donnent la partie classique.

| Réglage | Valeurs |
| :--- | :--- |
| Nations | **auto** (selon la taille de carte), ou 0 à 40 |
| Tribus | **auto**, ou 0 à 150 (toujours au moins un adversaire) |
| Espacement des départs | serré (nations groupées par trois sur une même terre), **normal**, large (chaque nation au plus loin des autres) |
| Agressivité de l'IA | faible, **selon le niveau**, forte : rapport de force exigé pour attaquer une nation (+0.6 ou −0.4), réserves gardées et impatience ; une IA forte préfère les nations aux tribus et mène deux offensives de front, sans changer l'habileté |
| Tempérament dominant | **varié**, prudent, impulsif, expansionniste : donné d'office à 70 % des nations, les autres tirent au sort |
| Niveaux mélangés | **non**, oui : chaque nation tire son niveau, celui du menu une fois sur deux ; il reste caché |
| Capitale | **choisie**, au hasard (la partie démarre aussitôt) |
| Effectifs étrangers | **exacts**, estimés (voir ci-dessous) |
| Troupes de départ (joueur et nations) | 500, **1 000**, 1 500, 2 000 |
| Vigueur des tribus | passives (croissance ×0.7, sans expansion ni raid), **normales** (×0.85), féroces (×1.05, plus étendues, raids aussi sur les nations après 1 min) |
| Part des terres | océanique (environ 40 % de terres en moins, côtes basses noyées), **normale**, continentale (environ un tiers de terres en plus) |
| Climat | glaciaire, froid, **naturel**, chaud, aride : change les biomes, les neiges et la banquise, jamais le relief ni les côtes |
| Fertilité des sols | pauvre (×0.4), **normale**, riche (×1.7), toujours plafonnée à +70 % de capacité |
| Saison de départ | **au hasard**, printemps, été, automne, hiver |
| Durée de l'année | 10, 15, **25**, 40 min, ou figée au cœur de la saison |
| Rigueur | aucune, douce (×0.5), **normale**, extrême (×1.5) : neige, banquise, mousson, saison sèche et tempêtes |
| Banquise | non, **oui** |
| Débarquements | non, **oui** ; les contingents et émissaires passent toujours par la mer |
| Navires par faction | 1, **3**, 5, 8 en mer au même moment |
| Tempêtes et naufrages | aucun, rares (×0.5), **normaux**, fréquents (×2) |
| Alliances | non, **oui** |
| Alliés maximum | 1, **2**, 3, 4 |
| Durée d'une alliance | 90, **150**, 300 s, ou illimitée (jusqu'au duel final) |
| Poids d'une trahison | léger (30 s, rancune ×0.5), **normal** (60 s), lourd (120 s, ×1.5) |
| Trêves négociées | non, **oui** |
| Croissance des troupes | 0.75×, **1×**, 1.5×, 2×, pour toutes les factions |
| Victoire | 50, 60, 75, **90 %** des terres, ou dernière faction en vie |
| Limite de temps | **aucune**, 5, 15, 30, 45 min de jeu : la plus grande faction l'emporte |

### Effectifs estimés

Avec le réglage « Effectifs étrangers : estimés », personne ne connaît les troupes exactes d'une faction étrangère, IA comprises. Un effectif estimé s'affiche arrondi et précédé de `≈`, et son erreur dérive lentement : regarder plus souvent n'apprend rien de plus.

| Relation | Erreur maximale |
| :--- | :---: |
| Allié | aucune, dans les deux sens |
| Combats en cours | ±10 % |
| Frontière commune | ±20 % |
| Autre faction | ±40 % |

L'erreur des IA est multipliée par 1,3 en Calme et par 0,6 en Impitoyable.

- **Émissaire** : reçu à la cour puis rentré vivant, il rapporte l'effectif du pays à ±5 %.
- **Espion** (clic droit sur une nation) : 1 % des troupes, de 20 à 150 hommes, rendus s'il rentre vivant. Il fait le même trajet qu'un émissaire, de votre frontière à celle du pays visé puis retour, avec une couleur un peu plus terne. À l'arrivée, il risque d'être démasqué et tué : 70 % en guerre (ou dans les 30 s après les derniers combats), 50 % si la relation est à -20 ou moins, 30 % sinon. L'effectif exact qu'il a relevé n'est connu qu'à son retour. Démasqué par la nation visée, il coûte 14 points de relation. Mêmes règles pour les IA. Un espion étranger reste invisible.
- **Vieillissement** : un renseignement reste net 20 s (comptées depuis l'observation pour un espion), puis s'émousse et ne vaut plus rien après 90 s. Un ancien allié connaît donc encore vos forces au moment où il vous trahit.

### Cartes

| Taille | Dimensions | Nations | Tribus |
| :--- | :---: | :---: | :---: |
| Compacte | 850 × 544 | 13 | 54 |
| Standard | 1100 × 704 | 18 | 76 |
| Vaste | 1400 × 896 | 24 | 106 |
| Immense | 1700 × 1088 | 30 | 136 |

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
| Banquise (hiver) | ×0.7 | ×0.05 | ×1.1 | ×0.75 | ×2.4 | 0,6 % |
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

Sauf réglage contraire dans les paramètres de partie, une année dure 25 minutes, soit 6 min 15 s par saison, et la saison d'ouverture est tirée au hasard à chaque partie (même en rejouant une graine). Elle est annoncée au journal. Les effets montent et retombent progressivement autour du cœur de chaque saison, et dépendent du climat de chaque tuile :

| Saison | Terres touchées | Coût de progression des vagues | Marche des colonnes | Usure /s |
| --- | --- | --- | --- | --- |
| Hiver | froides (taïga, toundra, hautes latitudes) | jusqu'à ×1.9 | jusqu'à -35 % | jusqu'à +1.2 % |
| Hiver (saison sèche) | chaudes et arides | | | jusqu'à +1 % |
| Été (mousson) | chaudes et humides (jungle, marais tropicaux) | jusqu'à ×1.5 | jusqu'à -25 % | |

La neige gagne tuile par tuile les terres froides en hiver et les tropiques s'assombrissent sous la mousson. Le journal annonce chaque changement de saison, et l'IA évite de s'étendre dans la neige ou la boue.

### Banquise

L'hiver, quelques zones abritées des mers froides gèlent peu à peu : détroits, fjords et baies d'abord, là où la glace ouvre un passage à pied ou ferme un port. Chacune prend à son propre moment, des eaux les plus froides aux plus douces, et la glace ne couvre jamais plus de 5,5 % de la mer. Les Fjords en comptent plusieurs, la Pangée quelques-unes au bord des terres polaires, les Continents une ou deux au plus ; les Archipels tropicaux ne gèlent jamais. Le grand large, les lacs et les fleuves restent libres.

- **À pied sur la glace** : la banquise se traverse et s'occupe comme une terre, mais elle ne nourrit presque personne. Une expansion ne s'y aventure que si l'on vise la glace ou une terre située de l'autre côté. La glace déserte ne compte pas dans les parts de terres.
- **Navires** : un bateau pris par le gel reste immobile et perd 0,15 % de ses hommes par seconde jusqu'au dégel. Ceux dont la route se ferme contournent la glace, ou rentrent au port le plus proche.
- **Débâcle** : au dégel, les tuiles de glace occupées sont perdues. Une vague ou un contingent surpris sur la glace qui cède perd 35 % de ses troupes ; le reste du contingent poursuit en mer.
- **IA** : ses nations traversent un bras de mer gelé quand elles n'ont plus de terre libre et qu'elles en voient une sur l'autre rive.

### Difficulté de l'IA

| Difficulté | Erreur d'estimation |
| :--- | :---: |
| Calme | ±20 % |
| Équilibrée | ±12 % |
| Impitoyable | ±5 % |

Chaque IA a une seule opinion par adversaire, qui évolue lentement et sert à toutes ses décisions : attaque, défense, menace dans son dos, trêve, alliance. Elle peut donc vous sous-estimer ou vous surestimer pendant une minute ou deux. Les tribus se trompent jusqu'à ±18 %, et les alliés se connaissent exactement. Avec les effectifs estimés, ces écarts sont remplacés par ceux de la section correspondante.

## Commandes

| Action | Commande |
| :--- | :--- |
| Attaquer, s'étendre, stopper l'expansion | `Clic gauche` |
| Menu tactique (bateau, alliance, trêve, espion, contingent, trahir) | `Clic droit` |
| Rappeler ou relancer un bateau, un contingent, un émissaire ou un espion | `Clic gauche` sur l'unité |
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

Vanilla HTML, CSS et ES Modules, Canvas 2D, génération de carte dans des Web Workers, partagée entre les cœurs du processeur. Couches unidirectionnelles :

`config` ← `core` ← `state` ← `map` / `game` / `net` ← `render` / `ui` ← `main.js`

## Déploiement

- **Docker / Coolify** : `Dockerfile` (`nginx:alpine`) et `nginx.conf` fournis, port `80`, endpoint `/health`, `Cache-Control: no-cache` avec `ETag` sur `.html`, `.js` et `.css`. Dans Coolify, ressource de type dépôt, build pack **Dockerfile**, port exposé `80`.
- **Relais du jeu à plusieurs (Cloudflare)** : le dossier `relais/` est un Worker avec un Durable Object par salon, déployé à part du site. Dans Cloudflare, créer un Worker nommé `relais-cassepipe` depuis ce dépôt, avec `relais` comme répertoire racine et `npx wrangler deploy` comme commande de déploiement. Le domaine et les sites autorisés sont dans `relais/wrangler.jsonc`, l'adresse utilisée par le jeu dans `src/config/network.js`.
