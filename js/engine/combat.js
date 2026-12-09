// Match au tour par tour, façon combat de dresseurs : coach contre coach (aucun affichage ici, voir js/ui/match-ui.js).
//
// 1. Chaque équipe défend trois JAUGES (comme des PV) : l'Axe, les Côtés, le Jeu aérien. Elles partent à 100.
// 2. À son tour, un coach choisit UN joueur et UNE de ses actions. Les actions « dégâts » font baisser une jauge adverse,
//    les actions « statut » préparent (fatiguer l'adversaire, souffler, ouvrir un côté, gêner sa relance).
// 3. Une jauge qui tombe à 0, c'est une occasion : duel tireur contre gardien. Puis la défense se replace (jauge à 100).
// 4. Chaque action a un TYPE (un des 5 styles). Contre le style de l'équipe qui défend : super efficace (×1,5),
//    peu efficace (×0,6) ou normal. Une action du style de son équipe, bien maîtrisé à l'entraînement, frappe plus fort.
// 5. Le NIVEAU pèse plus que tout : les dégâts suivent les qualités du joueur face à celles des défenseurs.
// 6. Chaque joueur a COUPS actions par mi-temps (comme des PP). TOURS actions par équipe et par mi-temps, en alternance.
//    Si aucune jauge ne casse, ça finit 0-0.
import { STYLES, duel, forceEquipe } from './tactique.js';
import { qualites } from './qualites.js';

export const TOURS = 6;            // actions par équipe et par mi-temps
export const COUPS = 2;            // actions par joueur et par mi-temps
export const JAUGE_MAX = 100;
export const NB_TOURS = 4 * TOURS; // tours du match (les deux équipes)
export const JAUGES = { axe: 'Axe', cotes: 'Côtés', air: 'Jeu aérien' };
const env = globalThis.process?.env || {};
const EXPO = +env.BC_EXPO || 1.0;          // poids du niveau (rapport attaque / défense, à la puissance EXPO)
const EXPO_PREC = +env.BC_EP || 0.4, EXPO_TIR = +env.BC_ET || 1.0;
const PUISSANCE = +env.BC_PUIS || 0.65;    // échelle des dégâts (réglée avec tools/simule.mjs : ~2,6 buts par match)

// p : puissance (dégâts de base) ; prec : réussite de base ; q : qualités du joueur qui comptent
export const ACTIONS = {
  uneDeux: { nom: 'Une-deux', type: 'possession', cible: 'axe', p: 30, prec: 0.84, q: ['passe', 'prise_de_balle'], desc: 'Jeu court dans l\'axe, sûr.' },
  conserver: { nom: 'Conservation', type: 'possession', statut: 'fatigue', prec: 0.92, q: ['passe', 'lucidite'], desc: 'On fait tourner : l\'adversaire s\'épuise et défend moins bien.' },
  renversement: { nom: 'Changement d\'aile', type: 'possession', statut: 'ouvre', prec: 0.88, q: ['vision', 'passe'], desc: 'Ouvre le jeu : la prochaine attaque côté ou aérienne frappe ×1,6.' },
  percee: { nom: 'Percée côté', type: 'contre', cible: 'cotes', p: 34, prec: 0.76, q: ['vitesse', 'dribble'], desc: 'Débordement dans le couloir.' },
  profondeur: { nom: 'Appel en profondeur', type: 'contre', cible: 'axe', p: 44, prec: 0.58, q: ['appels', 'acceleration'], desc: 'Dans le dos de la défense : fort, mais risqué.' },
  centre: { nom: 'Centre', type: 'direct', cible: 'air', p: 32, prec: 0.78, q: ['passe', 'vision'], desc: 'Ballon dans la surface.' },
  balLong: { nom: 'Ballon long', type: 'direct', cible: 'air', p: 42, prec: 0.58, q: ['passe', 'jeu_de_tete'], desc: 'Par-dessus tout le monde : fort, mais risqué.' },
  frappe: { nom: 'Frappe de loin', type: 'direct', statut: 'tir', prec: 1, q: ['frappe_de_loin', 'sang_froid'], desc: 'Tenter sa chance directement. Rarement but.' },
  cpa: { nom: 'Coup de pied arrêté', type: 'bloc', cible: 'air', p: 28, prec: 0.86, q: ['jeu_de_tete', 'passe'], desc: 'Coup franc ou corner travaillé.' },
  temporiser: { nom: 'Temporiser', type: 'bloc', statut: 'souffle', prec: 1, q: ['lucidite', 'placement'], desc: 'On souffle (+15) et on se regroupe : leur prochaine attaque −30 %.' },
  pressing: { nom: 'Pressing', type: 'pressing', cible: 'axe', p: 20, prec: 0.72, statut: 'gene', q: ['volume_de_course', 'agressivite'], desc: 'Récupérer haut : petits dégâts et leur prochaine action ratera plus. Coûte du souffle, risque de carton.' },
};
// actions de base par poste, puis une action « signature » tirée des qualités du joueur
const BASE = { DEF: ['balLong', 'temporiser'], MIL: ['uneDeux', 'conserver'], ATT: ['profondeur', 'pressing'], GB: [] };
const SIGNATURE = {
  DEF: { percee: ['vitesse', 'acceleration'], cpa: ['jeu_de_tete', 'jeu_de_tete'], pressing: ['agressivite', 'volume_de_course'] },
  MIL: { renversement: ['vision', 'vision'], frappe: ['frappe_de_loin', 'frappe_de_loin'], pressing: ['volume_de_course', 'agressivite'], centre: ['passe', 'vision'], percee: ['vitesse', 'dribble'] },
  ATT: { percee: ['vitesse', 'dribble'], frappe: ['frappe_de_loin', 'finition'], cpa: ['jeu_de_tete', 'jeu_de_tete'], centre: ['passe', 'dribble'] },
};

export function joueur(side, id) { return side.club.joueurs.find(j => j.id === id); }
export const minute = t => t < 2 * TOURS ? Math.round(3 + 42 * t / (2 * TOURS)) : Math.round(48 + 42 * (t - 2 * TOURS) / (2 * TOURS));
export const tourDe = M => M.fini ? null : ((M.t % (2 * TOURS)) % 2 === 0 ? (M.t < 2 * TOURS ? 0 : 1) : (M.t < 2 * TOURS ? 1 : 0));
export const estMiTemps = M => M.t === 2 * TOURS && !M.mt && M.fin > 2 * TOURS;

// side = { club, onze:[{id,poste}], style, curseurs, formation, maitrise, je, banc:[ids], ia }
// periodes : 2 pour un vrai match, 1 pour un match d'entraînement
export function creerMatch(dom, ext, rng, periodes = 2) {
  const M = { rng, t: 0, fin: periodes * 2 * TOURS, score: [0, 0], events: [], sides: [dom, ext], stats: {}, fini: false, mt: false, q: {},
    jauges: [{ axe: 100, cotes: 100, air: 100 }, { axe: 100, cotes: 100, air: 100 }],
    etat: [{ souffle: 100 }, { souffle: 100 }], coups: {}, poss: [0, 0], changements: [0, 0] };
  for (const s of M.sides) for (const o of s.onze) { M.stats[o.id] = stat(0); M.coups[o.id] = COUPS; }
  return M;
}
const stat = entre => ({ buts: 0, passes: 0, arrets: 0, entre, sorti: null, ok: 0, rate: 0, jaunes: 0, rouge: false });

// qualités d'un joueur pour ce match (mises en cache)
function Q(M, j) { return M.q[j.id] || (M.q[j.id] = qualites(j)); }
const moyenne = a => a.reduce((s, x) => s + x, 0) / (a.length || 1);

// actions d'un joueur (2 de base + 1 signature, toujours les mêmes pour lui)
export function actionsDe(j, q = qualites(j)) {
  const base = BASE[j.poste] || [], sig = SIGNATURE[j.poste];
  if (!sig) return base;
  const best = Object.entries(sig).filter(([a]) => !base.includes(a)).map(([a, [x, y]]) => [a, q[x] + q[y]]).sort((a, b) => b[1] - a[1])[0];
  return best ? [...base, best[0]] : base;
}
// le poste où il joue aujourd'hui (un joueur hors poste garde ses actions mais rend moins)
const posteDe = (side, id) => side.onze.find(o => o.id === id)?.poste;

// valeur défensive d'une équipe sur une jauge (moyenne pondérée des qualités utiles)
const DEFENSE = {
  axe: { DEF: [['placement', 'tacle'], 3], MIL: [['tacle', 'anticipation'], 1], GB: [['placement', 'placement'], 1] },
  cotes: { DEF: [['vitesse', 'tacle'], 3], MIL: [['volume_de_course', 'tacle'], 1] },
  air: { DEF: [['jeu_de_tete', 'placement'], 3], GB: [['mains', 'placement'], 1], MIL: [['jeu_de_tete', 'jeu_de_tete'], 0.5] },
};
function defense(M, k, jauge) {
  const s = M.sides[k], D = DEFENSE[jauge]; let tot = 0, w = 0;
  for (const o of s.onze) {
    const r = D[o.poste]; if (!r) continue;
    const j = joueur(s, o.id), q = Q(M, j), hp = j.poste === o.poste ? 1 : 0.85;
    tot += r[1] * hp * moyenne(r[0].map(x => q[x])); w += r[1];
  }
  return w ? tot / w * (s.onze.length < 11 ? 0.94 : 1) : 40;      // à dix, on défend moins bien
}
function gardien(M, k) { const s = M.sides[k], o = s.onze.find(x => x.poste === 'GB'); return o ? joueur(s, o.id) : null; }

// bonus d'équipe hors style : jeu d'équipe, curseurs bien réglés, formation, moral (mêmes règles que la force d'équipe)
function coef(M, k) {
  const s = M.sides[k];
  const r = forceEquipe({ onze: s.onze.map(o => ({ j: joueur(s, o.id), poste: o.poste })), style: s.style, curseurs: s.curseurs, formation: s.formation, maitrise: s.maitrise, jeuEquipe: s.je, adverse: null });
  return 1 + r.total;
}
// efficacité d'un type contre le style de l'équipe qui défend
export function efficacite(type, styleDefense) { const d = duel(type, styleDefense); return d > 0 ? 1.5 : d < 0 ? 0.6 : 1; }
// maîtrise : une action du style de l'équipe frappe ×1,15 à ×1,45 selon la maîtrise travaillée à l'entraînement ;
// une action d'un autre style, ×0,9 à ×1,1
const STAB = +env.BC_STAB || 0.15;
function maitrise(side, type) {
  const m = (side.maitrise?.[type] || 0) / 100;
  return side.style === type ? 1 + STAB + 0.3 * m : 0.9 + 0.2 * m;
}

// prévision d'une action (sans hasard) : réussite, dégâts moyens, efficacité
export function prevoir(M, k, id, act) {
  const A = ACTIONS[act], s = M.sides[k], adv = M.sides[1 - k], j = joueur(s, id), q = Q(M, j);
  const hp = posteDe(s, id) === j.poste ? 1 : 0.85, att = moyenne(A.q.map(x => q[x])) * hp;
  const eff = efficacite(A.type, adv.style), mai = maitrise(s, A.type), et = M.etat[k], ea = M.etat[1 - k];
  const souffle = 0.82 + 0.18 * et.souffle / 100;
  let prec = A.prec, dmg = 0, ratio = 1;
  if (A.cible) {
    ratio = att / defense(M, 1 - k, A.cible);
    prec = A.prec * Math.pow(ratio, EXPO_PREC) * souffle * (0.94 + 0.08 * s.je / 100) * (et.gene ? 0.7 : 1);
    dmg = PUISSANCE * A.p * Math.pow(ratio, EXPO) * eff * mai * coef(M, k) * (1 + 0.5 * (1 - ea.souffle / 100)) * (ea.compact ? 0.7 : 1)
      * (et.ouvre && A.cible !== 'axe' ? 1.6 : 1);
  } else if (A.statut === 'tir') {
    const gb = gardien(M, 1 - k), r = att / (gb ? Q(M, gb).reflexes : 40);
    prec = Math.max(0.03, Math.min(0.25, 0.1 * Math.pow(r, 2.5) * eff * mai * (et.gene ? 0.7 : 1)));
  } else prec = Math.min(0.97, A.prec * (et.gene ? 0.75 : 1) * Math.pow(att / 70, 0.3));
  return { prec: Math.max(0.12, Math.min(0.96, prec)), dmg, eff, ratio };
}

// liste des joueurs de l'équipe k et de leurs actions, avec les coups qu'il leur reste
export function choixPossibles(M, k) {
  const s = M.sides[k];
  return s.onze.filter(o => o.poste !== 'GB').map(o => {
    const j = joueur(s, o.id);
    return { id: o.id, j, poste: o.poste, coups: M.coups[o.id] ?? 0, actions: actionsDe(j, Q(M, j)) };
  });
}

function choisirTireur(M, k, acteur, jauge) {
  const s = M.sides[k], cle = jauge === 'air' ? 'jeu_de_tete' : 'finition';
  const cands = s.onze.filter(o => o.poste !== 'GB' && o.id !== acteur).map(o => { const j = joueur(s, o.id); return [o.id, Math.pow(Q(M, j)[cle], 3) * (o.poste === 'ATT' ? 2.2 : o.poste === 'MIL' ? 1 : 0.6)]; });
  return M.rng.weighted(cands);
}

// occasion : duel tireur contre gardien ; renvoie l'événement
function occasion(M, k, tid, pid, min, jauge) {
  const s = M.sides[k], t = joueur(s, tid), gb = gardien(M, 1 - k), q = Q(M, t);
  const fin = jauge === 'air' ? (q.jeu_de_tete + q.finition) / 2 : (q.finition + q.sang_froid) / 2;
  const conv = Math.max(0.2, Math.min(0.8, 0.5 * Math.pow(fin / (gb ? Q(M, gb).reflexes : 40), EXPO_TIR)));
  if (M.rng.chance(conv)) return marquer(M, k, tid, pid, min);
  if (gb) M.stats[gb.id].arrets++;
  return { type: 'arret', k, min, tid, gid: gb?.id };
}
function marquer(M, k, tid, pid, min) {
  M.score[k]++; M.stats[tid].buts++; if (pid) M.stats[pid].passes++;
  return { type: 'but', k, min, tid, pid };
}
function carton(M, k, id, min) {
  const st = M.stats[id]; st.jaunes++;
  if (st.jaunes < 2) return [{ type: 'jaune', k, min, id }];
  st.rouge = true; st.sorti = min;
  const s = M.sides[k]; s.onze = s.onze.filter(o => o.id !== id);
  return [{ type: 'rouge', k, min, id }];
}

// joue l'action de l'équipe k ; renvoie la liste des événements (le premier est toujours l'action elle-même)
export function jouerAction(M, k, id, act) {
  if (M.fini || tourDe(M) !== k) throw new Error('pas le tour de cette équipe');
  if (!(M.coups[id] > 0)) throw new Error('plus de coups pour ce joueur');
  const rng = M.rng, A = ACTIONS[act], s = M.sides[k], et = M.etat[k], ea = M.etat[1 - k], min = minute(M.t);
  const pv = prevoir(M, k, id, act), out = [];
  M.coups[id]--; M.poss[k] += A.statut === 'fatigue' ? 2 : 1;
  const ev = { type: 'action', k, min, id, act, eff: pv.eff, ok: false, dmg: 0 };
  out.push(ev);
  const reussi = rng.chance(pv.prec);
  if (A.statut === 'tir') {
    ev.ok = true; M.stats[id].ok++;
    if (reussi) out.push(marquer(M, k, id, null, min));
    else { const gb = gardien(M, 1 - k); if (gb) M.stats[gb.id].arrets++; out.push({ type: 'arret', k, min, tid: id, gid: gb?.id, loin: true }); M.jauges[1 - k].air = Math.max(1, M.jauges[1 - k].air - 8); }
  } else if (!reussi) {
    ev.ok = false; M.stats[id].rate++;
    if (act === 'pressing' && rng.chance(0.3)) out.push(...carton(M, k, id, min));
  } else {
    ev.ok = true; M.stats[id].ok++;
    if (A.cible) {
      const dmg = Math.round(pv.dmg * (0.85 + 0.3 * rng.next()));
      const g = M.jauges[1 - k]; ev.dmg = dmg; ev.cible = A.cible;
      g[A.cible] = Math.max(0, g[A.cible] - dmg);
      if (A.cible !== 'axe') et.ouvre = false;
      if (g[A.cible] === 0) {
        g[A.cible] = JAUGE_MAX; ev.casse = true;
        const finisseur = ['percee', 'profondeur'].includes(act) && posteDe(s, id) === 'ATT';
        const tid = finisseur ? id : choisirTireur(M, k, id, A.cible);
        out.push(occasion(M, k, tid, finisseur ? null : id, min, A.cible));
      }
      // faute du défenseur sur une percée ou un appel réussi
      if (['percee', 'profondeur'].includes(act) && rng.chance(0.14)) {
        const adv = M.sides[1 - k], defs = adv.onze.filter(o => o.poste === 'DEF');
        if (defs.length) out.push(...carton(M, 1 - k, rng.pick(defs).id, min));
      }
    }
    if (A.statut === 'fatigue') { ev.souffle = -Math.round(14 * pv.eff); ea.souffle = Math.max(10, ea.souffle - 14 * pv.eff); }
    if (A.statut === 'ouvre') et.ouvre = true;
    if (A.statut === 'souffle') { et.souffle = Math.min(100, et.souffle + 15); et.compactNext = true; }
    if (A.statut === 'gene') { ea.geneNext = true; et.souffle = Math.max(10, et.souffle - 5); }
  }
  // fin du tour : souffle, effets à durée d'une action
  et.souffle = Math.max(10, et.souffle - 3);
  et.gene = false;                              // la gêne ne dure qu'une action
  ea.compact = false;                           // le regroupement adverse a joué son rôle
  if (et.compactNext) { et.compact = true; et.compactNext = false; }
  if (ea.geneNext) { ea.gene = true; ea.geneNext = false; }
  M.t++;
  if (M.t >= M.fin) M.fini = true;
  M.events.push(...out);
  return out;
}

// début de la seconde période : les coups reviennent, un peu de souffle aussi
export function secondePeriode(M) {
  M.mt = true;
  for (const s of M.sides) for (const o of s.onze) M.coups[o.id] = COUPS;
  for (const e of M.etat) { e.souffle = Math.min(100, e.souffle + 20); e.gene = e.compact = e.ouvre = false; }
}

export function remplacer(M, k, sortId, entreId) {
  const s = M.sides[k], o = s.onze.find(x => x.id === sortId);
  if (!o || M.changements[k] >= 3) return false;
  o.id = entreId; s.banc = s.banc.filter(x => x !== entreId);
  M.stats[entreId] = stat(minute(M.t)); M.coups[entreId] = COUPS;
  if (M.stats[sortId]) M.stats[sortId].sorti = minute(M.t);
  M.changements[k]++;
  return true;
}

// coach automatique : évalue chaque action possible (en « points de jauge ») et prend la meilleure, avec un peu d'humeur
export function choixIA(M, k, humeur = 0.2) {
  const rng = M.rng, et = M.etat[k], ea = M.etat[1 - k], g = M.jauges[1 - k], restants = M.fin - M.t;
  let best = null;
  for (const c of choixPossibles(M, k)) {
    if (c.coups <= 0) continue;
    for (const act of c.actions) {
      const A = ACTIONS[act], pv = prevoir(M, k, c.id, act);
      let v;
      if (A.cible) {
        v = pv.prec * Math.min(pv.dmg, g[A.cible]) * (1 + (JAUGE_MAX - g[A.cible]) / 200);
        if (pv.dmg >= g[A.cible]) v += pv.prec * 45;               // finir une jauge = une occasion
        if (A.statut === 'gene') v += 6 - (et.souffle < 40 ? 8 : 0);
      } else if (A.statut === 'tir') v = pv.prec * 170;
      else if (A.statut === 'fatigue') v = pv.prec * 14 * pv.eff * (ea.souffle > 35 ? 0.9 : 0.3) * Math.min(1, restants / 8);
      else if (A.statut === 'ouvre') v = et.ouvre ? 0 : pv.prec * 13;
      else if (A.statut === 'souffle') v = (100 - et.souffle) * 0.35 + 3;
      v *= 1 + humeur * (rng.next() * 2 - 1);
      if (!best || v > best.v) best = { id: c.id, act, v };
    }
  }
  return best;
}
// l'IA joue le tour de l'équipe k
export function jouerIA(M, k) { const c = choixIA(M, k); return jouerAction(M, k, c.id, c.act); }

// notes de 3 à 10 en fin de match
export function noter(M, rng) {
  const notes = {};
  M.sides.forEach((s, k) => {
    const diff = M.score[k] - M.score[1 - k], encaisses = M.score[1 - k];
    for (const id of Object.keys(M.stats)) {
      const j = joueur(s, id); if (!j) continue;
      const st = M.stats[id], o = s.onze.find(x => x.id === id), poste = o?.poste || j.poste;
      let n = 6 + Math.max(-1.2, Math.min(1.2, diff * 0.45)) + st.buts * 1.1 + st.passes * 0.6 + st.ok * 0.25 - st.rate * 0.3 - st.jaunes * 0.3 - (st.rouge ? 1.5 : 0);
      if (poste === 'GB') n += st.arrets * 0.4 - encaisses * 0.35 + (encaisses === 0 ? 0.6 : 0);
      if (poste === 'DEF') n += -encaisses * 0.25 + (encaisses === 0 ? 0.5 : 0);
      n += (j.niveau - 48) / 25 + (rng.next() - 0.5) * 1;
      notes[id] = Math.max(3, Math.min(10, Math.round(n * 2) / 2));
    }
  });
  return notes;
}

// match complet entre deux coachs automatiques (autres matchs de la journée, tests, équilibrage)
export function simulerMatch(dom, ext, rng, auMiTemps = null) { return finirMatch(creerMatch(dom, ext, rng), auMiTemps); }
// joue un match déjà créé jusqu'au bout, les deux équipes en automatique
export function finirMatch(M, auMiTemps = null) {
  while (!M.fini) {
    if (estMiTemps(M)) { if (auMiTemps) auMiTemps(M); secondePeriode(M); }
    jouerIA(M, tourDe(M));
  }
  return M;
}

export function phraseStyle(monStyle, sonStyle) {
  const d = duel(monStyle, sonStyle);
  if (d > 0) return { ton: 'bon', txt: `Votre ${STYLES[monStyle].nom} est efficace contre leur ${STYLES[sonStyle].nom} !` };
  if (d < 0) return { ton: 'mauvais', txt: `Leur ${STYLES[sonStyle].nom} contrarie votre ${STYLES[monStyle].nom}…` };
  return { ton: 'neutre', txt: `Même style des deux côtés : ${STYLES[monStyle].nom}. Le niveau fera la différence.` };
}
