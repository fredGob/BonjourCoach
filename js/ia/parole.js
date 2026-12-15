// Contexte de jeu donné à l'IA, et effets des réponses du coach (appliqués par le jeu).
import { SCENARIOS, JOURS } from '../data.js';
import { STYLES, CYCLE, MORAL } from '../engine/tactique.js';
import * as S from '../engine/semaine.js';
import { echangeJoueur, reactionJoueur, messageJoueur, repondreJoueur, personnalite } from './ia.js';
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
    saison: G.semaine === 0 ? 'pas encore commencée' : `${j.matchs} match(s) sur ${G.semaine}, ${j.buts} but(s), ${j.sansJouer ? `sans jouer depuis ${j.sansJouer} match(s)` : 'a joué le dernier match'}${j.notes.length ? `, notes ${j.notes.slice(-5).join(', ')}/10` : ''}`,
    promesse: j.promesse === G.semaine ? 'le coach lui a promis d\'être titulaire dimanche' : j.promesse != null && j.promesse >= 0 ? `le coach lui avait promis une place la semaine ${j.promesse + 1}` : 'aucune',
    non_convoque: j.nonConvoque === G.semaine - 1 ? 'pas convoqué dimanche dernier' : j.nonConvoque >= 0 ? `déjà écarté du groupe la semaine ${j.nonConvoque + 1}` : 'jamais écarté',
    dernier_match: !j.dernier ? (j.matchs ? 'a joué avec l\'ancien coach (pas de détail)' : 'pas encore joué') : !j.dernier.joue ? (j.dernier.convoque ? 'resté sur le banc' : 'pas convoqué')
      : `${j.dernier.titulaire ? 'titulaire' : 'entré en jeu'}${j.dernier.buts ? `, ${j.dernier.buts} but(s)` : ''}${j.dernier.note != null ? `, note ${j.dernier.note}/10` : ''}`,
  };
}
export function situation(G, rng) {
  const club = S.monClub(G), sc = SCENARIOS[G.clubId], pm = S.prochainMatch(G), r = S.rang(G.S, G.me), h = G.histo[G.histo.length - 1];
  const rumeur = G.scout[G.semaine] ? `leur style est connu : ${STYLES[pm.club.style].nom}` : `rumeur : ils joueraient en ${STYLES[rng.chance(0.7) ? pm.club.style : rng.pick(CYCLE)].nom} (pas sûr)`;
  const debut = G.depart && G.semaine === G.depart
    ? ` REPRISE APRÈS LA TRÊVE : le nouveau coach vient d'arriver, l'ancien est parti après ${G.depart} journées ; l'équipe est ${r}e. Pas encore de match avec le nouveau coach. Derniers résultats (ancien coach) : ${G.histo.slice(-3).map(x => `${x.score[0]}-${x.score[1]} contre ${x.adv}`).join(', ')}.`
    : G.semaine === 0
    ? ' LA SAISON N\'A PAS COMMENCÉ : aucun match officiel joué, on sort de la préparation d\'été, le nouveau coach vient d\'arriver. Ne parle ni de résultats, ni de série, ni de « forme du moment ».'
    : ` Résultats récents : ${G.histo.slice(-3).map(x => `${x.score[0]}-${x.score[1]} contre ${x.adv}`).join(', ')}.`;
  const seance = G.moi.derniere ? ` Dernière séance : ${G.moi.derniere.theme}${G.moi.derniere.intense ? ' (intense)' : ''}${G.moi.derniere.etoiles != null ? `, réussie à ${G.moi.derniere.etoiles}/3` : ''}, ${G.moi.derniere.semaine === G.semaine ? 'cette semaine' : 'la semaine dernière'}.` : '';
  const co = G.coach && !G.coach.defaut ? ` Le coach : ${G.coach.prenom} ${G.coach.nom}, ${G.coach.age} ans, ${G.coach.genre === 'f' ? 'une femme' : 'un homme'} (les joueurs l'appellent « coach », le président et les adultes du club « ${civilite(G.coach)} »).` : '';
  const act = S.activiteDuJour(G), semaineClub = ` Cette semaine au club : ${G.moi.seances} séance(s)${S.repasFait(G) ? ', un repas d\'équipe' : ''}${S.videoFaite(G) ? ', la vidéo de l\'adversaire' : ''}${act ? `. Aujourd'hui : ${S.ACTIVITES[act].toLowerCase()}` : ''}.`;
  return co + debut + seance + semaineClub + ` ${club.nom}, ${sc.titre.toLowerCase()}. Objectif : ${sc.objectif} On est ${JOURS[G.jour].toLowerCase()}, journée ${G.semaine + 1}/${G.S.cal.length}, l'équipe est ${G.semaine ? `${r}e au classement` : 'avant la 1re journée'}.`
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
  banc: 'c\'est le jour du match, au vestiaire : il commence sur le banc, il est déçu et veut savoir s\'il aura sa chance',
  avantMatch: 'c\'est le jour du match, au vestiaire juste avant le coup d\'envoi : il dit son état d\'esprit (stress, envie, un mot sur l\'adversaire)',
  libre: 'il parle de ce qui le préoccupe cette semaine : son boulot, le prochain match, une anecdote du club, en restant cohérent avec son état',
};
export function effetsPour(cas) {
  if (cas === 'inquiet') return ['promettre', 'encourager', 'recadrer'];
  if (cas === 'initiative') return ['encourager', 'neutre', 'recadrer'];
  return ['encourager', 'recadrer', 'neutre'];
}
// fil de la relation : derniers SMS échangés + discussions au vestiaire (souvenirs), pour que le joueur s'en souvienne
export const brut = t => String(t || '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
// sansDiscussion : la discussion en cours est donnée à part (sinon le modèle la lit 3 fois et se répète, vu par Fred le 14/12)
const DISCU = G => `semaine ${G.semaine + 1}, discussion`;
export function filRelation(G, j, { sansDiscussion = false } = {}) {
  const f = G.tel?.fils?.[j.id], jours = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
  const sms = (f?.msgs || []).filter(m => !m.attente && !(sansDiscussion && m.s === G.semaine && m.j === G.jour)).slice(-10)
    .map(m => `SMS ${jours[m.j]} sem. ${m.s + 1} — ${m.de === 'moi' ? 'le coach' : j.prenom} : ${brut(m.t)}`);
  const souv = (j.souv || []).filter(x => !(sansDiscussion && x.startsWith(DISCU(G))));
  return [...souv.map(x => 'Souvenir, ' + x), ...sms];
}
// l'effectif et la dernière feuille de match : pour que le joueur cite ses coéquipiers par leur vrai prénom
const POSTE = { GB: 'gardien', DEF: 'défenseur', MIL: 'milieu', ATT: 'attaquant' };
export function equipe(G, j) {
  const club = S.monClub(G), h = G.histo[G.histo.length - 1], autres = club.joueurs.filter(x => x.id !== j.id);
  const nom = x => `${x.prenom} ${x.nom}`;
  let txt = `Coéquipiers : ${autres.map(x => `${nom(x)} (${POSTE[x.poste]}${G.moi.onze.some(o => o.id === x.id) ? ', dans le onze prévu' : ''})`).join(', ')}.`;
  const js = h ? club.joueurs.filter(x => x.dernier?.semaine === h.semaine) : [];
  if (h && js.length) { // pas de feuille vide (matchs de l'ancien coach) : le modèle en tirait des bêtises
    const d = x => x.dernier;
    const tit = js.filter(x => d(x).joue && d(x).titulaire), entres = js.filter(x => d(x).joue && !d(x).titulaire);
    const banc = js.filter(x => !d(x).joue && d(x).convoque), out = js.filter(x => !d(x).joue && !d(x).convoque);
    const note = x => d(x).note != null ? ` ${d(x).note}` : '';
    txt += ` Dernière feuille de match (${h.score[0]}-${h.score[1]} contre ${h.adv}) : titulaires ${tit.map(x => nom(x) + note(x)).join(', ') || '—'} ;`
      + ` entrés en jeu ${entres.map(x => nom(x) + note(x)).join(', ') || 'aucun'} ; restés sur le banc ${banc.map(nom).join(', ') || 'aucun'} ;`
      + ` pas convoqués ${out.map(nom).join(', ') || 'aucun'} ; buteurs ${js.filter(x => d(x).buts).map(x => nom(x) + (d(x).buts > 1 ? ` (${d(x).buts})` : '')).join(', ') || 'aucun'}. (Les notes sont sur 10.)`;
  }
  return txt;
}
function ctxEchange(G, j, canal, rng, opts) {
  return { canal, joueur: infosJoueur(G, j), situation: situation(G, rng), equipe: equipe(G, j), fil: filRelation(G, j, opts) };
}
export function echange(G, j, canal, cas, rng, { prioritaire = false } = {}) {
  const initiative = cas === 'initiative';
  return echangeJoueur({ ...ctxEchange(G, j, canal, rng), cas: DESCRIPTION_CAS[cas] || DESCRIPTION_CAS.libre, effets: effetsPour(cas), initiative, prioritaire })
    .then(r => { if (r) r.options.sort(() => rng.next() - 0.5); return r; }); // ordre mélangé : la bonne réponse n'est pas toujours la première
}
// vraie réaction du joueur à la réponse choisie (2e appel)
export function reaction(G, j, canal, replique, option, rng) {
  return reactionJoueur({ ...ctxEchange(G, j, canal, rng), replique: brut(replique) }, option.t, option.effet);
}
// ------------------------------------------------------------------ saisie libre (demande de Fred, 14/12)
// le joueur ouvre la conversation (message seul, le coach répond avec ses mots)
export function message(G, j, canal, cas, rng, { prioritaire = false } = {}) {
  return messageJoueur({ ...ctxEchange(G, j, canal, rng), cas: DESCRIPTION_CAS[cas] || DESCRIPTION_CAS.libre, prioritaire });
}
// réponse du joueur au texte libre du coach + effet de toute la discussion, classé par l'IA dans la liste fermée
export const EFFETS_LIBRES = ['encourager', 'promettre', 'recadrer', 'neutre'];
export function repondre(G, j, canal, echanges, rng) {
  return repondreJoueur(ctxEchange(G, j, canal, rng, { sansDiscussion: true }), echanges.map(l => ({ de: l.de, t: brut(l.t) })), EFFETS_LIBRES);
}
// une discussion = plusieurs allers-retours, un seul effet : on repart de l'état d'avant la discussion à chaque réponse
export const etatAvant = j => ({ moral: j.moral, promesse: j.promesse, parle: j.parle });
export function effetDiscussion(G, j, avant, effet) {
  const vu = j.moral;
  j.moral = avant.moral; j.promesse = avant.promesse; j.parle = avant.parle;
  appliquer(G, j, effet); j.parle = G.semaine;
  if (j.moral > vu) return `Moral de ${j.prenom} : <b>${MORAL[j.moral].toLowerCase()}</b> ↑`;
  if (j.moral < vu) return `Moral de ${j.prenom} : <b>${MORAL[j.moral].toLowerCase()}</b> ↓`;
  return '';
}
// souvenir d'une discussion en plusieurs allers-retours : un seul souvenir, remplacé à chaque réponse
export function souvenirDiscussion(G, j, echanges, remplacer, canal = 'sms') {
  if (remplacer && j.souv?.length) j.souv.pop();
  const t = `${DISCU(G)} ${canal === 'sms' ? 'par SMS' : 'au vestiaire'} : ` + echanges.map(l => `${l.de === 'moi' ? 'le coach' : j.prenom} « ${brut(l.t)} »`).join(', ');
  j.souv = (j.souv || []).concat(t.length > 500 ? t.slice(0, 497) + '…' : t).slice(-5);
}
// applique l'effet ; renvoie une petite phrase de bilan (ou '')
// souvenir : ce que le coach a dit, pour que le joueur s'en souvienne aux prochaines discussions
export function souvenir(G, j, texteCoach, { joueur = '', reaction = '' } = {}) {
  const t = `semaine ${G.semaine + 1} : ${joueur ? `${j.prenom} a dit « ${brut(joueur)} », ` : ''}le coach a répondu « ${brut(texteCoach)} »${reaction ? `, ${j.prenom} a réagi « ${brut(reaction)} »` : ''}`;
  j.souv = (j.souv || []).concat(t).slice(-5);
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
