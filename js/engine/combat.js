// Match façon combat de dresseurs, version « barre d'xG » (v0.23, idée de Fred) — aucun affichage ici, voir js/ui/match-ui.js.
//
// 1. Les 11 titulaires donnent à l'équipe ses statistiques : Attaque, Défense, Vitesse (qualités des joueurs et postes).
//    La formation, le réglage offensif / défensif et le moral ajoutent des bonus ou des malus.
// 2. Le style de l'équipe est son « élément » : il fixe ses 4 attaques et son efficacité contre le style adverse
//    (cycle des 5 styles : chacun bat les deux suivants). La maîtrise travaillée à l'entraînement renforce les attaques.
// 3. Le match : 2 mi-temps de TOURS tours de 5 minutes (+ temps additionnel). À chaque tour, chaque coach choisit
//    une attaque ; l'équipe la plus rapide agit la première.
// 4. Chaque équipe a une jauge « Chance de marquer » (M.xg) : la chance de but de sa prochaine frappe (plafond XG_MAX).
//    Trois familles d'attaques : Construction (notre chance monte), Défense (la leur baisse), Finition (la nôtre monte un peu,
//    puis on frappe). Une frappe ratée ne fait PAS retomber la jauge (choix de Fred) ; après un but, la jauge du
//    buteur revient à sa base (fixée par l'orientation), celle de l'adversaire reste telle quelle (choix de Fred). Une attaque ratée lance un contre (+CONTRE adverse).
import { STYLES, duel } from './tactique.js';
import { qualites } from './qualites.js';

export const TOURS = 9;              // 9 tours de 5 minutes par mi-temps
export const XG_MAX = +(globalThis.process?.env?.BC_XGMAX) || 1;   // plafond de la chance de marquer : 100 % (choix de Fred)
const env = globalThis.process?.env || {};
const GAIN = +env.BC_GAIN || 1;     // échelle des variations d'xG (réglée avec tools/simule.mjs)
const EXPO = +env.BC_EXPO || 1.3;    // poids du niveau : rapport Attaque / Défense à cette puissance
const CONTRE = +env.BC_CONTRE || 0.08; // xG offert à l'adversaire par une attaque ratée

// 4 attaques par style. fam : construction | finition | defense ; nous / eux : variation des barres d'xG si l'attaque réussit ;
// prec : précision ; vit : crans de Vitesse ; souffle : souffle rendu aux joueurs
export const FAMILLES = { construction: 'Construction', finition: 'Finition', defense: 'Défense' };
export const ATTAQUES = {
  possession: [
    { id: 'uneDeux', nom: 'Une-deux', fam: 'construction', nous: 0.10, eux: 0, prec: 0.85, desc: 'Jeu court, sûr : notre chance de marquer monte sans rien offrir.' },
    { id: 'tourner', nom: 'Faire tourner', fam: 'construction', nous: 0.08, eux: -0.04, prec: 0.9, desc: 'Ils courent après le ballon : notre chance monte, la leur baisse.' },
    { id: 'temporiser', nom: 'Temporiser', fam: 'defense', nous: 0, eux: -0.10, prec: 0.9, souffle: 8, desc: 'On garde le ballon et on souffle : leur chance baisse, on récupère.' },
    { id: 'entreLignes', nom: 'Jeu entre les lignes', fam: 'finition', nous: 0, eux: 0, prec: 0.85, desc: 'La passe qui casse les lignes, puis la frappe.' },
  ],
  bloc: [
    { id: 'compact', nom: 'Bloc compact', fam: 'defense', nous: -0.03, eux: -0.15, prec: 0.9, desc: 'On ferme tout : leur chance baisse beaucoup, la nôtre un peu.' },
    { id: 'casser', nom: 'Casser le rythme', fam: 'defense', nous: 0, eux: -0.10, prec: 0.85, desc: 'Fautes malines, jeu haché : leur chance baisse.' },
    { id: 'relance', nom: 'Relance longue', fam: 'construction', nous: 0.10, eux: -0.03, prec: 0.8, desc: 'On se dégage proprement et on remonte le bloc.' },
    { id: 'cpa', nom: 'Coup de pied arrêté', fam: 'finition', nous: 0, eux: 0, prec: 0.7, desc: 'La combinaison travaillée à l\'entraînement, puis la frappe.' },
  ],
  direct: [
    { id: 'deuxieme', nom: 'Deuxième ballon', fam: 'construction', nous: 0.12, eux: 0.03, prec: 0.8, desc: 'On gagne la seconde balle.' },
    { id: 'jouerVite', nom: 'Jouer vite', fam: 'construction', nous: 0.18, eux: 0.05, prec: 0.65, vit: 1, desc: 'Touches rapides : notre chance monte fort, la leur un peu ; notre Vitesse monte.' },
    { id: 'impact', nom: 'Impact physique', fam: 'defense', nous: 0.03, eux: -0.10, prec: 0.8, desc: 'On rentre dans les duels : leur chance baisse.' },
    { id: 'balLong', nom: 'Ballon long', fam: 'finition', nous: 0, eux: 0, prec: 0.6, desc: 'Par-dessus tout le monde, puis la frappe : souvent raté.' },
  ],
  contre: [
    { id: 'laisserVenir', nom: 'Laisser venir', fam: 'construction', nous: 0.15, eux: 0.08, prec: 0.85, desc: 'On les attire pour mieux partir : notre chance monte, la leur aussi.' },
    { id: 'recup', nom: 'Récupération', fam: 'construction', nous: 0.10, eux: -0.05, prec: 0.8, desc: 'On vole le ballon : notre chance monte, la leur baisse.' },
    { id: 'repli', nom: 'Repli express', fam: 'defense', nous: -0.05, eux: -0.15, prec: 0.9, desc: 'Tout le monde derrière le ballon : leur chance baisse beaucoup.' },
    { id: 'eclair', nom: 'Contre éclair', fam: 'finition', nous: 0, eux: 0, prec: 0.6, desc: 'Trois passes, frappe : souvent raté.' },
  ],
  pressing: [
    { id: 'pressing', nom: 'Pressing haut', fam: 'construction', nous: 0.18, eux: 0.05, prec: 0.65, desc: 'On étouffe la relance : notre chance monte fort, mais on s\'expose (moins si on maîtrise le pressing).' },
    { id: 'intensite', nom: 'Intensité', fam: 'construction', nous: 0.12, eux: 0.02, prec: 0.8, vit: 1, desc: 'On accélère : notre chance et notre Vitesse montent. Ça fatigue.' },
    { id: 'harceler', nom: 'Harceler', fam: 'defense', nous: 0.02, eux: -0.12, prec: 0.8, desc: 'Leur chance baisse. Ça fatigue.' },
    { id: 'contrePressing', nom: 'Contre-pressing', fam: 'finition', nous: 0, eux: 0, prec: 0.75, desc: 'Ballon perdu, ballon repris, frappe.' },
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
// cohérence d'un style avec l'effectif : talent moyen de ses attaques offensives
export function coherence(side, style = side.style) {
  return moy(ATTAQUES[style].filter(a => TALENT[a.id]).map(a => talent(side, a)));
}

// side = { club, onze, style, formation, orientation, maitrise, je, banc, ia }
export function creerMatch(dom, ext, rng) {
  const M = { rng, t: 0, mitemps: 1, score: [0, 0], events: [], sides: [dom, ext], stats: {}, fini: false, changements: [0, 0], tirs: [0, 0], xgTotal: [0, 0], courbe: [] };
  M.souffle = {};
  for (const s of M.sides) for (const o of s.onze) { M.stats[o.id] = { buts: 0, passes: 0, arrets: 0, entre: 0, sorti: null }; M.souffle[o.id] = 100; }
  nouvellePeriode(M);
  return M;
}
// base d'xG : là où repart la barre après une frappe (et au coup d'envoi). L'orientation d'une équipe fixe sa base
// et touche aussi celle de l'adversaire (offensif : on laisse de l'espace derrière ; défensif : on en laisse moins).
export const BASES = { offensif: { nous: 0.08, eux: 0.02 }, equilibre: { nous: 0.06, eux: 0 }, defensif: { nous: 0.04, eux: -0.02 } };
export function baseXg(M, k) {
  const o = BASES[M.sides[k].orientation] || BASES.equilibre, a = BASES[M.sides[1 - k].orientation] || BASES.equilibre;
  return clamp(o.nous + a.eux, 0.01, 0.2);
}
// début d'une période (coup d'envoi ou mi-temps) : barres à la base, crans à zéro
function nouvellePeriode(M) {
  M.st = M.sides.map(statsEquipe);
  M.xg = [baseXg(M, 0), baseXg(M, 1)];
  M.crans = [{ att: 0, def: 0, vit: 0 }, { att: 0, def: 0, vit: 0 }];
  M.t = 0;
  M.courbe?.push({ min: (M.mitemps - 1) * 45, xg: [...M.xg] });   // évolution des jauges, pour l'écran de stats
}
export const estMiTemps = M => M.mitemps === 1 && M.t >= TOURS;
export function secondePeriode(M) {
  M.mitemps = 2; for (const id in M.souffle) M.souffle[id] = Math.min(100, M.souffle[id] + RECUP_MT);
  nouvellePeriode(M);
}
// l'orientation peut changer à la mi-temps : les bases suivent
export function majBases(M) { M.st = M.sides.map(statsEquipe); }
// souffle de l'équipe (0-100) : moyenne des 11 sur le terrain
const RECUP_MT = 12;                 // souffle récupéré à la mi-temps
export const souffle = (M, k) => moy(M.sides[k].onze.map(o => M.souffle[o.id] ?? 100));
// réussite d'une attaque : sa précision, abaissée par la fatigue (à 50 de souffle : −20 %)
const FATIGUE = +env.BC_FAT || 0.4;
export const reussite = (M, k, a) => clamp(a.prec + duelReussite(M, k, a) , 0.2, 1) * (1 - FATIGUE * (1 - souffle(M, k) / 100));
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
// « On pousse » : seulement dans les 2 derniers tours du match, pour l'équipe qui ne gagne pas.
// Tout le monde monte : la frappe part à coup sûr, quel que soit l'xG ; mais derrière, leur xG monte aussi.
export const POUSSE = { id: 'onPousse', nom: 'On pousse !', fam: 'finition', nous: 0.10, eux: 0.10, prec: 1, sur: true, tout: true, desc: 'Tout le monde monte : la frappe part à coup sûr, quel que soit l\'xG. Mais leur chance de marquer monte aussi.' };
export const TALENT = {
  onPousse: { l: ['ATT', 'MIL'], q: ['finition', 'appels', 'sang_froid'] },
  tourner: { l: ['MIL', 'DEF'], q: ['passe', 'prise_de_balle', 'sang_froid'] },
  laisserVenir: { l: ['DEF', 'MIL'], q: ['placement', 'anticipation'] },
  jouerVite: { l: ['MIL', 'ATT'], q: ['vitesse', 'passe'] },
  intensite: { l: ['MIL', 'ATT'], q: ['volume_de_course', 'endurance'] },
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
  onPousse: { l: ['DEF', 'GB'], q: ['placement', 'sang_froid'] },
  tourner: { l: ['ATT', 'MIL'], q: ['volume_de_course', 'agressivite'] },
  laisserVenir: { l: ['ATT', 'MIL'], q: ['vision', 'passe'] },
  jouerVite: { l: ['MIL'], q: ['anticipation', 'placement'] },
  intensite: { l: ['MIL'], q: ['sang_froid', 'prise_de_balle'] },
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

export const minute = M => M.mitemps === 2 && M.t >= TOURS ? 90 + 2 * (M.t - TOURS + 1) : (M.mitemps - 1) * 45 + 5 * Math.min(TOURS, M.t + 1);
// fin du match : TOURS + temps additionnel (0 à 2 tours, tiré à la 90e)
export const toursMatch = M => TOURS + (M.add || 0);
// « On pousse » possible ? 2 derniers tours (temps additionnel compris), équipe qui ne gagne pas
export const toutPossible = (M, k) => M.mitemps === 2 && !M.pousse?.[k] && (M.add == null ? M.t >= TOURS - 2 : M.t >= toursMatch(M) - 2) && M.score[k] <= M.score[1 - k];
export const attaquesDispo = (M, k) => toutPossible(M, k) ? [...ATTAQUES[M.sides[k].style], POUSSE] : ATTAQUES[M.sides[k].style];
const CRAN = +env.BC_CRAN || 0.15; // un cran = ±15 % sur la statistique (3 crans : ×1,45)
const cran = n => n >= 0 ? 1 + CRAN * n : 1 / (1 + CRAN * -n);
export const statEffective = (M, k, s) => M.st[k][s] * cran(M.crans[k][s]);

const EFF = +env.BC_EFF || 1.2;    // super efficace ×1,2 contre un style battu
const EFF_PEU = +env.BC_EFFP || 0.83; // peu efficace : −17 %
export function efficacite(styleAtt, styleDef) { const d = duel(styleAtt, styleDef); return d > 0 ? EFF : d < 0 ? EFF_PEU : 1; }
export const attaquesDe = side => ATTAQUES[side.style];
// force d'une attaque : notre Attaque (mêlée au talent des joueurs concernés) contre leur Défense — ou, pour une attaque
// défensive, notre Défense contre leur Attaque —, style, maîtrise, vidéo, jeu d'équipe
export function force(M, k, a) {
  const s = M.sides[k], adv = M.sides[1 - k];
  let ratio;
  if (a.fam === 'defense') ratio = statEffective(M, k, 'def') / statEffective(M, 1 - k, 'att');
  else { const tal = talent(s, a), att = tal == null ? statEffective(M, k, 'att') : 0.5 * M.st[k].att + 0.5 * tal; ratio = att / statEffective(M, 1 - k, 'def'); }
  const mai = 0.95 + 0.2 * (s.maitrise?.[s.style] || 0) / 100;   // maîtrise du style : ×0,95 à ×1,15
  const eff = efficacite(s.style, adv.style), video = s.video && eff > 1 ? 1.08 : 1;
  return Math.pow(ratio, EXPO) * eff * video * mai * (1 + 0.06 * (s.je || 0) / 100);
}
// variation moyenne des deux barres si l'attaque réussit : [notre xG, leur xG]
export function variation(M, k, a) {
  const f = force(M, k, a), s = M.sides[k];
  const nous = a.nous > 0 ? a.nous * f * GAIN * (s.handicap || 1) : a.nous * GAIN;   // handicap : coach adverse moins efficace selon la difficulté          // ce qu'on construit dépend de notre force ; un repli coûte toujours pareil
  let eux = a.eux < 0 ? a.eux * f * GAIN : a.eux * GAIN / f;             // on fait baisser leur xG selon notre force ; on s'expose moins si on est fort
  if (a.id === 'pressing' && a.eux > 0) eux *= 1 - 0.6 * (s.maitrise?.pressing || 0) / 100;   // pressing bien maîtrisé : moins d'espace dans le dos
  return [nous, eux];
}
// qui joue en premier ce tour : la plus rapide (à égalité, au hasard)
export function premier(M) {
  const v0 = statEffective(M, 0, 'vit'), v1 = statEffective(M, 1, 'vit');
  return v0 === v1 ? (M.rng.chance(0.5) ? 0 : 1) : v0 > v1 ? 0 : 1;
}
// éclair de génie : de temps en temps, une attaque réussie construit deux fois plus. 10 % à force égale, de 5 à 20 %
export function chanceCritique(M, k) { return clamp(0.10 * Math.pow(statEffective(M, k, 'att') / statEffective(M, 1 - k, 'def'), 2), 0.05, 0.2); }
// frappe : chance de but = xG, ajustée par nos finisseurs contre leur gardien (±20 % au plus)
const FINISSEURS = { l: ['ATT', 'MIL'], q: ['finition', 'sang_froid'] }, GARDIEN = { l: ['GB'], q: ['reflexes', 'mains', 'placement'] };
export function chanceBut(M, k) {
  const f = (groupe(M.sides[k], FINISSEURS) - reference('fin', FINISSEURS)) - (groupe(M.sides[1 - k], GARDIEN) - reference('gb', GARDIEN));
  return clamp(M.xg[k] * (1 + clamp(f * 0.008, -0.2, 0.2)), 0.01, 1);
}
// joue un tour complet : choix = [id attaque équipe 0, id attaque équipe 1]. Renvoie la liste des événements.
export function jouerTour(M, choix) {
  if (M.fini) throw new Error('match fini');
  for (const k of [0, 1]) if (M.sides[k].ia) changementsIA(M, k);
  const out = [], ordre = premier(M) === 0 ? [0, 1] : [1, 0];
  out.push({ type: 'premier', k: ordre[0] });
  ordre.forEach((k, i) => {
    const a = attaquesDispo(M, k).find(x => x.id === choix[k]) || attaquesDe(M.sides[k])[0];
    agir(M, k, a, out);
    M.courbe?.push({ min: (M.mitemps - 1) * 45 + 5 * M.t + 2.5 * (i + 1), xg: [...M.xg] });
  });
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
const RELANCE = +env.BC_RELANCE || 0.08;
const bouge = (M, k, dx) => { M.xg[k] = clamp(M.xg[k] + dx, 0, XG_MAX); };
function agir(M, k, a, out) {
  const rng = M.rng, d = 1 - k, min = minute(M);
  const ev = { type: 'attaque', k, id: a.id, nom: a.nom, fam: a.fam, min, tout: !!a.tout, av: [...M.xg] };
  out.push(ev);
  if (a.tout) { M.pousse = M.pousse || [false, false]; M.pousse[k] = true; }   // « On pousse » : une fois par match
  const ok = a.sur || rng.chance(reussite(M, k, a));   // « On pousse » : la frappe part quoi qu'il arrive
  fatiguer(M, k, a);
  if (!ok) { ev.rate = true; bouge(M, d, CONTRE); ev.ap = [...M.xg]; return; }   // ballon perdu : ils partent en contre
  let [dn, de] = variation(M, k, a);
  ev.eff = efficacite(M.sides[k].style, M.sides[d].style);
  if (dn > 0 && rng.chance(chanceCritique(M, k))) { ev.genie = true; dn *= 2; }
  bouge(M, k, dn * (0.85 + 0.3 * rng.next())); bouge(M, d, de * (0.85 + 0.3 * rng.next()));
  if (a.souffle) for (const o of M.sides[k].onze) M.souffle[o.id] = Math.min(100, (M.souffle[o.id] ?? 100) + a.souffle);
  if (a.vit) { const av = M.crans[k].vit; M.crans[k].vit = clamp(av + a.vit, -CRAN_MAX, CRAN_MAX); if (M.crans[k].vit !== av) out.push({ type: 'cran', k, stat: 'vit', de: M.crans[k].vit - av }); }
  ev.ap = [...M.xg];
  if (a.fam === 'finition') frapper(M, k, min, ev, out);
}
// frappe de l'équipe k avec son xG du moment ; la barre repart ensuite de sa base
function frapper(M, k, min, ev, out) {
  const s = M.sides[k], rng = M.rng, d = 1 - k;
  const poids = { ATT: 5, MIL: 2.2, DEF: 0.6, GB: 0 };
  const tid = rng.weighted(s.onze.map(o => [o.id, (poids[o.poste] || 0.3) * Math.pow(qc(joueur(s, o.id)).finition / 70, 2)]));
  const xg = M.xg[k], p = chanceBut(M, k), marque = rng.chance(p);
  ev.tir = true; ev.ko = marque; ev.xg = xg; ev.tid = tid;
  M.tirs[k]++; M.xgTotal[k] += xg;
  if (marque) {
    M.xg[k] = baseXg(M, k);   // après un but, seule la jauge du buteur repart de sa base ; celle de l'adversaire ne bouge pas (choix de Fred)
    const pid = rng.chance(0.75) ? rng.weighted(s.onze.filter(o => o.id !== tid).map(o => [o.id, { ATT: 2, MIL: 3.5, DEF: 1, GB: 0.1 }[o.poste] || 0.3])) : null;
    M.score[k]++; M.stats[tid].buts++; if (pid) M.stats[pid].passes++;
    out.push({ type: 'but', k, min, tid, pid, xg, add: M.mitemps === 2 && M.t >= TOURS });
  } else {
    bouge(M, d, RELANCE);   // frappe ratée : notre chance reste, mais ils relancent vite (leur chance monte)
    const gb = M.sides[d].onze.find(o => o.poste === 'GB');
    if (gb && rng.chance(0.6)) { M.stats[gb.id].arrets++; out.push({ type: 'arret', k, min, tid, xg }); }
    else out.push({ type: 'manque', k, min, tid, xg });
  }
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
// coach automatique : on construit, on défend quand leur barre devient dangereuse, et on frappe quand la nôtre est assez haute
export function choixIA(M, k, humeur = 0.25) {
  const rng = M.rng;
  if (M.sides[k].erreur && rng.chance(M.sides[k].erreur)) { const l = attaquesDispo(M, k).filter(a => !a.tout); return l[Math.floor(rng.next() * l.length)].id; }   // coach moins malin : un choix au hasard
  const d = 1 - k, dispo = attaquesDispo(M, k), fin = M.mitemps === 2 && M.t >= toursMatch(M) - 2;
  const val = a => { const [dn, de] = variation(M, k, a), r = reussite(M, k, a); return r * (dn - de) - (1 - r) * CONTRE; };
  const famille = f => dispo.filter(a => a.fam === f && !a.tout);
  const meilleure = l => l.reduce((b, a) => { const v = val(a) * (1 + humeur * (rng.next() * 2 - 1)); return !b || v > b.v ? { a, v } : b; }, null)?.a;
  if (M.score[k] < M.score[d] && fin && dispo.some(a => a.tout)) return POUSSE.id;
  const seuil = baseXg(M, k) + SEUIL_IA * (0.6 + 0.8 * rng.next());
  // finir le tour sans frapper serait du gâchis : en fin de mi-temps, on frappe plus facilement
  const derniers = M.t >= (M.mitemps === 2 ? toursMatch(M) : TOURS) - 1;
  if (M.xg[d] >= 0.25 && rng.chance(0.55)) return (meilleure(famille('defense')) || meilleure(famille('construction'))).id;
  if (M.xg[k] >= seuil || (derniers && M.xg[k] > baseXg(M, k)) ) return (meilleure(famille('finition')) || dispo[0]).id;
  return (meilleure(famille('construction')) || dispo[0]).id;
}
const SEUIL_IA = +env.BC_SEUIL || 0.12;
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

