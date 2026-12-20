# Casse-Pipe

**Jeu de conquête territoriale en temps réel**, jouable directement dans le navigateur, sur des cartes générées de façon procédurale.

Choisissez votre emplacement de départ, gérez votre croissance démographique, exploitez le relief, coordonnez vos débarquements amphibies et manœuvrez la diplomatie pour unifier la carte.

---

## Objectif et déroulement d'une partie

- **Condition de victoire** : contrôler **90 %** des terres praticables ou éliminer toutes les autres factions.
- **Après la victoire** : vous pouvez cliquer sur **Continuer** pour conquérir le reste de la carte librement.
- **Départ équitable** : vous placez votre capitale où vous le souhaitez sur une terre libre (zone d'au moins 16 tuiles dégagées). Vous démarrez avec **135 tuiles** et **1 000 troupes**, exactement comme les nations rivales.
- **Vitesse de jeu** : **0.5×**, **1×** ou **2×** (plus pause à tout moment).

---

## Cartes, géographie et factions

### 4 archétypes géographiques
Chaque partie repose sur une **graine partageable** : à graine, archétype et taille identiques, la carte générée est exactement la même.

| Archétype | Proportion de terres | Style de partie |
| :--- | :---: | :--- |
| **Continents** | ~34 % | Équilibre entre guerres terrestres et projections maritimes |
| **Archipel** | ~25 % | Îles fragmentées, maîtrise navale déterminante |
| **Pangée** | ~41 % | Masse continentale continue, grands fronts terrestres et encerclements |
| **Fjords** | ~32 % | Côtes découpées, goulets naturels et défenses littorales |

### 3 tailles de carte

| Taille | Dimensions | Nations rivales | Tribus neutres |
| :--- | :---: | :---: | :---: |
| **Compacte** | 660 × 424 | 9 | 36 |
| **Standard** | 850 × 544 | 13 | 54 |
| **Vaste** | 1100 × 704 | 18 | 76 |

- **8 couleurs** disponibles pour votre empire et **2 modes d'affichage** : **Relief** (topographie naturelle) et **Tactique** (lecture contrastée des frontières).
- Les **tribus neutres** démarrent plus petites (**68 tuiles**, **620 à 800 troupes**), se développent plus lentement (**×0.85**) et s'arrêtent de croître territorialement entre **760 et 1 440 tuiles**.

---

## Les subtilités du gameplay

### 1. Terrains et lecture du relief

Le terrain influence trois paramètres à la fois : la **défense**, la **capacité maximale d'effectifs** et la **vitesse de progression**.

| Terrain | Défense | Capacité d'effectifs | Coût de progression | Intérêt tactique |
| :--- | :---: | :---: | :---: | :--- |
| **Plaine** | ×1.0 | ×1.15 | ×1.0 (rapide) | Cœur économique idéal pour gonfler votre plafond de troupes |
| **Littoral** | ×0.9 | ×1.05 | ×1.0 (rapide) | Légèrement vulnérable, mais indispensable pour l'accès maritime |
| **Forêt** | ×1.25 | ×1.0 | ×1.2 | Bon compromis entre tenue défensive et rendement |
| **Collines** | ×1.7 | ×0.85 | ×1.85 (lent) | Freine nettement les offensives adverses |
| **Rivière** | ×1.8 | ×1.1 | ×2.6 (très lent) | Excellente ligne d'arrêt qui reste riche en capacité d'effectifs |
| **Montagne** | ×3.0 | ×0.55 | ×4.0 (très lent) | Forteresse naturelle très coûteuse à percer, mais peu peuplée |
| **Sommet alpin / Lac** | Infranchissable | 0 | Bloqué | Barrière naturelle pour sécuriser un flanc ou fermer un encerclement |
| **Eaux côtières / Océan** | Navigables | 0 | Par bateau | Voie d'assaut amphibie et de transit des contingents |

### 2. Économie, zone optimale de croissance et surcharge multi-fronts

- **Symétrie stricte** : le joueur et toutes les nations IA partagent exactement le même taux de croissance (**×1.0**) et le même plafond d'effectifs (**2 000** de base + **9 troupes par tuile pondérée** par la capacité du terrain).
- **La zone optimale (40 % à 50 %)** : votre vitesse de recrutement suit une courbe en cloche visualisée par la **jauge à 5 segments** sous vos effectifs.
  - Garder vos réserves autour de **40 % à 50 %** de votre capacité maximise la production de nouvelles troupes.
  - Rester proche de **100 %** ralentit fortement la croissance jusqu'à l'arrêter complètement au plafond.
  - Tomber trop bas affaiblit votre rythme de recharge, même si un **rebond de survie sous 22 %** aide à se reconstruire après une guerre difficile.
- **Surcharge multi-fronts** : ouvrir plusieurs guerres simultanées pénalise l'ensemble de votre empire :
  - Frein immédiat sur la croissance dès le premier front actif, amplifié à chaque front supplémentaire.
  - Chaque front offensif additionnel augmente le coût des combats d'environ **+14 %** et réduit la vitesse d'avancée d'environ **−12 %**.
  - **Subtilité défensive** : contre-attaquer une faction qui vous attaque déjà ne compte que pour **0,35 front** au lieu d'un front complet. Se défendre pèse donc nettement moins sur votre logistique que multiplier les agressions.

### 3. Combats terrestres, chocs frontaux et encerclements

- **Curseur offensif** : réglable de **10 % à 90 %** de vos troupes disponibles (paliers de **5 %** au curseur, **±10 %** au clavier), avec un minimum de **25 troupes** par ordre.
- **Rappel des troupes** :
  - Cliquer sur votre propre territoire stoppe votre expansion sur terres libres et rembourse **100 %** des troupes encore en marche.
  - Annuler une vague de combat contre une faction ne récupère que **75 %** des effectifs restants.
- **Densité et garnison** : plus un défenseur concentre de troupes sur un petit territoire (et plus ses réserves sont pleines), plus chaque tuile conquise vous coûte cher.
- **Chocs frontaux** : lorsque deux vagues s'opposent dans le même secteur, elles s'affrontent directement sur la ligne de front (lueur du **jaune au rouge** selon la densité engagée).
  - Si la contre-vague ennemie représente au moins **72 %** de la vôtre, votre avancée est totalement bloquée tant qu'un camp ne cède pas.
  - Le camp qui se bat depuis un terrain plus défensif subit sensiblement moins de pertes.
  - Les **pastilles tactiques** sur vos fronts indiquent en direct le solde net (`+X` ou `-X`) du secteur.
- **Enclaves et encerclements** :
  - **Poche intérieure** : toute enclave coupée de l'extérieur jusqu'à **260 tuiles** (et sans débouché sur l'océan) est **absorbée instantanément**. Une tête de pont ouverte sur la mer échappe à cette règle.
  - **Capitulation par encerclement** : un adversaire entièrement encerclé comptant **360 tuiles ou moins** capitule d'un seul coup et tout son territoire est annexé.
- **Prime d'élimination** : achever une faction déclenche un ralliement immédiat de troupes (jusqu'à **+8 %** de votre capacité pour une tribu, **+14 %** pour une nation).

### 4. Guerre navale et débarquements amphibies

- **Conditions** : posséder un littoral relié au même bassin maritime, engager au moins **60 troupes**, dans la limite de **3 navires simultanés** en mer par faction.
- **Poids et vitesse** : un navire léger traverse la mer bien plus vite qu'un convoi massif (jusqu'à près du double de vitesse entre un petit raid et une grande armada).
- **Tête de pont** : à l'arrivée, les troupes sécurisent d'un coup jusqu'à **24 tuiles** sur côte libre ou **22 tuiles** sur côte ennemie. S'il reste au moins **15 troupes**, la poussée se poursuit automatiquement en vague terrestre.
- **Assaut sous le feu** : débarquer sur une côte ennemie applique un **surcoût de ×1,35** sur les pertes de la tête de pont. Mieux vaut viser une côte libre, un flanc dégarni ou un adversaire déjà occupé ailleurs.

### 5. Diplomatie, alliances, trahisons et contingents

La diplomatie s'exerce uniquement entre nations (pas avec les tribus) via le **clic droit** sur un territoire rival.

- **Alliances** :
  - Maximum **2 alliés simultanés** par nation.
  - Durée de **2 min 30 (150 s)** en vitesse 1×, renouvelable dans les **30 dernières secondes**.
  - Impossible de conclure ou renouveler une alliance lors du **duel final** (2 nations restantes).
- **Trêves** :
  - **10 secondes** de trêve forcée lorsqu'une alliance expire ou est rompue par un conflit d'alliances.
  - **15 secondes** de trêve forcée après une trahison (empêche le coup de poignard instantané sans préavis).
- **Trahison et statut de Traître** :
  - Trahir un allié inflige **−70** de relation avec la victime et **−25** avec toutes les autres nations.
  - L'auteur porte la marque de **Traître pendant 60 secondes**, période durant laquelle aucune nation n'acceptera d'alliance avec lui.
- **Relations dynamiques (−100 à +100)** :
  - 5 attitudes : *Hostile* (≤ −32), *Méfiant* (≤ −12), *Neutre*, *Cordial* (≥ +10), *Amical* (≥ +28).
  - **Paix de voisinage** : coexister pacifiquement près d'une nation améliore progressivement les relations jusqu'à **+18**.
  - **L'ennemi de mon ennemi** : attaquer l'agresseur d'une nation tierce améliore vos relations avec elle (jusqu'à **+30** par conflit).
  - **Dilemme du triangle** : attaquer l'allié d'un de vos propres alliés oblige ce dernier à choisir un camp et à rompre l'autre alliance (avec un léger biais en faveur du défenseur).
  - **Méfiance anti-hégémon** : dès qu'une nation dépasse **24 %** des terres mondiales, les autres nations se refroidissent progressivement et deviennent beaucoup plus réticentes à s'allier avec elle.
  - **Offres entrantes** : expirent au bout de **15 s**. Un refus coûte **−4** de relation et déclenche un délai d'attente de **20 s** avant de pouvoir reproposer.
- **Contingents de renforts alliés** :
  - Envoyables par clic droit sur un allié dès **80 troupes**, jusqu'à **2 contingents actifs simultanément** (recharge de **8 s** pour le joueur, **22 s** pour l'IA ; indisponible si l'allié dépasse **96 %** de son effectif maximal).
  - **Rendement de livraison** : **88 %** des troupes qui atteignent l'allié rejoignent ses rangs (tout excédent au-delà de son plafond vous revient). Le soutien améliore vos relations jusqu'à **+28** (avec un bonus **×1,35** si l'allié est attaqué).
  - **Route réelle terre/mer et attrition diplomatique** : le contingent cherche automatiquement le trajet le plus sûr (avec embarquement et débarquement côtiers si nécessaire) et se réoriente en route si la frontière change.
    - Territoire ami ou allié : avance légèrement plus vite (**+4 % à +12 %**), aucune perte.
    - Territoire neutre : passage sans perte.
    - Territoire méfiant : ralentissement et incident diplomatique (**−4** de relation pour l'envoyeur, **−2** pour le destinataire).
    - Territoire hostile, tribu ou zone de guerre : fort ralentissement (**−15 % à −52 %**) et **pertes continues sous le feu** (le contingent est détruit s'il tombe sous **20 troupes**).

### 6. Intelligence artificielle et difficulté

L'IA ne reçoit **aucun bonus caché de ressources**. La difficulté ajuste uniquement sa qualité de décision :

| Difficulté | Marge d'erreur d'estimation | Comportement |
| :--- | :---: | :--- |
| **Calme** | ±28 % | Réactions plus lentes, erreurs d'engagement fréquentes, activité navale modérée |
| **Équilibrée** | ±16 % | Rythme humain, opportunisme raisonnable et coalitions réalistes |
| **Impitoyable** | ±6 % | Réactive, disciplinée sur sa zone de croissance et très active sur mer |

Chaque nation reçoit également l'un des **4 tempéraments** (*Prudente*, *Équilibrée*, *Impulsive*, *Expansionniste*) qui façonne ses seuils d'attaque, son ouverture aux alliances et sa propension aux débarquements.

---

## Commandes et raccourcis

| Action | Commande |
| :--- | :--- |
| Attaquer / s'étendre / stopper l'expansion (sur son territoire) | `Clic gauche` |
| Menu tactique (Bateau, Alliance, Contingent, Trahir) | `Clic droit` |
| Déplacer la caméra | `Glisser` ou `Z Q S D` / `Flèches` |
| Zoomer / dézoomer | `Molette` |
| Ajuster le ratio offensif (±10 %) | `T` / `Y` |
| Mettre en pause / reprendre | `Espace` ou `P` |
| Vitesse de jeu (0.5× / 1× / 2×) | `1` / `2` / `3` |
| Basculer vue Relief / Tactique | `V` |
| Ouvrir le classement | `Tab` |
| Centrer sur son territoire | `C` |
| Générer une nouvelle carte | `R` |
| Fermer les panneaux / ouvrir le menu | `Échap` |

---

## Lancer en local

Aucun bundler ni Node.js requis. Un simple serveur HTTP statique suffit :

```bash
python -m http.server 8123
```

Sous Windows, double-cliquez directement sur `start.bat` puis ouvrez `http://localhost:8123`.

---

## Déployer sur Coolify (avec Cloudflare Tunnel)

Le projet est prêt pour un déploiement conteneurisé ultra-léger sur **Coolify** grâce au `Dockerfile` (`nginx:alpine`) et à `nginx.conf` :

- Seuls `index.html`, `src/` et `styles/` sont copiés dans l'image finale.
- Un endpoint `/health` (HTTP 200) et un `HEALTHCHECK` Docker sont préconfigurés.
- Les fichiers `.html`, `.js` et `.css` utilisent `Cache-Control: no-cache` avec `ETag` pour éviter tout cache périmé derrière Cloudflare lors des redéploiements.

### Étapes dans Coolify

1. **Créer la ressource** : dans Coolify, ajoutez une **New Resource -> Public / Private Repository** pointant vers ce dépôt GitHub (branche `main`).
2. **Build Pack** : sélectionnez **Dockerfile** (détecté automatiquement à la racine).
3. **Port exposé** : configurez **Ports Exposes** sur `80`.
4. **Healthcheck** : laissé sur le `HEALTHCHECK` du Dockerfile (ou endpoint `/health` sur le port `80`).
5. **Domaine avec Cloudflare Tunnel** :
   - Dans **Cloudflare Zero Trust -> Networks -> Tunnels**, créez un *Public Hostname* (ex. `casse-pipe.votredomaine.fr`) pointant vers votre proxy Coolify (`http://localhost:80` ou `http://coolify-proxy:80` selon votre architecture, avec le *HTTP Host Header* correspondant si nécessaire).
   - Dans Coolify, renseignez le domaine en **`http://casse-pipe.votredomaine.fr`** (Cloudflare gère la terminaison HTTPS en frontal) et décochez *Force HTTPS* côté Traefik si le tunnel communique en HTTP interne.
   - Si vous utilisez des règles de cache Cloudflare personnalisées, conservez le respect des en-têtes d'origine (*Respect Origin Headers*) afin que les mises à jour poussées sur GitHub soient visibles immédiatement.
6. **Déployer** : cliquez sur **Deploy** (et activez le déploiement automatique via webhook GitHub si souhaité).
