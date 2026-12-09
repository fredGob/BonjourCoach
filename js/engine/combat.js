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
const DEGATS = +env.BC_DEG || 0.34;  // échelle des dégâts (réglée avec tools/simule.mjs)
const EXPO = +env.BC_EXPO || 1.3;    // poids du niveau : rapport Attaque / Défense à cette puissance

// 4 attaques par style. p : puissance (dégâts) ; prec : précision ; effet : statut (crans de statistique, soin…)
export const ATTAQUES = {
  possession: [
    { id: 'uneDeux', nom: 'Une-deux', p: 40, prec: 1, desc: 'Jeu court, sûr.' },
    { id: 'entreLignes', nom: 'Jeu entre les lignes', p: 60, prec: 0.7, desc: 'La passe qui casse les lignes.' },
    { id: 'tourner', nom: 'Faire tourner', p: 0, prec: 1, effet: { cible: 'eux', vit: -1, def: -1 }, desc: 'Ils courent après le ballon : leur Vitesse et leur Défense baissent.' },
    { id: 'temporiser', nom: 'Temporiser', p: 0, prec: 1, effet: { soin: 15, cible: 'nous', def: 1 }, desc: 'On garde le ballon et on souffle : +15 PV et notre Défense monte.' },
  ],
  bloc: [
    { id: 'relance', nom: 'Relance longue', p: 40, prec: 1, desc: 'On se dégage proprement.' },
    { id: 'cpa', nom: 'Coup de pied arrêté', p: 60, prec: 0.7, desc: 'La combinaison travaillée à l\'entraînement.' },
    { id: 'compact', nom: 'Bloc compact', p: 0, prec: 1, effet: { cible: 'nous', def: 2 }, desc: 'On ferme tout : notre Défense monte de 2 crans.' },
    { id: 'casser', nom: 'Casser le rythme', p: 0, prec: 1, effet: { cible: 'eux', att: -1, vit: -1 }, desc: 'Fautes malines, jeu haché : leur Attaque et leur Vitesse baissent.' },
  ],
  direct: [
    { id: 'deuxieme', nom: 'Deuxième ballon', p: 40, prec: 1, desc: 'On gagne la seconde balle.' },
    { id: 'balLong', nom: 'Ballon long', p: 85, prec: 0.5, desc: 'Par-dessus tout le monde : très fort, mais raté une fois sur deux.' },
    { id: 'impact', nom: 'Impact physique', p: 0, prec: 1, effet: { cible: 'eux', def: -2 }, desc: 'On rentre dans les duels : leur Défense baisse de 2 crans.' },
    { id: 'jouerVite', nom: 'Jouer vite', p: 0, prec: 1, effet: { cible: 'nous', vit: 2 }, desc: 'Touches rapides, coups francs vite joués : notre Vitesse monte de 2 crans.' },
  ],
  contre: [
    { id: 'recup', nom: 'Récupération', p: 40, prec: 1, desc: 'On vole le ballon et on part.' },
    { id: 'eclair', nom: 'Contre éclair', p: 85, prec: 0.5, desc: 'Trois passes, but : très fort, mais raté une fois sur deux.' },
    { id: 'laisserVenir', nom: 'Laisser venir', p: 0, prec: 1, effet: { cible: 'nous', att: 2 }, desc: 'On attend le bon moment : notre Attaque monte de 2 crans.' },
    { id: 'repli', nom: 'Repli express', p: 0, prec: 1, effet: { cible: 'nous', def: 1, vit: 1 }, desc: 'Tout le monde derrière le ballon : notre Défense et notre Vitesse montent.' },
  ],
  pressing: [
    { id: 'pressing', nom: 'Pressing haut', p: 45, prec: 1, effet: { cible: 'eux', vit: -1, chance: 0.3 }, desc: 'On étouffe la relance. 30 % de chance de baisser leur Vitesse.' },
    { id: 'contrePressing', nom: 'Contre-pressing', p: 60, prec: 0.7, desc: 'Ballon perdu, ballon repris dans la foulée.' },
    { id: 'harceler', nom: 'Harceler', p: 0, prec: 1, effet: { cible: 'eux', att: -1, vit: -1 }, desc: 'Leur Attaque et leur Vitesse baissent.' },
    { id: 'intensite', nom: 'Intensité', p: 0, prec: 1, effet: { cible: 'nous', vit: 1, att: 1 }, desc: 'On accélère : notre Vitesse et notre Attaque montent.' },
  ],
};
export const CRAN_MAX = 3;           // une statistique monte ou baisse de 3 crans au plus
export const ORIENTATIONS = {
  offensif: { nom: 'Offensif', att: 0.1, def: -0.1 },
  equilibre: { nom: 'Équilibré', att: 0, def: 0 },
  defensif: { nom: 'Défensif', att: -0.1, def: 0.1 },
};
// formation : bonus / malus sur Attaque, Défense, Vitesse
export const FORM_BONUS = {
  '4-4-2': { att: 0, def: 0, vit: 0 },
  '4-3-3': { att: 0.06, def: -0.04, vit: 0.02 },
  '4-5-1': { att: -0.05, def: 0.04, vit: 0 },
  '3-5-2': { att: 0.04, def: -0.06, vit: 0.03 },
  '5-3-2': { att: -0.06, def: 0.08, vit: -0.03 },
};

export function joueur(side, id) { return side.club.joueurs.find(j => j.id === id); }
const moy = a => a.reduce((s, x) => s + x, 0) / (a.length || 1);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// statistiques d'une équipe à partir de ses 11 titulaires ; détail des bonus pour l'affichage
export function statsEquipe(side) {
  const notes = side.onze.map(o => { const j = joueur(side, o.id); return { o, q: qualites(j), hp: j.poste === o.poste ? 1 : 0.85, j }; });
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

// side = { club, onze, style, formation, orientation, maitrise, je, banc, ia }
export function creerMatch(dom, ext, rng) {
  const M = { rng, t: 0, mitemps: 1, score: [0, 0], events: [], sides: [dom, ext], stats: {}, fini: false, changements: [0, 0], ko: [0, 0] };
  for (const s of M.sides) for (const o of s.onze) M.stats[o.id] = { buts: 0, passes: 0, arrets: 0, entre: 0, sorti: null };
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
export function secondePeriode(M) { M.mitemps = 2; nouveauCombat(M); }
export const minute = M => Math.min(90, (M.mitemps - 1) * 45 + Math.round(45 * (M.t + 0.5) / TOURS));
const CRAN = +env.BC_CRAN || 0.15; // un cran = ±15 % sur la statistique (3 crans : ×1,45)
const cran = n => n >= 0 ? 1 + CRAN * n : 1 / (1 + CRAN * -n);
export const statEffective = (M, k, s) => M.st[k][s] * cran(M.crans[k][s]);

const EFF = +env.BC_EFF || 1.15;   // super efficace ×1,15 contre un style battu
const EFF_PEU = +env.BC_EFFP || 0.87; // peu efficace : −13 % de dégâts
export function efficacite(styleAtt, styleDef) { const d = duel(styleAtt, styleDef); return d > 0 ? EFF : d < 0 ? EFF_PEU : 1; }
export const attaquesDe = side => ATTAQUES[side.style];
// dégâts moyens d'une attaque (sans hasard ni précision)
export function degatsMoyens(M, k, a) {
  if (!a.p) return 0;
  const s = M.sides[k], adv = M.sides[1 - k];
  const ratio = statEffective(M, k, 'att') / statEffective(M, 1 - k, 'def');
  const mai = 0.9 + 0.3 * (s.maitrise?.[s.style] || 0) / 100;
  return DEGATS * a.p * Math.pow(ratio, EXPO) * efficacite(s.style, adv.style) * mai * (1 + 0.06 * (s.je || 0) / 100);
}
// qui joue en premier ce tour : la plus rapide (à égalité, au hasard)
export function premier(M) {
  const v0 = statEffective(M, 0, 'vit'), v1 = statEffective(M, 1, 'vit');
  return v0 === v1 ? (M.rng.chance(0.5) ? 0 : 1) : v0 > v1 ? 0 : 1;
}

// joue un tour complet : choix = [id attaque équipe 0, id attaque équipe 1]. Renvoie la liste des événements.
export function jouerTour(M, choix) {
  if (M.fini) throw new Error('match fini');
  const out = [], ordre = premier(M) === 0 ? [0, 1] : [1, 0];
  out.push({ type: 'premier', k: ordre[0] });
  for (const k of ordre) {
    const a = attaquesDe(M.sides[k]).find(x => x.id === choix[k]) || attaquesDe(M.sides[k])[0];
    agir(M, k, a, out);
  }
  M.t++;
  if (M.mitemps === 2 && M.t >= TOURS) M.fini = true;
  M.events.push(...out);
  return out;
}
function agir(M, k, a, out) {
  const rng = M.rng, d = 1 - k, min = minute(M);
  const ev = { type: 'attaque', k, id: a.id, nom: a.nom, min };
  out.push(ev);
  if (!rng.chance(a.prec)) { ev.rate = true; return; }
  if (a.p) {
    ev.genie = rng.chance(0.08);                    // éclair de génie : dégâts ×1,5
    const dg = Math.min(50, Math.max(1, Math.round(degatsMoyens(M, k, a) * (0.85 + 0.3 * rng.next()) * (ev.genie ? 1.5 : 1)))); // au plus une demi-jauge par coup
    ev.degats = dg; ev.eff = efficacite(M.sides[k].style, M.sides[d].style);
    M.pv[d] = Math.max(0, M.pv[d] - dg);
    if (M.pv[d] === 0) but(M, k, min, out);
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
  const tid = rng.weighted(s.onze.map(o => [o.id, (poids[o.poste] || 0.3) * Math.pow(qualites(joueur(s, o.id)).finition / 70, 2)]));
  const pid = rng.chance(0.75) ? rng.weighted(s.onze.filter(o => o.id !== tid).map(o => [o.id, { ATT: 2, MIL: 3.5, DEF: 1, GB: 0.1 }[o.poste] || 0.3])) : null;
  M.score[k]++; M.stats[tid].buts++; if (pid) M.stats[pid].passes++;
  M.ko[1 - k]++; M.pv[1 - k] = PV_MAX;
  out.push({ type: 'but', k, min, tid, pid });
}

export function remplacer(M, k, sortId, entreId) {
  const s = M.sides[k], o = s.onze.find(x => x.id === sortId);
  if (!o || M.changements[k] >= 3) return false;
  o.id = entreId; s.banc = s.banc.filter(x => x !== entreId);
  M.stats[entreId] = { buts: 0, passes: 0, arrets: 0, entre: minute(M), sorti: null };
  if (M.stats[sortId]) M.stats[sortId].sorti = minute(M);
  M.changements[k]++;
  M.st[k] = statsEquipe(s);
  return true;
}

// coach automatique : la meilleure attaque attendue, avec les statuts quand ils valent le coup
export function choixIA(M, k, humeur = 0.25) {
  const rng = M.rng, s = M.sides[k], cr = M.crans[k], ca = M.crans[1 - k], restants = TOURS - M.t;
  let best = null;
  for (const a of attaquesDe(s)) {
    let v = a.prec * degatsMoyens(M, k, a);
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
