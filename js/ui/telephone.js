// Le téléphone du coach : une messagerie pour parler aux joueurs, à Momo, au président et au groupe.
// Les messages arrivent au début de chaque journée ; répondre ou écrire compte comme « parler » au joueur
// (une fois par semaine, comme au vestiaire). Tout l'historique est dans G.tel (sauvegardé).
import { C, $, tap, esc, toast } from '../ctx.js';
import { ficheJoueur } from './fiche.js';
import { sfx, buzz } from '../audio.js';
import { openPanel, closePanel } from './dialogue.js';
import { SCENARIOS, JOURS } from '../data.js';
import { STYLES, CYCLE, MORAL } from '../engine/tactique.js';
import * as S from '../engine/semaine.js';
import * as Parole from '../ia/parole.js';
import { iaActive, repliqueStaff, iaBranchee, relancer } from '../ia/ia.js';
import * as IA from '../ia/ia.js';
import { sceneJoueur } from '../ia/banque.js';
import { civilite, portraitImg } from './coach.js';

export const SMS = {
  fatigue: ['Coach, je suis cuit 😮‍💨 Grosse journée au boulot, j\'ai plus de jambes.', 'J\'ai les cuisses en béton depuis la dernière séance…'],
  nonConvoque: ['Coach, je comprends pas pourquoi je suis pas dans le groupe dimanche… 😔', 'Salut coach. Pas convoqué, encore. J\'ai fait quoi de mal ?', 'Franchement ça me saoule d\'être écarté. Je bosse pourtant.'],
  inquiet: ['Coach, je peux te poser une question ? Je joue dimanche ?', 'Franchement je sais pas trop où j\'en suis dans l\'équipe…'],
  retard: ['Coach je serai un peu en retard ce soir, le boulot 😩', 'Je finis tard ce soir, j\'arrive pour l\'échauffement promis 🙏', 'Ma fille est malade, je ferai au mieux pour venir.'],
  rumeur: s => `Mon beau-frère a vu leur dernier match : d'après lui ils jouent ${s}. À vérifier hein 😅`,
  content: ['Bien rentré coach ! Grosse séance, ça fait du bien 💪', 'Les gars sont chauds pour dimanche 🔥'],
};

function etat(G) {
  if (!G.tel) G.tel = { fils: {}, groupe: -1 };
  return G.tel;
}
function fil(G, id, nom, type, jid) {
  const t = etat(G);
  if (!t.fils[id]) t.fils[id] = { id, nom, type, jid, msgs: [], nonLu: 0, rep: null, maj: 0 };
  return t.fils[id];
}
function poster(G, f, de, texte, { lu = false } = {}) {
  const m = { de, t: texte, s: G.semaine, j: G.jour };
  f.msgs.push(m);
  if (f.msgs.length > 40) f.msgs.splice(0, f.msgs.length - 40);
  f.maj = G.semaine * 7 + G.jour + f.msgs.length / 1000;
  if (de !== 'moi' && !lu) f.nonLu++;
  return m;
}
const tampon = G => G.semaine * 7 + G.jour;
const nomJ = j => `${j.prenom} ${j.nom}`;
const filJoueur = (G, j) => fil(G, j.id, nomJ(j), 'joueur', j.id);
export function nonLus(G) { return G?.tel ? Object.values(G.tel.fils).reduce((s, f) => s + f.nonLu, 0) : 0; }

// ------------------------------------------------------------------ messages entrants (début de journée)
export function recevoir(G, rng) {
  if (G.fini || G.jour >= 6) return 0;
  const avant = nonLus(G), club = S.monClub(G), pm = S.prochainMatch(G), sc = SCENARIOS[G.clubId];
  const momo = fil(G, 'momo', 'Momo (adjoint)', 'staff');
  if (G.jour === 0) {
    poster(G, momo, 'eux', `Semaine ${G.semaine + 1} ! Dimanche on ${pm.dom ? 'reçoit' : 'va chez'} ${esc(pm.club.nom)}. Trois séances au programme, je t'attends sur le terrain 👍`).staff
      = { perso: PERSO_MOMO, consigne: `Message du lundi matin au coach : la semaine ${G.semaine + 1} commence, dimanche on ${pm.dom ? 'reçoit' : 'va chez'} ${pm.club.nom}, trois séances au programme. Donne ton avis d'adjoint en une ou deux phrases.` };
    const h = G.histo[G.histo.length - 1];
    if (h) {
      const pres = fil(G, 'president', `${sc.president.nom} (président)`, 'staff'), d = h.score[0] - h.score[1];
      const mp = poster(G, pres, 'eux', d > 0 ? `Belle victoire ${h.score[0]}-${h.score[1]} ! Continuez comme ça, ${esc(G.coach && !G.coach.defaut ? civilite(G.coach) : 'coach')}.` : d < 0 ? `${h.score[0]}-${h.score[1]}… Il faut réagir, ${esc(G.coach && !G.coach.defaut ? civilite(G.coach) : 'coach')}. Je compte sur vous cette semaine.` : `Un nul ${h.score[0]}-${h.score[1]}. Ni bien ni mal. Je veux plus.`);
      mp.staff = { perso: PERSO_PRESIDENT[G.clubId], consigne: `Message du lundi matin au coach après le match de dimanche (${h.score[0]}-${h.score[1]} ${d > 0 ? 'victoire' : d < 0 ? 'défaite' : 'nul'} contre ${h.adv}). Réagis en président, en rappelant l'objectif (${sc.objectif}).` };
    }
  }
  if (G.jour === 0) {
    // les joueurs écartés dimanche viennent demander des comptes
    const ecartes = club.joueurs.filter(j => j.nonConvoque === G.semaine - 1).sort((a, b) => a.moral - b.moral).slice(0, 1);
    for (const j of ecartes) messageBanque(G, j, 'nonConvoque', rng);
  }
  if (G.jour === 5) {
    const gr = fil(G, 'groupe', `Groupe ${club.nom}`, 'groupe');
    poster(G, gr, 'Momo', `Convocation demain ${pm.dom ? '13h30 au stade' : '12h45 au parking du club, on part en covoiturage'}. Pensez aux chaussettes cette fois 🙄`);
    const j = rng.pick(club.joueurs); poster(G, gr, j.prenom, rng.pick(['👍', 'Présent 💪', 'Ok coach !', 'Je prends les plots ⚽']));
  }
  // dans la semaine, au plus un autre message d'un joueur (un jour tiré au sort, du mardi au vendredi),
  // de préférence un joueur qui a une raison de parler ; jamais deux fois la même situation dans la semaine
  const t = etat(G);
  if (t.msgSemaine !== G.semaine) { t.msgSemaine = G.semaine; t.msgJour = 1 + Math.floor(rng.next() * 4); t.casVus = []; }
  if (G.jour === t.msgJour && S.peutDiscuter(G)) {
    const raisons = club.joueurs.map(j => ({ j, cas: S.raisonDeParler(G, j) })).filter(x => x.cas && x.cas !== 'nonConvoque' && !t.casVus.includes(x.cas));
    let j, cas;
    if (raisons.length && rng.chance(0.7)) ({ j, cas } = rng.pick(raisons));
    else { j = rng.pick(club.joueurs.filter(x => x.parle !== G.semaine)); cas = rng.pick(['retard', 'rumeur', 'libre'].filter(c => !t.casVus.includes(c))) || 'libre'; }
    if (j) { t.casVus.push(cas); messageBanque(G, j, cas === 'promesse' || cas === 'match' ? 'libre' : cas, rng); }
  }
  return nonLus(G) - avant;
}
const PERSO_MOMO = 'Momo, adjoint du coach, ancien joueur du club, fidèle, un peu bourru, parle foot simplement';
const PERSO_PRESIDENT = { staubin: 'Gérard Lemoine, président usé et attachant d\'un club centenaire menacé de disparaître', montclar: 'Victor Castagnac, président riche, mégalo et impatient', tilleuls: 'Nadia Ferrand, présidente chaleureuse d\'une équipe de copains' };
// message tiré de la banque (avec ses réponses) ; l'IA pourra le réécrire à l'ouverture
function messageBanque(G, j, cas, rng) {
  const f = filJoueur(G, j), sc = sceneJoueur(G, j, 'sms', rng, cas);
  const m = poster(G, f, 'eux', esc(sc.replique));
  m.attente = cas; f.rep = cas; f.ia = { jour: tampon(G), options: sc.options };
}
export function notifier(nb) {
  if (!nb) return;
  sfx.menu(); setTimeout(() => sfx.menu(), 140); buzz([40, 60, 40]);
  toast(`📱 ${nb} nouveau${nb > 1 ? 'x' : ''} message${nb > 1 ? 's' : ''}`, 2500);
  majBadge();
}

// ------------------------------------------------------------------ réponses du coach
// chaque réponse : { t: texte du coach, f: (G, j) => texte de la réponse du joueur ou null }
function reponses(G, f) {
  const club = S.monClub(G), j = f.jid ? club.joueurs.find(x => x.id === f.jid) : null;
  if (f.type === 'groupe') {
    if (etat(G).groupe === G.semaine) return [];
    return [
      { t: 'Gros match dimanche, tout le monde présent ! 💪', effet: () => { club.je = Math.min(100, club.je + 1); etat(G).groupe = G.semaine; return 'groupe'; } },
      { t: 'Merci pour l\'engagement cette semaine les gars 👏', effet: () => { for (const x of club.joueurs) if (x.moral <= 1) x.moral++; etat(G).groupe = G.semaine; return 'groupe'; } },
    ];
  }
  // sans IA : une seule réponse toute faite par jour (avant, le bouton revenait sans fin : bug vu par Fred le 14/12)
  if (f.type === 'staff') {
    if (f.staffRep === tampon(G) || f.msgs[f.msgs.length - 1]?.de === 'moi') return [];
    const fait = t => () => { f.staffRep = tampon(G); return t; };
    if (f.id === 'momo') return [{ t: 'Ça marche Momo, à tout à l\'heure 👍', effet: fait('Top coach 👌') }];
    if (f.id === 'president') return [{ t: 'Bien reçu président, on travaille.', effet: fait('Je l\'espère.') }];
    return [];
  }
  if (!j) return [];
  const parle = () => S.parler(G, j);
  const base = [];
  if (f.rep === 'nonConvoque') {
    base.push({ t: 'Continue à bosser, ta chance va venir. Je compte sur toi.', effet: () => (parle() ? 'Ok coach. Je vais te montrer 💪' : 'Ok…') });
    base.push({ t: 'C\'est un choix sportif. Montre-moi plus aux entraînements.', effet: () => { j.parle = G.semaine; return 'Reçu.'; } });
  } else if (f.rep === 'inquiet') {
    base.push({ t: 'Oui, tu seras titulaire dimanche.', effet: () => { const ok = S.promettre(G, j); return ok ? 'Merci coach !! Je vais tout donner 🙏' : 'Merci coach.'; }, note: 'Promesse : s\'il ne joue pas dimanche, son moral chutera.' });
    base.push({ t: 'Ça dépendra des entraînements. Montre-moi.', effet: () => { parle(); return 'Ok coach, je vais bosser 💪'; } });
  } else if (f.rep === 'fatigue') {
    base.push({ t: 'Repose-toi bien ce soir, on gère la charge.', effet: () => { parle(); return 'Merci coach, ça fait du bien de l\'entendre 🙏'; } });
    base.push({ t: 'Pas d\'excuse, on lâche rien !', effet: () => (j.moral > 0 && j.forme < 45 ? (j.moral--, 'Ok…') : 'Ok coach 😤') });
  } else if (f.rep === 'retard' || f.rep === 'rumeur' || f.rep === 'content') {
    base.push({ t: f.rep === 'rumeur' ? 'Merci pour l\'info, je regarde ça 👀' : 'Pas de souci, merci de prévenir 👍', effet: () => { parle(); return '👍'; } });
  }
  base.push({ t: 'Comment tu te sens ?', effet: () => { parle(); return `Forme ${j.forme >= 80 ? 'au top' : j.forme >= 60 ? 'correcte' : 'pas terrible'} (${Math.round(j.forme)} %), et le moral… ${MORAL[j.moral].toLowerCase()}.`; } });
  base.push({ t: 'Je compte sur toi dimanche 💪', effet: () => (parle() ? 'Merci coach, tu peux compter sur moi !' : 'Oui coach, tu me l\'as déjà dit 😄') });
  return base;
}

// ------------------------------------------------------------------ écrans
let vue = null, persistFn = () => {};
export function init({ persist }) {
  persistFn = persist;
  tap($('bTel'), () => { if (!C.busy && C.G) { sfx.menu(); ouvrir(); } });
  document.addEventListener('majhud', majBadge);
}
export function majBadge() { const n = nonLus(C.G), b = $('telBadge'); if (!b) return; b.textContent = n > 9 ? '9+' : n; b.classList.toggle('on', n > 0); }

function initiales(nom) { return nom.replace(/\(.*\)/, '').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase(); }
function avatar(f, club) {
  const c = f.type === 'groupe' ? club.c1 : f.id === 'momo' ? '#3a3a3a' : f.id === 'president' ? '#6a5a48' : '#4a6a8a';
  return `<span class="tav" style="background:${c}">${f.type === 'groupe' ? '⚽' : esc(initiales(f.nom))}</span>`;
}
export function ouvrir() { vue = null; liste(); majBranchee(); }
// une IA est-elle branchée ? Si oui, aucune réplique toute faite : tout ce que disent les joueurs vient de l'IA
let branchee = false;
function majBranchee() {
  return iaBranchee().then(v => { const ch = v !== branchee; branchee = v; if (ch && vue && vue !== 'liste' && vue !== 'contacts' && C.G?.tel?.fils[vue]) conversation(vue); return v; });
}
// préparation en arrière-plan (début de journée) : les messages des joueurs sont écrits avant que le coach ouvre le téléphone
export function preparer(G) {
  majBranchee().then(v => {
    if (!v || !G.tel) return;
    const club = S.monClub(G);
    for (const f of Object.values(G.tel.fils)) {
      if (f.type === 'staff') { lancerIAStaff(G, f); continue; }
      if (f.type !== 'joueur' || !f.msgs[f.msgs.length - 1]?.attente) continue;
      const j = club.joueurs.find(x => x.id === f.jid); if (j) lancerIA(G, f, j, false);
    }
  });
}

function liste() {
  const G = C.G, club = S.monClub(G);
  etat(G); fil(G, 'groupe', `Groupe ${club.nom}`, 'groupe'); fil(G, 'momo', 'Momo (adjoint)', 'staff');
  const fils = Object.values(G.tel.fils).sort((a, b) => b.maj - a.maj);
  const p = openPanel(`<div class="tel"><div class="thead">${portraitImg(G.coach, 'pport tmoi')}<b>Messages</b><small>${JOURS[G.jour]} · semaine ${G.semaine + 1}</small></div>
    <div class="tlist">${fils.map(f => { const m = f.msgs[f.msgs.length - 1];
      return `<button class="tfil" data-f="${esc(f.id)}">${avatar(f, club)}<span class="tn"><b>${esc(f.nom)}</b><small>${m ? (m.attente && iaActive() ? '💬 Nouveau message' : (m.de === 'moi' ? 'Toi : ' : f.type === 'groupe' ? esc(m.de) + ' : ' : '') + m.t.replace(/<[^>]+>/g, '')) : '<i>Pas encore de message</i>'}</small></span>${f.nonLu ? `<span class="tnl">${f.nonLu}</span>` : ''}</button>`; }).join('')}</div>
    <button class="btn small tnew" id="tNew">✎ Écrire à un joueur</button></div>`, { keep: vue === 'liste' });
  vue = 'liste';
  p.querySelectorAll('[data-f]').forEach(el => tap(el, () => { sfx.menu(); staffTente = new WeakSet(); conversation(el.dataset.f); }));
  tap(p.querySelector('#tNew'), () => { sfx.menu(); contacts(); });
}

function contacts() {
  const G = C.G, club = S.monClub(G);
  const p = openPanel(`<div class="tel"><div class="thead"><button class="tback" id="tBack">‹</button><b>Écrire à…</b></div><div class="tlist">${club.joueurs.map(j => `<button class="tfil" data-j="${esc(j.id)}"><span class="tav" style="background:#4a6a8a">${esc(initiales(nomJ(j)))}</span><span class="tn"><b>${esc(nomJ(j))}</b><small>${j.poste} · niveau ${j.niveau}${j.parle === G.semaine ? ' · déjà parlé cette semaine' : ''}</small></span></button>`).join('')}</div></div>`);
  vue = 'contacts';
  tap(p.querySelector('#tBack'), () => { sfx.menu(); liste(); });
  p.querySelectorAll('[data-j]').forEach(el => tap(el, () => { sfx.menu(); const j = club.joueurs.find(x => x.id === el.dataset.j); conversation(filJoueur(G, j).id); }));
}

// 1er appel : l'IA écrit le message du joueur et 3 réponses possibles du coach (une seule fois par message)
const enCours = new Set(); // conversations dont l'IA est en train d'écrire
function lancerIA(G, f, j, prioritaire = true) {
  const m = f.msgs[f.msgs.length - 1], cas = m?.attente || (f.rep ? null : 'initiative');
  if (!cas || enCours.has(f.id) || !iaActive()) return false;
  if (!prioritaire && f.iaErreur?.jour === tampon(G)) return false;
  if (cas === 'initiative' && j.parle === G.semaine) return false;
  enCours.add(f.id);
  if (branchee) { // saisie libre (Fred, 14/12) : un message du joueur, pas de réponses proposées
    if (cas === 'initiative') { enCours.delete(f.id); return false; }
    Parole.message(G, j, 'sms', cas, C.rng, { prioritaire }).then(r => {
      if (r) { m.t = esc(r.replique); m.ia = true; delete m.attente; f.ia = null; f.iaErreur = null; }
      else if (prioritaire) f.iaErreur = { jour: tampon(G), msg: IA.derniereErreur || 'pas de réponse' };
    }).finally(() => { enCours.delete(f.id); persistFn(); if (vue === f.id) conversation(f.id); });
    return true;
  }
  Parole.echange(G, j, 'sms', cas, C.rng, { prioritaire }).then(r => {
    if (r) {
      if (cas !== 'initiative') { m.t = esc(r.replique); m.ia = true; delete m.attente; }
      f.ia = { jour: tampon(G), options: r.options, ia: true, replique: cas !== 'initiative' ? r.replique : '' }; f.iaErreur = null;
    } else if (branchee) { if (prioritaire) f.iaErreur = { jour: tampon(G), msg: IA.derniereErreur || 'pas de réponse' }; }
    else { // pas d'IA : les répliques écrites
      if (m) delete m.attente;
      if (cas === 'initiative') f.ia = { jour: tampon(G), options: sceneJoueur(G, j, 'sms', C.rng, 'initiative').options };
    }
  }).finally(() => { enCours.delete(f.id); persistFn(); if (vue === f.id) conversation(f.id); });
  return true;
}
// 2e appel : la vraie réaction du joueur à la réponse choisie (rien n'est écrit d'avance)
let reacEnCours = null;
function lancerReaction(G, f, j) {
  if (!f.reac || reacEnCours === f.id) return;
  reacEnCours = f.id; const t0 = Date.now(), R = f.reac;
  Parole.reaction(G, j, 'sms', R.replique, R, C.rng).then(async l => {
    await new Promise(r => setTimeout(r, Math.max(0, 1200 - (Date.now() - t0)))); // le temps de taper
    if (l) {
      for (const x of l) poster(G, f, 'eux', esc(x), { lu: vue === f.id }).ia = true;
      Parole.souvenir(G, j, R.t, { joueur: R.replique, reaction: l.join(' ') });
      f.reac = null; f.reacErreur = null; sfx.menu();
    } else f.reacErreur = IA.derniereErreur || 'pas de réponse';
  }).finally(() => { reacEnCours = null; persistFn(true); majBadge(); if (vue === f.id) conversation(f.id); });
}

// ------------------------------------------------------------------ saisie libre (demande de Fred, 14/12)
// Avec une IA branchée, le coach écrit ce qu'il veut. Joueur : jusqu'à TOURS_MAX messages du coach = UNE discussion
// (comptée dans les 3 de la semaine) ; à chaque réponse, l'IA classe toute la discussion dans un effet fermé
// (encourager, promettre, recadrer, neutre) que le jeu applique. Momo et le président : sans effet, STAFF_MAX messages par jour.
export const TOURS_MAX = 3, STAFF_MAX = 3;
const discuOuverte = (G, f) => f.discu && f.discu.jour === tampon(G) ? f.discu : null;
function envoyerLibre(G, f, j, texte) {
  texte = texte.replace(/\s+/g, ' ').trim().slice(0, 240);
  if (!texte) return;
  sfx.menu();
  if (j) {
    let d = discuOuverte(G, f);
    if (!d) {
      const dernier = f.msgs[f.msgs.length - 1], echanges = [];
      if (dernier && dernier.de === 'eux' && dernier.s === G.semaine && !dernier.attente) echanges.push({ de: 'eux', t: dernier.t });
      d = f.discu = { jour: tampon(G), tours: 0, avant: Parole.etatAvant(j), echanges };
      S.compterDiscussion(G);
    }
    d.tours++; d.echanges.push({ de: 'moi', t: esc(texte) }); j.parle = G.semaine; f.rep = null;
  } else {
    if (f.staffDiscu?.jour !== tampon(G)) f.staffDiscu = { jour: tampon(G), tours: 0 };
    f.staffDiscu.tours++;
  }
  poster(G, f, 'moi', esc(texte));
  f.attenteRep = true; f.reacErreur = null;
  persistFn(true); document.dispatchEvent(new Event('majhud'));
  conversation(f.id);
}
let repEnCours = null;
function lancerReponseLibre(G, f, j) {
  if (!f.attenteRep || f.reacErreur || repEnCours === f.id) return;
  repEnCours = f.id; const t0 = Date.now(), d = j ? discuOuverte(G, f) : null;
  if (j && !d) { f.attenteRep = false; repEnCours = null; return; } // discussion d'un autre jour : abandonnée
  const appel = j ? Parole.repondre(G, j, 'sms', d.echanges, C.rng)
    : IA.repondreStaff(f.id === 'momo' ? PERSO_MOMO : PERSO_PRESIDENT[G.clubId], Parole.situation(G, C.rng),
      f.msgs.slice(-8).map(m => ({ de: m.de === 'moi' ? 'moi' : 'eux', t: Parole.brut(m.t) })));
  appel.then(async r => {
    await new Promise(ok => setTimeout(ok, Math.max(0, 1200 - (Date.now() - t0)))); // le temps de taper
    const lignes = j ? r?.reponse : r;
    if (!lignes) { f.reacErreur = IA.derniereErreur || 'pas de réponse'; return; }
    for (const x of lignes) { poster(G, f, 'eux', esc(x), { lu: vue === f.id }).ia = true; if (d) d.echanges.push({ de: 'eux', t: esc(x) }); }
    f.attenteRep = false; sfx.menu();
    if (j) {
      const bilan = Parole.effetDiscussion(G, j, d.avant, r.effet);
      Parole.souvenirDiscussion(G, j, d.echanges, d.souv); d.souv = true;
      if (bilan) setTimeout(() => toast(bilan, 2500), 300);
    }
  }).finally(() => { repEnCours = null; persistFn(true); majBadge(); document.dispatchEvent(new Event('majhud')); if (vue === f.id) conversation(f.id); });
}

// l'IA réécrit les messages du staff (Momo, président) à l'ouverture de la conversation ; sinon le texte écrit reste
let staffTente = new WeakSet(); // un essai par ouverture de la conversation (sinon, en cas d'échec, on relancerait sans fin)
function lancerIAStaff(G, f) {
  const m = [...f.msgs].reverse().find(x => x.staff);
  if (!m || m.staffFait || staffTente.has(m) || enCours.has(f.id) || !iaActive()) return false;
  staffTente.add(m); enCours.add(f.id); m.staffAttente = true;
  repliqueStaff(f.id, m.staff.perso, Parole.situation(G, C.rng), m.staff.consigne).then(l => { if (l) { m.t = esc(l.join(' ')); m.ia = true; m.staffFait = true; } })
    .finally(() => { delete m.staffAttente; enCours.delete(f.id); persistFn(); if (vue === f.id) conversation(f.id); });
  return true;
}

function conversation(id) {
  const G = C.G, club = S.monClub(G), f = G.tel.fils[id];
  if (f.type === 'staff') lancerIAStaff(G, f);
  if (f.nonLu) { f.nonLu = 0; persistFn(); majBadge(); }
  const j = f.jid ? club.joueurs.find(x => x.id === f.jid) : null;
  if (j && f.reac && !f.reacErreur) lancerReaction(G, f, j);
  if (j && f.ia && branchee) f.ia = null; // IA branchée : pas de réponses proposées, le coach écrit lui-même
  const enAttente = f.msgs[f.msgs.length - 1]?.attente, optionsDuJour = f.ia && f.ia.jour === tampon(G);
  const erreurIA = j && branchee && f.iaErreur?.jour === tampon(G) ? f.iaErreur.msg : null;
  let ecrit = !f.reac && !erreurIA && j && (enAttente || (!optionsDuJour && S.peutDiscuter(G) && j.parle !== G.semaine)) && (enCours.has(f.id) || lancerIA(G, f, j));
  // sans IA : options de la banque (message du matin) ou ouverture par le coach
  if (j && !ecrit && enAttente && !branchee) delete f.msgs[f.msgs.length - 1].attente;
  if (j && !ecrit && !branchee && !(f.ia && f.ia.jour === tampon(G)) && j.parle !== G.semaine && !f.rep && S.peutDiscuter(G)) f.ia = { jour: tampon(G), options: sceneJoueur(G, j, 'sms', C.rng, 'initiative').options };
  let reps = reponses(G, f);
  if ((j || f.type === 'staff') && branchee) reps = [];
  // saisie libre (IA branchée) : réponse en attente, ou zone de texte si le coach peut écrire
  if (branchee && (j || f.type === 'staff') && f.attenteRep && !f.reacErreur) lancerReponseLibre(G, f, j);
  const d = j ? discuOuverte(G, f) : null;
  let libre = null; // { place: texte du champ } ou { fin: raison }
  if (branchee && (j || f.type === 'staff') && !f.attenteRep && !f.reacErreur) {
    if (f.type === 'staff') libre = (f.staffDiscu?.jour === tampon(G) ? f.staffDiscu.tours : 0) < STAFF_MAX ? { place: `Écrire à ${f.id === 'momo' ? 'Momo' : 'ton président'}…` } : { fin: 'Assez parlé pour aujourd\'hui, on se reparle demain.' };
    else if (d) libre = d.tours < TOURS_MAX ? { place: `Répondre à ${j.prenom}…` } : { fin: `Discussion terminée pour cette semaine.` };
    else if (j.parle !== G.semaine && S.peutDiscuter(G)) libre = { place: `Écrire à ${j.prenom}…` };
    else libre = { fin: j.parle === G.semaine ? 'Vous vous êtes déjà parlé cette semaine.' : `Tes ${S.NB_DISCUSSIONS} discussions de la semaine sont faites. On en reparle la semaine prochaine.` };
  }
  if (j && f.ia && f.ia.jour === tampon(G)) reps = f.ia.options.map(o => ({ t: esc(o.t), ia: !!f.ia.ia, effet: () => {
    const bilan = Parole.appliquer(G, j, o.effet); if (bilan) setTimeout(() => toast(bilan, 2500), 300);
    if (f.ia.ia) { f.reac = { t: o.t, effet: o.effet, replique: f.ia.replique || '' }; f.reacErreur = null; f.ia = null; return 'reaction'; }
    Parole.souvenir(G, j, o.t); f.ia = null; return esc(o.reaction);
  } }));
  if (ecrit || f.reac || erreurIA || (branchee && (j || f.type === 'staff') && (f.attenteRep || f.reacErreur))) { reps = []; libre = null; }
  if (libre?.place) reps = [];
  // déjà parlé cette semaine, ou quota de discussions atteint : une simple réponse, sans effet
  else if (j && reps.length && (j.parle === G.semaine || !S.peutDiscuter(G)))
    reps = [{ t: 'On en reparle la semaine prochaine 👍', quota: true, note: j.parle === G.semaine ? 'Vous vous êtes déjà parlé cette semaine.' : `Tes ${S.NB_DISCUSSIONS} discussions de la semaine sont faites.`, effet: () => { f.ia = null; return 'Ça marche coach 👍'; } }];
  const tape = (j && (f.reac && !f.reacErreur || (ecrit && enAttente))) || (branchee && f.attenteRep && !f.reacErreur);
  const bulles = f.msgs.map((m, i) => {
    const prev = f.msgs[i - 1], jour = !prev || prev.s !== m.s || prev.j !== m.j ? `<div class="tday">${JOURS[m.j]} · sem. ${m.s + 1}</div>` : '';
    return `${jour}<div class="bul ${m.de === 'moi' ? 'moi' : 'eux'}">${f.type === 'groupe' && m.de !== 'moi' ? `<small>${esc(m.de)}</small>` : ''}${(m.attente && (ecrit || branchee)) || m.staffAttente ? '<span class="ecrit">…</span>' : m.t}${m.ia ? '<i class="bia" title="Écrit par l\'IA">✦</i>' : ''}</div>`;
  }).join('') + (tape && !enAttente ? '<div class="bul eux"><span class="ecrit">…</span></div>' : '') || '<p class="muted" style="text-align:center">Aucun message. Écris le premier !</p>';
  const erreur = f.reacErreur || erreurIA;
  const ancien = document.getElementById('tTxt'), brouillon = vue === id && ancien ? ancien.value : '', avaitFocus = ancien && document.activeElement === ancien;
  const qui = j ? j.prenom : f.id === 'momo' ? 'Momo' : 'Le président';
  const saisie = libre?.place ? `<form class="tsaisie" id="tForm" autocomplete="off"><input id="tTxt" type="text" maxlength="240" enterkeyhint="send" placeholder="${esc(libre.place)}"><button class="btn small" id="tEnv" type="submit">Envoyer</button></form>${j && !d ? `<p class="muted tnote">Une discussion compte dans tes ${S.NB_DISCUSSIONS} de la semaine (jusqu'à ${TOURS_MAX} messages).</p>` : ''}`
    : libre?.fin ? `<p class="muted">${libre.fin}</p>` : '';
  const p = openPanel(`<div class="tel"><div class="thead"><button class="tback" id="tBack">‹</button>${avatar(f, club)}<b>${esc(f.nom)}</b>${j ? '<button class="btn small tfiche" id="tFiche">Fiche</button>' : ''}</div>
    <div class="tmsgs" id="tMsgs">${bulles}</div>
    <div class="treps">${saisie}${erreur ? `<p class="muted">L'IA n'a pas répondu : ${esc(erreur)}</p><button class="trep" id="tRetry">↻ Réessayer</button>` : reps.length ? reps.map((r, i) => `<button class="trep" data-r="${i}">${r.t}${r.note ? `<small>${r.note}</small>` : ''}</button>`).join('') : saisie ? '' : `<p class="muted">${tape ? `${esc(qui)} écrit…` : ecrit ? 'Tu réfléchis à ce que tu vas lui écrire…' : f.type === 'groupe' ? 'Tu as déjà écrit au groupe cette semaine.' : '…'}</p>`}</div></div>`, { keep: vue === id });
  vue = id;
  const box = p.querySelector('#tMsgs'); box.scrollTop = box.scrollHeight;
  const fi = p.querySelector('#tFiche'); if (fi) tap(fi, () => ficheJoueur(j.id));
  tap(p.querySelector('#tBack'), () => { sfx.menu(); liste(); });
  const rt = p.querySelector('#tRetry');
  if (rt) tap(rt, () => { sfx.menu(); relancer(); f.reacErreur = null; f.iaErreur = null; conversation(id); });
  const form = p.querySelector('#tForm');
  if (form) {
    const inp = p.querySelector('#tTxt'); inp.value = brouillon; if (avaitFocus) inp.focus();
    form.addEventListener('submit', e => { e.preventDefault(); envoyerLibre(G, f, j, inp.value); });
  }
  p.querySelectorAll('[data-r]').forEach(el => tap(el, () => {
    const r = reps[+el.dataset.r]; sfx.menu();
    poster(G, f, 'moi', esc(r.t));
    f.rep = null;
    const rep = r.effet();
    if (j && !r.quota) { S.compterDiscussion(G); j.parle = G.semaine; }
    if (rep === 'groupe') {
      const qui = club.joueurs.slice().sort(() => Math.random() - 0.5).slice(0, 3);
      qui.forEach((j, i) => poster(G, f, j.prenom, ['🔥🔥', 'On est là coach 💪', 'Allez les gars !!', '👏👏', 'Présent !'][(i + G.semaine) % 5], { lu: true }));
    } else if (rep && rep !== 'reaction') { const mr = poster(G, f, 'eux', rep, { lu: true }); if (r.ia) mr.ia = true; }
    persistFn(true); document.dispatchEvent(new Event('majhud'));
    conversation(id);
  }));
}
