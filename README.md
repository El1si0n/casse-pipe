<div align="center">

<a href="https://cassepipe.elision.dev/"><img src="favicon.png" alt="Icône de Casse-Pipe" width="112"></a>

# Casse-Pipe

**Conquête territoriale en temps réel, dans le navigateur.**<br>
Un monde généré avec sa géologie, son climat et ses saisons. Des nations qui négocient, trahissent et s'épuisent.

[![Jouer](https://img.shields.io/badge/Jouer-en%20ligne-f5f5f7?style=for-the-badge&labelColor=090c11)](https://cassepipe.elision.dev/)
![Version](https://img.shields.io/badge/version-0.16.0-f5f5f7?style=for-the-badge&labelColor=090c11)
![Stack](https://img.shields.io/badge/Vanilla%20JS-sans%20build-f5f5f7?style=for-the-badge&labelColor=090c11)

![Une partie en cours : votre pays en bleu, un allié à l'ouest, une guerre à l'est](docs/images/partie.jpg)

</div>

**But du jeu :** tenir 90 % des terres, ou être la dernière faction debout. Pas d'or ni de bâtiments : vos seules ressources sont vos troupes, le terrain et votre parole.

| Comprendre | Conquérir | Négocier | Référence |
| :--- | :--- | :--- | :--- |
| [Vous venez d'OpenFront ?](#vous-venez-dopenfront-) | [Troupes](#troupes) | [Diplomatie](#diplomatie) | [Paramètres de partie](#paramètres-de-partie) |
| [Premiers pas](#premiers-pas) | [Combat](#combat) | [Les bots](#les-bots) | [Jouer à plusieurs](#jouer-à-plusieurs) |
| [Noms et titres](#noms-et-titres) | [Encerclement](#encerclement) | [Effectifs estimés et espions](#effectifs-estimés-et-espions) | [Commandes](#commandes) |
| [Le monde](#le-monde) | [Terrain](#terrain) | [Brouillard de guerre](#brouillard-de-guerre) | [Fin de partie](#fin-de-partie) |
| [Saisons](#saisons) | [Mer](#mer) | | [Installer](#installer-et-héberger) |

---

## Vous venez d'OpenFront ?

Le principe est le même : une capitale, un curseur de troupes, des voisins. Le reste change.

| | OpenFront | Casse-Pipe |
| :--- | :--- | :--- |
| **Ressources** | troupes et [or](https://openfront.miraheze.org/wiki/Gold) | troupes seulement |
| **Constructions** | [villes, ports, postes de défense, silos, bombes](https://openfront.miraheze.org/wiki/Gold) | aucune : la montagne est votre forteresse, le fleuve votre muraille |
| **Cartes** | [liste de cartes](https://openfront.miraheze.org/wiki/Maps), souvent des lieux réels | monde neuf à chaque graine, partageable |
| **Terrains** | [3 types](https://openfront.miraheze.org/wiki/Terrain) | 13 terrains, plus la fertilité des sols |
| **Victoire** | [80 % des terres](https://openfront.miraheze.org/wiki/OpenFront.io) | 90 %, réglable de 50 % à la dernière faction |
| **Meilleur remplissage de l'armée** | [environ 42 %](https://openfront.miraheze.org/wiki/Attacking_Guide) | 40 à 60 % |
| **Traître** | [30 s, défense réduite de moitié](https://openfront.miraheze.org/wiki/Traitor) | 60 s sans aucun allié possible, et une rancune durable |

**Cinq réflexes à prendre :**

1. **Lisez la carte avant de poser votre capitale.** Un bon fleuve vaut une armée.
2. **Coupez, n'écrasez pas.** Une région isolée du reste du pays finit par se rendre.
3. **Surveillez la saison.** Avancer dans la neige peut coûter plus de deux fois plus cher.
4. **Prévoyez le trajet.** Une demande d'alliance est un convoi qui peut être intercepté.
5. **Finissez vos guerres.** Un peuple qui se bat trop longtemps recrute et défend moins bien.

---

## Premiers pas

![Choix de la capitale : le drapeau suit la souris, l'inspecteur décrit la case en haut à droite](docs/images/capitale.jpg)

Sur l'écran titre, la pastille de couleur choisit la vôtre parmi huit, et la flèche ronde tire un autre monde.

1. **Fondez votre capitale** sur une plaine près d'une rivière, dos à la mer ou à une montagne.
2. **Cliquez sur une terre libre** pour vous étendre. Vos troupes prennent d'abord le terrain facile.
3. **Réglez le curseur offensif** : c'est la part de l'armée engagée à chaque clic.
4. **Gardez votre armée à moitié pleine**, c'est là qu'elle recrute le plus vite.
5. **Clic droit sur un voisin** pour proposer une alliance avant qu'il ne choisisse sa cible.

Un terrain ou une commande à retrouver ? Le bouton `i`, en haut à gauche, ouvre la légende.

Toutes les nations commencent comme vous, avec 135 cases et 1 000 troupes. Les tribus sont plus petites. Réduit à moins de 5 cases, un pays disparaît : son dernier assaillant annexe ce qu'il en reste.

---

## Noms et titres

Un pays garde son nom toute la partie, mais son titre suit sa taille : la Seigneurie de Valmorne devient Baronnie, Comté, puis Royaume et Empire, et redescend si elle recule. Le lieu de naissance décide de ses titres et de l'écriture de son nom sur la carte.

![Six pays, six écritures : une seigneurie, une cité, une chefferie, un jaghir, une flotte pirate et un clan](docs/images/titres.jpg)

| Né dans… | Ses titres, du plus petit au plus grand |
| :--- | :--- |
| Plaines | Seigneurie, Baronnie, Comté, Marquisat, Duché, Principauté, Royaume, Empire |
| Fleuves | Village, Bourg, Ville, Cité, Cité libre, Cité-État, Ligue urbaine, Empire |
| Côtes | Commune, Cité, Cité-État, République, Grande République, Sérénissime République, Union, Empire |
| Montagnes | Hameau, Clan, Vallée, Canton, Ligue, Confédération, Royaume, Empire |
| Désert | Oasis, Cheikhat, Émirat, Grand Émirat, Chérifat, Sultanat, Grand Sultanat, Empire |
| Steppe | Campement, Oulous, Beylicat, Grand Beylicat, Khanat, Grande Horde, Grand Khanat, Empire |
| Jungle | Village, Jaghir, Zamindarie, Nayakat, Nababie, Raj, Maharajat, Empire |

Ce ne sont que les plus courants : il existe 21 échelles de nations, dont des ordres militaires, des voïvodies, des shogunats ou de grandes maisons, et 7 de tribus, des campements aux équipages pirates.

| Titre | 2e | 3e | 4e | 5e | 6e | 7e | 8e |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Nations, part des terres | 1,5 % | 4 % | 7 % | 11 % | 17 % | 25 % | 40 % |
| Tribus | 400 cases | 1 000 cases | 2 500 cases | 4 000 cases | 17 % | 25 % | 40 % |

Un titre ne se perd que 15 % sous son palier. Il ne donne aucun avantage. Dans le brouillard de guerre, un pays hors de vue garde le dernier titre que vous lui avez connu.

---

## Troupes

![Vitesse de recrutement selon le remplissage de l'armée](docs/images/schema-croissance.svg)

- **Le plafond dépend de vos terres** : 2 000, plus 10 par case, corrigé par le terrain, son climat et sa fertilité. Une plaine au bord d'un fleuve nourrit dix fois plus qu'un désert.
- **Le recrutement aussi**, pour moitié : à taille égale, un pays de vallées remplit ses rangs plus vite qu'un pays de sables ou de glaces.
- **Une armée pleine ne grandit plus.** Dépensez avant d'arriver au plafond.
- **Chaque guerre ralentit le recrutement** : environ 6 % dès le premier front, davantage à chaque front ajouté. Riposter à un agresseur pèse trois fois moins que d'ouvrir un front.

> [!IMPORTANT]
> **Lassitude de guerre.** Elle monte tant que vous combattez une autre nation et atteint son maximum en 7 minutes, plus vite sur plusieurs fronts ou en recul. À fond : **−40 % de recrutement, −20 % de défense**. Il suffit de 75 secondes de paix pour l'effacer.

---

## Combat

![Un front en rouge et sa pastille](docs/images/front.jpg)

Un clic envoie une vague qui avance case par case. Trois choses fixent le prix de chaque case :

- **le terrain**, qui ralentit l'attaquant et protège le défenseur ;
- **la densité adverse** : peu de troupes sur un grand pays, c'est un pays qui s'ouvre ;
- **vos autres guerres** : chaque front en plus coûte 14 % de troupes et 12 % de vitesse.

| Situation | Ce qui se passe |
| :--- | :--- |
| **Deux vagues se heurtent** | si celle d'en face atteint 72 % de la vôtre, vous n'avancez plus : les armées s'usent, la plus nombreuse et la mieux placée perd moins |
| **Deux vagues se croisent** | à moins de 34 cases l'une de l'autre, elles se heurtent aussi : la plus forte passe, l'autre est retenue |
| **Attaque écrasante** | aucun front ne dépasse 6 cases par seconde : le surplus élargit l'assaut, il ne l'accélère pas |
| **Vous annulez** | une expansion rend tout, une offensive rend 75 % des troupes restantes |
| **Vous achevez une nation** | une partie de son armée rejoint la vôtre, jusqu'à 14 % de votre plafond |

La **pastille** posée sur chaque front donne l'écart entre les deux vagues : vert, vous dominez ; rouge, vous cédez ; ivoire, c'est l'équilibre. Un appui long dessus arrête l'offensive.

---

## Encerclement

La manœuvre la plus rentable du jeu.

![Une région de la Baronnie de Vertbois, hachurée, coupée de son pays par le Canton de Marin](docs/images/encerclement.jpg)

![Les trois temps d'un encerclement](docs/images/schema-encerclement.svg)

- **Quand ?** La poche est attaquée et sans issue : ni terre libre, ni eau navigable, ni allié, ni trêve. Elle fait au plus un quart du pays, ou 260 cases.
- **La poche se bat seule** : elle garde sa part des troupes, recrute sur ses terres et peut attaquer pour percer.
- **Reddition** à 1,2 troupe par case, hommes à l'assaut compris, au profit de l'assiégeant qui l'entoure le plus. Sous 40 cases, ou presque vide, elle tombe aussitôt si un seul ennemi la ferme.
- **Une poche qui gagne ne se rend pas** : tant qu'une de ses offensives a l'avantage, il faut la prendre case par case. Une armée enfermée reste une armée.
- **Vous êtes encerclé ?** Rétablissez le contact, ou demandez à un allié d'y envoyer un contingent.

> [!TIP]
> Une côte suffit à empêcher l'encerclement. Pour enfermer un ennemi, visez l'intérieur des terres.

---

## Terrain

![Coût en troupes d'une case selon le terrain](docs/images/schema-terrain.svg)

| À retenir | |
| :--- | :--- |
| **Montagnes, collines** | la meilleure frontière. Peu peuplées, surtout sous un climat glacé ou aride, mais ruineuses à prendre |
| **Rivières** | elles freinent l'assaut et nourrissent les terres voisines : à tenir des deux côtés |
| **Fleuves et lacs** | infranchissables à pied, mais on y navigue pour débarquer en face |
| **Plaines, littoral** | riches et rapides à prendre, donc rapides à perdre |
| **Déserts, glaciers, toundra** | presque vides, lents à conquérir, et ils tuent les colonnes qui les traversent |
| **Marais** | un bourbier, sauf l'hiver au nord : le gel durcit le sol et ouvre le passage |
| **Sommets** | personne ne passe |

**Fertilité.** L'eau douce enrichit les terres voisines : jusqu'à 10 cases d'un fleuve, 5 d'une rivière, 4 d'un lac. Au bord d'un fleuve, une plaine gagne **près de 0,9 de capacité**, les trois quarts d'une plaine de plus, et une oasis nourrit presque cinq fois plus de monde que le désert autour. La pluie suffit aussi : loin de toute rivière, une plaine tempérée bien arrosée gagne jusqu'à 0,4, une steppe 0,3, une forêt 0,2. Les vallées, les deltas et les oasis sont les vrais trésors de la carte ; en vue Géographie, ils portent un semis de points clairs.

**Climat.** Une même colline ne nourrit pas autant de monde partout. Sous un climat glacé ou aride, les plaines, collines, montagnes et marais perdent jusqu'à 60 % de leur capacité, davantage encore quand froid et sécheresse se cumulent ; le littoral, qui vit aussi de la pêche, en perd deux fois moins.

<details>
<summary><b>Toutes les valeurs par terrain</b></summary>

<br>

*Capacité* : poids dans le plafond de troupes. *Progression* : coût et lenteur des vagues. *Marche*, *route* et *usure* : contingents, émissaires et espions.

| Terrain | Défense | Capacité | Progression | Marche | Route | Usure par s |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Steppe | ×0,85 | ×0,8 | ×0,85 | ×1,1 | ×0,95 | |
| Plaine | ×1 | ×1,2 | ×1 | ×1 | ×1 | |
| Littoral | ×0,9 | ×1,05 | ×1 | ×1 | ×1 | |
| Forêt | ×1,25 | ×1 | ×1,2 | ×0,82 | ×1,18 | |
| Taïga | ×1,35 | ×0,65 | ×1,6 | ×0,65 | ×1,6 | 0,6 % |
| Toundra | ×0,95 | ×0,3 | ×1,8 | ×0,65 | ×1,9 | 1,5 % |
| Désert | ×0,95 | ×0,2 | ×2,2 | ×0,6 | ×2,6 | 3 % |
| Collines | ×1,7 | ×0,85 | ×1,85 | ×0,62 | ×1,45 | |
| Jungle | ×1,6 | ×0,7 | ×2,2 | ×0,5 | ×2,1 | 1,2 % |
| Marais | ×1,4 | ×0,5 | ×2,4 | ×0,46 | ×2,2 | 1,2 % |
| Rivière | ×1,8 | ×1 | ×2,6 | ×0,52 | ×1,6 | |
| Glacier | ×1,3 | ×0,05 | ×4,5 | ×0,3 | ×6 | 4 % |
| Montagne | ×3 | ×0,4 | ×4 | ×0,38 | ×2,8 | 0,6 % |
| Banquise (hiver) | ×0,7 | ×0,05 | ×1,1 | ×0,75 | ×2,4 | 0,6 % |
| Lac gelé (hiver) | ×0,7 | ×0,05 | ×1,1 | ×0,8 | ×1,6 | |
| Fleuve gelé (hiver) | ×0,75 | ×0,05 | ×1,1 | ×0,8 | ×1,3 | |
| Rivière gelée (hiver) | ×0,9 | ×1 | ×1,2 | ×0,85 | ×1,1 | |

</details>

---

## Le monde

Rien n'est dessiné à la main, et rien n'est posé au hasard : une chaîne de montagnes est là parce que deux plaques s'y heurtent, et le désert est derrière parce qu'elle arrête la pluie.

![Les étapes de création d'une carte](docs/images/schema-carte.svg)

### Quatre géographies

![Continents, Archipel, Pangée, Fjords](docs/images/cartes.jpg)

| | Terres | Style de partie |
| :--- | :---: | :--- |
| **Continents** | 32 % | guerres terrestres, puis débarquements ; la graine choisit parmi sept silhouettes (blocs rivaux, mer intérieure, isthme…) |
| **Archipel** | 21 % | tropical, naval, jamais de glace ; sept silhouettes (long arc, couronne autour d'une mer, terre brisée, grande île, archipels rivaux…) |
| **Pangée** | 32 % | un seul supercontinent, tout le monde se touche : diplomatie obligatoire ; sept silhouettes là aussi (golfe géant, mer fermée, sablier, serpent…) |
| **Fjords** | 26 % | bras de mer profonds, montagnes, hivers rudes et banquise ; sept silhouettes (cordillère, îles jumelles, détroits serrés, golfe froid, presqu'île…) |

La **graine** affichée en haut de l'écran titre recrée le même monde, avec les mêmes réglages. Partagez-la.

### Lire la carte : la vue Géographie

`V` change de vue, `Maj + V` change de lecture. En haut à droite, l'inspecteur détaille la case survolée, et chaque vue y répond à une seule question :

| Vue | Ce que dit l'inspecteur |
| :--- | :--- |
| **Paysage** | qui tient la case et avec combien de troupes, et ce qui vous lie à lui : guerre, alliance, trêve |
| **Politique** | ses relations : avec vous, ses alliés, ses ennemis, et sa part des terres |
| **Géographie** | le terrain seul : défense, marche, capacité et usure dans la lecture Biomes, ou la mesure de la lecture choisie |

![Les six lectures de la géographie](docs/images/geographie.jpg)

| Lecture | Ce qu'elle vous apprend |
| :--- | :--- |
| **Biomes** | où s'étendre ; hachures = terrain qui use les troupes, points = sol fertile |
| **Altitude** | les cols, les crêtes, et la profondeur des mers |
| **Température** | ce qui gèlera cet hiver |
| **Humidité** | ce qui deviendra boue à la mousson, ou sec en hiver |
| **Vents et courants** | pourquoi une côte est verte et l'autre désertique |
| **Plaques** | l'origine des chaînes, des rifts et des fosses |

<details>
<summary><b>Tailles de carte</b></summary>

<br>

| Taille | Dimensions | Nations | Tribus |
| :--- | :---: | :---: | :---: |
| Compacte | 850 × 544 | 13 | 54 |
| Standard | 1100 × 704 | 18 | 76 |
| Vaste | 1400 × 896 | 24 | 106 |
| Immense | 1700 × 1088 | 30 | 136 |

</details>

---

## Saisons

![La même carte en été et en hiver](docs/images/saisons.jpg)

![Intensité des saisons au fil de l'année](docs/images/schema-saisons.svg)

La saison de départ est tirée au hasard, et chaque case réagit selon son climat : l'hiver ne gêne pas les tropiques, la mousson ne touche pas le nord. Neige et glaces se voient dès le choix de la capitale.

| Au plus fort de la saison | Assauts | Marche des colonnes | Usure par s |
| :--- | :---: | :---: | :---: |
| **Hiver**, terres froides | ×2,25 | −45 % | 1,2 % |
| **Mousson** (été), tropiques humides | ×1,6 | −30 % | 0,8 % |
| **Saison sèche** (hiver), tropiques arides | ×1,4 | −15 % | 1,2 % |

*Assauts* : s'applique à la progression du terrain. Contingents, émissaires et espions tiennent compte de la saison pour choisir leur route : ils font le tour d'un désert ou d'un pays enneigé quand le détour vaut la peine.

### Les eaux gèlent

L'hiver, les détroits, fjords et baies des mers froides se couvrent de glace. La glace part des côtes et gagne le large : un passage à pied s'ouvre quand les deux rives se rejoignent, un port se ferme. Les lacs, les fleuves et les rivières gèlent aussi, chacun selon sa température : ceux du nord les premiers et pour longtemps, ceux du sud jamais.

- **La glace se traverse** comme une terre, sans nourrir presque personne. Visez l'autre rive d'un lac, vos troupes coupent tout droit.
- **Une rivière gelée ne protège plus** celui qui se tient derrière.
- **Aucune capitale ne se fonde sur la glace**, il faut la terre ferme.
- **Un navire pris dans les glaces** reste bloqué et perd des hommes jusqu'au dégel.
- **Au dégel, la glace cède** : une armée qui s'y trouve perd 35 % de ses troupes.

> [!TIP]
> Une île au nord n'est à l'abri qu'une partie de l'année. Un voisin sans terre libre peut venir à pied.

---

## Mer

![Quatre navires, cerclés, approchent d'une côte et de l'embouchure d'un fleuve](docs/images/mer.jpg)

`Clic droit` puis **Bateau** pour débarquer. Il faut 60 troupes, et vous pouvez avoir 3 navires en mer.

![Coupe des fonds marins, vitesse et risques](docs/images/schema-mer.svg)

- **Une tempête** emporte 10 à 30 % des troupes, **un naufrage** les prend toutes.
- **La saison compte** : jusqu'à 2,6 fois plus de risques en hiver sur les mers froides, 2,3 fois à la mousson sur les mers chaudes.
- **Un gros convoi est lent**, jusqu'à deux fois plus qu'un petit.
- **Débarquer chez l'ennemi coûte cher** : 15 % de pertes à l'accostage, puis des cases 35 % plus chères. Sur une côte libre, 3 % seulement.
- **La tête de pont grandit avec l'armée**, jusqu'à 20 cases (10 000 hommes sur une côte libre, 80 000 chez l'ennemi).

Un clic sur l'un de vos navires lui fait faire demi-tour.

---

## Diplomatie

### Tout passe par des messagers

![Trajet d'un émissaire et périls rencontrés](docs/images/schema-emissaire.svg)

Un voisin direct répond vite. Une nation lointaine, derrière un pays en guerre contre vous, ne recevra peut-être jamais votre offre.

### Ce que vous pouvez signer

| | Durée | À savoir |
| :--- | :---: | :--- |
| **Alliance** | 150 s | 2 au maximum, renouvelable dans les 30 dernières secondes. Après un refus, attendez 30 s |
| **Trêve** | 45 s (réglable) | se demande en guerre ou juste après. Attaquer pendant que l'émissaire voyage la fait échouer |
| **Contingent** | trajet réel | renfort envoyé à un allié : 88 % des hommes sont remis, moins les pertes de la route |

**Ce qui convainc une nation :** de bonnes relations, un ennemi commun, une guerre en cours, des forces proches des vôtres. **Ce qui la refroidit :** un pays qui tient déjà un quart des terres, un passé de traître, ou le besoin de s'étendre chez vous.

### Un allié vous appelle

Quand un allié est agressé, vous avez **35 secondes** pour attaquer l'agresseur, faire voile contre lui ou envoyer un contingent. Ne rien faire coûte 12 points de relation, sauf si vous êtes vous-même attaqué ou à court d'hommes.

### Trahir

Possible à tout moment, jamais gratuit : une trêve forcée de 15 s vous empêche de frapper aussitôt, personne ne s'allie avec vous pendant 60 s, la victime vous hait (−70) et toutes les autres nations s'en souviennent (−25).

### Quand deux alliés se battent

![Choix d'une nation dont deux alliés se font la guerre](docs/images/schema-dilemme.svg)

> [!TIP]
> Attaquer l'allié de votre allié peut vous coûter les deux. La **vue Politique** montre toutes les alliances : liseré blanc entre alliés, rouge en guerre, hachures rouges sur les traîtres.

![La vue Politique](docs/images/politique.jpg)

---

## Les bots

**Aucun bonus caché.** Les nations recrutent, se battent et voyagent avec exactement vos règles. La difficulté change leur façon de jouer, pas leurs ressources.

![Ordre de décision d'une nation](docs/images/schema-bots.svg)

### Ce qui les fait attaquer

- **Le rapport de force.** Une nation Équilibrée attaque quand elle pense avoir environ 1,5 fois vos troupes, moins si votre pays est dégarni ou occupé ailleurs. Son estimation peut être fausse, et elle y croit pendant une minute ou deux.
- **Vos alliés.** Un allié à sa frontière compte comme une partie de votre armée. C'est votre meilleure dissuasion.
- **Le relief.** Elle cherche le secteur le plus facile de votre frontière. Un pays de plaine derrière un seul col reste prenable par la côte.
- **L'ennui.** Une armée pleine et sans terre libre devient de moins en moins prudente. Ne laissez pas un voisin puissant sans autre débouché que vous.
- **Votre taille.** Dès 24 % des terres, ce seuil tombe à environ 1,3, et les autres s'allient moins volontiers avec vous.

### Quatre tempéraments

| | N'attaque qu'à partir d'une armée pleine à | Signe distinctif |
| :--- | :---: | :--- |
| **Prudent** | 54 % | lent à s'engager, lit bien le terrain |
| **Équilibré** | 44 % | sans point faible évident |
| **Impulsif** | 40 % | attaque tôt, engage trop, se trompe souvent |
| **Expansionniste** | 44 % | colonise et débarque bien plus que les autres |

En Calme, toutes attendent d'être au moins à 60 %. Chaque nation a aussi son caractère propre, qui décale un peu ces seuils.

### Trois niveaux

| | Calme | Équilibrée | Impitoyable |
| :--- | :--- | :--- | :--- |
| **Réfléchit toutes les** | 3,8 à 6,2 s | 2,6 à 4,5 s | 1,6 à 2,9 s |
| **Économie** | laisse son armée plafonner | s'étend régulièrement | s'étend tôt et largement |
| **Voisin affaibli** | ne le remarque pas | en profite parfois | le vise |
| **Défense** | riposte partielle | répond à la plus forte attaque | répond sur deux fronts |
| **Réserve** | aucune | aucune | garde toujours 30 % au pays |
| **Surveille ses flancs** | rarement | une fois sur deux | souvent |
| **Bat en retraite** | tard, ou jamais | quand le combat est perdu | assez tôt |
| **Secourt une région coupée** | y pense tard | y pense assez vite | y pense vite |
| **Envoie ses renforts au mauvais endroit** | 50 % | 38 % | 22 % |
| **Se trompe sur le terrain** | 13 % | 7 % | 3 % |
| **Se trompe sur vos forces** | −5 à +25 % | ±12 % | ±3 % |

En Calme, les nations attendent environ 6 minutes avant de se faire la guerre, vous compris.

### Les tribus

Petites, sans diplomatie, elles recrutent 15 % moins vite que les nations. C'est votre première source de terres, et une prise rapide pour qui sait se servir avant les autres. Elles se pillent aussi entre elles.

Elles s'étendent **par poussées** : plus une tribu est grande, plus elle attend d'avoir regroupé ses hommes avant de repartir. Chacune a son caractère, tiré selon le peuple dont elle vient, et la vue Politique le dit au survol.

| Caractère | Comportement | Où en trouver |
| :--- | :--- | :--- |
| Sédentaire (une sur quatre) | s'arrête à quelques centaines de cases, pille rarement | montagnes, côtes et jungles surtout |
| Ordinaire (une sur deux) | avance, souffle, repart | partout |
| Nomade (une sur cinq) | s'étend vite et loin, avec de courtes pauses | steppes, toundra, prairies et déserts surtout |

---

## Effectifs estimés et espions

*Option « Effectifs étrangers : estimés », désactivée par défaut.*

![Menu tactique avec l'envoi d'un espion](docs/images/espion.jpg)

Les armées étrangères ne sont plus connues qu'à peu près, et l'affichage le dit avec un `≈`. Les bots subissent le même flou.

| Vous connaissez les troupes de… | À peu près à |
| :--- | :---: |
| un allié | exactement |
| un pays où votre émissaire est allé, puis rentré | ±5 % |
| un ennemi au combat | ±10 % |
| un voisin | ±20 % |
| tous les autres | ±40 % |

**L'espion** rapporte le chiffre exact, s'il revient. Il part avec 1 % de vos troupes (20 à 150 hommes) et risque d'être démasqué : 30 % en temps normal, 50 % chez une nation hostile, 70 % en guerre. Démasqué, il coûte 14 points de relation.

Un renseignement reste net 20 secondes et ne vaut plus rien après 90. **Votre ancien allié connaît donc vos forces exactes au moment où il vous trahit.**

---

## Brouillard de guerre

*Option « Brouillard », désactivée par défaut.*

![Un pays entouré de nuages, une île découverte à l'ouest et le menu des trois expéditions](docs/images/brouillard.jpg)

Dès le menu et jusqu'au choix de votre capitale, le monde n'apparaît que sur une vieille carte, réduite au contour des terres : le mode passe le réglage **Carte de départ** sur Contour, que vous pouvez aussi choisir sans brouillard. Activer le mode tire une nouvelle carte, pour que personne ne la connaisse d'avance. Ensuite, un nuage couvre tout ce que vous n'avez jamais vu.

| La carte est… | Vous y voyez |
| :--- | :--- |
| **en vue** : autour de vos frontières, de celles de vos alliés et de vos unités en route | tout, en direct |
| **explorée**, mais hors de vue | le relief, et les pays tels que vous les avez vus la dernière fois, sans leurs effectifs |
| **inconnue** | rien |

Le classement et le journal ne parlent que des nations rencontrées. Pour proposer une alliance ou envoyer un espion, il faut connaître le pays. Les nations de l'IA suivent la même règle : elles ne traitent qu'avec celles qu'elles ont rencontrées et envoient elles aussi des expéditions. La carte entière se dévoile à la fin de la partie.

**Les expéditions** partent d'un clic droit (ou d'un appui long) hors de votre vue, par terre ou par mer. Elles dégagent le nuage sur leur route, relèvent les environs du but pendant 6 secondes, puis rentrent.

| Taille | Hommes engagés |
| :--- | :---: |
| Petite expédition | 9 % de vos troupes, au moins 150 |
| Expédition | 18 %, au moins 300 |
| Grande expédition | 36 %, au moins 600 |

**La portée grandit avec les hommes engagés** : 4 cases de plus par centaine d'hommes, au-delà de la vue de votre pays (22 cases par défaut). Au début, vous n'explorez que vos environs ; la carte s'ouvre à mesure que votre armée grossit.

| Hommes engagés | 150 | 600 | 1 000 | 3 000 | 10 000 | 25 000 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Portée depuis vos frontières | 28 cases | 46 cases | 62 cases | 142 cases | 422 cases | 1 022 cases |

L'étendue découverte autour du but dépend aussi du nombre d'hommes, mais chaque case de plus coûte plus cher que la précédente : 12 cases de rayon en plus demandent à peu près trois fois plus d'hommes. Les pertes en route la réduisent d'autant. Au survol d'une taille, la zone s'affiche sur la carte.

| Hommes arrivés au but | 500 | 1 000 | 2 000 | 4 000 | 10 000 | 30 000 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Rayon découvert autour du but | 17 cases | 22 cases | 27 cases | 34 cases | 44 cases | 56 cases |

En chemin, l'expédition voit un peu moins de la moitié de ce rayon, et jamais moins de 11 cases.

C'est cher : **la moitié seulement des survivants reprend les armes au retour**. En route, une expédition peut être attaquée dans les pays qu'elle traverse, tribus comprises, et subit l'usure du terrain, les tempêtes et les naufrages. Deux au plus voyagent en même temps, et un clic sur l'une d'elles la rappelle. Le réglage **Expéditions** multiplie ces effectifs par 0,6 ou 1,5, ou les interdit.

---

## Jouer à plusieurs

<img src="docs/images/salon.jpg" alt="Le salon vu par un invité : code, joueurs présents et réglages de l'hôte" width="620">

De 2 à 8 joueurs en salon privé, avec les bots sur la même carte. Un joueur crée le salon et partage son code de 5 caractères.

- **45 secondes** pour choisir sa capitale. Vous voyez le drapeau des autres se déplacer en direct.
- **L'hôte** règle la partie, la pause et la vitesse. Les invités lisent dans le salon les réglages qu'il a changés. S'il part, le suivant prend sa place.
- **Coupure ?** Rechargez la page, vous reprenez votre pays. L'IA le gouverne après 20 s d'absence.
- **Abandonner est définitif**, et l'IA hérite du pays. Vous pouvez rester observer.
- **Un seul vainqueur**, alliés ou non, sauf entre camps fixes (Coalition, Seul contre tous) : tout le camp l'emporte.

---

## Fin de partie

![Écran de fin et statistiques](docs/images/statistiques.jpg)

Courbes de territoire et de troupes, frise des alliances et des guerres, bilan détaillé : de quoi trouver la minute où tout a basculé. Vous pouvez ensuite rejouer la graine, ou rester pour continuer et observer la suite.

---

## Commandes

| Action | Souris et clavier | Tactile |
| :--- | :--- | :--- |
| Attaquer, s'étendre, arrêter l'expansion | `Clic gauche` | Toucher |
| Menu tactique : bateau, alliance, trêve, espion, contingent, trahir, expédition | `Clic droit` | Appui long |
| Rappeler une unité, ou la relancer | `Clic gauche` dessus | Toucher dessus |
| Arrêter une offensive | Appui long sur la pastille du front | Appui long sur la pastille |
| Se déplacer, zoomer | Glisser, `Z Q S D` ou `Flèches`, `Molette` | Glisser, pincer |
| Part de troupes engagée, ±10 % | `T` / `Y` | Curseur |
| Pause, vitesse | `Espace` ou `P`, `1` `2` `3` | Boutons |
| Changer de vue, de lecture géographique | `V`, `Maj + V` | Boutons |
| Classement, retour chez soi | `Tab`, `C` | Boutons |
| Nouvelle carte (maintenir en partie) | `R` | Menu |
| Fermer, menu | `Échap` | |

![Le jeu sur téléphone, couché et droit](docs/images/mobile.jpg)

Sur téléphone, le journal s'efface après quelques secondes sans nouvelle et se relit en pause. Pour jouer sans les barres du navigateur, ajoutez le site à l'écran d'accueil depuis le menu de partage.

Les nouveautés de chaque version se lisent sur l'écran titre, d'un clic sur le numéro de version.

---

## Paramètres de partie

<img src="docs/images/modes.jpg" alt="L'onglet Modes : cinq modes à cumuler, Brouillard de guerre activé" width="620">

Le bouton à curseurs de l'écran titre ouvre 34 réglages. En haut du premier onglet, **Votre nom** devient celui de votre pays (« Duché de Marin ») sur la carte, au classement et dans les statistiques ; le salon à plusieurs reprend le même. Le reste de l'onglet **Modes** sert à aller plus vite :

| Mode | Ce qu'il change |
| :--- | :--- |
| **Effectifs estimés** | les armées étrangères se devinent, espions et émissaires les précisent |
| **Rivaux** | seul, une unique nation contre vous parmi les tribus ; à plusieurs, les joueurs entre eux et des tribus. Pas d'alliances, le dernier debout l'emporte |
| **Brouillard de guerre** | un nuage cache la carte, vos expéditions la découvrent |
| **Coalition** | deux camps de même taille, alliés jusqu'au bout : ni trahison ni changement de camp, et la victoire se partage |
| **Seul contre tous** | quatre nations liguées contre vous, ou contre tous les joueurs réunis |

Les modes se cumulent et chaque réglage reste modifiable ensuite. Un point marque chaque ligne et chaque onglet modifiés : cliquez celui d'une ligne pour retrouver la valeur d'origine. Une ligne éteinte dit pourquoi elle est sans effet. **Vos modes** enregistre l'ensemble des réglages sous le nom de votre choix, avec une description si vous le voulez, sur votre appareil (12 au maximum). Taille de carte, géographie et niveau d'IA se choisissent à part, dans la barre du bas.

**En coalition**, les terres de tout le camp comptent pour la victoire, et un pays conquis n'a pas perdu tant que son camp se bat. Il faut atteindre la part demandée ou éliminer toutes les nations d'en face, tribus non comprises. À plusieurs, l'hôte change le camp d'un joueur en cliquant sur son étiquette dans le salon ; les nations complètent les camps. Le réglage **Camps** permet aussi 3 ou 4 camps, ou d'allier tous les joueurs contre des nations indépendantes.

**Seul contre tous**, la ligue ne gagne qu'en éliminant les joueurs : sa part des terres ne compte pas, la vôtre si. Quatre nations suffisent à écraser un pays mal défendu, et le réglage **Nations** en ajoute autant que vous voulez.

<img src="docs/images/parametres.jpg" alt="L'onglet Monde, deux réglages modifiés marqués d'un point" width="620">

Quelques idées selon l'envie :

| Envie | Réglages |
| :--- | :--- |
| **Partie courte** | victoire à 50 %, limite de 15 min, croissance ×2 |
| **Survie** | climat glaciaire, rigueur extrême, sols pauvres |
| **Bâtisseurs** | paix d'ouverture de 10 min, tribus féroces |
| **Intrigues** | effectifs estimés, trahison légère, 4 alliances |
| **Guerre pure** | aucune alliance, pas de trêves |
| **Puissance navale** | Archipel, part des terres océanique, 8 navires |

<details>
<summary><b>Tous les réglages</b> (en gras, la partie classique)</summary>

<br>

| Factions | Valeurs |
| :--- | :--- |
| Nations | **auto**, ou 0 à 40 |
| Joueurs supplémentaires | **en plus des nations**, à leur place (toujours à leur place si les nations sont en auto) |
| Tribus | **auto**, ou 0 à 150 |
| Vigueur des tribus | passives, **normales**, féroces (elles attaquent aussi les nations) |
| Espacement des départs | serré, **normal**, large |
| Agressivité de l'IA | faible, **selon le niveau**, forte |
| Tempérament dominant | **varié**, prudent, impulsif, expansionniste |
| Niveaux mélangés | **non**, oui (le niveau de chaque nation reste caché) |
| Camps | **aucun**, joueurs alliés (à plusieurs), contre tous, 2, 3, 4 |
| Alliances | aucune, 1, **2**, 3, 4 alliés au maximum (sans effet entre camps fixes) |
| Durée d'une alliance | 90 s, **150 s**, 300 s, illimitée |
| Trahison | impossible, légère (30 s), **normale** (60 s), lourde (120 s) |
| Trêves négociées | non, **45 s**, 2 min, 5 min |

| Monde | Valeurs |
| :--- | :--- |
| Part des terres | océanique, **normale**, continentale |
| Climat | glaciaire, froid, **naturel**, chaud, aride |
| Fertilité des sols | pauvre (×0,4), **normale**, riche (×1,7) |
| Saison de départ | **hasard**, printemps, été, automne, hiver |
| Durée de l'année | 10, 15, **25**, 40 min, ou figée |
| Rigueur | aucune, douce, **normale**, extrême |
| Gel des eaux | non, **oui** |
| Débarquements | interdits, 1, **3**, 5, 8 navires en mer par faction |
| Tempêtes et naufrages | aucun, rares, **normaux**, fréquents |

| Règles | Valeurs |
| :--- | :--- |
| Effectifs étrangers | **exacts**, estimés |
| Brouillard | **non**, oui |
| Portée de la vue | courte (14 cases), **normale** (22), longue (36) |
| Expéditions | interdites, abordables (×0,6), **coûteuses**, ruineuses (×1,5) |
| Capitale | **choisie**, au hasard |
| Carte de départ | **complète**, contour (ni relief ni pays, du menu à la pose de la capitale) |
| Taille des pays | **petite** (135 cases), moyenne (800), grande (2 000), pour les joueurs et les nations |
| Troupes de départ | 500, **1 000**, 1 500, 2 000 |
| Croissance des troupes | ×0,75, **×1**, ×1,5, ×2 |
| Paix d'ouverture | **aucune**, 2, 5, 10 min : nations et joueurs n'attaquent que les tribus, qui restent libres d'attaquer |
| Victoire | 50, 60, 75, **90 %** des terres, dernière faction, ou dernière nation (les tribus ne comptent pas) |
| Limite de temps | **aucune**, 5, 15, 30, 45 min : la plus grande faction l'emporte |

</details>

---

## Installer et héberger

Aucune dépendance à installer, hormis Python pour servir les fichiers :

```bash
python serveur.py
```

Ouvrez ensuite `http://localhost:8123`. Sous Windows, `start.bat` fait les deux.

<details>
<summary><b>Architecture</b></summary>

<br>

HTML, CSS et ES Modules sans bundler, rendu Canvas 2D, génération des cartes répartie entre plusieurs Web Workers.

`config` ← `core` ← `state` ← `map` / `game` / `net` ← `render` / `ui` ← `main.js`

À plusieurs, chaque navigateur calcule toute la partie et seuls les ordres circulent. Les machines comparent leur état toutes les 10 secondes de jeu ; celle qui s'écarte des autres recalcule.

</details>

<details>
<summary><b>Déploiement</b></summary>

<br>

- **Site (Docker, Coolify)** : `Dockerfile` et `nginx.conf` fournis, port `80`, contrôle de santé sur `/health`. Dans Coolify, choisir une ressource de type dépôt et le build pack **Dockerfile**. Les modules et les styles sont rangés dans un dossier nommé d'après leur contenu : une nouvelle version s'affiche au simple chargement de la page.
- **Relais du jeu à plusieurs (Cloudflare)** : le dossier `relais/` est un Worker avec un Durable Object par salon, déployé à part. Créer un Worker `relais-cassepipe` depuis ce dépôt, répertoire racine `relais`, commande `npx wrangler deploy`. Domaine et sites autorisés dans `relais/wrangler.jsonc`, adresse utilisée par le jeu dans `src/config/network.js`.

</details>
