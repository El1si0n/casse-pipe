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
- **Terrains** qui modulent défense, capacité d'effectifs et vitesse de progression.
- **Combat** : curseur offensif, chocs frontaux, enclaves absorbées, capitulation par encerclement.
- **Guerre navale** : navires, têtes de pont, débarquements sur côte libre ou ennemie.
- **Diplomatie** : émissaires, alliances, trêves, trahisons, contingents de renfort, relations dynamiques.
- **IA** à 3 difficultés et 4 tempéraments.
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

### Cartes

| Taille | Dimensions | Nations | Tribus |
| :--- | :---: | :---: | :---: |
| Compacte | 660 × 424 | 9 | 36 |
| Standard | 850 × 544 | 13 | 54 |
| Vaste | 1100 × 704 | 18 | 76 |

### Terrains

| Terrain | Défense | Capacité | Coût de progression |
| :--- | :---: | :---: | :---: |
| Plaine | ×1.0 | ×1.15 | ×1.0 |
| Littoral | ×0.9 | ×1.05 | ×1.0 |
| Forêt | ×1.25 | ×1.0 | ×1.2 |
| Collines | ×1.7 | ×0.85 | ×1.85 |
| Rivière | ×1.8 | ×1.1 | ×2.6 |
| Montagne | ×3.0 | ×0.55 | ×4.0 |
| Sommet alpin, lac | infranchissable | 0 | bloqué |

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
| Menu tactique (bateau, alliance, contingent, trahir) | `Clic droit` |
| Rappeler ou relancer un bateau ou contingent | `Clic gauche` sur l'unité |
| Caméra | `Glisser` ou `Z Q S D` / `Flèches`, `Molette` pour zoomer |
| Ratio offensif (±10 %) | `T` / `Y` |
| Pause | `Espace` ou `P` |
| Vitesse | `1` / `2` / `3` |
| Relief / Tactique | `V` |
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
