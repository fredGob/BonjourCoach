// Données du jeu : clubs, scénarios, noms, textes. Tout est modifiable ici sans toucher aux règles.

// Les 3 clubs jouables sont aussi dans le championnat. Niveau = moyenne visée de l'effectif.
export const CLUBS = [
  { id: 'staubin', nom: 'FC Saint-Aubin', court: 'STA', c1: '#2f6a3a', c2: '#e8e2d0', niveau: 47.5, style: 'contre', maitrise: 35, je: 45 },
  { id: 'montclar', nom: 'Olympique Montclar', court: 'OMO', c1: '#6a2a6a', c2: '#d8b040', niveau: 50.5, style: 'possession', maitrise: 40, je: 20 },
  { id: 'tilleuls', nom: 'AS Les Tilleuls', court: 'AST', c1: '#2a5a9a', c2: '#f0f0f0', niveau: 47, style: 'direct', maitrise: 30, je: 60 },
  { id: 'vernay', nom: 'US Vernay', court: 'USV', c1: '#c0392b', c2: '#ffffff', niveau: 50, style: 'pressing', maitrise: 50, je: 40, adapte: true },
  { id: 'rochebrune', nom: 'ES Rochebrune', court: 'ESR', c1: '#3a3a3a', c2: '#e0c060', niveau: 52, style: 'bloc', maitrise: 55, je: 45 },
  { id: 'fontclair', nom: 'AS Fontclair', court: 'ASF', c1: '#3a8ac0', c2: '#ffffff', niveau: 48, style: 'possession', maitrise: 45, je: 35 },
  { id: 'lavalette', nom: 'FC Lavalette', court: 'FCL', c1: '#d0a020', c2: '#203060', niveau: 46, style: 'direct', maitrise: 50, je: 40 },
  { id: 'marly', nom: 'Entente Marly-Bois', court: 'EMB', c1: '#5a8a3a', c2: '#202020', niveau: 49, style: 'contre', maitrise: 45, je: 40, adapte: true },
  { id: 'pradelle', nom: 'SC Pradelle', court: 'SCP', c1: '#8a4a2a', c2: '#f0e0c0', niveau: 45, style: 'bloc', maitrise: 40, je: 50 },
  { id: 'bellerive', nom: 'JS Bellerive', court: 'JSB', c1: '#1a6a7a', c2: '#f0f0f0', niveau: 51, style: 'pressing', maitrise: 45, je: 35 },
  // v0.22 (choix de Fred) : championnat à 10 clubs (Stade Corbières et AS Moulin-Neuf retirés)
];

export const SCENARIOS = {
  staubin: {
    titre: 'Le club en sursis',
    pitch: 'La mairie veut récupérer le stade. Si le club ne finit pas dans les 4 premiers, il disparaît.',
    atouts: 'Effectif faible (47), vestiaire soudé, président à bout de souffle.',
    objectif: 'Finir dans le top 4 (le titre serait un miracle).',
    echec: { type: 'place', max: 4 },
    depart: { rang: 6, ecart: 3 },   // classement à la reprise : 6e, à 3 points du 4e
    president: { nom: 'Gérard Lemoine', allure: { manteau: '#5a5048', peau: '#e8c4a0', cheveux: '#c8c8c8', barbe: true } },
    intro: [
      ['Gérard', 'Coach… merci d\'être venu. Je ne vais pas vous mentir, on est au bord du gouffre.'],
      ['Gérard', 'La mairie veut transformer le stade en parking. Si on ne finit pas dans les quatre premiers, c\'est fini. Cent ans d\'histoire.'],
      ['Gérard', 'À la trêve, on est sixièmes, à trois points de la quatrième place. L\'ancien coach a jeté l\'éponge. Il reste neuf matchs.'],
      ['Gérard', 'On n\'a pas d\'argent, pas de stars. Mais les gars ne lâchent rien. Faites-en une équipe.'],
    ],
    faveur: { titre: 'Repas avec les bénévoles', texte: 'Le club organise un repas avec les bénévoles et les joueurs.', effet: { je: 3 } },
  },
  montclar: {
    titre: 'Le président mégalo',
    pitch: 'Un riche président a recruté cher et veut la montée tout de suite. Il n\'a aucune patience.',
    atouts: 'Meilleur effectif (51), primes de match, un président qui s\'en mêle.',
    objectif: 'Être champion. Hors du top 2 à la fin : renvoi.',
    echec: { type: 'place', max: 2, raison: 'renvoi' },
    depart: { rang: 4, ecart: 5 },   // 4e, à 5 points du 2e
    president: { nom: 'Victor Castagnac', allure: { manteau: '#2a2a30', peau: '#d8a888', cheveux: '#1a1414', insigne: '#d8b040' } },
    intro: [
      ['Victor', 'Ah, le nouveau coach ! Asseyez-vous. Vous avez vu l\'effectif ? Le meilleur du district, j\'ai payé pour.'],
      ['Victor', 'Je veux le titre. Pas le podium, le titre. Et je veux du beau jeu, mes sponsors regardent.'],
      ['Victor', 'Votre prédécesseur nous a laissés quatrièmes. Quatrièmes ! Il est parti, vous êtes là.'],
      ['Victor', 'Si on n\'est pas dans les deux premiers à la fin, on se quitte bons amis. Enfin, amis…'],
    ],
    faveur: { titre: 'Prime de match', texte: 'Victor promet une prime aux joueurs si on gagne dimanche.', effet: { moral: 1 } },
  },
  tilleuls: {
    titre: 'L\'équipe de copains',
    pitch: 'Une bande d\'amis qui joue ensemble depuis dix ans. Le talent est moyen, la cohésion énorme.',
    atouts: 'Effectif moyen (47), jeu d\'équipe très élevé, troisième mi-temps légendaire.',
    objectif: 'Finir premier, pour une fois. Pas de pression… officiellement.',
    echec: null,
    depart: { rang: 5, ecart: 3 },   // 5e, à 3 points du 1er
    president: { nom: 'Nadia Ferrand', allure: { manteau: '#3a6a8a', peau: '#c89070', cheveux: '#2a1a14' } },
    intro: [
      ['Nadia', 'Bienvenue aux Tilleuls, coach ! Ici tout le monde se connaît depuis l\'école primaire.'],
      ['Nadia', 'Les gars s\'entendent à merveille. Le problème, c\'est qu\'ils s\'entendent aussi très bien au bar le samedi soir.'],
      ['Nadia', 'On est cinquièmes à la trêve, à trois points du premier. Notre coach a déménagé à Lyon.'],
      ['Nadia', 'On rêve d\'un titre depuis vingt ans. Avec un vrai coach, peut-être que cette année…'],
    ],
    faveur: { titre: 'Barbecue d\'équipe', texte: 'Grand barbecue au club. Ambiance au top, mais la nuit sera courte.', effet: { moral: 1, forme: -8 } },
    fatigue: 1.25,
  },
};

export const PRENOMS = ['Lucas', 'Hugo', 'Théo', 'Nathan', 'Maxime', 'Julien', 'Kevin', 'Romain', 'Antoine', 'Thomas', 'Mehdi', 'Yanis', 'Bilal', 'Sofiane', 'Nicolas', 'Florian', 'Jérémy', 'Quentin', 'Dylan', 'Bastien', 'Alexis', 'Karim', 'Mamadou', 'Ibrahima', 'Enzo', 'Loïc', 'Cédric', 'Anthony', 'Rayan', 'Adrien', 'Clément', 'Valentin', 'Samir', 'Moussa', 'Benoît', 'Gaëtan', 'Steven', 'Jordan', 'Pierre', 'Mathis'];
export const NOMS = ['Martin', 'Bernard', 'Dubois', 'Durand', 'Lefebvre', 'Moreau', 'Laurent', 'Garcia', 'Roux', 'Fournier', 'Girard', 'Bonnet', 'Mercier', 'Blanc', 'Guerin', 'Boyer', 'Garnier', 'Chevalier', 'François', 'Legrand', 'Gauthier', 'Perrin', 'Robin', 'Clément', 'Morin', 'Nicolas', 'Henry', 'Rousseau', 'Mathieu', 'Diallo', 'Traoré', 'Benali', 'Haddad', 'Lopes', 'Da Silva', 'Fontaine', 'Caron', 'Brunet', 'Vidal', 'Masson', 'Marchand', 'Dupuis', 'Lacroix', 'Barbier', 'Renaud', 'Colin', 'Arnaud', 'Giraud'];

export const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

// petites répliques des joueurs dans le vestiaire, selon leur état
export const REPLIQUES = {
  avantSaison: ['Bienvenue coach ! On a hâte de voir ce que vous allez changer.', 'La prépa a piqué cet été… mais je suis prêt pour la reprise.', 'Alors coach, on démarre comment ? Les gars se demandent qui va jouer.', 'On m\'a dit que vous aimiez le jeu au sol. Ça change de l\'ancien coach !'],
  fatigue: ['J\'ai les jambes en bois, coach. Doucement sur les séances.', 'Je suis rincé. Le boulot plus l\'entraînement, ça pique.'],
  moralBas: ['Je ne sais pas si vous comptez sur moi, coach…', 'Pas facile en ce moment. J\'ai besoin de jouer.'],
  moralHaut: ['Je me sens bien, coach ! Mettez-moi dimanche.', 'Ça tourne bien en ce moment, on lâche rien !'],
  neutre: ['Les gars sont motivés pour dimanche.', 'Il paraît que le terrain de dimanche est une patate.', 'Mon cousin joue chez eux, il dit qu\'ils sont costauds derrière.'],
  info: s => `On m'a dit qu'ils jouent plutôt <b>${s}</b>. Mais bon, à vérifier en vidéo.`,
};
