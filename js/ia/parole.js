// Contexte de jeu donné à l'IA, et effets des réponses du coach (appliqués par le jeu).
import { SCENARIOS, JOURS } from '../data.js';
import { STYLES, CYCLE, MORAL } from '../engine/tactique.js';
import * as S from '../engine/semaine.js';
import { echangeJoueur, personnalite } from './ia.js';
import { civilite } from '../engine/coach.js';

export function statutJoueur(G, j) {
  if (j.nonConvoque === G.semaine - 1) return 'pas convoqué dimanche dernier';
  const dernier = G.histo.length ? (j.sansJouer === 0 ? 'a joué dimanche dernier' : `n'a pas joué depuis ${j.sansJouer} match${j.sansJouer > 1 ? 's' : ''}`) : 'la saison n\'a pas commencé';
  return `${G.moi.onze.some(o => o.id === j.id) ? 'dans le onze prévu' : 'pas dans le onze prévu'}, ${dernier}`;
}
export function infosJoueur(G, j) {
  const p = personnalite(j);
  const notes = j.notes.slice(-3);
  return {
    prenom: j.prenom, nom: j.nom, poste: { GB: 'gardien', DEF: 'défenseur', MIL: 'milieu', ATT: 'attaquant' }[j.poste],
    niveau: `${j.niveau}/100 (${j.niveau >= 52 ? 'un des meilleurs du club' : j.niveau >= 46 ? 'joueur correct pour le district' : 'joueur limité'})`,
    fatigue: j.forme >= 85 ? 'frais physiquement' : j.forme >= 65 ? 'un peu fatigué' : 'très fatigué',
    moral: MORAL[j.moral].toLowerCase(),
    temps_de_jeu: G.semaine === 0 ? 'aucun match officiel encore' : `${j.matchs} match(s) joué(s) sur ${G.semaine}, ${j.buts} but(s)${notes.length ? `, dernières notes ${notes.join(', ')}/10` : ''}`,
    statut: statutJoueur(G, j), caractere: p.caractere, metier: p.metier, age: p.age,
    souvenirs_avec_le_coach: (j.souv || []).length ? j.souv : 'aucune discussion marquante pour l\'instant',
    deja_parle_cette_semaine: j.parle === G.semaine,
    dernier_match: !j.dernier ? 'pas encore joué' : !j.dernier.joue ? (j.dernier.convoque ? 'resté sur le banc' : 'pas convoqué')
      : `${j.dernier.titulaire ? 'titulaire' : 'entré en jeu'}${j.dernier.buts ? `, ${j.dernier.buts} but(s)` : ''}${j.dernier.note != null ? `, note ${j.dernier.note}/10` : ''}`,
  };
}
export function situation(G, rng) {
  const club = S.monClub(G), sc = SCENARIOS[G.clubId], pm = S.prochainMatch(G), r = S.rang(G.S, G.me), h = G.histo[G.histo.length - 1];
  const rumeur = G.scout[G.semaine] ? `leur style est connu : ${STYLES[pm.club.style].nom}` : `rumeur : ils joueraient en ${STYLES[rng.chance(0.7) ? pm.club.style : rng.pick(CYCLE)].nom} (pas sûr)`;
  const debut = G.semaine === 0
    ? ' LA SAISON N\'A PAS COMMENCÉ : aucun match officiel joué, on sort de la préparation d\'été, le nouveau coach vient d\'arriver. Ne parle ni de résultats, ni de série, ni de « forme du moment ».'
    : ` Résultats récents : ${G.histo.slice(-3).map(x => `${x.score[0]}-${x.score[1]} contre ${x.adv}`).join(', ')}.`;
  const seance = G.moi.derniere ? ` Dernière séance : ${G.moi.derniere.theme} (${G.moi.derniere.etoiles}/3 étoiles${G.moi.derniere.intense ? ', intense' : ''}), ${G.moi.derniere.semaine === G.semaine ? 'cette semaine' : 'la semaine dernière'}.` : '';
  const co = G.coach && !G.coach.defaut ? ` Le coach : ${G.coach.prenom} ${G.coach.nom}, ${G.coach.age} ans, ${G.coach.genre === 'f' ? 'une femme' : 'un homme'} (les joueurs l'appellent « coach », le président et les adultes du club « ${civilite(G.coach)} »).` : '';
  return co + debut + seance + ` ${club.nom}, ${sc.titre.toLowerCase()}. Objectif : ${sc.objectif} On est ${JOURS[G.jour].toLowerCase()}, semaine ${G.semaine + 1}/22, l'équipe est ${G.semaine ? `${r}e au classement` : 'avant la 1re journée'}.`
    + ` Dimanche : ${pm.dom ? 'réception de' : 'déplacement chez'} ${pm.club.nom} (${rumeur}).`;
}
// cas d'un joueur qui vient parler au coach
export function casJoueur(G, j) {
  const r = S.raisonDeParler(G, j);
  if (r) return r;
  if (j.forme < 60) return 'fatigue';
  if (j.moral <= 1) return 'inquiet';
  return 'libre';
}
export const DESCRIPTION_CAS = {
  nonConvoque: 'il n\'a pas été convoqué dimanche dernier, il est déçu et demande pourquoi',
  fatigue: 'il est fatigué (boulot + entraînements) et le dit',
  inquiet: 'il doute de sa place dans l\'équipe et demande s\'il va jouer',
  retard: 'il prévient qu\'il sera en retard ou absent à l\'entraînement (raison liée à sa vie ou son métier)',
  rumeur: 'il rapporte ce qu\'il a entendu sur le prochain adversaire (la rumeur donnée dans la situation)',
  content: 'il est content de la séance ou de l\'ambiance et le dit',
  promesse: 'le coach lui a promis d\'être titulaire dimanche ; il en reparle (motivé, mais il attend que la promesse soit tenue)',
  match: 'il revient sur son dernier match (voir dernier_match : très bon ou raté), fier ou contrarié selon le cas',
  libre: 'il parle de ce qui le préoccupe cette semaine : son boulot, le prochain match, une anecdote du club, en restant cohérent avec son état',
};
export function effetsPour(cas) {
  if (cas === 'inquiet') return ['promettre', 'encourager', 'recadrer'];
  if (cas === 'initiative') return ['encourager', 'neutre', 'recadrer'];
  return ['encourager', 'recadrer', 'neutre'];
}
export function echange(G, j, canal, cas, rng) {
  const initiative = cas === 'initiative';
  return echangeJoueur({ canal, joueur: infosJoueur(G, j), situation: situation(G, rng), cas: DESCRIPTION_CAS[cas] || DESCRIPTION_CAS.libre, effets: effetsPour(cas), initiative })
    .then(r => { if (r) r.options.sort(() => rng.next() - 0.5); return r; }); // ordre mélangé : la bonne réponse n'est pas toujours la première
}
// applique l'effet ; renvoie une petite phrase de bilan (ou '')
// souvenir : ce que le coach a dit, pour que le joueur s'en souvienne aux prochaines discussions
export function souvenir(G, j, texteCoach) {
  j.souv = (j.souv || []).concat(`semaine ${G.semaine + 1} : le coach lui a dit « ${texteCoach} »`).slice(-3);
}
export function appliquer(G, j, effet) {
  const avant = j.moral, deja = j.parle === G.semaine;
  if (effet === 'encourager') S.parler(G, j);
  else if (effet === 'promettre') { if (!deja) S.promettre(G, j); }
  else if (effet === 'recadrer') { if (!deja && j.moral < 3) j.moral = Math.max(0, j.moral - 1); j.parle = G.semaine; }
  else j.parle = G.semaine;
  if (j.moral > avant) return `Moral de ${j.prenom} : <b>${MORAL[j.moral].toLowerCase()}</b> ↑`;
  if (j.moral < avant) return `Moral de ${j.prenom} : <b>${MORAL[j.moral].toLowerCase()}</b> ↓`;
  return deja ? `(Vous avez déjà parlé cette semaine : pas d'effet sur son moral.)` : '';
}
