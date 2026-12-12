# Bonjour Coach

Une saison dans la peau du coach d'un club de district français, jouable sur téléphone comme une appli installée (même base technique que Brumes : HTML, CSS et JavaScript sans dépendance, dessins faits par le code, hors ligne).

**Jalon 1 (prototype)** : choix du club, balade dans le complexe, une saison complète de 22 journées avec séances, scouting, tactique et matchs.

Spec complète : document « Spec — Coach de district, jeu de football mobile » (Claude Docs).

## Contenu du jalon 1

- 3 clubs et 3 scénarios au départ : FC Saint-Aubin (le club en sursis, top 4 sinon disparition), Olympique Montclar (le président mégalo, top 2 à la 11e journée sinon renvoi), AS Les Tilleuls (l'équipe de copains, fatigue plus rapide).
- Championnat de 12 clubs, 22 journées aller-retour, 18 joueurs par club (16 de la v0.1 à la v0.2) (poste, niveau, forme, moral).
- Le complexe vu de dessus : terrain d'entraînement (Momo, l'adjoint), vestiaire (joueurs), bureau du coach (tableau tactique, écran vidéo, bureau), bureau du président, tableau d'affichage, parking.
- 5 styles en cycle, chacun bat les deux suivants : Possession → Bloc bas → Jeu direct → Contre-attaque → Pressing haut → Possession. Maîtrise par style, jeu d'équipe, 3 curseurs, 5 formations.
- Semaine lundi-samedi : 3 séances maximum, 1 action de bureau par jour (scouting ou président), discussions libres. Fatigue : une séance coûte 10 (normale) ou 18 (intense) de forme, on en récupère 9 par jour.
- 2 mini-jeux d'entraînement de 30 secondes : Toro (Possession, Jeu d'équipe ; version rapide pour Contre-attaque et Jeu direct) et Chasse au ballon (Pressing haut, Bloc bas). Ou « Momo dirige » : 2 étoiles d'office.
- Progression individuelle plafonnée à +3 points de niveau sur la saison.
- Match en vue de dessus accéléré (×1, ×2, ×4) : causerie, mi-temps (style adverse révélé, causerie, style, curseurs, changements), moment clé à la 65e, notes de 3 à 10 et homme du match.
- 3 emplacements de sauvegarde (IndexedDB).

## Version 0.2 (retours de test)

- La personne qui parle est mise en lumière dans le complexe : la caméra glisse vers elle, le reste s'assombrit, une flèche dorée la désigne.
- Mini-jeux plus doux : les adversaires démarrent au ralenti et atteignent leur pleine vitesse vers 22 s (réglage `RAMPE` dans `js/ui/training.js`). Toro : pause d'1,5 s au départ et d'1 s après une perte, une passe touchée pendant le contrôle part dès que le ballon est contrôlé. Chasse au ballon : presseurs plus rapides et plus proches, paliers 2/4/7 (Bloc bas 2/5/8).
- Téléphone (bouton en haut) : messagerie avec les joueurs, Momo, le président et le groupe de l'équipe. Les messages arrivent chaque matin selon l'état des joueurs (fatigue, inquiétude, retard, rumeur sur l'adversaire). Répondre ou écrire compte comme « parler » (une fois par semaine par joueur). Promettre une place de titulaire remonte le moral, mais coûte 2 crans s'il ne joue pas dimanche. Un message au groupe par semaine (jeu d'équipe +1 ou moral des joueurs en baisse).

## Version 0.3 (retours de test)

- Vestiaire : les joueurs sont placés face aux bancs, plus personne ne bloque le passage.
- Murs sombres avec un contour épais, portes claires : on voit par où passer.
- Plus de liseré coloré à gauche (styles de la tactique, classement) : pastille de couleur et ligne pointillée à la place.
- Bouton « Finir la journée » en bas de l'écran ; Momo l'explique au début et après la première séance.
- Effectif de 18 joueurs : 11 titulaires, 3 remplaçants (règle du district) (`NB_REMPLACANTS` dans `js/engine/saison.js`), 4 non convoqués. Un non-convoqué perd 1 cran de moral et peut écrire au coach le lundi.

## Version 0.4 : dialogues écrits par une IA

- Feuille de match du district : 3 remplaçants (`NB_REMPLACANTS`), effectif de 18.
- Les joueurs (vestiaire et téléphone), le président et Josiane parlent avec des phrases écrites par une IA à partir de l'état du jeu (forme, moral, statut, caractère et métier du joueur, classement, adversaire).
- Le coach choisit parmi 2 ou 3 réponses proposées. **L'IA écrit, le jeu décide** : chaque réponse porte un effet pris dans une liste fermée (`encourager`, `promettre`, `recadrer`, `neutre`, voir `js/ia/ia.js`), appliqué par `js/ia/parole.js`. L'ordre des réponses est mélangé.
- Moteurs : sur claude.ai, le prototype interroge Claude directement ; plus tard, un relais sur le serveur (`IA_RELAIS`) gardera la clé d'API. Sans réseau ou sans IA, on retombe sur les répliques écrites. Réglage oui/non sur l'écran titre.
- Modèle local sur téléphone : écarté pour l'instant (décembre 2026). Les essais publiés montrent des échecs sur iPhone et environ 4 s avant le premier mot, 9 mots par seconde sur un Android récent, pour 700 Mo à télécharger. L'API Prompt de Chrome (Gemini Nano) n'est pas disponible sur mobile.

## Version 0.5

- Écran tactique refait : onglets « Composition » (le onze sur un terrain, banc, non convoqués) et « Style de jeu ». Toucher un joueur puis un autre pour échanger, bandeau « sélectionné » avec Annuler.
- Faire défiler une liste au doigt ne sélectionne plus rien (`tap` dans `js/ctx.js` ignore un doigt qui a glissé de plus de 10 px).
- Dialogues IA : contexte plus juste (avant la 1re journée, l'IA ne parle ni de résultats ni de forme du moment), résultats récents, dernière séance, souvenirs des 3 dernières discussions avec le coach. Les répliques IA sont marquées ✦.

## Version 0.6 : banque de répliques

- `js/data/repliques.js` : 29 scènes de joueurs (avant-saison, après victoire/défaite/nul, but marqué, bonne ou mauvaise note, remplaçant pas entré, non convoqué, série, fatigue, promesse tenue ou rompue, vie à côté, coéquipier, fin de saison…), chacune avec des variantes par caractère (chambreur, réservé, leader, rouspéteur) et 2 ou 3 réponses du coach avec leur effet. Plus les répliques du président (par club) et de Josiane.
- `js/ia/banque.js` choisit la scène la plus précise pour la situation et évite de répéter les 6 dernières vues par le joueur. C'est le dialogue par défaut ; l'IA prend le relais quand elle répond (✦).
- Pour ajouter une scène : copier un bloc dans `SCENES`, choisir ses étiquettes `si` (liste dans `etiquettes()`), écrire les variantes. `npm test` vérifie qu'aucun joker `{…}` n'est oublié.

## Organisation du code

| Dossier | Contenu |
|---|---|
| `js/data.js` | **Les données à modifier** : clubs, niveaux, styles de départ, scénarios, textes des présidents, noms, répliques. |
| `js/engine/` | Règles pures, sans affichage : `tactique.js` (styles, force), `match.js` (résultat calculé par tranches de 5 minutes), `qualites.js` (21 qualités par joueur), `saison.js` (effectifs, calendrier, classement, progression), `semaine.js` (déroulé d'une partie). |
| `js/ui/` | Écrans : complexe (`world.js`), menus (`menus.js`), mini-jeux (`training.js`), match (`match-ui.js`), dialogues (`dialogue.js`), dessins (`art.js`). |
| `tools/simule.mjs` | Équilibrage : simule des saisons entières avec un coach automatique. |
| `tests/` | Tests du moteur (Node) et parcours téléphone (Playwright). |

## Tester, étape par étape

1. Tests du moteur : `npm test`
2. Lancer le jeu : `npx http-server -p 8091 -c-1 .` puis ouvrir http://localhost:8091 (ou l'adresse IP du PC depuis le téléphone, sur le même Wi-Fi).
3. Parcours complet en émulation téléphone (serveur lancé, Playwright installé) : `node tests/e2e.mjs`
4. Équilibrage : `node tools/simule.mjs staubin contre 100 2` (club, stratégie `fixe` / `hasard` / `contre`, nombre de saisons, étoiles par séance).

Résultats actuels : voir la section v0.8.

## Mettre en ligne chez Hostinger

Comme Brumes : SSL activé, dossier `bonjour-coach/` dans `public_html/` avec `index.html`, `manifest.webmanifest`, `sw.js`, `.htaccess` et les dossiers `css/`, `js/`, `icons/`. À chaque mise à jour, changer `VERSION` dans `sw.js` et `js/main.js`.

## v0.26 : écran de statistiques après les notes (demande de Fred)

- Après les notes, un écran « Statistiques du match » : frise des buts (minute, buteur, passeur), face-à-face des deux équipes (frappes, frappes cadrées, chances cumulées en xG, meilleure occasion, attaques réussies, actions par famille), courbe des deux « Chance de marquer » tour après tour (le momentum), détail des attaques jouées et réussies par chaque équipe.
- Le moteur enregistre M.courbe (jauges après chaque action) ; les buts portent `add` s'ils tombent dans le temps additionnel.
- Correctif : l'écran des notes refermait l'écran suivant (double fermeture sur [data-x]).

## v0.25.2 : plus de liserés de couleur

- Retour de Fred : les boutons de style (écran tactique) n'ont plus de bordure colorée en bas ; à la mi-temps, le soulignement vert/rouge est remplacé par la couleur du texte.

## v0.25.1 : après un but, la jauge adverse ne bouge plus

- Retour de Fred : seule la jauge de l'équipe qui marque repart de sa base ; celle de l'adversaire garde sa valeur. Effet mesuré : 2,8 → 3,2 buts/match (tools/xg-stats.mjs).

## v0.25 : match amical de reprise (pseudo-tutoriel)

- En début de partie, après l'arrivée au club, Momo propose un amical (« Jouer l'amical » ou « Passer »).
- Adversaire : AS Petit-Bourg, 10 points de niveau sous notre moyenne, style battu par le nôtre, IA en mode facile (`adversaireAmical`, `preparerAmical` dans js/engine/semaine.js).
- Rien n'est enregistré : ni classement, ni fatigue, ni moral (la causerie de mi-temps n'a pas d'effet), ni scouting.
- Conseils de Momo pendant le match, une fois chacun selon la situation : début (jauges, familles d'actions), chance ≥ 25 % (frapper ou construire), leur chance ≥ 25 % (défendre), frappe ratée, but, On pousse, bouton d'aide, mi-temps.
- Correctif : la minute affichée ne dépasse plus 45' en fin de 1re mi-temps.

## v0.24 : « Chance de marquer » qui ne retombe pas (retours de Fred)

- La jauge s'appelle **Chance de marquer** (en %) : la chance de but de la prochaine frappe, sans plafond (jusqu'à 100 %).
- **Une frappe ratée ne la fait pas baisser** (l'adversaire relance vite : sa chance prend +8 %). Après un but, les deux jauges reviennent à leur base.
- Grosses valeurs : constructions +10 à +18 %, défenses −10 à −15 % sur l'adversaire, ballon perdu +8 % pour l'adversaire. Une Finition ne construit pas : elle frappe avec la chance du moment.
- **On pousse !** une seule fois par match.
- Coach adverse moins malin selon la difficulté (`NIVEAU_IA` dans semaine.js : choix au hasard 60 / 30 / 10 %, efficacité ×0,6 / ×0,8 / ×1). En Normal, en jouant bien : ~44 % de victoires, 24 % de défaites en match rapide.

## v0.23 : le match à la barre d'xG (idée de Fred)

- Plus de barre de vie : chaque équipe a une **barre d'xG** (expected goals, de 0 à 1), la qualité de la position de frappe qu'elle se crée.
- 3 familles d'attaques par style : **Construction** (notre xG monte), **Défense** (leur xG baisse, le nôtre un peu), **Finition** 🎯 (notre xG monte un peu, puis on frappe : chance de but = xG, ajustée finisseurs contre gardien). Une seule Finition par style. Une attaque ratée lance un contre (+0,02 pour l'adversaire).
- Après une frappe, la barre repart de sa **base**, fixée par l'orientation des deux équipes : offensif 0,08 (+0,02 pour l'adversaire), équilibré 0,06, défensif 0,04 (−0,02 pour l'adversaire).
- 2 × 9 tours de 5 minutes + temps additionnel. **On pousse !** (2 derniers tours, équipe qui ne gagne pas) : la frappe part à coup sûr, mais leur xG monte aussi.
- Fin de match : frappes et xG cumulés. Outil : `node tools/xg-stats.mjs` (≈ 2,3 buts, 3 frappes par équipe et par mi-temps, 0,19 xG par frappe).

## v0.22 : partie courte (environ 2 h) et difficulté

- Championnat à **10 clubs** (18 journées aller-retour) : Stade Corbières et AS Moulin-Neuf retirés.
- La partie **commence à la trêve** (journée 10) : les matchs aller sont déjà joués par l'ancien coach (résultats, buteurs, notes). Classement de départ : Saint-Aubin 6e à 3 points du 4e, Montclar 4e à 5 points du 2e, Les Tilleuls 5e à 3 points du 1er.
- Montclar : renvoi si hors du top 2 **à la fin**.
- **Difficulté** au choix dans le profil de l'entraîneur : Facile (+3 de niveau pour ton effectif), Normal, Difficile (−2).
- Équilibrage (simulation, coach qui adapte son style) : Saint-Aubin top 4 ≈ 74 % / 36 % / 14 % (Facile / Normal / Difficile) ; Montclar top 2 ≈ 54 % ; Les Tilleuls titre ≈ 5 %.

## v0.21 : du suspense jusqu'au coup de sifflet

- **Occasion franche** : une attaque réussie peut finir au fond même si la jauge adverse n'est pas vide (environ 1,5 à 5 % par attaque réussie, plus quand l'adversaire est déjà entamé).
- **Tout pour l'attaque** : dans les 2 derniers tours, l'équipe qui ne gagne pas peut tout tenter (puissance 70, une chance sur quatre de but direct si ça passe). En contrepartie, elle est « Découverte » : la prochaine attaque adverse est plus forte et plus précise.
- **Temps additionnel** : 0 à 2 tours de plus, annoncés à la 90e (un peu plus quand il y a eu beaucoup de changements).
- **Coups critiques** : 5 à 20 % selon le rapport Attaque/Défense (l'équipe forte en fait plus), ×1,4, plafonnés à 32.
- **Plus de dégâts annoncés** : les boutons montrent la puissance et le % de réussite ; après un coup, un texte (« Touché », « Gros impact », « Énorme impact ! »).
- Réglages : ~2,5 buts par match, ~40 % des buts dans le dernier quart d'heure.

## v0.17 : mi-temps sans remise à zéro, buts animés jusqu'au bout

- Mi-temps : les PV ne reviennent plus à 100, chaque équipe récupère `RECUP_PV` (12) ; les crans repartent de zéro. `DEGATS` 0,32.
- L'attaque qui fait KO va au bout : le buteur (celui du but) reçoit dans la surface, frappe, le gardien plonge du mauvais côté,
  le ballon finit au fond ; puis « BUT ! », célébration au poteau de corner, le gardien va chercher le ballon et le renvoie au
  rond central pendant que tout le monde se replace (`T.butMarque` dans `terrain-match.js`).
- Plus de joueurs bougent : appels des attaquants et des milieux excentrés, marquage par les défenseurs adverses (`soutien`).
- Écran tactique : style, terrain, remplaçants, non convoqués, puis tout à la fin les attaques et les notes d'équipe.

## v0.16 : écran tactique sur une page

Plus d'onglets : en haut le style (5 boutons : « fort » / « faible » contre l'adversaire connu, ★ = style qui va le mieux aux
titulaires), la formation et l'orientation ; puis le onze sur le terrain ; puis les attaques du style (avec Attaque, Défense,
Vitesse) ; puis remplaçants et non convoqués. Toucher un joueur ouvre sa fiche ; appui long (0,45 s) le prend pour l'échanger,
on touche ensuite l'autre joueur (`appuiLong` dans `menus.js`). Explications derrière le bouton « ? ».

## v0.15 : notes de district, réussite en duel

- **Notes** : un joueur de niveau 50 a 9/20 de base (`BASE` 45 dans `qualites.js`), points forts de poste ×1,3 (+2 à +3),
  école +5. Saint-Aubin : médiane 8/20 ; Montclar : 10/20, 17 au mieux. Le combat compte les qualités +25 (`DECALE` dans
  `combat.js`) pour garder les rapports de force équilibrés.
- **Réussite** = précision de l'attaque + duel (talent de nos joueurs pour l'attaque contre les qualités des défenseurs concernés,
  `DUEL`, ±15 points au plus, 0,5 point par point d'écart), puis fatigue. Attaques de statut : 90 % + lucidité et vision des
  milieux et défenseurs. Références prises sur une équipe neutre de niveau 52.
- Équilibrage : ≈ 2 buts par match équilibré ; Saint-Aubin top 4 dans ~45 % des saisons en contrant chaque adversaire.

## v0.13.2 : super efficace qui se voit

Fred : sa meilleure attaque « super efficace » faisait moins mal que l'attaque « peu efficace » d'une équipe de même niveau.
Causes : la Défense adverse gonflée deux fois (orientation défensive ±10 %, formation 5-3-2 +8 %, et l'école du bloc bas qui
comptait aussi dans les notes d'équipe), plus une maîtrise très différente. Corrections : l'école ne compte plus que dans
le talent des attaques (`qualites(j, 1, true)` pour les notes d'équipe) ; orientation ±6 %, formations ±5 % au plus ;
maîtrise ×0,95 à ×1,15 ; efficacité ×1,2 / ×0,83. Le panneau « ? » du match explique d'où viennent les dégâts.

## v0.13.1 : plus de coups énormes

Fred prenait 43 PV sur un Ballon long dans un match équilibré. Puissances resserrées : simple 45 à 100 %, moyenne 55 à 80 %,
forte 65 à 60 % ; un coup enlève au plus 25 PV (`PLAFOND`) ; éclair de génie ×1,25 ; `DEGATS` 0,34.
Coups habituels : 14 à 24 PV. ≈ 2 buts par match équilibré, Saint-Aubin top 4 dans 50 % des saisons bien coachées.

## v0.13 : terrain horizontal avec pions

`js/ui/terrain-match.js` : terrain horizontal aux vraies proportions (105 × 68, tracé à l'échelle) sur toute la largeur de l'écran,
nous à gauche attaquant vers la droite ; les 22 joueurs en pions numérotés (gardiens en jaune). Mise en page d'un combat : fiche adverse en haut
à gauche, terrain au milieu (à la place des écussons), notre fiche en bas à droite, texte sur une ligne.
Chaque attaque a sa petite animation (`SCENES`, une par attaque : passes, appels, ballon long aérien, pressing…) ;
raté = interception par le défenseur le plus proche, dégâts = frappe repoussée par le gardien, KO = but (filet qui se gonfle,
« BUT ! », célébration au poteau de corner). Bandeau du haut : écusson, style, PV, souffle et crans des deux équipes ;
PV et score suivent les animations. Toucher le texte accélère (×3).

## v0.12 : talent, cohérence avec le style, fatigue

- **Talent** (`TALENT` dans `combat.js`) : chaque attaque qui fait des dégâts est jouée par certaines lignes avec certaines qualités
  (Ballon long : jeu de tête et appels des attaquants et défenseurs…). Sa force = moitié Attaque de l'équipe, moitié talent.
  L'écart « naturel » dû aux profils de poste est retiré (`decalage()`), seuls le niveau et l'école comptent.
- **École** : chaque joueur créé porte le style de son club (`ecole`) : +7 aux qualités de ce style (`QUALITES_ECOLE` dans
  `qualites.js`). Un effectif est donc plus fort dans son style naturel (★ dans l'onglet Style). Anciennes sauvegardes : sans école.
- **Fatigue** : chaque attaque coûte du souffle aux 11 (moins avec une bonne endurance ; plus en pressing), réussite × (1 − 0,4 × fatigue).
  +12 de souffle à la mi-temps, un remplaçant entre à 100. L'IA remplace les joueurs sous 55.
- Écran des changements : banc affiché en premier, souffle de chaque joueur. `DEGATS` 0,40 : ≈ 2,5-3 buts/match,
  Saint-Aubin top 4 dans 45 % des saisons en contrant l'adversaire.

## v0.11.2 : attaques fortes = souvent ratées

Retour de Fred : l'adversaire enlevait ~25 PV à chaque Ballon long, sans jamais rater, malgré « peu efficace ».
Précisions revues pour que le gain moyen soit le même : attaque simple 40 à 100 %, moyenne 60 à 70 %, très forte 85 à 50 %.
Crans à ±15 % (au lieu de 25 %), un coup enlève au plus 50 PV, hasard resserré (×0,85 à ×1,15), éclair de génie 8 %.
Efficacité ×1,15 / ×0,87, `DEGATS` 0,34 : ≈ 2,5-3 buts/match ; Saint-Aubin top 4 dans 70 % des saisons en contrant chaque
adversaire, 20 % avec un style fixe.

## v0.11.1 : match rapide (débogage)

Bouton « Match rapide » sur l'écran titre : un des 3 clubs jouables contre le club de niveau le plus proche (style différent),
niveaux alignés, moral neutre et forme pleine des deux côtés, styles connus. Compo, combat, notes, puis retour au titre ; rien n'est
enregistré (`partieMatchRapide` dans `js/engine/semaine.js`, `matchRapide` dans `js/ui/match-ui.js`).

## v0.11 : le match façon combat Pokémon (l'équipe est le Pokémon)

`js/engine/combat.js`. La compo donne à l'équipe trois notes (Attaque, Défense, Vitesse) tirées des qualités des titulaires,
avec bonus/malus de la formation, de l'orientation (offensif / équilibré / défensif) et du moral. Le style d'équipe est
l'« élément » : il donne 4 attaques (2 qui font des dégâts, 2 de statut qui montent nos crans ou baissent ceux de l'adversaire)
et les forces/faiblesses du cycle Possession → Bloc → Direct → Contre → Pressing → Possession (×1,5 / ×0,6 environ).
Le match = 2 combats de `TOURS` (8) tours. Chaque équipe a une jauge de 100 PV ; l'équipe la plus rapide joue en premier ;
jauge à 0 = but, et la jauge revient à fond. Mi-temps : causerie, changement de style, d'orientation, remplacements.
Écran : les deux écussons face à face, cartes avec jauge et crans, menu 2 × 2 des attaques, animation 2D seulement sur un but.
L'écran tactique montre la carte de l'équipe (style, compo, notes, attaques possibles). Les autres matchs de la journée sont
simulés par le même moteur (`simulerMatch`). Réglages : `DEGATS` 0,26, `EXPO` 1,3, `EFF` 1,1 (≈ 3 buts/match, Saint-Aubin top 4
dans 45 % des saisons s'il adapte son style à l'adversaire, 10 % s'il garde toujours le même).

## v0.10 : moteur de match retiré (en attente d'un nouveau système)

Fred a rejeté les essais de match au tour par tour (v0.8 à jauges, v0.9 autour du porteur du ballon) : tout ce qui concernait
le moteur de match est retiré (moteur physique, tour par tour, écran de match, matchs d'entraînement). En attendant le nouveau système,
le dimanche se résume à : compo, causerie, puis un résultat calculé à partir de la force des équipes (`js/engine/match.js`, l'ancien
calcul par tranches de 5 minutes), affiché avec le score, les buteurs et les notes des joueurs. Aucune visualisation ni interaction.
`js/engine/qualites.js` garde les 21 qualités de la fiche joueur.

## v0.7.2 : fiche joueur

`js/ui/fiche.js` : identité (poste, âge, métier, caractère), statut pour dimanche, promesse en cours, niveau et progression,
forme, moral, statistiques de la saison, dernières notes, 21 qualités sur 20 (elles comptent dans le match au tour par tour).
S'ouvre depuis la tactique (sélectionner un joueur, puis « Fiche »), l'effectif (toucher un joueur) et le téléphone (bouton « Fiche »).

## v0.7.3 : bouton B (retour), relais IA prêt à brancher

- Bouton **B** à côté de A : il ferme la fenêtre du dessus (fiche, effectif, tactique, classement…) ou revient en arrière dans le téléphone.
  Quand une fenêtre est ouverte, il reste visible en bas à droite. Au clavier, Échap fait la même chose (`js/ui/retour.js`).
- Dialogues par IA hors de claude.ai : relais PHP `relais/ia.php` (clé gardée sur le serveur, garde-fous), réglé dans `js/config.js`.
  Mode d'emploi pas à pas : `relais/LISEZMOI.md`.
