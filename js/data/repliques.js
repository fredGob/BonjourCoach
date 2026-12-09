// Banque de répliques écrites à l'avance, classées par situation. Utilisée hors ligne et quand l'IA ne répond pas.
//
// Une scène :
//   si    : étiquettes toutes nécessaires (voir etiquettes() dans js/ia/banque.js), pas : étiquettes interdites
//   canal : 'sms' ou 'vestiaire' (absent = les deux)
//   texte : variantes de la réplique du joueur ; soit une liste, soit { defaut: [...], chambreur: [...], reserve: [...], leader: [...], rouspeteur: [...] }
//   reponses : 2 ou 3 réponses du coach ; effet (encourager, promettre, recadrer, neutre), t : variantes, r : réactions (liste ou par ton)
// Jokers : {prenom} {adv} (prochain adversaire) {advPrec} (dernier adversaire) {score} (dernier score) {metier} {club} {buts} {coequipier}
//
// Plus une scène a d'étiquettes, plus elle est précise et plus elle a de chances d'être choisie.

const R = {
  // réactions réutilisables, par ton
  merci: { defaut: ['Merci coach, ça fait du bien.', 'Ok coach. Merci.'], chambreur: ['Ah ça c\'est parlé ! 😎', 'Je vous revaudrai ça, coach.'], reserve: ['Merci… je vais essayer.', 'D\'accord. Merci de me l\'avoir dit.'], leader: ['Compris. Vous pouvez compter sur moi.', 'Ça marche, je vais tirer les autres.'], rouspeteur: ['Bon. On verra sur le terrain.', 'Ok, ok. Merci quand même.'] },
  vexe: { defaut: ['…D\'accord.', 'Ok. Reçu.'], chambreur: ['Aïe. Ça pique, ça.', 'Ok, j\'ai compris, pas de blague cette semaine.'], reserve: ['…Je ferai mieux.', 'Pardon, coach.'], leader: ['Vous avez raison. Je me remets au boulot.', 'Message reçu, ça ne se reproduira pas.'], rouspeteur: ['Toujours sur moi, hein.', 'Si vous le dites…'] },
  neutre: { defaut: ['Ok coach.', 'Ça marche.', '👍'], chambreur: ['Ça roule !', 'Bien reçu chef 🫡'], reserve: ['D\'accord.', 'Ok.'], leader: ['Bien reçu.', 'Parfait.'], rouspeteur: ['Mouais.', 'Ok.'] },
};

export const SCENES = [
  // ---------------------------------------------------------------- avant la première journée
  { id: 'avant-hate', si: ['avantSaison'], texte: { defaut: ['Alors coach, vous nous avez trouvés comment pendant la prépa ?', 'Vivement dimanche. Ça fait deux mois qu\'on court sans ballon.'], chambreur: ['Coach, on vous a pas trop fait peur pendant la prépa ? 😅', 'Il paraît que vous avez vu la vidéo du match amical… on était pas prêts, promis.'], reserve: ['Bonjour coach… Je voulais juste dire que je suis content que vous soyez là.', 'Je me demandais… vous comptez faire tourner, en début de saison ?'], leader: ['Coach, les gars attendent de savoir quel jeu vous voulez. Dites-nous et on suit.', 'On a un groupe sérieux cette année. Il faut juste un plan.'], rouspeteur: ['Avec l\'ancien coach on faisait que du physique. J\'espère que ça va changer.', 'Les terrains de prépa étaient horribles. On a de la chance d\'avoir des genoux.'] },
    reponses: [
      { effet: 'encourager', t: ['On va construire quelque chose ensemble, j\'ai confiance dans ce groupe.', 'Vous avez bien bossé. Maintenant on passe au foot.'], r: R.merci },
      { effet: 'recadrer', t: ['La prépa, c\'était moyen. Il va falloir élever le niveau.', 'Je juge sur les entraînements, pas sur les mots.'], r: R.vexe },
      { effet: 'neutre', t: ['On verra tout ça à l\'entraînement.', 'Je vous dirai tout mercredi.'], r: R.neutre },
    ] },
  { id: 'avant-place', si: ['avantSaison', 'pasDansLeOnze'], texte: { defaut: ['Coach, je sais que je ne suis pas dans les premiers choix… mais je veux ma chance.', 'Vous avez déjà votre onze en tête pour dimanche ?'], chambreur: ['Coach, je suis pas dans votre onze ? C\'est une erreur de frappe j\'imagine 😄'], reserve: ['Je sais que les autres sont meilleurs que moi à mon poste… mais je bosserai.'], leader: ['Je veux être titulaire. Dites-moi ce qu\'il faut faire.'], rouspeteur: ['J\'ai l\'impression que tout est déjà décidé avant même le premier match.'] },
    reponses: [
      { effet: 'promettre', t: ['Tu démarres dimanche. Ne me déçois pas.'], r: { defaut: ['Sérieux ?! Merci coach !'], reserve: ['Vraiment ? …Je ne vous décevrai pas.'], rouspeteur: ['Ah. Bon. Ben merci alors.'] } },
      { effet: 'encourager', t: ['Rien n\'est figé. Montre-moi à l\'entraînement et tu joueras.', 'La saison est longue, tout le monde aura sa chance.'], r: R.merci },
      { effet: 'recadrer', t: ['Pour l\'instant, d\'autres sont devant. À toi de changer ça.', 'Ta place, tu la gagnes cette semaine, pas en venant me voir.'], r: R.vexe },
    ] },
  { id: 'avant-club-staubin', si: ['avantSaison', 'staubin'], texte: { defaut: ['Coach, tout le monde parle du parking de la mairie. Les gars ont la boule au ventre.', 'Mon grand-père jouait ici. Si le club ferme, je sais pas ce que je lui dis.'], chambreur: ['Si on descend pas, on fait un barbecue sur le futur parking. Deal ? 😅'], leader: ['Le club joue sa survie. Il faut que les jeunes le comprennent dès dimanche.'] },
    reponses: [
      { effet: 'encourager', t: ['On va le sauver, ce club. Avec vous.', 'Personne ne transformera ce stade en parking tant qu\'on se bat.'], r: R.merci },
      { effet: 'neutre', t: ['Concentre-toi sur dimanche, le reste ne dépend pas de toi.'], r: R.neutre },
    ] },
  { id: 'avant-club-montclar', si: ['avantSaison', 'montclar'], texte: { defaut: ['Le président est passé à la séance… il a dit qu\'il voulait « du spectacle ». On fait comment ?', 'Coach, entre nous, avec l\'effectif qu\'on a, si on ne monte pas, on passe pour quoi ?'], rouspeteur: ['Le président nous parle comme à des employés. Moi je joue pour le plaisir.'] },
    reponses: [
      { effet: 'encourager', t: ['Laisse le président parler. Le terrain, c\'est nous.'], r: R.merci },
      { effet: 'recadrer', t: ['Si tu veux du spectacle, commence par être à l\'heure à l\'entraînement.'], r: R.vexe },
      { effet: 'neutre', t: ['On a de la qualité. Il faut juste la mettre au service du collectif.'], r: R.neutre },
    ] },
  { id: 'avant-club-tilleuls', si: ['avantSaison', 'tilleuls'], texte: { defaut: ['Coach, la soirée de reprise c\'est samedi. Vous venez ? Tradition du club !', 'On joue ensemble depuis les poussins. Ça se voit sur le terrain, vous verrez.'], chambreur: ['La 3e mi-temps est prête, il manque plus que la 1re et la 2e 😂'] },
    reponses: [
      { effet: 'encourager', t: ['Je passerai. Mais dimanche, on gagne d\'abord.'], r: R.merci },
      { effet: 'recadrer', t: ['La veille de match, c\'est jus de fruit pour tout le monde.'], r: R.vexe },
    ] },

  // ---------------------------------------------------------------- après le match
  { id: 'v-marque', si: ['victoire', 'aMarque'], texte: { defaut: ['Alors coach, ce but contre {advPrec} ? 😁', 'Je l\'ai revu dix fois sur le téléphone de mon frère, ce but.'], chambreur: ['Avouez, vous avez pensé que j\'allais la mettre en tribune 😂', 'Le but de dimanche, c\'est le plus beau de l\'année. On est d\'accord ?'], reserve: ['Je suis encore sur mon petit nuage depuis dimanche…'], leader: ['Bien joué tout le monde dimanche. On a fait le job.'], rouspeteur: ['Un but et une victoire. Pour une fois qu\'on me fait des passes.'] },
    reponses: [
      { effet: 'encourager', t: ['Superbe. Tu as été décisif, continue comme ça.', 'C\'est mérité, tu as bossé pour ça.'], r: R.merci },
      { effet: 'recadrer', t: ['Un but, c\'est bien. Mais à la récupération, tu as dormi.', 'Redescends, on n\'a encore rien gagné.'], r: R.vexe },
      { effet: 'neutre', t: ['Bien joué. On passe au prochain.'], r: R.neutre },
    ] },
  { id: 'v-bonne-note', si: ['victoire', 'bonneNote'], pas: ['aMarque'], texte: { defaut: ['On l\'a fait coach ! {score} contre {advPrec}, ça fait du bien.', 'Grosse victoire dimanche. J\'ai encore les jambes lourdes mais quel pied.'], chambreur: ['Je pense que je mérite le titre d\'homme du match. Ou au moins une bière 🍺'], reserve: ['Je crois que j\'ai fait un bon match, non ?'], rouspeteur: ['Bien. Personne ne parle du boulot défensif, mais bon.'] },
    reponses: [
      { effet: 'encourager', t: ['Tu as fait un gros match, tout le monde l\'a vu.'], r: R.merci },
      { effet: 'neutre', t: ['C\'était bien. Maintenant on enchaîne.'], r: R.neutre },
    ] },
  { id: 'v-remplacant', si: ['victoire', 'remplacantNonEntre'], texte: { defaut: ['Content pour l\'équipe… mais j\'aurais aimé jouer un peu.', 'Bravo pour dimanche. Moi j\'ai bien chauffé le banc.'], chambreur: ['J\'ai fait un super échauffement dimanche. 90 minutes, record personnel 😅'], rouspeteur: ['Faire le déplacement pour rester sur le banc, c\'est moyen.'] },
    reponses: [
      { effet: 'promettre', t: ['Dimanche, tu démarres. Tiens-toi prêt.'], r: { defaut: ['Ah ouais ? Merci coach, je serai prêt !'], rouspeteur: ['Bon. Là je dis merci.'] } },
      { effet: 'encourager', t: ['Ton tour viendra, et vite. J\'ai besoin de toi frais.'], r: R.merci },
      { effet: 'recadrer', t: ['Le banc, c\'est aussi l\'équipe. Je ne veux pas entendre de râlerie.'], r: R.vexe },
    ] },
  { id: 'v-generique', si: ['victoire'], texte: { defaut: ['Victoire {score} ! Ça fait du bien au moral.', 'On a gagné coach. Les gars sont contents.'], chambreur: ['On peut dire qu\'on est les meilleurs du district ou c\'est trop tôt ? 😁'], reserve: ['C\'était un beau match dimanche.'], leader: ['Bon résultat. Mais on peut faire mieux dans le jeu.'], rouspeteur: ['On a gagné, mais franchement ça a été dur.'] },
    reponses: [
      { effet: 'encourager', t: ['On a fait les choses bien. Je suis fier du groupe.'], r: R.merci },
      { effet: 'neutre', t: ['Profite, et on se remet au boulot mardi.'], r: R.neutre },
      { effet: 'recadrer', t: ['On a gagné, mais on a eu de la chance. On a beaucoup à corriger.'], r: R.vexe },
    ] },
  { id: 'd-grosse', si: ['defaite', 'grosseDefaite'], texte: { defaut: ['Coach… {score}. Je sais pas quoi dire.', 'J\'ai pas dormi de la nuit après dimanche.'], chambreur: ['On s\'est fait marcher dessus. Même ma grand-mère m\'a appelé pour me chambrer.'], reserve: ['Je suis désolé pour dimanche. J\'ai été nul.'], leader: ['Ce qu\'on a montré dimanche, c\'est pas nous. Il faut en parler au groupe.'], rouspeteur: ['On a pris une raclée et personne n\'a été au duel. Moi le premier, ok.'] },
    reponses: [
      { effet: 'encourager', t: ['Ça arrive. On se relève ensemble, dès mardi.', 'Un match, c\'est un match. Je compte sur toi pour réagir.'], r: R.merci },
      { effet: 'recadrer', t: ['C\'était inacceptable. J\'attends une réaction à l\'entraînement.', 'Personne n\'a été au niveau, toi compris.'], r: R.vexe },
      { effet: 'neutre', t: ['On analysera tout ça à la vidéo.'], r: R.neutre },
    ] },
  { id: 'd-mauvaise-note', si: ['defaite', 'mauvaiseNote'], texte: { defaut: ['J\'ai été à côté dimanche, je sais.', 'Coach, ma prestation de dimanche… je préfère ne pas en parler.'], chambreur: ['J\'ai raté tellement de passes dimanche que j\'ai cru que je jouais pour eux 😬'], reserve: ['Je suis désolé, j\'ai coûté le match.'], rouspeteur: ['Le terrain était une patate, j\'ai rien pu faire.'] },
    reponses: [
      { effet: 'encourager', t: ['Un mauvais match ne fait pas un mauvais joueur.'], r: R.merci },
      { effet: 'recadrer', t: ['Oui, c\'était insuffisant. Montre-moi autre chose cette semaine.'], r: R.vexe },
      { effet: 'neutre', t: ['On en parle à la vidéo.'], r: R.neutre },
    ] },
  { id: 'd-generique', si: ['defaite'], texte: { defaut: ['Défaite contre {advPrec}… dur à digérer.', 'Coach, on a raté quoi dimanche selon vous ?'], chambreur: ['On va dire que c\'était un match pour endormir la concurrence 😅'], reserve: ['Les gars sont déçus.'], leader: ['Il faut qu\'on parle tactique. On a été pris dans l\'entrejeu.'], rouspeteur: ['Toujours les mêmes erreurs. On s\'entraîne pour rien ou quoi ?'] },
    reponses: [
      { effet: 'encourager', t: ['On n\'est pas loin. On va corriger ça ensemble.'], r: R.merci },
      { effet: 'recadrer', t: ['On a manqué d\'envie. Ça commence par toi.'], r: R.vexe },
      { effet: 'neutre', t: ['On regarde la vidéo et on en reparle mercredi.'], r: R.neutre },
    ] },
  { id: 'n-generique', si: ['nul'], texte: { defaut: ['Un nul {score}. On aurait pu la gagner, non ?', 'Match nul dimanche… frustrant.'], chambreur: ['Un nul, c\'est comme une bière sans alcool. Ça va, mais bon 😐'], leader: ['Le point du nul peut compter à la fin. Mais on doit tuer ces matchs.'], rouspeteur: ['On mène et on se fait rejoindre. Comme d\'habitude.'] },
    reponses: [
      { effet: 'encourager', t: ['Un point, c\'est un point. On a montré du caractère.'], r: R.merci },
      { effet: 'recadrer', t: ['On a manqué de tueur. Il faut plus d\'exigence.'], r: R.vexe },
      { effet: 'neutre', t: ['On prend et on avance.'], r: R.neutre },
    ] },
  { id: 'serie-d', si: ['serieDefaites'], texte: { defaut: ['Coach, ça commence à peser dans le vestiaire, ces défaites.', 'On a perdu confiance, je le sens.'], chambreur: ['Même mes blagues ne font plus rire le vestiaire. C\'est grave.'], leader: ['Il faut une réunion. Les gars se renvoient la faute.'], rouspeteur: ['Si on continue comme ça, je sais pas si je reste motivé.'] },
    reponses: [
      { effet: 'encourager', t: ['On va s\'en sortir. Je crois en ce groupe, et en toi.'], r: R.merci },
      { effet: 'recadrer', t: ['Moins de plaintes, plus de boulot. C\'est comme ça qu\'on s\'en sort.'], r: R.vexe },
      { effet: 'neutre', t: ['On fera le point avec tout le monde jeudi.'], r: R.neutre },
    ] },
  { id: 'serie-v', si: ['serieVictoires'], texte: { defaut: ['Coach, on est bien là ! Les gars ne parlent que de ça.', 'Plusieurs victoires de suite… je me souviens plus de la dernière fois.'], chambreur: ['On commence à recevoir des messages de recruteurs. Enfin, de ma tante. 😄'], leader: ['Il faut garder la tête froide, la série peut s\'arrêter vite.'] },
    reponses: [
      { effet: 'encourager', t: ['Vous le méritez. On continue sur cette lancée.'], r: R.merci },
      { effet: 'recadrer', t: ['Attention à l\'excès de confiance. Rien n\'est fait.'], r: R.vexe },
    ] },

  // ---------------------------------------------------------------- situations du joueur
  { id: 'nc-1', si: ['nonConvoque'], texte: { defaut: ['Coach, je comprends pas pourquoi je suis pas dans le groupe dimanche.', 'Pas convoqué… J\'ai fait quoi de mal ?'], chambreur: ['Dimanche j\'ai regardé le match depuis la main courante. Super vue, mais je préfère le terrain.'], reserve: ['Je… je voulais savoir ce qui n\'allait pas. Pour progresser.'], leader: ['Je respecte votre choix, mais j\'aimerais une explication.'], rouspeteur: ['Franchement ça me saoule d\'être écarté. Je bosse pourtant.', 'Je viens à tous les entraînements et je suis même pas sur la feuille.'] },
    reponses: [
      { effet: 'encourager', t: ['C\'est un choix pour ce match, pas pour la saison. Continue et tu reviens.', 'Tu as ta place dans ce groupe. Ta chance va venir.'], r: R.merci },
      { effet: 'recadrer', t: ['C\'est un choix sportif. Montre-moi plus aux entraînements.', 'Les autres sont devant en ce moment. À toi de changer ça.'], r: R.vexe },
      { effet: 'promettre', t: ['Dimanche, tu démarres. Je veux voir ta réaction.'], r: { defaut: ['Merci coach. Je vous montrerai.'], rouspeteur: ['Ah. Ben ça, c\'est une réponse.'] } },
    ] },
  { id: 'nc-repete', si: ['nonConvoque', 'moralBas'], texte: { defaut: ['Encore pas convoqué. Je me demande si je ne vais pas arrêter, coach.', 'Je crois que je sers à rien dans cette équipe.'], chambreur: ['Je vais me mettre au padel, au moins là on me choisit 😕'] },
    reponses: [
      { effet: 'encourager', t: ['Ne lâche pas. J\'ai besoin de tout le monde sur une saison.'], r: { defaut: ['…Ok. Je reste. Pour l\'instant.'] } },
      { effet: 'promettre', t: ['Dimanche, tu joues. C\'est promis.'], r: { defaut: ['Vous êtes sérieux ? Merci. Vraiment.'] } },
      { effet: 'recadrer', t: ['Si tu veux partir, personne ne te retient. Si tu restes, tu te bats.'], r: R.vexe },
    ] },
  { id: 'inquiet', si: ['moralBas'], pas: ['nonConvoque'], texte: { defaut: ['Coach, je peux vous poser une question ? Je joue dimanche ?', 'Franchement je sais pas trop où j\'en suis dans l\'équipe…'], chambreur: ['Coach, je suis toujours dans vos contacts ou vous m\'avez bloqué ? 😅'], reserve: ['Je me sens un peu à part en ce moment…'], leader: ['J\'ai besoin de savoir ce que vous attendez de moi.'], rouspeteur: ['On dirait que je compte pas trop en ce moment.'] },
    reponses: [
      { effet: 'promettre', t: ['Oui, tu seras titulaire dimanche.'], r: { defaut: ['Merci coach !! Je vais tout donner 🙏'], reserve: ['C\'est vrai ? …Merci.'] } },
      { effet: 'encourager', t: ['Tu comptes pour moi. Continue à bosser comme ça.'], r: R.merci },
      { effet: 'recadrer', t: ['Ça dépendra de ce que tu montres. Pour l\'instant, ce n\'est pas assez.'], r: R.vexe },
    ] },
  { id: 'fatigue', si: ['fatigue'], texte: { defaut: ['Coach, je suis cuit. Le boulot plus les séances, je tiens plus debout.', 'J\'ai les jambes en béton depuis la dernière séance.'], chambreur: ['Coach, mes jambes ont posé un arrêt maladie 😮‍💨'], reserve: ['Je suis un peu fatigué… mais ça va aller.'], leader: ['Le groupe est fatigué, coach. On devrait lever le pied un peu.'], rouspeteur: ['Deux séances intenses dans la semaine avec mes horaires de {metier}, c\'est trop.'] },
    reponses: [
      { effet: 'encourager', t: ['Repose-toi bien. On gère la charge cette semaine.', 'Merci de me le dire. Je vais en tenir compte.'], r: R.merci },
      { effet: 'recadrer', t: ['Pas d\'excuse. On lâche rien, tout le monde est fatigué.'], r: R.vexe },
      { effet: 'neutre', t: ['On verra ça avec Momo.'], r: R.neutre },
    ] },
  { id: 'fatigue-boulot', si: ['tresFatigue'], texte: { defaut: ['Coach, j\'ai fait des heures sup toute la semaine comme {metier}. Je risque de me blesser si je force.'], rouspeteur: ['Je dors 5 heures par nuit, coach. Faut pas me demander de presser 90 minutes.'] },
    reponses: [
      { effet: 'encourager', t: ['Ta santé d\'abord. Je te ménage cette semaine.'], r: R.merci },
      { effet: 'recadrer', t: ['Tout le monde travaille. Organise-toi.'], r: R.vexe },
      { effet: 'neutre', t: ['Dis-le à Momo, il adaptera la séance.'], r: R.neutre },
    ] },
  { id: 'promesse-tenue', si: ['promesseTenue'], texte: { defaut: ['Merci de m\'avoir fait confiance dimanche, coach.', 'Vous aviez promis, vous l\'avez fait. Ça compte pour moi.'], chambreur: ['Un coach qui tient ses promesses, faut l\'encadrer 😄'] },
    reponses: [
      { effet: 'encourager', t: ['Tu l\'as méritée, cette place. Garde-la.'], r: R.merci },
      { effet: 'neutre', t: ['C\'est normal. Continue.'], r: R.neutre },
    ] },
  { id: 'promesse-rompue', si: ['promesseRompue'], texte: { defaut: ['Vous m\'aviez dit que je jouerais dimanche, coach.', 'Je suis déçu. Vous aviez promis.'], chambreur: ['La promesse de dimanche, c\'était un poisson d\'avril en avance ?'], rouspeteur: ['Les promesses, c\'est facile. Je m\'en souviendrai.'] },
    reponses: [
      { effet: 'encourager', t: ['Tu as raison, je te dois des excuses. Tu auras ta chance.'], r: { defaut: ['…Ok. Je vous crois. Encore une fois.'] } },
      { effet: 'recadrer', t: ['La situation a changé. C\'est mon rôle de faire des choix.'], r: R.vexe },
    ] },
  { id: 'moral-haut', si: ['moralHaut'], pas: ['avantSaison'], texte: { defaut: ['Je me sens bien en ce moment coach, mettez-moi dimanche !', 'Ça tourne bien à l\'entraînement, je suis en confiance.'], chambreur: ['Je suis tellement en confiance que j\'ai tenté une talonnade au five hier soir. Ratée, mais quand même.'], leader: ['Le groupe vit bien. On peut viser haut.'] },
    reponses: [
      { effet: 'encourager', t: ['Continue comme ça, j\'ai besoin de joueurs en confiance.'], r: R.merci },
      { effet: 'recadrer', t: ['La confiance, oui. La suffisance, non. Reste concentré.'], r: R.vexe },
      { effet: 'neutre', t: ['Tant mieux. On verra dimanche.'], r: R.neutre },
    ] },

  // ---------------------------------------------------------------- semaine, vie à côté
  { id: 'retard', canal: 'sms', si: [], texte: { defaut: ['Coach je serai un peu en retard ce soir, le boulot 😩', 'Je finis tard ce soir comme {metier}, j\'arrive pour l\'échauffement promis 🙏'], chambreur: ['Coach, embouteillage monstre. J\'arrive. Enfin j\'espère 🚗'], reserve: ['Désolé coach, je vais avoir 20 minutes de retard ce soir.'], rouspeteur: ['Encore une réunion qui déborde. Je serai en retard, désolé.'] },
    reponses: [
      { effet: 'encourager', t: ['Pas de souci, merci de prévenir 👍'], r: R.merci },
      { effet: 'recadrer', t: ['Ça fait beaucoup de retards. Organise-toi.'], r: R.vexe },
    ] },
  { id: 'rumeur', si: [], texte: { defaut: ['Mon beau-frère a vu jouer {adv} : d\'après lui ils jouent {rumeur}. À vérifier hein.', 'J\'ai un pote qui joue à {adv}. Il dit que leur coach aime le {rumeur}.'], chambreur: ['Info exclusive : {adv} joue {rumeur}. Source : le cousin du voisin. Fiabilité : moyenne 😅'] },
    reponses: [
      { effet: 'neutre', t: ['Merci pour l\'info, je vérifierai à la vidéo 👀'], r: R.neutre },
      { effet: 'encourager', t: ['Bien vu, merci ! C\'est ce genre d\'esprit qu\'il nous faut.'], r: R.merci },
    ] },
  { id: 'vie-metier', si: [], texte: { defaut: ['Grosse semaine au boulot, coach. Le foot, c\'est ma soupape.', 'Mon patron veut que je bosse samedi matin. Je fais au mieux pour dimanche.'], chambreur: ['Au boulot ils m\'appellent « le pro » depuis que je leur ai dit que j\'avais un coach 😎'], reserve: ['Ça va, coach. Un peu de stress au travail, mais ça va.'], leader: ['J\'ai parlé avec les jeunes, ils ont du mal à concilier boulot et entraînements.'], rouspeteur: ['Être {metier} et faire trois séances par semaine, faut être un peu fou.'] },
    reponses: [
      { effet: 'encourager', t: ['Merci de tout donner malgré ça. Ça compte.'], r: R.merci },
      { effet: 'neutre', t: ['Courage. On se voit à la séance.'], r: R.neutre },
    ] },
  { id: 'coequipier', si: [], texte: { defaut: ['{coequipier} m\'a dit qu\'il ne se sentait pas trop bien en ce moment. Vous devriez lui parler.', 'Vous avez vu {coequipier} à l\'entraînement ? Il est chaud en ce moment.'], chambreur: ['{coequipier} a encore oublié ses protège-tibias. Il faudrait mettre une amende 😂'], leader: ['Je garde un œil sur {coequipier}. Il a besoin d\'être rassuré.'] },
    reponses: [
      { effet: 'encourager', t: ['Merci, c\'est bien de veiller sur les autres.'], r: R.merci },
      { effet: 'neutre', t: ['Ok, je verrai ça.'], r: R.neutre },
    ] },
  { id: 'fin-saison', si: ['finSaison'], texte: { defaut: ['Plus que quelques matchs, coach. Il faut tout donner.', 'On arrive au bout. Je veux finir fort.'], chambreur: ['Fin de saison, je commence déjà à penser au barbecue 🍖. Mais d\'abord, les points !'], leader: ['Tout se joue maintenant. Je parlerai aux gars.'] },
    reponses: [
      { effet: 'encourager', t: ['On finit ensemble et on finit bien.'], r: R.merci },
      { effet: 'recadrer', t: ['Le barbecue attendra. Concentration totale.'], r: R.vexe },
    ] },
  { id: 'generique', si: [], texte: { defaut: ['Salut coach. Ça va ?', 'Les gars sont motivés pour dimanche contre {adv}.', 'Il paraît que le terrain de {adv} est une patate.'], chambreur: ['Coach, on fait quoi pour le pot de fin de séance ? Je propose les chips 🥔'], reserve: ['Bonjour coach.'], leader: ['On est prêts pour {adv}. Il faut juste qu\'on reste concentrés.'], rouspeteur: ['On aura les nouveaux maillots un jour ou pas ?'] },
    reponses: [
      { effet: 'encourager', t: ['Ça va bien. Content de te voir motivé.'], r: R.merci },
      { effet: 'neutre', t: ['Ça va. On se voit à la séance.'], r: R.neutre },
    ] },
];

// ---------------------------------------------------------------- le coach écrit le premier
export const INITIATIVE = [
  { effet: 'encourager', t: ['Je compte sur toi dimanche 💪', 'Je voulais te dire que je suis content de toi.'], r: R.merci },
  { effet: 'neutre', t: ['Comment tu te sens ?', 'Ça va en ce moment ?'], r: 'etat' }, // réponse selon son état (voir banque.js)
  { effet: 'recadrer', t: ['J\'attends plus de toi à l\'entraînement.', 'Il va falloir élever ton niveau.'], r: R.vexe },
];
export const ETAT = {
  fatigue: ['Franchement, crevé. Le boulot me tue.', 'Fatigué, coach. J\'ai besoin de souffler un peu.'],
  moralBas: ['Pas terrible… je doute un peu en ce moment.', 'Bof. Je sais pas trop où j\'en suis.'],
  moralHaut: ['Au top ! Prêt pour dimanche 💪', 'Super bien, je me sens en confiance.'],
  defaut: ['Ça va, coach. Prêt à bosser.', 'Tranquille. Content de jouer avec ce groupe.'],
};

// ---------------------------------------------------------------- président (par club) et Josiane
export const PRESIDENT = {
  staubin: {
    avantSaison: [['Coach, je suis passé à la mairie ce matin. Ils ont déjà les plans du parking…', 'Je ne vous demande pas un miracle. Juste le top 4.']],
    victoire: [['{score} contre {advPrec} ! J\'ai reçu trois appels de bénévoles ce matin, ils y croient de nouveau.', 'Continuez, coach.'], ['Belle victoire. Le maire était en tribune, j\'ai vu sa tête. Ça m\'a fait plaisir.']],
    defaite: [['{score}… Le maire m\'a envoyé un message. Juste un smiley. Je n\'ai pas aimé.', 'Il faut réagir, coach.'], ['Je ne vais pas vous mentir, cette défaite fait mal. Mais je vous fais confiance.']],
    nul: [['Un nul. Chaque point compte, mais il nous en faudra plus.']],
    haut: [['On est dans les clous pour le top 4. Je n\'ose pas encore y croire.']],
    bas: [['Hors du top 4… Il reste du temps, mais il faut que ça bouge.']],
  },
  montclar: {
    avantSaison: [['Coach ! J\'ai fait refaire les vestiaires, il y a même un jacuzzi. Maintenant je veux des résultats.', 'Le titre. Pas moins.']],
    victoire: [['{score} ! Voilà ce que j\'appelle un investissement rentable.', 'Mes sponsors étaient ravis.'], ['Bien. Mais j\'aurais aimé un score plus large. Les gens aiment les buts.']],
    defaite: [['Perdre contre {advPrec} ? Avec mon effectif ? Expliquez-moi.', 'Je n\'aime pas perdre, coach. Vraiment pas.'], ['Je paie des primes pour gagner, pas pour perdre.']],
    nul: [['Un nul. Je ne paie pas de prime de match nul, je vous préviens.']],
    haut: [['On est là où on doit être. Restez-y.']],
    bas: [['Je regarde le classement tous les lundis, coach. Et ce lundi, je n\'ai pas aimé.']],
  },
  tilleuls: {
    avantSaison: [['Bienvenue officiellement, coach ! Les gars ont préparé un petit pot pour vous samedi.', 'On rêve du titre, mais surtout, on veut prendre du plaisir.']],
    victoire: [['Quelle victoire ! La buvette n\'a jamais autant vendu.', 'Bravo coach.'], ['{score} ! Les anciens ont chanté jusqu\'à minuit.']],
    defaite: [['Pas grave, coach. On se relève. Mais les gars étaient un peu fatigués samedi soir, je crois…']],
    nul: [['Un nul. On prend, et on fête quand même, c\'est la tradition !']],
    haut: [['Premiers ou presque ! Je n\'y crois pas. Ne nous réveillez pas.']],
    bas: [['On est un peu loin du haut. Mais l\'ambiance est bonne, c\'est déjà ça.']],
  },
};
export const JOSIANE = [
  'Bonjour coach ! J\'ai lavé les maillots, il en manque encore un. Je soupçonne {coequipier}.',
  'Coach, {coequipier} m\'a demandé si vous étiez sévère. Je lui ai dit que ça dépendait des jours.',
  'Vous savez que j\'ai connu ce club en 1981 ? Les douches étaient froides déjà.',
  'Le car pour {adv}, c\'est réglé. Enfin, si le chauffeur se réveille.',
  'Les gars parlent beaucoup de vous au vestiaire. En bien, la plupart du temps.',
  'J\'ai fait un gâteau pour la séance de jeudi. Ne le dites pas à Momo, il est au régime.',
];
