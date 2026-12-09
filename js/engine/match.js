// Moteur de match pur : 18 tranches de 5 minutes. On peut modifier la tactique entre deux tranches.
import { forceEquipe, duel, STYLES } from './tactique.js';

export const TRANCHES = 18;
const BASE_BUTS = 1.45 / TRANCHES;   // buts attendus par équipe et par tranche à forces égales
const EXPO = 2.3;                   // poids de l'écart de force (le niveau reste roi)
const CONVERSION = 0.36;

// side = { club, onze:[{id,poste}], style, curseurs, formation, maitrise, je, banc:[ids], fatigue }
export function creerMatch(dom, ext, rng) {
  const M = { rng, t: 0, score: [0, 0], events: [], sides: [dom, ext], stats: {}, mods: [1, 1], dix: [false, false], fini: false, poss: [0, 0] };
  for (const s of M.sides) for (const o of s.onze) M.stats[o.id] = { buts: 0, passes: 0, arrets: 0, entre: 0, sorti: null, jaune: false };
  return M;
}
export function joueur(side, id) { return side.club.joueurs.find(j => j.id === id); }

export function forces(M) {
  return M.sides.map((s, k) => {
    const adv = M.sides[1 - k];
    const r = forceEquipe({
      onze: s.onze.map(o => ({ j: joueur(s, o.id), poste: o.poste })), style: s.style, curseurs: s.curseurs,
      formation: s.formation, maitrise: s.maitrise, jeuEquipe: s.je, adverse: adv.style,
    });
    if (M.dix[k]) r.F *= 0.88;
    return r;
  });
}

function choisirTireur(rng, side) {
  const w = { ATT: 5, MIL: 2.2, DEF: 0.6, GB: 0 };
  return rng.weighted(side.onze.map(o => [o.id, w[o.poste] || 0.3]));
}
function choisirPasseur(rng, side, tireur) {
  const w = { ATT: 2, MIL: 3.5, DEF: 1, GB: 0.1 };
  return rng.weighted(side.onze.filter(o => o.id !== tireur).map(o => [o.id, w[o.poste] || 0.3]));
}
function gardien(side) { const o = side.onze.find(x => x.poste === 'GB'); return o ? joueur(side, o.id) : null; }

// joue une tranche, renvoie les événements produits
export function jouerTranche(M) {
  const rng = M.rng, [fa, fb] = forces(M), out = [];
  const r = fa.F / fb.F;
  const part = Math.pow(r, EXPO) / (Math.pow(r, EXPO) + 1); // part de domination de l'équipe à domicile
  M.poss[0] += part; M.poss[1] += 1 - part;
  const lam = [BASE_BUTS * Math.pow(r, EXPO / 2) * 1.08, BASE_BUTS * Math.pow(1 / r, EXPO / 2)]; // léger avantage à domicile
  for (let k = 0; k < 2; k++) {
    const s = M.sides[k], adv = M.sides[1 - k];
    const pOcc = Math.min(0.9, lam[k] * M.mods[k] / CONVERSION);
    if (!rng.chance(pOcc)) continue;
    const min = M.t * 5 + rng.int(1, 5);
    const tid = choisirTireur(rng, s), tireur = joueur(s, tid), gb = gardien(adv);
    const conv = Math.max(0.12, Math.min(0.7, CONVERSION * Math.pow((tireur.niveau * (0.7 + 0.3 * tireur.forme / 100)) / ((gb?.niveau || 30) * 1.0), 0.9)));
    if (rng.chance(conv)) {
      M.score[k]++;
      const pid = rng.chance(0.75) ? choisirPasseur(rng, s, tid) : null;
      M.stats[tid].buts++; if (pid) M.stats[pid].passes++;
      out.push({ type: 'but', k, min, tid, pid });
    } else {
      if (gb) M.stats[gb.id] && M.stats[gb.id].arrets++;
      out.push({ type: rng.chance(0.55) ? 'arret' : 'rate', k, min, tid, gid: gb?.id });
    }
  }
  // fatigue pendant le match (le pressing intense coûte plus)
  for (const s of M.sides) {
    const cout = (s.curseurs.pressing >= 4 ? 1.9 : 1.5) * (s.fatigue || 1);
    for (const o of s.onze) { const j = joueur(s, o.id); j.forme = Math.max(5, j.forme - cout); }
  }
  M.t++;
  if (M.t >= TRANCHES) M.fini = true;
  out.sort((a, b) => a.min - b.min);
  M.events.push(...out);
  return { events: out, part, fa, fb };
}

export function remplacer(M, k, sortId, entreId) {
  const s = M.sides[k], o = s.onze.find(x => x.id === sortId);
  if (!o) return false;
  o.id = entreId; s.banc = s.banc.filter(x => x !== entreId);
  M.stats[entreId] = M.stats[entreId] || { buts: 0, passes: 0, arrets: 0, entre: M.t * 5, sorti: null };
  M.stats[entreId].entre = M.t * 5;
  if (M.stats[sortId]) M.stats[sortId].sorti = M.t * 5;
  return true;
}

// notes de 3 à 10 en fin de match
export function noter(M, rng) {
  const notes = {};
  M.sides.forEach((s, k) => {
    const diff = M.score[k] - M.score[1 - k], dom = M.poss[k] / (M.poss[0] + M.poss[1]);
    const ids = Object.keys(M.stats).filter(id => s.club.joueurs.some(j => j.id === id));
    for (const id of ids) {
      const st = M.stats[id], j = joueur(s, id); if (!j) continue;
      const o = s.onze.find(x => x.id === id), poste = o?.poste || j.poste;
      let n = 6 + Math.max(-1.2, Math.min(1.2, diff * 0.45)) + (dom - 0.5) * 2 + st.buts * 1.1 + st.passes * 0.6;
      if (poste === 'GB') n += st.arrets * 0.25 - M.score[1 - k] * 0.35 + (M.score[1 - k] === 0 ? 0.6 : 0);
      if (poste === 'DEF') n += -M.score[1 - k] * 0.25 + (M.score[1 - k] === 0 ? 0.5 : 0);
      n += (j.niveau - 48) / 25 + (rng.next() - 0.5) * 1.2;
      notes[id] = Math.max(3, Math.min(10, Math.round(n * 2) / 2));
    }
  });
  return notes;
}

// simulation complète sans affichage (matchs des autres clubs, tests d'équilibrage)
export function simulerMatch(dom, ext, rng) {
  const M = creerMatch(dom, ext, rng);
  while (!M.fini) jouerTranche(M);
  return M;
}
export function phraseStyle(monStyle, sonStyle) {
  const d = duel(monStyle, sonStyle);
  if (d > 0) return { ton: 'bon', txt: `Votre ${STYLES[monStyle].nom} est efficace contre leur ${STYLES[sonStyle].nom} !` };
  if (d < 0) return { ton: 'mauvais', txt: `Leur ${STYLES[sonStyle].nom} contrarie votre ${STYLES[monStyle].nom}…` };
  return { ton: 'neutre', txt: `Même style des deux côtés : ${STYLES[monStyle].nom}. Le niveau fera la différence.` };
}
