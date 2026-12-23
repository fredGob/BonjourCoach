// Point d'entrée : écran titre (3 emplacements), choix du club, journées dans le complexe, jour de match.
import { C, $, tap, toast, esc, wait } from './ctx.js';
import { makeRng } from './engine/rng.js';
import { listSlots, deleteSlot, saveSlot, askPersistence } from './save.js';
import { unlockAudio, sfx } from './audio.js';
import { say, narrate, choice, confirmBox, saisie, openPanel, closePanel, closeAll, bind, dlgHooks, enAttente } from './ui/dialogue.js';
import * as IA from './ia/ia.js';
import * as Parole from './ia/parole.js';
import * as Banque from './ia/banque.js';
import * as W from './ui/world.js';
import * as M from './ui/menus.js';
import * as Tel from './ui/telephone.js';
import { TOURS_MAX } from './ui/telephone.js';
import { jourDeMatch, matchRapide, matchAmical } from './ui/match-ui.js';
import { hooksVest } from './ui/vestiaire.js';
import { appliquerMiTemps } from './ia/mitemps.js';
import { initRetour } from './ui/retour.js';
import { ecranReglagesIA } from './ui/reglages-ia.js';
import { ecusson, lookJoueur } from './ui/art.js';
import { ecranProfil, portraitImg, civilite, accord } from './ui/coach.js';
import { animeScene } from './ui/titre.js';
import { SCENARIOS, JOURS, REPLIQUES, CLUBS } from './data.js';
import { STYLES, CYCLE, MORAL } from './engine/tactique.js';
import * as S from './engine/semaine.js';
import { QUIZ } from './data/quiz.js';

export const VERSION = '0.29.2';
const ADJOINT = { nom: 'Momo', look: { manteau: '#3a3a3a', bande: '#d8b040', peau: '#8a5a3a', cheveux: '#1a1414', casquette: '#2a2a2a', jambes: '#2a2a2a' } };
const INTENDANTE = { nom: 'Josiane', look: { manteau: '#8a3a5a', peau: '#f0d4b8', cheveux: '#a8a8a8' } };

// ------------------------------------------------------------------ personnages du complexe
let pnjCache = null, pnjCle = '';
function pnj() {
  const G = C.G; if (!G) return [];
  const cle = G.semaine + ':' + G.jour;
  if (pnjCle !== cle || !pnjCache) {
    const club = S.monClub(G), js = club.joueurs.slice();
    const pick = [];
    const add = j => { if (j && !pick.includes(j)) pick.push(j); };
    const r = makeRng(G.seed + G.semaine * 7 + G.jour);
    // au plus 2 joueurs qui ont une raison de te parler (écarté, moral bas, cuit, promesse, gros match), parfois aucun ;
    // les autres sont juste là et te saluent
    const veulent = js.filter(j => S.raisonDeParler(G, j)).sort(() => r.next() - 0.5);
    for (const j of veulent.slice(0, r.chance(0.25) ? 0 : 2)) add(j);
    while (pick.length < 4) add(r.pick(js));
    // rangée du haut et du bas, face aux bancs : l'allée du milieu et le tour du vestiaire restent libres
    const places = [[2, 13, 'down'], [4, 13, 'down'], [2, 17, 'up'], [4, 17, 'up']];
    const sc = SCENARIOS[G.clubId];
    pnjCache = [
      { id: 'adjoint', x: 4, y: 9, dir: 'down', look: ADJOINT.look },
      { id: 'intendante', x: 8, y: 13, dir: 'left', look: INTENDANTE.look },
      { id: 'president', x: 12, y: 18, dir: 'down', look: sc.president.allure },
      ...pick.map((j, i) => ({ id: 'joueur', jid: j.id, x: places[i][0], y: places[i][1], dir: places[i][2], look: lookJoueur(j, club) })),
    ];
    pnjCle = cle;
  }
  for (const n of pnjCache) {
    n.bulle = null;
    if (n.id === 'joueur') { const j = S.monClub(G).joueurs.find(x => x.id === n.jid); if (j && S.raisonDeParler(G, j) && S.peutDiscuter(G)) n.bulle = '…'; }
    if (n.id === 'president' && G.moi.faveur !== G.semaine && S.journeeLibre(G)) n.bulle = '!';
    if (n.id === 'adjoint' && S.peutSeance(G)) n.bulle = '!';
  }
  return pnjCache;
}

// la personne qui parle est mise en lumière dans le complexe (si elle y est)
function parleur(nom) {
  const G = C.G; if (!G || !nom) return null;
  nom = nom.replace(' ✦', ''); // ✦ : réplique écrite par l'IA
  const sc = SCENARIOS[G.clubId], club = S.monClub(G);
  return W.hooks.pnj().find(n => n.id === 'adjoint' ? nom === ADJOINT.nom
    : n.id === 'intendante' ? nom === INTENDANTE.nom
    : n.id === 'president' ? nom === sc.president.nom || nom === sc.president.nom.split(' ')[0]
    : (() => { const j = club.joueurs.find(x => x.id === n.jid); return j && nom === `${j.prenom} ${j.nom}`; })()) || null;
}
dlgHooks.parleur = nom => W.setFocus(parleur(nom));

let saveTm = null;
function persist(now = false) { if (!C.G || C.G.debug) return; clearTimeout(saveTm); if (now) return saveSlot(C.G); saveTm = setTimeout(() => saveSlot(C.G), 300); }

// ------------------------------------------------------------------ interactions
W.hooks.pnj = pnj;
W.hooks.interagir = async ({ pnj: n, objet }) => {
  const G = C.G;
  if (G.fini) { await say('La saison est terminée.'); return; }
  if (n) {
    if (n.id === 'adjoint') return seance();
    if (n.id === 'intendante') return intendante();
    if (n.id === 'president') return president();
    if (n.id === 'joueur') return parlerJoueur(n.jid);
  }
  switch (objet) {
    case 'Y': await M.ecranTactique(); persist(); break;
    case 'E': return scouting();
    case 'L': M.ecranClassement(); break;
    case 'A': await say(['La vitrine du club. Une coupe du district de 1987, un fanion, une photo jaunie.', 'Il reste de la place sur l\'étagère.']); break;
    case 'S': await say(['« Terrain d\'entraînement. Crampons moulés uniquement. »', 'Momo, ton adjoint, t\'y attend pour les séances.'], 'Panneau'); break;
    case 'X': return bureau();
    case 'Q': return finJournee();
  }
};

// une activité par jour : si la journée est déjà prise, on le dit et on renvoie à demain
function journeePrise(G, qui) {
  const a = S.activiteDuJour(G); if (!a) return null;
  const txt = { seance: 'On a déjà bossé aujourd\'hui.', video: 'Tu as passé la journée sur la vidéo.', repas: 'Aujourd\'hui, c\'était repas d\'équipe.', president: 'Ta journée est passée avec le président.', repos: 'Aujourd\'hui, c\'est repos pour tout le monde.' }[a];
  return say(`${txt} Une seule activité par jour, on verra demain.`, qui);
}
async function astuceJour(G) {
  if (G.flags.astuceJour) return;
  G.flags.astuceJour = true; persist();
  await say('Une activité par jour, coach : séance, vidéo, repas d\'équipe, président ou repos. Les discussions et la tactique, c\'est quand tu veux. Pour passer à demain, touche « Finir la journée » en bas.', ADJOINT.nom);
}

async function seance() {
  const G = C.G, club = S.monClub(G);
  if (G.jour >= 6) return say('C\'est jour de match, coach !', ADJOINT.nom);
  if (S.activiteDuJour(G)) return journeePrise(G, ADJOINT.nom);
  const formeMoy = Math.round(club.joueurs.reduce((s, j) => s + j.forme, 0) / club.joueurs.length);
  const reste = G.moi.seances < S.NB_SEANCES;
  const quoi = await choice('Momo : on fait quoi aujourd\'hui ?', [
    { t: 'Séance d\'entraînement', sub: reste ? `Séance ${G.moi.seances + 1}/${S.NB_SEANCES} de la semaine.` : `Les ${S.NB_SEANCES} séances de la semaine sont faites.` },
    { t: 'Journée de repos', sub: `Forme +${S.REPOS_FORME} pour tout le groupe (en plus de la récupération). Prend la journée.` },
    { t: 'Rien pour l\'instant' },
  ], { intro: `<p class="muted">Forme moyenne du groupe : <b>${formeMoy} %</b>.</p>` });
  if (quoi === 2) return;
  if (quoi === 1) {
    S.repos(G); persist(true); M.majHud();
    await say('Repos pour tout le monde. Les gars vont souffler, ils seront frais dimanche.', ADJOINT.nom);
    return astuceJour(G);
  }
  if (!reste) return say(`On a fait nos ${S.NB_SEANCES} séances de la semaine. Les gars ont un boulot à côté, coach !`, ADJOINT.nom);
  const themes = Object.entries(S.THEMES);
  const pct = T => Object.entries(T.poids).sort((a, b) => b[1] - a[1]).map(([st, p]) => `${STYLES[st].nom} ${Math.round(p * 100)} %`).join(' · ');
  const i = await choice('Séance : quel thème ?', themes.map(([k, T]) => ({ t: T.nom, sub: `${k === 'match' ? 'Un peu de tout' : pct(T)} · forme −${T.forme}${k === 'match' ? ' · gros gain de jeu d\'équipe' : ''}` })).concat([{ t: 'Annuler' }]),
    { intro: `<p class="muted">Séance ${G.moi.seances + 1}/${S.NB_SEANCES} de la semaine. Forme moyenne : <b>${formeMoy} %</b>.</p>` });
  if (i >= themes.length) return;
  const [theme, T] = themes[i];
  const intense = (await choice('Intensité', [{ t: 'Normale', sub: `−${T.forme} de forme pour tout le groupe.` }, { t: 'Intense', sub: `−${Math.round(T.forme * S.INTENSE.forme)} de forme, gains ×1,5.${formeMoy < 70 ? ' Attention, le groupe est déjà fatigué.' : ''}` }])) === 1;
  const etoiles = await deroulementSeance(G);
  const r = S.faireSeance(G, theme, intense, etoiles);
  G.moi.derniere = { theme: T.nom, intense, etoiles, semaine: G.semaine };
  persist(true); M.majHud();
  await say([
    `${etoilesTxt(etoiles)} Séance ${T.nom.toLowerCase()}${intense ? ' (intense)' : ''} terminée. Gains ×${S.multEtoiles(etoiles).toFixed(2).replace('.', ',')}, forme −${r.cout} pour tout le groupe.`,
    'Maîtrise : ' + Object.entries(r.maitrises).sort((a, b) => b[1] - a[1]).map(([st, g]) => `${STYLES[st].nom} <b>+${g.toFixed(1)}</b> (${Math.round(club.maitrise[st])})`).join(', ') + `. Jeu d'équipe <b>+${r.je.toFixed(1)}</b> (${Math.round(club.je)}/100).`,
    ...(r.montees.length ? [`Progrès individuels : ${r.montees.map(m => `${esc(m.nom)} passe à <b>${m.niveau}</b>`).join(', ')} !`] : []),
  ], ADJOINT.nom);
  await astuceJour(G);
}

// Comment se passe la séance (idée de Fred, 10/12) : les étoiles multiplient les gains.
const etoilesTxt = e => '★'.repeat(Math.floor(e)) + (e % 1 ? '½' : '') + '☆'.repeat(3 - Math.ceil(e));
async function deroulementSeance(G) {
  const i = await choice('Comment se passe la séance ?', [
    { t: 'Laisser Momo diriger', sub: `Séance sans surprise : ${S.ETOILES_ADJOINT.toString().replace('.', ',')} étoile.` },
    { t: 'Tirer une carte', sub: 'Le hasard décide : de 0 à 3 étoiles.' },
    { t: 'Quiz de culture foot', sub: '3 questions (facile, moyenne, difficile) : une étoile par bonne réponse.' },
  ], { intro: '<p class="muted">0 ★ : gains ×0,5 · 1,5 ★ : ×1 · 3 ★ : ×1,5.</p>' });
  if (i === 0) { await say('Je m\'en occupe, coach. Ateliers classiques, du sérieux.', ADJOINT.nom); return S.ETOILES_ADJOINT; }
  if (i === 1) {
    const e = Math.floor(C.rng.next() * 4);
    const cartes = ['Pluie battante, la moitié du groupe arrive en retard…', 'Séance correcte, sans plus.', 'Bonne énergie, les ateliers tournent bien.', 'Séance parfaite, tout le monde est à fond !'];
    await say([`🃏 Tu retournes la carte… <b>${etoilesTxt(e)}</b>`, cartes[e]]);
    return e;
  }
  return quiz(G);
}
async function quiz(G) {
  const vus = G.flags.quizVus || (G.flags.quizVus = { facile: [], moyen: [], difficile: [] });
  let bonnes = 0;
  for (const [niv, nom] of [['facile', 'facile'], ['moyen', 'moyenne'], ['difficile', 'difficile']]) {
    let libres = QUIZ[niv].map((_, k) => k).filter(k => !vus[niv].includes(k));
    if (!libres.length) { vus[niv] = []; libres = QUIZ[niv].map((_, k) => k); } // toutes posées : on recommence
    const k = libres[Math.floor(C.rng.next() * libres.length)]; vus[niv].push(k);
    const [q, bonne, ...fausses] = QUIZ[niv][k];
    const props = [bonne, ...fausses].sort(() => C.rng.next() - 0.5);
    const rep = await choice(`Question ${nom}`, props.map(t => ({ t: esc(t) })), { intro: `<p>${esc(q)}</p>` });
    if (props[rep] === bonne) { bonnes++; sfx.menu(); await say(`✅ Bonne réponse ! (${bonnes} ★)`); }
    else await say(`❌ Raté : c'était « ${esc(bonne)} ».`);
  }
  persist();
  return bonnes;
}

async function intendante() {
  const G = C.G, pm = S.prochainMatch(G), r = S.rang(G.S, G.me);
  const conseils = [
    'Le tableau tactique est dans ton bureau. L\'écran à côté sert à visionner l\'adversaire, mais ça te prend la journée.',
    'Une seule activité par jour : séance, vidéo, repas d\'équipe, président ou repos. Il faut choisir.',
    'Chaque style bat deux autres styles et perd contre deux. Possession, Bloc bas, Jeu direct, Contre-attaque, Pressing haut : chacun bat les deux suivants.',
    'Trois séances par semaine, pas plus : les gars travaillent la journée. Et une séance intense le samedi, ils le sentent le dimanche.',
    'Passe au vestiaire de temps en temps. Un petit mot aux joueurs, ça remonte le moral.',
    'Pour finir ta journée, tu passes par ton bureau ou par le portail du parking.',
  ];
  const lignes = await enAttente(INTENDANTE.nom, IA.repliqueStaff('intendante', 'Josiane, intendante et bénévole historique du club, bavarde, connaît tout le monde, mémoire du club', Parole.situation(G, C.rng), `Le coach te croise au club. Donne-lui des nouvelles du club ou des joueurs et glisse ce conseil de jeu, reformulé : « ${conseils[(G.semaine + G.jour) % conseils.length]} »`));
  if (lignes) await say(lignes.map(esc), INTENDANTE.nom + ' ✦');
  else await say([esc(Banque.ligneJosiane(G, C.rng)), conseils[(G.semaine + G.jour) % conseils.length]], INTENDANTE.nom);
  return proposerRepas(G);
}
// repas d'équipe (1 par semaine) : Josiane s'en occupe, ça prend la journée
async function proposerRepas(G) {
  if (S.repasFait(G) || !S.journeeLibre(G)) return;
  const i = await choice('Repas d\'équipe ?', [
    { t: 'Organiser un repas d\'équipe', sub: `Moral +${S.REPAS.moral} pour tous, jeu d'équipe +${S.REPAS.je}. Pas d'entraînement : ça prend la journée.` },
    { t: 'Pas aujourd\'hui' },
  ]);
  if (i !== 0) return;
  S.repasEquipe(G); persist(true); M.majHud();
  await say('Je m\'occupe de tout : pâtes, quiche, et le gâteau de ma sœur. Ça va leur faire du bien de se retrouver autour d\'une table.', INTENDANTE.nom);
  await astuceJour(G);
}

async function president() {
  const G = C.G, sc = SCENARIOS[G.clubId], nom = sc.president.nom.split(' ')[0], r = S.rang(G.S, G.me);
  const etat = G.semaine === (G.depart || 0) ? 'La reprise arrive. Je compte sur vous.'
    : r === 1 ? 'Premiers ! Continuez comme ça, coach.'
    : r <= (sc.echec?.max || 3) ? `${r}es. C'est bien, mais je veux mieux.`
    : `${r}es… Il va falloir réagir, coach.`;
  const perso = { staubin: 'Gérard Lemoine, président usé et attachant d\'un club centenaire menacé de disparaître', montclar: 'Victor Castagnac, président riche, mégalo et impatient', tilleuls: 'Nadia Ferrand, présidente chaleureuse d\'une équipe de copains' }[G.clubId];
  const lignes = await enAttente(sc.president.nom, IA.repliqueStaff('president', perso, Parole.situation(G, C.rng), `Le coach passe dans ton bureau. Dis-lui ce que tu penses de la situation sportive, en rappelant l'objectif (${sc.objectif}).`));
  await say(lignes ? lignes.map(esc) : [...Banque.lignesPresident(G, C.rng).map(esc), `Rappel de l'objectif : ${sc.objectif}`], lignes ? nom + ' ✦' : nom);
  if (G.moi.faveur === G.semaine) return say('On a déjà parlé cette semaine. Au travail !', nom);
  if (!S.journeeLibre(G)) return say('Revenez un autre jour, coach, vous avez déjà votre journée.', nom);
  const f = sc.faveur;
  const i = await choice(`Proposition : ${f.titre}`, [{ t: 'Accepter', sub: f.texte + ' (Ça prend ta journée.)' }, { t: 'Pas cette semaine' }]);
  if (i === 0) {
    S.faveurPresident(G); persist(true); M.majHud();
    const eff = [f.effet.je ? `jeu d'équipe +${f.effet.je}` : '', f.effet.moral ? 'moral en hausse' : '', f.effet.forme ? `forme ${f.effet.forme}` : ''].filter(Boolean).join(', ');
    await say(`C'est entendu. (${eff})`, nom);
  }
}

// vestiaire du jour de match : une discussion à part du quota de la semaine, sur un sujet donné (cas)
hooksVest.parler = (jid, cas, sujet) => sujet ? discussionMiTemps(jid, sujet) : parlerJoueur(jid, { cas, horsQuota: true });
// mi-temps (piste C validée par Fred, 23/12) : le sujet vient du match, l'IA le dit avec les mots du joueur ;
// toujours 3 réponses proposées, effet sur le moral seulement ; sans IA, les répliques de secours sur le même sujet
async function discussionMiTemps(jid, sujet) {
  const G = C.G, j = S.monClub(G).joueurs.find(x => x.id === jid), r = C.rng, nom = `${j.prenom} ${j.nom}`;
  const iaRep = (await IA.iaBranchee()) ? await enAttente(nom, IA.echangeJoueur(sujet.ctx)) : null;
  const sc = iaRep || { ...sujet.secours, options: [...sujet.secours.options] }, marque = iaRep ? ' ✦' : '';
  sc.options.sort(() => r.next() - 0.5);   // la « bonne » réponse n'est pas toujours la première
  await say([esc(sc.replique)], nom + marque);
  const i = await choice(`Répondre à ${esc(j.prenom)}`, sc.options.map(o => ({ t: esc(o.t) })));
  const o = sc.options[i];
  let reac = null;
  if (iaRep) reac = await enAttente(nom, Promise.all([IA.reactionJoueur({ ...sujet.ctx, replique: sc.replique }, o.t, o.effet), wait(700)]).then(([x]) => x));
  await say(reac ? reac.map(esc) : [esc(o.reaction || `${j.prenom} hoche la tête.`)], reac ? nom + marque : nom);
  const bilan = appliquerMiTemps(j, o.effet);
  if (bilan) await say(bilan);
  M.majHud(); persist();
}
async function parlerJoueur(jid, { cas = null, horsQuota = false } = {}) {
  const G = C.G, club = S.monClub(G), j = club.joueurs.find(x => x.id === jid), r = C.rng;
  const nom = `${j.prenom} ${j.nom}`;
  // pas de raison de parler, déjà parlé cette semaine, ou quota de la semaine atteint : un simple bonjour
  if (!cas && (!S.raisonDeParler(G, j) || !S.peutDiscuter(G))) {
    const saluts = j.parle === G.semaine ? ['On s\'est déjà parlé cette semaine, coach. Tout va bien 👍', 'Je pense à ce que tu m\'as dit, coach.']
      : S.raisonDeParler(G, j) ? ['On en reparlera la semaine prochaine, coach. Tu as du monde à voir.', 'Pas le temps aujourd\'hui ? Pas grave, la semaine prochaine.']
      : ['Salut coach !', 'Ça va coach ? À tout à l\'heure sur le terrain.', 'Bien ou bien, coach ?', 'Je me change et j\'arrive, coach.', 'Salut coach. Grosse journée au boulot, mais je suis là.'];
    return say([esc(r.pick(saluts))], nom);
  }
  const fiche = `<small class="muted">${j.poste} · niveau ${j.niveau} · forme ${Math.round(j.forme)} % · moral ${MORAL[j.moral].toLowerCase()}</small><br>`;
  // l'IA écrit ce que dit le joueur et 3 réponses possibles ; après ton choix, un 2e appel écrit sa vraie réaction.
  // Si une IA est branchée, aucune réplique toute faite : en cas d'échec, on le dit (et on pourra réessayer).
  const branchee = await IA.iaBranchee(), canal = cas === 'banc' || cas === 'avantMatch' ? 'avantMatch' : 'vestiaire';
  if (branchee) return discussionLibre(G, j, nom, fiche, r, { cas, horsQuota, canal });
  const iaRep = await enAttente(nom, Parole.echange(G, j, canal, cas || Parole.casJoueur(G, j), r, { prioritaire: true }));
  if (!iaRep && branchee) return say([`${esc(j.prenom)} hésite, puis repart se changer.`, `<small class="muted">L'IA n'a pas répondu : ${esc(IA.derniereErreur || 'pas de réponse')}. Reviens lui parler pour réessayer.</small>`]);
  const ia = iaRep || Banque.sceneJoueur(G, j, 'vestiaire', r), marque = iaRep ? ' ✦' : '';
  await say([fiche + esc(ia.replique)], nom + marque);
  const i = await choice(`Répondre à ${esc(j.prenom)}`, ia.options.map(o => ({ t: esc(o.t) })));
  const o = ia.options[i], bilan = Parole.appliquer(G, j, o.effet);
  if (!horsQuota) S.compterDiscussion(G); j.parle = G.semaine; M.majHud();
  if (iaRep) {
    // un temps de réflexion, même si l'IA est rapide
    const reac = await enAttente(nom, Promise.all([Parole.reaction(G, j, canal, ia.replique, o, r), wait(1000)]).then(([x]) => x));
    Parole.souvenir(G, j, o.t, { joueur: ia.replique, reaction: reac ? reac.join(' ') : '' });
    await say(reac ? reac.map(esc) : [`${esc(j.prenom)} hoche la tête sans rien dire.`, `<small class="muted">L'IA n'a pas répondu : ${esc(IA.derniereErreur || 'pas de réponse')}.</small>`], reac ? nom + marque : nom);
  } else { Parole.souvenir(G, j, o.t); await say([esc(o.reaction)], nom); }
  if (bilan) await say(bilan);
  persist();
}

// saisie libre (demande de Fred, 14/12) : le joueur parle, le coach répond avec ses mots (jusqu'à 3 fois) ;
// l'IA répond et classe toute la discussion dans un effet fermé, appliqué par le jeu
async function discussionLibre(G, j, nom, fiche, r, { cas = null, horsQuota = false, canal = 'vestiaire' } = {}) {
  const msg = await enAttente(nom, Parole.message(G, j, canal, cas || Parole.casJoueur(G, j), r, { prioritaire: true }));
  if (!msg) return say([`${esc(j.prenom)} hésite, puis repart se changer.`, `<small class="muted">L'IA n'a pas répondu : ${esc(IA.derniereErreur || 'pas de réponse')}. Reviens lui parler pour réessayer.</small>`]);
  await say([fiche + esc(msg.replique)], nom + ' ✦');
  const echanges = [{ de: 'eux', t: msg.replique }], avant = Parole.etatAvant(j);
  let souv = false;
  for (let tour = 0; tour < TOURS_MAX; tour++) {
    const t = await saisie(`Répondre à ${esc(j.prenom)}`, { place: tour ? 'Continuer la discussion…' : 'Écris ce que tu lui dis…', arreter: tour ? 'Terminer la discussion' : '' });
    if (!t) break;
    if (!tour) { if (!horsQuota) S.compterDiscussion(G); j.parle = G.semaine; M.majHud(); }
    echanges.push({ de: 'moi', t });
    await say([`« ${esc(t)} »`], 'Toi');
    const rep = await enAttente(nom, Promise.all([Parole.repondre(G, j, canal, echanges, r), wait(1000)]).then(([x]) => x));
    if (!rep) { await say([`${esc(j.prenom)} hoche la tête sans rien dire.`, `<small class="muted">L'IA n'a pas répondu : ${esc(IA.derniereErreur || 'pas de réponse')}.</small>`]); break; }
    for (const x of rep.reponse) echanges.push({ de: 'eux', t: x });
    Parole.effetDiscussion(G, j, avant, rep.effet);
    Parole.souvenirDiscussion(G, j, echanges, souv, 'vestiaire'); souv = true;
    await say(rep.reponse.map(esc), nom + ' ✦');
    persist();
  }
  if (j.moral !== avant.moral) await say(`Moral de ${esc(j.prenom)} : <b>${MORAL[j.moral].toLowerCase()}</b> ${j.moral > avant.moral ? '↑' : '↓'}`);
  persist();
}

async function scouting() {
  const G = C.G;
  if (G.scout[G.semaine]) return say(M.rapportScouting(G));
  if (G.jour >= 6) return say('Trop tard pour la vidéo, c\'est jour de match.');
  if (S.activiteDuJour(G)) return journeePrise(G);
  if (!(await confirmBox('Visionner le dernier match de l\'adversaire ? Tu découvres son style, et si ton style bat le sien, tes attaques gagnent un petit bonus dimanche. (Ça prend ta journée.)', 'Lancer la vidéo', 'Plus tard'))) return;
  S.regarderVideo(G); persist(true); M.majHud();
  await say(M.rapportScouting(G));
  await astuceJour(G);
}

async function bureau() {
  const G = C.G;
  const i = await choice('Ton bureau', [{ t: 'Terminer la journée', sub: `Fin du ${JOURS[G.jour].toLowerCase()}.` }, { t: 'Aller directement au match', sub: 'Saute les jours restants (la forme récupère).' }, { t: 'Rester' }]);
  if (i === 0) return finJournee(true);
  if (i === 1) return finJournee(true, true);
}

async function finJournee(sansConfirmer = false, jusquauMatch = false) {
  const G = C.G;
  if (!sansConfirmer) {
    const i = await choice('Rentrer chez toi ?', [{ t: G.jour === 5 ? 'Oui, demain c\'est match' : `Oui, fin du ${JOURS[G.jour].toLowerCase()}` }, { t: 'Aller directement au match', sub: 'Saute les jours restants.' }, { t: 'Pas encore' }]);
    if (i === 2) return; if (i === 1) jusquauMatch = true;
  }
  do { S.finJournee(G); } while (jusquauMatch && G.jour < 6);
  persist(true);
  $('flash').classList.remove('go'); void $('flash').offsetWidth; $('flash').classList.add('go');
  await wait(300);
  if (G.jour >= 6) return dimanche();
  W.placer(W.DEPART.x, W.DEPART.y, 'up'); const nb = Tel.recevoir(G, C.rng); persist(true); M.majHud();
  await narrate(`${JOURS[G.jour]}. Tu arrives au complexe. Une activité aujourd'hui${S.peutSeance(G) ? '' : ' (plus de séance possible cette semaine)'}.`);
  Tel.notifier(nb); Tel.preparer(C.G);
}

async function dimanche() {
  const G = C.G;
  const { M: m, k, rangAvant } = await jourDeMatch();
  const r = S.rang(G.S, G.me), d = m.score[k] - m.score[1 - k];
  persist(true);
  W.placer(W.DEPART.x, W.DEPART.y, 'up'); M.majHud();
  await wait(450); // évite qu'un « clic fantôme » ferme le classement
  M.ecranClassement();
  await new Promise(res => { const t = setInterval(() => { if (!$('ov').classList.contains('on')) { clearInterval(t); res(); } }, 200); });
  const v = S.verdict(G);
  if (v.fin) return finSaison(v);
  const nb = Tel.recevoir(G, C.rng); persist(true); M.majHud();
  await narrate([`${d > 0 ? 'Victoire' : d < 0 ? 'Défaite' : 'Match nul'} ${m.score[k]}-${m.score[1 - k]}. Vous êtes ${r === 1 ? 'premiers' : r + 'es'} au classement${r < rangAvant ? ' (en progrès)' : r > rangAvant ? ' (en recul)' : ''}.`, `Lundi, semaine ${G.semaine + 1}. Nouvelle semaine au complexe.`]);
  Tel.notifier(nb); Tel.preparer(C.G);
}

async function finSaison(v) {
  const G = C.G, sc = SCENARIOS[G.clubId], nom = sc.president.nom.split(' ')[0];
  G.fini = true; persist(true);
  const txt = {
    titre: ['CHAMPIONS ! Le district est à vous.', 'Le président pleure dans les bras de Josiane. Momo saute partout. Ce soir, la buvette ne fermera pas.'],
    disparition: [`Vous finissez ${v.rang}es. Ce n'est pas suffisant.`, 'La mairie récupère le stade. Le club disparaît. Le président range les fanions sans un mot.'],
    renvoi: [`Vous finissez ${v.rang}es. ${nom} vous convoque.`, `« Je vous avais prévenu, ${esc(civilite(G.coach))}. » Vous êtes ${accord(G.coach, 'renvoyé', 'renvoyée')}.`],
    fin: [`Fin de saison : vous terminez ${v.rang}es.`, G.clubId === 'staubin' ? 'Le club est sauvé ! Pas de titre, mais la mairie renonce au parking. Le stade vivra.' : 'Pas de titre cette fois. On remet ça l\'an prochain ?'],
  }[v.raison];
  await narrate(txt);
  openPanel(`<h3>${v.gagne ? 'Saison réussie' : 'Fin de l\'aventure'}</h3><p>${txt.join('<br>')}</p><p class="muted">Classement final ou au moment du verdict : ${v.rang}e.</p><div class="row"><button class="btn primary" data-x>Retour à l'écran titre</button></div>`, { close: false });
  tap($('panel').querySelector('[data-x]'), () => { closeAll(); C.G = null; showTitle(); });
}

// ------------------------------------------------------------------ boutons du HUD
initRetour();
tap($('bEffectif'), () => { if (!C.busy && C.G) { sfx.menu(); M.ecranEffectif(); } });
tap($('bTactique'), async () => { if (!C.busy && C.G) { sfx.menu(); await M.ecranTactique(); persist(); } });
Tel.init({ persist });
tap($('bJour'), async () => { if (C.busy || !C.G || C.G.fini) return; sfx.menu(); C.busy = true; try { await finJournee(); } finally { C.busy = false; } });
tap($('bClassement'), () => { if (!C.busy && C.G) { sfx.menu(); M.ecranClassement(); } });
// retour au menu principal (demande de Fred) : la partie est sauvegardée avant
tap($('bMenu'), async () => {
  if (C.busy || !C.G) return; sfx.menu(); C.busy = true;
  try {
    if (!(await confirmBox('Revenir au menu principal ? La partie est sauvegardée, tu la reprendras où tu l\'as laissée.', 'Menu principal', 'Rester'))) return;
    clearTimeout(saveTm); if (!C.G.debug) await saveSlot(C.G);
    closeAll(); C.G = null; await showTitle();
  } finally { C.busy = false; }
});
document.addEventListener('pointerdown', () => unlockAudio(), { capture: true, once: true });

// ------------------------------------------------------------------ écran titre
async function showTitle() {
  const slots = await listSlots(), box = $('titleBtns');
  box.innerHTML = '';
  slots.forEach((g, i) => {
    const n = i + 1, b = document.createElement('button');
    b.className = 'tslot' + (g ? '' : ' vide');
    if (g) {
      const c = CLUBS.find(x => x.id === g.clubId), qui = g.coach && !g.coach.defaut ? `${esc(g.coach.prenom)} ${esc(g.coach.nom)}` : `Partie ${n}`;
      b.innerHTML = `<span class="tav2">${portraitImg(g.coach)}${ecusson(c, 22)}</span><span class="tx"><b>${qui}</b><small>${esc(c.nom)}</small><small>${g.fini ? 'Saison terminée' : `Journée ${g.semaine + 1}/${g.S.cal.length} · ${JOURS[g.jour].toLowerCase()}`}${g.semaine || g.fini ? ` · ${S.rang(g.S, g.me)}e` : ''}</small></span><span class="chev">›</span>`;
      tap(b, () => slotMenu(n, g));
    } else {
      b.innerHTML = `<span class="tav2">+</span><span class="tx"><b>Nouvelle saison</b><small>Emplacement ${n} libre</small></span>`;
      tap(b, () => newGame(n));
    }
    box.appendChild(b);
  });
  const outils = $('titleOutils'); outils.innerHTML = '';
  const mr = document.createElement('button');
  mr.className = 'btn'; mr.textContent = '⚡ Match rapide'; mr.title = 'Débogage : deux équipes de même niveau, moral neutre, rien enregistré';
  tap(mr, () => lancerMatchRapide());
  const ia = document.createElement('button');
  ia.className = 'btn';
  const lib = () => { const R = IA.reglages(); ia.textContent = `✦ IA : ${!IA.iaActive() ? 'aucune' : R.mode === 'compatible' ? (R.modele || 'ma clé') : R.mode === 'relais' ? 'relais' : 'auto'}`; };
  lib(); tap(ia, async () => { sfx.menu(); await ecranReglagesIA(); lib(); });
  outils.append(mr, ia);
  $('title').classList.add('on');
  animeScene($('tcv'), () => $('title').classList.contains('on'));
}
function slotMenu(n, g) {
  const c = CLUBS.find(x => x.id === g.clubId), moi = g.coach && !g.coach.defaut;
  const p = openPanel(`<h3>Partie ${n}</h3><p class="muted">${moi ? `${esc(g.coach.prenom)} ${esc(g.coach.nom)}, ${g.coach.age} ans · ` : ''}${esc(c.nom)}</p><div class="col"><button class="btn primary" id="sGo">Continuer</button><button class="btn" id="sProf">${moi ? 'Modifier mon profil' : 'Créer mon profil d\'entraîneur'}</button><button class="btn danger" id="sDel">Effacer cette partie</button></div>`);
  tap(p.querySelector('#sGo'), () => { closePanel(); startGame(g); });
  tap(p.querySelector('#sProf'), async () => {
    const prof = await ecranProfil(g.coach, { titre: moi ? 'Ton profil' : 'Qui es-tu, coach ?', valider: 'Enregistrer' });
    if (prof) { g.coach = prof; await saveSlot(g); }
    showTitle();
  });
  tap(p.querySelector('#sDel'), async () => { if (await confirmBox('Effacer définitivement cette partie ?', 'Effacer', 'Annuler')) { await deleteSlot(n); closeAll(); showTitle(); } });
}
async function lancerMatchRapide() {
  const ids = Object.keys(S.NIVEAUX_RAPIDE);
  const i = await choice('Match rapide · niveau', ids.map(id => ({ t: S.NIVEAUX_RAPIDE[id].nom, sub: S.NIVEAUX_RAPIDE[id].sub })));
  if (i == null || i < 0) return;
  const prec = C.G;
  C.G = S.partieMatchRapide(undefined, ids[i]); C.busy = true;
  $('title').classList.remove('on');
  try { await matchRapide(C.G); } finally { C.G = prec; C.busy = false; closeAll(); showTitle(); }
}
async function newGame(slot) {
  const prof = await ecranProfil(null, { difficultes: S.DIFFICULTES });
  if (!prof) return;
  const { difficulte, ...coach } = prof;
  $('title').classList.remove('on');
  const id = await M.choixClub();
  const g = S.nouvellePartie(slot, id, undefined, { difficulte });
  g.coach = coach;
  await startGame(g, true);
}
async function startGame(g, fresh = false) {
  C.G = g; C.busy = false; pnjCache = null;
  await askPersistence();
  $('title').classList.remove('on');
  W.resize(); W.placer(g.x ?? W.DEPART.x, g.y ?? W.DEPART.y, g.dir || 'up'); M.majHud(); persist(true);
  if (g.fini) { const v = S.verdict(g); return finSaison(v.fin ? v : { ...v, raison: 'fin', gagne: false }); }
  if (fresh) {
    C.busy = true;
    try {
      const sc = SCENARIOS[g.clubId], club = S.monClub(g), nom = sc.president.nom.split(' ')[0];
      const co = g.coach;
      await narrate([`Premier jour à ${esc(club.nom)}. Le parking est à moitié vide, le club-house sent le café.`,
        ...(g.depart ? [`C'est la trêve. Votre prédécesseur est parti après ${g.depart} journées : ${esc(club.court)} est ${S.rang(g.S, g.me)}e. Il reste ${g.S.cal.length - g.depart} matchs.`] : [])]);
      // le président accueille le coach par son nom
      const accueil = t => t.replace('Coach… merci d\'être venu.', `${esc(civilite(co))}… merci d'être ${accord(co, 'venu', 'venue')}.`)
        .replace('Ah, le nouveau coach !', `Ah, ${esc(civilite(co))}, ${accord(co, 'le nouveau', 'la nouvelle')} coach !`)
        .replace('Bienvenue aux Tilleuls, coach !', `Bienvenue aux Tilleuls, ${esc(co.prenom || 'coach')} !`);
      await say(sc.intro.map(([w, t]) => [sc.president.nom, co && !co.defaut ? accueil(t) : t]));
      await say([
        `Salut ${co?.prenom ? esc(co.prenom) : 'coach'}, moi c\'est Momo, ton adjoint. Bienvenue !`,
        'Je t\'explique : le match, c\'est le dimanche. Avant, tu as six jours au complexe.',
        'Sur le terrain, tu me trouves pour les séances : trois par semaine, pas plus.',
        'Dans ton bureau : le tableau tactique, et l\'écran pour visionner l\'adversaire. Pense à le faire, chaque style a ses faiblesses.',
        'Au vestiaire, parle aux gars. Et si tu n\'es pas au complexe, ils t\'écrivent : regarde ton téléphone, en haut de l\'écran.',
        'Important : une journée ne passe pas toute seule. Quand tu as fini ce que tu voulais faire, touche « Finir la journée » en bas de l\'écran. On passe alors au jour suivant.',
        'Une séance par jour au maximum, et une action de bureau (vidéo ou président). Le dimanche, c\'est match !',
      ], ADJOINT.nom);
      // match amical de reprise (idée de Fred) : pour apprendre le match, contre une équipe très faible
      const am = await choice('Match amical de reprise', [
        { t: 'Jouer l\'amical', sub: 'Contre une équipe très faible, avec les conseils de Momo. Conseillé pour découvrir le match.' },
        { t: 'Passer', sub: 'Directement à la reprise du championnat.' },
      ]);
      if (am === 0) { await matchAmical(g); W.placer(W.DEPART.x, W.DEPART.y, 'up'); M.majHud(); }
      const nb = Tel.recevoir(g, C.rng); persist(true); M.majHud(); Tel.notifier(nb); Tel.preparer(C.G);
    } finally { C.busy = false; }
  }
}

async function boot() {
  $('ver').textContent = 'Prototype · v' + VERSION;
  C.rng = makeRng((Date.now() ^ (Math.random() * 1e9)) >>> 0);
  W.resize(); W.startLoop();
  addEventListener('resize', () => W.resize());
  await showTitle();
  // dans l'application Android (Capacitor), les fichiers sont déjà embarqués : pas de cache hors ligne.
  if (!window.Capacitor?.isNativePlatform?.() && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (document.hidden) persist(true); });
addEventListener('pagehide', () => persist(true));
window.addEventListener('error', e => console.error(e.error || e.message));
boot();

// accès pour les tests automatisés (Playwright) et le débogage
window.__coach = { C, W, M, S };
