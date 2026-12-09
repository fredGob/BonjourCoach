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
| `js/engine/` | Règles pures, sans affichage : `tactique.js` (styles, force), `match.js` (simulation par tranches de 5 minutes), `saison.js` (effectifs, calendrier, classement, progression), `semaine.js` (déroulé d'une partie). |
| `js/ui/` | Écrans : complexe (`world.js`), menus (`menus.js`), mini-jeux (`training.js`), match (`match-ui.js`), dialogues (`dialogue.js`), dessins (`art.js`). |
| `tools/simule.mjs` | Équilibrage : simule des saisons entières avec un coach automatique. |
| `tests/` | Tests du moteur (Node) et parcours téléphone (Playwright). |

## Tester, étape par étape

1. Tests du moteur : `npm test`
2. Lancer le jeu : `npx http-server -p 8091 -c-1 .` puis ouvrir http://localhost:8091 (ou l'adresse IP du PC depuis le téléphone, sur le même Wi-Fi).
3. Parcours complet en émulation téléphone (serveur lancé, Playwright installé) : `node tests/e2e.mjs`
4. Équilibrage : `node tools/simule.mjs staubin contre 100 2` (club, stratégie `fixe` / `hasard` / `contre`, nombre de saisons, étoiles par séance).

Résultats actuels (100 saisons, coach automatique qui choisit le style qui bat l'adversaire, 2 étoiles par séance) : Saint-Aubin finit 5e en moyenne, top 4 dans 42 % des saisons, champion dans 11 %. Sans adapter son style : 10e en moyenne.

## Mettre en ligne chez Hostinger

Comme Brumes : SSL activé, dossier `bonjour-coach/` dans `public_html/` avec `index.html`, `manifest.webmanifest`, `sw.js`, `.htaccess` et les dossiers `css/`, `js/`, `icons/`. À chaque mise à jour, changer `VERSION` dans `sw.js` et `js/main.js`.

## v0.7 : moteur de match physique (foot-match-engine)

Les matchs du coach sont joués par le moteur de `fredGob/foot-match-engine`, copié dans `js/engine/moteur/engine.js`
par `node tools/importe-moteur.mjs ../chemin/foot-match-engine` (ne pas modifier la copie à la main).

- `js/engine/physique.js` : niveau, poste et forme → 21 qualités ; style → tactique prédéfinie du moteur ; curseurs → largeur,
  pressing, hauteur du bloc ; 4-5-1 → 4-2-3-1. Le bonus « façon RPG » (style contre style, maîtrise, jeu d'équipe, curseurs, moral)
  s'ajoute aux qualités (`BONUS`), le niveau pèse via `ECHELLE`.
- Vue du match en hauteur (on attaque vers le haut), en « temps forts » : le jeu défile en accéléré, chaque but et arrêt est rejoué à vitesse réelle (5 s avant, 1,2 s après). ×1 ≈ 2 min 30 le match, ×2 ≈ 1 min 45, ×4 ≈ 40 s (seuls les buts revus). « Avancer » saute à la prochaine décision.
- Mi-temps et 65e : style, curseurs et remplacements passent au moteur ; la fraîcheur affichée est celle du moteur.
- Les autres matchs de la journée restent simulés par l'ancien moteur rapide (`js/engine/match.js`).
- Réglage : `node tools/calibre.mjs staubin corbieres 24 direct direct` (variables `BC_ECHELLE`, `BC_BONUS`).

## v0.7.2 : fiche joueur

`js/ui/fiche.js` : identité (poste, âge, métier, caractère), statut pour dimanche, promesse en cours, niveau et progression,
forme, moral, statistiques de la saison, dernières notes, 21 qualités sur 20 (les mêmes que celles du moteur de match).
S'ouvre depuis la tactique (sélectionner un joueur, puis « Fiche »), l'effectif (toucher un joueur) et le téléphone (bouton « Fiche »).

## v0.7.3 : bouton B (retour), relais IA prêt à brancher

- Bouton **B** à côté de A : il ferme la fenêtre du dessus (fiche, effectif, tactique, classement…) ou revient en arrière dans le téléphone.
  Quand une fenêtre est ouverte, il reste visible en bas à droite. Au clavier, Échap fait la même chose (`js/ui/retour.js`).
- Dialogues par IA hors de claude.ai : relais PHP `relais/ia.php` (clé gardée sur le serveur, garde-fous), réglé dans `js/config.js`.
  Mode d'emploi pas à pas : `relais/LISEZMOI.md`.
