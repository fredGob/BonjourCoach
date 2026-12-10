// Match façon combat de dresseurs : L'ÉQUIPE est le Pokémon (aucun affichage ici, voir js/ui/match-ui.js).
//
// 1. Les 11 titulaires donnent à l'équipe ses statistiques : Attaque, Défense, Vitesse (à partir des qualités des joueurs
//    et de leur poste). La formation, le réglage offensif / défensif et le moral ajoutent des bonus ou des malus.
// 2. Le style de l'équipe est son « élément » : il fixe ses 4 attaques et son efficacité contre le style adverse
//    (cycle des 5 styles : chacun bat les deux suivants). La maîtrise travaillée à l'entraînement renforce les attaques.
// 3. Le match se joue en 2 combats, un par mi-temps, de TOURS tours. À chaque tour, chaque coach choisit une attaque ;
//    l'équipe la plus rapide agit la première.
// 4. Chaque équipe a une jauge de vie (PV). Une équipe mise KO encaisse un but, puis sa jauge revient à fond.
//    À la mi-temps, nouveau combat : jauges pleines, effets remis à zéro.
import { STYLES, duel } from './tactique.js';
import { qualites } from './qualites.js';

export const TOURS = 8;              // tours par mi-temps (à affiner avec Fred)
export const PV_MAX = 100;
const env = globalThis.process?.env || {};
const DEGATS = +env.BC_DEG || 0.24;
const PLAFOND = +env.BC_PLAF || 25;   // dégâts maximum d'un coup  // échelle des dégâts (réglée avec tools/simule.mjs)
const EXPO = +env.BC_EXPO || 1.3;    // poids du niveau : rapport Attaque / Défense à cette puissance

// 4 attaques par style. p : puissance (dégâts) ; prec : précision ; effet : statut (crans de statistique, soin…)
export const ATTAQUES = {
  possession: [
    { id: 'uneDeux', nom: 'Une-deux', p: 45, prec: 1, desc: 'Jeu court, sûr.' },
    { id: 'entreLignes', nom: 'Jeu entre les lignes', p: 55, prec: 0.8, desc: 'La passe qui casse les lignes.' },
    { id: 'tourner', nom: 'Faire tourner', p: 0, prec: 0.9, effet: { cible: 'eux', vit: -1, def: -1 }, desc: 'Ils courent après le ballon : leur Vitesse et leur Défense baissent.' },
    { id: 'temporiser', nom: 'Temporiser', p: 0, prec: 0.9, effet: { soin: 15, cible: 'nous', def: 1 }, desc: 'On garde le ballon et on souffle : +15 PV et notre Défense monte.' },
  ],
  bloc: [
    { id: 'relance', nom: 'Relance longue', p: 45, prec: 1, desc: 'On se dégage proprement.' },
    { id: 'cpa', nom: 'Coup de pied arrêté', p: 55, prec: 0.8, desc: 'La combinaison travaillée à l\'entraînement.' },
    { id: 'compact', nom: 'Bloc compact', p: 0, prec: 0.9, effet: { cible: 'nous', def: 2 }, desc: 'On ferme tout : notre Défense monte de 2 crans.' },
    { id: 'casser', nom: 'Casser le rythme', p: 0, prec: 0.9, effet: { cible: 'eux', att: -1, vit: -1 }, desc: 'Fautes malines, jeu haché : leur Attaque et leur Vitesse baissent.' },
  ],
  direct: [
    { id: 'deuxieme', nom: 'Deuxième ballon', p: 45, prec: 1, desc: 'On gagne la seconde balle.' },
    { id: 'balLong', nom: 'Ballon long', p: 65, prec: 0.6, desc: 'Par-dessus tout le monde : plus fort, mais plus souvent raté.' },
    { id: 'impact', nom: 'Impact physique', p: 0, prec: 0.9, effet: { cible: 'eux', def: -2 }, desc: 'On rentre dans les duels : leur Défense baisse de 2 crans.' },
    { id: 'jouerVite', nom: 'Jouer vite', p: 0, prec: 0.9, effet: { cible: 'nous', vit: 2 }, desc: 'Touches rapides, coups francs vite joués : notre Vitesse monte de 2 crans.' },
  ],
  contre: [
    { id: 'recup', nom: 'Récupération', p: 45, prec: 1, desc: 'On vole le ballon et on part.' },
    { id: 'eclair', nom: 'Contre éclair', p: 65, prec: 0.6, desc: 'Trois passes, but : plus fort, mais plus souvent raté.' },
    { id: 'laisserVenir', nom: 'Laisser venir', p: 0, prec: 0.9, effet: { cible: 'nous', att: 2 }, desc: 'On attend le bon moment : notre Attaque monte de 2 crans.' },
    { id: 'repli', nom: 'Repli express', p: 0, prec: 0.9, effet: { cible: 'nous', def: 1, vit: 1 }, desc: 'Tout le monde derrière le ballon : notre Défense et notre Vitesse montent.' },
  ],
  pressing: [
    { id: 'pressing', nom: 'Pressing haut', p: 45, prec: 1, effet: { cible: 'eux', vit: -1, chance: 0.3 }, desc: 'On étouffe la relance. 30 % de chance de baisser leur Vitesse.' },
    { id: 'contrePressing', nom: 'Contre-pressing', p: 55, prec: 0.8, desc: 'Ballon perdu, ballon repris dans la foulée.' },
    { id: 'harceler', nom: 'Harceler', p: 0, prec: 0.9, effet: { cible: 'eux', att: -1, vit: -1 }, desc: 'Leur Attaque et leur Vitesse baissent.' },
    { id: 'intensite', nom: 'Intensité', p: 0, prec: 0.9, effet: { cible: 'nous', vit: 1, att: 1 }, desc: 'On accélère : notre Vitesse et notre Attaque montent.' },
  ],
};
export const CRAN_MAX = 3;           // une statistique monte ou baisse de 3 crans au plus
export const ORIENTATIONS = {
  offensif: { nom: 'Offensif', att: 0.06, def: -0.06 },
  equilibre: { nom: 'Équilibré', att: 0, def: 0 },
  defensif: { nom: 'Défensif', att: -0.06, def: 0.06 },
};
// formation : bonus / malus sur Attaque, Défense, Vitesse
export const FORM_BONUS = {
  '4-4-2': { att: 0, def: 0, vit: 0 },
  '4-3-3': { att: 0.04, def: -0.03, vit: 0.02 },
  '4-5-1': { att: -0.03, def: 0.03, vit: 0 },
  '3-5-2': { att: 0.03, def: -0.04, vit: 0.02 },
  '5-3-2': { att: -0.04, def: 0.05, vit: -0.02 },
};

export function joueur(side, id) { return side.club.joueurs.find(j => j.id === id); }
// le combat compte les qualités sur l'échelle « professionnelle » (+25) : les notes affichées ont été abaissées pour le district,
// mais les rapports de force entre équipes restent ceux qui ont été équilibrés
const DECALE = 25;
function qc(j, coef = 1, sansEcole = false) { const q = qualites(j, coef, sansEcole), r = {}; for (const c in q) r[c] = q[c] + DECALE; return r; }
const moy = a => a.reduce((s, x) => s + x, 0) / (a.length || 1);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// statistiques d'une équipe à partir de ses 11 titulaires ; détail des bonus pour l'affichage
export function statsEquipe(side) {
  const notes = side.onze.map(o => { const j = joueur(side, o.id); return { o, q: qc(j, 1, true), hp: j.poste === o.poste ? 1 : 0.85, j }; });
  const de = (postes, cles) => moy(notes.filter(n => postes.includes(n.o.poste)).map(n => n.hp * moy(cles.map(c => n.q[c]))));
  const base = {
    att: 0.6 * de(['ATT'], ['finition', 'appels', 'dribble']) + 0.4 * de(['MIL'], ['passe', 'vision', 'frappe_de_loin']),
    def: 0.65 * de(['DEF'], ['tacle', 'placement', 'jeu_de_tete']) + 0.15 * de(['GB'], ['reflexes', 'mains']) + 0.2 * de(['MIL'], ['tacle', 'anticipation']),
    vit: de(['DEF', 'MIL', 'ATT'], ['vitesse', 'acceleration', 'endurance']),
  };
  const f = FORM_BONUS[side.formation] || FORM_BONUS['4-4-2'], o = ORIENTATIONS[side.orientation] || ORIENTATIONS.equilibre;
  const moral = moy(notes.map(n => n.j.moral)), bm = (moral - 2) * 0.04;
  const bonus = { att: f.att + o.att + bm, def: f.def + o.def + bm, vit: f.vit + bm };
  const st = {};
  for (const k of ['att', 'def', 'vit']) st[k] = Math.round(base[k] * (1 + bonus[k]));
  return { ...st, base, bonus, moral };
}

// moyenne de qualités des joueurs de certaines lignes
function groupe(side, G, ecole = true) {
  const v = side.onze.filter(o => G.l.includes(o.poste)).map(o => { const j = joueur(side, o.id), q = qc(j, 1, !ecole); return (j.poste === o.poste ? 1 : 0.85) * moy(G.q.map(c => q[c])); });
  return v.length ? moy(v) : 30;
}
// équipe neutre (niveau 50, sans école) : sert de référence pour retirer les écarts dus aux profils de poste
let NEUTRES = null;
function neutres() {
  if (NEUTRES) return NEUTRES;
  const postes = ['GB', 'DEF', 'DEF', 'DEF', 'DEF', 'MIL', 'MIL', 'MIL', 'MIL', 'ATT', 'ATT'];
  NEUTRES = [];
  for (let n = 0; n < 6; n++) { const js = postes.map((poste, i) => ({ id: `neutre-${n}-${i}`, poste, niveau: 52, forme: 100 })); NEUTRES.push({ club: { joueurs: js }, onze: js.map(j => ({ id: j.id, poste: j.poste })) }); }
  return NEUTRES;
}
const REF = new Map();
const reference = (cle, G) => { if (!REF.has(cle)) REF.set(cle, moy(neutres().map(sd => groupe(sd, G)))); return REF.get(cle); };
// bonus de réussite (en points de %) : notre talent pour l'attaque contre les qualités des défenseurs concernés
const DUEL_PENTE = +env.BC_DUEL || 0.005, DUEL_MAX = 0.15;
export function duelReussite(M, k, a) {
  const s = M.sides[k], adv = M.sides[1 - k];
  let ecart;
  if (TALENT[a.id] && DUEL[a.id]) ecart = (groupe(s, TALENT[a.id]) - reference('t' + a.id, TALENT[a.id])) - (groupe(adv, DUEL[a.id]) - reference('d' + a.id, DUEL[a.id]));
  else ecart = groupe(s, STATUT) - reference('statut', STATUT);
  return clamp(ecart * DUEL_PENTE, -DUEL_MAX, DUEL_MAX);
}
// talent d'une équipe pour une attaque (même échelle que l'Attaque) : moyenne des qualités utiles des joueurs des lignes concernées
export function talent(side, a) {
  const T = TALENT[a.id]; if (!T) return null;
  const v = side.onze.filter(o => T.l.includes(o.poste)).map(o => { const j = joueur(side, o.id), q = qc(j); return (j.poste === o.poste ? 1 : 0.85) * moy(T.q.map(c => q[c])); });
  return v.length ? moy(v) - (decalage()[a.id] || 0) : 50;
}
// les profils de poste rendent certaines attaques « naturellement » plus fortes (les milieux passent bien) :
// on retire cet écart, mesuré sur une équipe neutre, pour que seuls le talent et l'école du club comptent
let DECALAGE = null;
function decalage() {
  if (DECALAGE) return DECALAGE;
  const postes = ['GB', 'DEF', 'DEF', 'DEF', 'DEF', 'MIL', 'MIL', 'MIL', 'MIL', 'ATT', 'ATT'];
  const neutres = [];
  for (let n = 0; n < 6; n++) neutres.push(...postes.map((poste, i) => ({ id: `neutre-${n}-${i}`, poste, niveau: 50, forme: 100 })));
  const brut = {};
  for (const id in TALENT) {
    const v = [];
    for (let n = 0; n < 6; n++) {
      const js = neutres.slice(n * 11, n * 11 + 11), sd = { club: { joueurs: js }, onze: js.map(j => ({ id: j.id, poste: j.poste })) };
      v.push(moy(sd.onze.filter(o => TALENT[id].l.includes(o.poste)).map(o => { const q = qc(joueur(sd, o.id)); return moy(TALENT[id].q.map(c => q[c])); })));
    }
    brut[id] = moy(v);
  }
  const m = moy(Object.values(brut)), d = {};
  for (const id in brut) d[id] = brut[id] - m;
  return (DECALAGE = d);
}
// cohérence d'un style avec l'effectif : talent moyen de ses attaques qui font des dégâts
export function coherence(side, style = side.style) {
  return moy(ATTAQUES[style].filter(a => TALENT[a.id]).map(a => talent(side, a)));
}

// side = { club, onze, style, formation, orientation, maitrise, je, banc, ia }
export function creerMatch(dom, ext, rng) {
  const M = { rng, t: 0, mitemps: 1, score: [0, 0], events: [], sides: [dom, ext], stats: {}, fini: false, changements: [0, 0], ko: [0, 0] };
  M.souffle = {};
  for (const s of M.sides) for (const o of s.onze) { M.stats[o.id] = { buts: 0, passes: 0, arrets: 0, entre: 0, sorti: null }; M.souffle[o.id] = 100; }
  nouveauCombat(M);
  return M;
}
// début d'un combat (coup d'envoi ou mi-temps) : jauges pleines, crans à zéro
function nouveauCombat(M) {
  M.st = M.sides.map(statsEquipe);
  M.pv = [PV_MAX, PV_MAX];
  M.crans = [{ att: 0, def: 0, vit: 0 }, { att: 0, def: 0, vit: 0 }];
  M.t = 0;
}
export const estMiTemps = M => M.mitemps === 1 && M.t >= TOURS;
// seconde période : on garde les PV de la fin de la première (+RECUP_PV), les crans repartent de zéro
export const RECUP_PV = 12;
export function secondePeriode(M) {
  M.mitemps = 2; for (const id in M.souffle) M.souffle[id] = Math.min(100, M.souffle[id] + RECUP_MT);
  const pv = M.pv.map(v => Math.min(PV_MAX, v + RECUP_PV));
  nouveauCombat(M); M.pv = pv;
}
const RECUP_MT = 12;                 // souffle récupéré à la mi-temps
// souffle de l'équipe (0-100) : moyenne des 11 sur le terrain
export const souffle = (M, k) => moy(M.sides[k].onze.map(o => M.souffle[o.id] ?? 100));
// réussite d'une attaque : sa précision, abaissée par la fatigue (à 50 de souffle : −20 %)
const FATIGUE = +env.BC_FAT || 0.4;
export const reussite = (M, k, a) => clamp(a.prec + duelReussite(M, k, a) + (M.ouvert?.[k] ? 0.15 : 0), 0.2, 1) * (1 - FATIGUE * (1 - souffle(M, k) / 100));
// chaque attaque fatigue les 11 ; l'endurance limite la perte (endurance 70 sur l'échelle du combat : 75 % de PERTE par attaque)
function fatiguer(M, k, a) {
  const s = M.sides[k], c = COUT[a.id] ?? 1;
  for (const o of s.onze) {
    const end = qc(joueur(s, o.id)).endurance;
    M.souffle[o.id] = Math.max(0, (M.souffle[o.id] ?? 100) - PERTE * c * Math.max(0.3, 1.45 - end / 100));
  }
}
const PERTE = +env.BC_PERTE || 5;
// talent : qui fait l'attaque (lignes) et avec quelles qualités. La force d'une attaque mêle l'Attaque de l'équipe
// et le talent des joueurs concernés : une équipe de bons passeurs est forte en possession, des costauds de la tête au jeu direct.
// « Tout pour l'attaque » : seulement dans les 2 derniers tours du match, pour l'équipe qui ne gagne pas.
// Frappe fort, et peut finir directement au fond ; mais ensuite il y a de l'espace derrière (l'adversaire joue avec un gros bonus).
export const TOUT = { id: 'toutAttaque', nom: 'Tout pour l\'attaque', p: 70, prec: 0.7, tout: true, desc: 'Tout le monde monte : gros coup, une chance sur quatre de but direct. Mais derrière, c\'est ouvert.' };
export const TALENT = {
  toutAttaque: { l: ['ATT', 'MIL'], q: ['finition', 'appels', 'sang_froid'] },
  uneDeux: { l: ['MIL', 'ATT'], q: ['passe', 'prise_de_balle'] },
  entreLignes: { l: ['MIL', 'ATT'], q: ['vision', 'passe', 'appels'] },
  relance: { l: ['DEF', 'GB'], q: ['passe', 'sang_froid', 'placement'] },
  cpa: { l: ['DEF', 'ATT'], q: ['jeu_de_tete', 'placement'] },
  deuxieme: { l: ['MIL'], q: ['agressivite', 'anticipation'] },
  balLong: { l: ['ATT', 'DEF'], q: ['jeu_de_tete', 'appels'] },
  recup: { l: ['MIL', 'DEF'], q: ['tacle', 'anticipation'] },
  eclair: { l: ['ATT', 'MIL'], q: ['vitesse', 'acceleration', 'finition'] },
  pressing: { l: ['ATT', 'MIL'], q: ['volume_de_course', 'agressivite'] },
  contrePressing: { l: ['MIL', 'ATT'], q: ['anticipation', 'volume_de_course', 'tacle'] },
};
// duel : qui défend contre chaque attaque, avec quelles qualités (pour la réussite)
export const DUEL = {
  toutAttaque: { l: ['DEF', 'GB'], q: ['placement', 'sang_froid'] },
  uneDeux: { l: ['MIL'], q: ['tacle', 'anticipation'] },
  entreLignes: { l: ['DEF', 'MIL'], q: ['placement', 'anticipation'] },
  relance: { l: ['ATT', 'MIL'], q: ['volume_de_course', 'agressivite'] },
  cpa: { l: ['DEF', 'GB'], q: ['jeu_de_tete', 'placement'] },
  deuxieme: { l: ['MIL'], q: ['agressivite', 'anticipation'] },
  balLong: { l: ['DEF'], q: ['jeu_de_tete', 'placement'] },
  recup: { l: ['MIL'], q: ['prise_de_balle', 'sang_froid'] },
  eclair: { l: ['DEF'], q: ['vitesse', 'placement'] },
  pressing: { l: ['DEF', 'GB'], q: ['sang_froid', 'passe'] },
  contrePressing: { l: ['MIL'], q: ['sang_froid', 'prise_de_balle'] },
};
// les attaques de statut réussissent selon la lucidité et la vision de l'équipe (milieux et défenseurs)
const STATUT = { l: ['MIL', 'DEF'], q: ['lucidite', 'vision'] };
// fatigue : ce que coûte une attaque en souffle (1 = normal) ; les styles qui courent beaucoup coûtent plus
const COUT = { pressing: 1.5, harceler: 1.5, intensite: 1.6, contrePressing: 1.3, jouerVite: 1.3, eclair: 1.2, temporiser: 0.3, compact: 0.6, laisserVenir: 0.6 };

export const minute = M => M.mitemps === 2 && M.t >= TOURS ? 90 + 2 * (M.t - TOURS + 1) : Math.min(90, (M.mitemps - 1) * 45 + Math.round(45 * (M.t + 0.5) / TOURS));
// fin du match : TOURS + temps additionnel (0 à 2 tours, tiré à la 90e)
export const toursMatch = M => TOURS + (M.add || 0);
// « Tout pour l'attaque » possible ? 2 derniers tours (temps additionnel compris), équipe qui ne gagne pas
export const toutPossible = (M, k) => M.mitemps === 2 && (M.add == null ? M.t >= TOURS - 2 : M.t >= toursMatch(M) - 2) && M.score[k] <= M.score[1 - k];
export const attaquesDispo = (M, k) => toutPossible(M, k) ? [...ATTAQUES[M.sides[k].style], TOUT] : ATTAQUES[M.sides[k].style];
const CRAN = +env.BC_CRAN || 0.15; // un cran = ±15 % sur la statistique (3 crans : ×1,45)
const cran = n => n >= 0 ? 1 + CRAN * n : 1 / (1 + CRAN * -n);
export const statEffective = (M, k, s) => M.st[k][s] * cran(M.crans[k][s]);

const OUVERT = 1.5;                 // bonus de dégâts contre une équipe découverte
const EFF = +env.BC_EFF || 1.2;    // super efficace ×1,2 contre un style battu
const EFF_PEU = +env.BC_EFFP || 0.83; // peu efficace : −17 % de dégâts
export function efficacite(styleAtt, styleDef) { const d = duel(styleAtt, styleDef); return d > 0 ? EFF : d < 0 ? EFF_PEU : 1; }
export const attaquesDe = side => ATTAQUES[side.style];
// dégâts moyens d'une attaque (sans hasard ni précision)
export function degatsMoyens(M, k, a) {
  if (!a.p) return 0;
  const s = M.sides[k], adv = M.sides[1 - k];
  const tal = talent(s, a), att = tal == null ? statEffective(M, k, 'att') : (0.5 * M.st[k].att + 0.5 * tal) * cran(M.crans[k].att);
  const ratio = att / statEffective(M, 1 - k, 'def');
  const mai = 0.95 + 0.2 * (s.maitrise?.[s.style] || 0) / 100;   // maîtrise du style : ×0,95 à ×1,15
  const eff = efficacite(s.style, adv.style), video = s.video && eff > 1 ? 1.08 : 1; // vidéo de l'adversaire vue dans la semaine
  const ouvert = M.ouvert?.[k] ? OUVERT : 1;   // l'adversaire s'est découvert (« Tout pour l'attaque » raté)
  return DEGATS * a.p * Math.pow(ratio, EXPO) * eff * video * mai * ouvert * (1 + 0.06 * (s.je || 0) / 100);
}
// qui joue en premier ce tour : la plus rapide (à égalité, au hasard)
export function premier(M) {
  const v0 = statEffective(M, 0, 'vit'), v1 = statEffective(M, 1, 'vit');
  return v0 === v1 ? (M.rng.chance(0.5) ? 0 : 1) : v0 > v1 ? 0 : 1;
}

// coups critiques : 10 % à force égale, plus pour l'équipe qui domine (Attaque / Défense adverse), de 5 à 20 %
const CRIT = 1.4, PLAFOND_CRIT = 32;
export function chanceCritique(M, k) { return clamp(0.10 * Math.pow(statEffective(M, k, 'att') / statEffective(M, 1 - k, 'def'), 2), 0.05, 0.2); }
// occasion franche : une attaque réussie peut finir au fond même si la jauge n'est pas vide.
// ~6 %, plus si la jauge adverse est basse ou si nos joueurs gagnent leurs duels ; 25 % pour « Tout pour l'attaque »
const FRANCHE = +env.BC_FRANCHE || 0.015;
export function chanceFranche(M, k, a, ouvert = false) {
  if (a.tout) return 0.25;
  const base = FRANCHE + 0.04 * (1 - M.pv[1 - k] / PV_MAX) + 0.1 * duelReussite(M, k, a);
  return clamp(base * (ouvert ? 2 : 1), 0.01, ouvert ? 0.2 : 0.1);
}
// joue un tour complet : choix = [id attaque équipe 0, id attaque équipe 1]. Renvoie la liste des événements.
export function jouerTour(M, choix) {
  if (M.fini) throw new Error('match fini');
  for (const k of [0, 1]) if (M.sides[k].ia) changementsIA(M, k);
  const out = [], ordre = premier(M) === 0 ? [0, 1] : [1, 0];
  out.push({ type: 'premier', k: ordre[0] });
  for (const k of ordre) {
    if (M.fini) break;
    const a = attaquesDispo(M, k).find(x => x.id === choix[k]) || attaquesDe(M.sides[k])[0];
    agir(M, k, a, out);
  }
  M.t++;
  if (M.mitemps === 2 && M.t === TOURS && M.add == null) {
    // temps additionnel : 0, 1 ou 2 tours (un peu plus si beaucoup de changements)
    const chg = M.changements[0] + M.changements[1];
    M.add = M.rng.weighted([[0, 3], [1, 4], [2, 2 + (chg >= 4 ? 2 : 0)]]);
    out.push({ type: 'additionnel', tours: M.add, min: 2 * M.add });
  }
  if (M.mitemps === 2 && M.t >= toursMatch(M)) M.fini = true;
  M.events.push(...out);
  return out;
}
function agir(M, k, a, out) {
  const rng = M.rng, d = 1 - k, min = minute(M);
  const ev = { type: 'attaque', k, id: a.id, nom: a.nom, min, tout: !!a.tout };
  out.push(ev);
  const ok = rng.chance(reussite(M, k, a));
  fatiguer(M, k, a);
  const ouvert = M.ouvert?.[k]; if (M.ouvert) M.ouvert[k] = false;   // le bonus d'espace ne vaut que pour une attaque
  if (a.tout) { M.ouvert = M.ouvert || [false, false]; M.ouvert[d] = true; }   // tout le monde est monté : ça s'ouvre derrière
  if (!ok) { ev.rate = true; return; }
  if (a.p) {
    ev.genie = rng.chance(chanceCritique(M, k));   // coup critique (éclair de génie) : plus fréquent pour l'équipe la plus forte
    const dg = Math.min(ev.genie ? PLAFOND_CRIT : PLAFOND, Math.max(1, Math.round(degatsMoyens(M, k, a) * (0.85 + 0.3 * rng.next()) * (ev.genie ? CRIT : 1))));
    ev.degats = dg; ev.eff = efficacite(M.sides[k].style, M.sides[d].style);
    M.pv[d] = Math.max(0, M.pv[d] - dg);
    if (M.pv[d] === 0) but(M, k, min, out);
    else if (rng.chance(chanceFranche(M, k, a, ouvert))) { ev.franche = true; but(M, k, min, out); }   // occasion franche : ça rentre quand même
  }
  const e = a.effet;
  if (e && (!e.chance || rng.chance(e.chance))) {
    if (e.soin) { const av = M.pv[k]; M.pv[k] = Math.min(PV_MAX, M.pv[k] + e.soin); out.push({ type: 'soin', k, pv: M.pv[k] - av }); }
    const cible = e.cible === 'nous' ? k : d;
    for (const s of ['att', 'def', 'vit']) if (e[s]) {
      const av = M.crans[cible][s]; M.crans[cible][s] = clamp(av + e[s], -CRAN_MAX, CRAN_MAX);
      out.push({ type: 'cran', k: cible, stat: s, de: M.crans[cible][s] - av });
    }
  }
}
// KO : but de l'équipe k ; on choisit le buteur et le passeur, la jauge adverse revient à fond
function but(M, k, min, out) {
  const s = M.sides[k], rng = M.rng;
  const poids = { ATT: 5, MIL: 2.2, DEF: 0.6, GB: 0 };
  const tid = rng.weighted(s.onze.map(o => [o.id, (poids[o.poste] || 0.3) * Math.pow(qc(joueur(s, o.id)).finition / 70, 2)]));
  const pid = rng.chance(0.75) ? rng.weighted(s.onze.filter(o => o.id !== tid).map(o => [o.id, { ATT: 2, MIL: 3.5, DEF: 1, GB: 0.1 }[o.poste] || 0.3])) : null;
  M.score[k]++; M.stats[tid].buts++; if (pid) M.stats[pid].passes++;
  M.ko[1 - k]++; M.pv[1 - k] = PV_MAX;
  out.push({ type: 'but', k, min, tid, pid });
}

// coach automatique : fait sortir les plus fatigués (souffle sous le seuil) pour un remplaçant du même poste
export function changementsIA(M, k, seuil = 55) {
  const s = M.sides[k];
  const fatigues = s.onze.filter(o => o.poste !== 'GB' && (M.souffle[o.id] ?? 100) < seuil).sort((x, y) => M.souffle[x.id] - M.souffle[y.id]);
  for (const o of fatigues) {
    if (M.changements[k] >= 3) break;
    const rempl = s.banc.find(id => joueur(s, id).poste === o.poste) || s.banc.find(id => joueur(s, id).poste !== 'GB');
    if (rempl) remplacer(M, k, o.id, rempl);
  }
}
export function remplacer(M, k, sortId, entreId) {
  const s = M.sides[k], o = s.onze.find(x => x.id === sortId);
  if (!o || M.changements[k] >= 3) return false;
  o.id = entreId; s.banc = s.banc.filter(x => x !== entreId);
  M.stats[entreId] = { buts: 0, passes: 0, arrets: 0, entre: minute(M), sorti: null };
  M.souffle[entreId] = 100;
  if (M.stats[sortId]) M.stats[sortId].sorti = minute(M);
  M.changements[k]++;
  M.st[k] = statsEquipe(s);
  return true;
}

// coach automatique : la meilleure attaque attendue, avec les statuts quand ils valent le coup
export function choixIA(M, k, humeur = 0.25) {
  const rng = M.rng, s = M.sides[k], cr = M.crans[k], ca = M.crans[1 - k], restants = TOURS - M.t;
  let best = null;
  for (const a of attaquesDispo(M, k)) {
    let v = reussite(M, k, a) * degatsMoyens(M, k, a);
    if (a.p) v += reussite(M, k, a) * chanceFranche(M, k, a) * M.pv[1 - k];   // valeur d'un but direct
    if (a.tout) v += M.score[k] < M.score[1 - k] ? 25 : -40;             // mené : on tente le tout pour le tout ; à égalité, rarement
    if (a.p && v >= M.pv[1 - k]) v += 30;                        // il peut finir : on tente
    const e = a.effet;
    if (e) {
      const ch = e.chance || 1, reste = Math.min(1, restants / 4), dmgRef = degatsMoyens(M, k, attaquesDe(s)[0]);
      // un cran vaut environ 25 % de dégâts en plus (ou en moins) pour le reste du combat
      const val = (x, cranActuel, monte) => { if (!x) return 0; const utile = monte ? cranActuel < CRAN_MAX : cranActuel > -CRAN_MAX; return utile ? Math.abs(x) * 0.25 * dmgRef * Math.min(3, restants) * 0.6 : 0; };
      if (e.soin) v += Math.min(e.soin, PV_MAX - M.pv[k]) * 0.5;
      if (e.cible === 'nous') v += ch * reste * (val(e.att, cr.att, true) + val(e.def, cr.def, true) + 0.6 * val(e.vit, cr.vit, true));
      else if (e.cible === 'eux') v += ch * reste * (val(e.att, ca.att, false) + val(e.def, ca.def, false) + 0.6 * val(e.vit, ca.vit, false));
    }
    v *= 1 + humeur * (rng.next() * 2 - 1);
    if (!best || v > best.v) best = { id: a.id, v };
  }
  return best.id;
}
export function tourIA(M) { return jouerTour(M, [choixIA(M, 0), choixIA(M, 1)]); }

// match complet entre deux coachs automatiques (autres matchs de la journée, tests, équilibrage)
export function simulerMatch(dom, ext, rng, auMiTemps = null) { return finirMatch(creerMatch(dom, ext, rng), auMiTemps); }
export function finirMatch(M, auMiTemps = null) {
  while (!M.fini) {
    if (estMiTemps(M)) { if (auMiTemps) auMiTemps(M); secondePeriode(M); }
    for (const k of [0, 1]) changementsIA(M, k);
    tourIA(M);
  }
  return M;
}

// notes de 3 à 10 : résultat, buts, passes décisives, buts encaissés pour la défense, niveau, un peu de hasard
export function noter(M, rng) {
  const notes = {};
  M.sides.forEach((s, k) => {
    const diff = M.score[k] - M.score[1 - k], enc = M.score[1 - k];
    for (const id of Object.keys(M.stats)) {
      const j = joueur(s, id); if (!j) continue;
      const st = M.stats[id], poste = s.onze.find(x => x.id === id)?.poste || j.poste;
      let n = 6 + clamp(diff * 0.45, -1.2, 1.2) + st.buts * 1.1 + st.passes * 0.6;
      if (poste === 'GB') n += -enc * 0.35 + (enc === 0 ? 0.7 : 0);
      if (poste === 'DEF') n += -enc * 0.25 + (enc === 0 ? 0.5 : 0);
      n += (j.niveau - 48) / 25 + (rng.next() - 0.5) * 1.2;
      notes[id] = Math.max(3, Math.min(10, Math.round(n * 2) / 2));
    }
  });
  return notes;
}

export function phraseStyle(monStyle, sonStyle) {
  const d = duel(monStyle, sonStyle);
  if (d > 0) return { ton: 'bon', txt: `Votre ${STYLES[monStyle].nom} est super efficace contre leur ${STYLES[sonStyle].nom} !` };
  if (d < 0) return { ton: 'mauvais', txt: `Leur ${STYLES[sonStyle].nom} est super efficace contre votre ${STYLES[monStyle].nom}…` };
  return { ton: 'neutre', txt: `Même style des deux côtés : ${STYLES[monStyle].nom}. Le niveau fera la différence.` };
}
