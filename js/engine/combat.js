// Match au tour par tour, autour du PORTEUR DU BALLON (aucun affichage ici, voir js/ui/match-ui.js).
//
// 1. Le ballon est toujours dans les pieds d'un joueur, comme le Pokémon envoyé au combat.
// 2. L'équipe qui a le ballon choisit l'action du porteur : PASSE à un coéquipier (on touche le coéquipier), DRIBBLE,
//    CENTRE (depuis un côté, près de la surface) ou FRAPPE.
// 3. En même temps, l'équipe qui défend donne une CONSIGNE au défenseur le plus proche :
//    PRESSER (fort contre le dribble, contourné par une passe), COUPER LES LIGNES (fort contre la passe, débordé par un dribble),
//    PROTÉGER LA SURFACE (fort contre le centre et la frappe, laisse jouer devant).
// 4. Duel : la réussite dépend des qualités des deux joueurs (le niveau pèse le plus), de la consigne et du style de l'équipe.
//    Passe réussie : le ballon avance, le nouveau porteur propose ses propres actions. Ratée : le défenseur récupère et attaque.
// 5. Le match dure TOURS actions par mi-temps (2 minutes chacune). Les 22 joueurs se replacent après chaque action.
//
// Repère : x = largeur (0..68 m), y = longueur (0..105 m). L'équipe 0 attaque vers y = 0, l'équipe 1 vers y = 105.
// « u » = distance au but que l'on attaque (0 = sur la ligne de but adverse).
import { STYLES, duel, forceEquipe } from './tactique.js';
import { qualites } from './qualites.js';

export const LARGEUR = 68, LONGUEUR = 105;
export const TOURS = 22;            // actions par mi-temps (les deux équipes confondues), 2 minutes chacune
const env = globalThis.process?.env || {};
const K_TIR = +env.BC_TIR || 2.0;   // réglage de la réussite des frappes (tools/simule.mjs : ~2,6 buts par match)

export const ACTIONS = {
  passe: { nom: 'Passe', style: 'possession' },
  dribble: { nom: 'Dribble', style: 'contre' },
  centre: { nom: 'Centre', style: 'direct' },
  frappe: { nom: 'Frappe', style: 'direct' },
};
export const CONSIGNES = {
  presser: { nom: 'Presser', desc: 'Fort contre le dribble. Une passe le contourne.', style: 'pressing' },
  couper: { nom: 'Couper les lignes', desc: 'Fort contre la passe. Un dribble le déborde.', style: 'possession' },
  proteger: { nom: 'Protéger la surface', desc: 'Fort contre le centre et la frappe. Laisse jouer devant.', style: 'bloc' },
};

export function joueur(side, id) { return side.club.joueurs.find(j => j.id === id); }
export const minute = t => Math.min(90, Math.round(45 * t / TOURS + 1));
export const estMiTemps = M => M.t === TOURS && !M.mt && M.fin > TOURS;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const u = (k, y) => k === 0 ? y : LONGUEUR - y;            // distance au but attaqué
const yDe = (k, uu) => k === 0 ? uu : LONGUEUR - uu;

// side = { club, onze:[{id,poste}], style, curseurs, formation, maitrise, je, banc:[ids], ia }
// periodes : 2 pour un vrai match, 1 pour un match d'entraînement
export function creerMatch(dom, ext, rng, periodes = 2) {
  const M = { rng, t: 0, fin: periodes * TOURS, score: [0, 0], events: [], sides: [dom, ext], stats: {}, fini: false, mt: false, q: {},
    pos: {}, balle: null, poss: [0, 0], changements: [0, 0], recup: false };
  for (const s of M.sides) for (const o of s.onze) M.stats[o.id] = stat(0);
  engagement(M, 0);
  return M;
}
const stat = entre => ({ buts: 0, passes: 0, arrets: 0, entre, sorti: null, ok: 0, rate: 0, recup: 0, tirs: 0, jaunes: 0, rouge: false });
function Q(M, j) { return M.q[j.id] || (M.q[j.id] = qualites(j)); }
const qj = (M, k, id) => Q(M, joueur(M.sides[k], id));
const posteDe = (M, k, id) => M.sides[k].onze.find(o => o.id === id)?.poste;

// ------------------------------------------------------------------ placement des 22 joueurs autour du ballon
// Chaque ligne se place selon la position du ballon, en largeur selon la formation.
// En attaque, le bloc monte derrière le ballon ; en défense, la ligne de défense reste entre le ballon et le but.
function placer(M) {
  const b = M.balle, a = b.k;
  M.sides.forEach((s, k) => {
    const ub = u(k, b.y), att = k === a;
    let lignes;            // en « u » de l'équipe k (distance au but qu'elle attaque)
    if (att) lignes = { GB: 99, DEF: clamp(ub + 26, 42, 92), MIL: clamp(ub + 9, 24, 80), ATT: clamp(ub - 17, 6, 60) };
    else {
      const v = LONGUEUR - ub;                       // distance du ballon à notre propre but
      lignes = { GB: LONGUEUR - 3, DEF: LONGUEUR - clamp(v - 9, 8, 40), MIL: LONGUEUR - clamp(v + 6, 22, 58), ATT: LONGUEUR - clamp(v + 22, 40, 70) };
    }
    for (const poste of ['GB', 'DEF', 'MIL', 'ATT']) {
      const l = s.onze.filter(o => o.poste === poste), n = l.length;
      l.forEach((o, i) => {
        let x = n === 1 ? LARGEUR / 2 : 6 + (LARGEUR - 12) * i / (n - 1);
        if (k === 1) x = LARGEUR - x;                  // l'équipe 1 regarde dans l'autre sens : sa gauche est notre droite
        if (poste !== 'GB') x += (b.x - x) * (att ? 0.12 : 0.3);     // la défense coulisse vers le ballon
        const dec = poste === 'MIL' && n >= 3 ? ((i % 2) ? 4 : -4) : 0;   // milieux en quinconce
        M.pos[o.id] = [x, yDe(k, lignes[poste] + dec)];
      });
    }
  });
  M.pos[b.id] = [b.x, b.y];
}
function engagement(M, k) {
  const s = M.sides[k], o = s.onze.find(x => x.poste === 'ATT') || s.onze.find(x => x.poste === 'MIL') || s.onze.find(x => x.poste !== 'GB');
  M.balle = { k, id: o.id, x: LARGEUR / 2, y: LONGUEUR / 2 };
  M.recup = false; M.dernierPasseur = null;
  placer(M);
}
// le ballon va au gardien (arrêt, tir à côté, centre capté)
function auGardien(M, k) {
  const s = M.sides[k], o = s.onze.find(x => x.poste === 'GB') || s.onze[0];
  M.balle = { k, id: o.id, x: LARGEUR / 2, y: yDe(k, LONGUEUR - 6) };
  M.recup = false; M.dernierPasseur = null;
  placer(M);
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// défenseur qui fait face au porteur : l'adversaire de champ le plus proche (le gardien si on est dans sa surface)
export function defenseurFace(M) {
  const b = M.balle, d = 1 - b.k, p = [b.x, b.y];
  return M.sides[d].onze.filter(o => o.poste !== 'GB' || u(b.k, b.y) < 8).map(o => ({ id: o.id, d: dist(M.pos[o.id], p) })).sort((x, y) => x.d - y.d)[0]?.id;
}
function distSeg(p, a, b) { const vx = b[0] - a[0], vy = b[1] - a[1], l = vx * vx + vy * vy || 1; const t = clamp(((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / l, 0, 1); return Math.hypot(p[0] - (a[0] + t * vx), p[1] - (a[1] + t * vy)); }

// ------------------------------------------------------------------ bonus d'équipe
// style de l'équipe : +3 à +10 % sur les actions qui lui ressemblent, selon la maîtrise travaillée à l'entraînement
function bonusStyle(M, k, style) {
  const s = M.sides[k]; if (s.style !== style) return 0;
  return 0.03 + 0.07 * (s.maitrise?.[style] || 0) / 100;
}
function bonusDuel(M, k) { const d = duel(M.sides[k].style, M.sides[1 - k].style); return d > 0 ? 0.03 : d < 0 ? -0.03 : 0; }
function bonusEquipe(M, k) {
  const s = M.sides[k];
  M.be = M.be || [];
  if (M.be[k] != null) return M.be[k];
  const r = forceEquipe({ onze: s.onze.map(o => ({ j: joueur(s, o.id), poste: o.poste })), style: s.style, curseurs: s.curseurs, formation: s.formation, maitrise: s.maitrise, jeuEquipe: s.je, adverse: null });
  return (M.be[k] = r.total * 0.5);          // jeu d'équipe, curseurs, formation, moral (quelques %)
}
const ratio = (a, b, e) => Math.pow(a / b, e);

// ------------------------------------------------------------------ les options du porteur
export function options(M) {
  const b = M.balle, k = b.k, s = M.sides[k], ub = u(k, b.y), p = [b.x, b.y], gb = posteDe(M, k, b.id) === 'GB';
  const out = { passes: [], dribble: !gb, centre: !gb && ub < 38 && Math.abs(b.x - LARGEUR / 2) > 12, frappe: !gb && ub < 34 };
  for (const o of s.onze) {
    if (o.id === b.id) continue;
    const t = M.pos[o.id], d = dist(p, t);
    if (d > 42 || d < 4) continue;
    if (o.poste === 'GB' && ub > 40) continue;
    out.passes.push({ id: o.id, d, gain: ub - u(k, t[1]) });
  }
  return out;
}

// probabilité de réussite d'une action selon la consigne adverse (consigne absente : moyenne des trois)
export function chance(M, act, cible = null, consigne = null) {
  if (!consigne) return (chance(M, act, cible, 'presser') + chance(M, act, cible, 'couper') + chance(M, act, cible, 'proteger')) / 3;
  const b = M.balle, k = b.k, d = 1 - k, q = qj(M, k, b.id), did = defenseurFace(M), qd = did ? qj(M, d, did) : null;
  const ub = u(k, b.y), p = [b.x, b.y], bon = bonusDuel(M, k) + bonusEquipe(M, k) - bonusEquipe(M, d) * 0.5;
  if (act === 'passe') {
    const t = M.pos[cible], dd = dist(p, t), gain = ub - u(k, t[1]);
    let pr = 0.98 - 0.004 * dd - 0.003 * Math.max(0, gain);
    // l'adversaire le plus proche de la trajectoire peut couper
    const gene = Math.min(...M.sides[d].onze.filter(o => o.poste !== 'GB').map(o => distSeg(M.pos[o.id], p, t)));
    pr *= 1 - 0.2 * Math.exp(-gene / 5);
    pr *= ratio(q.passe, 70, 0.5) * ratio(70, qd ? qd.anticipation : 60, 0.4);
    if (consigne === 'couper') pr -= gain > 0 ? 0.13 + bonusStyle(M, d, 'possession') : 0.05;
    if (consigne === 'presser') pr += 0.06;
    if (consigne === 'proteger') pr += u(k, t[1]) < 17 ? -0.12 - bonusStyle(M, d, 'bloc') : 0.05;
    pr += dd < 20 ? bonusStyle(M, k, 'possession') : dd >= 26 ? bonusStyle(M, k, 'direct') : 0;
    if (M.recup && gain > 5) pr += bonusStyle(M, k, 'contre');
    return clamp(pr + bon, 0.08, 0.97);
  }
  if (act === 'dribble') {
    let pr = 0.45 * ratio((q.dribble + q.vitesse) / 2, qd ? (qd.tacle + qd.placement) / 2 : 55, 1.5);
    if (consigne === 'presser') pr -= 0.2 + bonusStyle(M, d, 'pressing');
    if (consigne === 'couper') pr += 0.12;
    if (consigne === 'proteger') pr += ub > 30 ? 0.1 : -0.1;
    pr += bonusStyle(M, k, 'contre');
    return clamp(pr + bon, 0.08, 0.92);
  }
  if (act === 'centre') {
    let pr = 0.62 * ratio(q.passe, 70, 0.6);
    if (consigne === 'proteger') pr -= 0.22 + bonusStyle(M, d, 'bloc');
    if (consigne === 'presser') pr -= 0.05;
    if (consigne === 'couper') pr += 0.06;
    pr += bonusStyle(M, k, 'direct');
    return clamp(pr + bon, 0.08, 0.9);
  }
  if (act === 'frappe') {
    const gb = gardien(M, d), dg = Math.hypot(b.x - LARGEUR / 2, ub), fin = dg > 20 ? (q.frappe_de_loin + q.finition) / 2 : q.finition;
    let pr = K_TIR * Math.exp(-dg / 16) * ratio(fin, gb ? Q(M, gb).reflexes : 45, 1.2);
    if (consigne === 'proteger') pr *= 0.6 - bonusStyle(M, d, 'bloc');
    if (consigne === 'presser') pr *= 0.85;
    if (consigne === 'couper') pr *= 1.15;
    return clamp(pr * (1 + bon), 0.01, 0.6);
  }
  return 0;
}
function gardien(M, k) { const s = M.sides[k], o = s.onze.find(x => x.poste === 'GB'); return o ? joueur(s, o.id) : null; }
export function teteDansLaSurface(M) {
  const b = M.balle, k = b.k;
  return M.sides[k].onze.filter(o => o.id !== b.id && ['ATT', 'MIL'].includes(o.poste)).map(o => ({ id: o.id, v: qj(M, k, o.id).jeu_de_tete })).sort((a, c) => c.v - a.v)[0];
}

// ------------------------------------------------------------------ jouer une action
// act : 'passe' (cible : id du coéquipier) | 'dribble' | 'centre' | 'frappe' ; consigne : celle de l'équipe qui défend
export function jouer(M, act, cible, consigne) {
  if (M.fini) throw new Error('match fini');
  const rng = M.rng, b = M.balle, k = b.k, d = 1 - k, min = minute(M.t), did = defenseurFace(M);
  const de = [b.x, b.y], pr = chance(M, act, cible, consigne), ok = rng.chance(pr);
  const ev = { type: 'action', k, min, id: b.id, act, cible, consigne, did, ok, de, pr };
  const out = [ev];
  M.poss[k]++;
  const st = M.stats[b.id];
  if (act === 'passe') {
    const t = M.pos[cible]; ev.vers = [...t];
    if (ok) { st.ok++; M.balle = { k, id: cible, x: t[0], y: t[1] }; M.dernierPasseur = b.id; M.recup = false; placer(M); }
    else {
      st.rate++;
      // l'adversaire le plus proche de la trajectoire récupère
      const rec = M.sides[d].onze.filter(o => o.poste !== 'GB').map(o => ({ id: o.id, s: distSeg(M.pos[o.id], de, t) })).sort((a, c) => a.s - c.s)[0].id;
      ev.did = rec; recupere(M, d, rec, out, min);
    }
  } else if (act === 'dribble') {
    if (ok) {
      st.ok++;
      const nu = Math.max(5, u(k, b.y) - 15), nx = b.x + (LARGEUR / 2 - b.x) * 0.15;
      M.balle = { k, id: b.id, x: nx, y: yDe(k, nu) }; M.dernierPasseur = null; ev.vers = [nx, yDe(k, nu)];
      placer(M);
      if (did && rng.chance(0.12)) out.push(...carton(M, d, did, min));          // faute sur le dribbleur
    } else { st.rate++; recupere(M, d, did, out, min); }
  } else if (act === 'centre') {
    ev.vers = [LARGEUR / 2, yDe(k, 8)];
    if (ok) {
      st.ok++;
      // duel aérien dans la surface : notre meilleur de la tête contre leur défense et leur gardien
      const tete = teteDansLaSurface(M), gb = gardien(M, d);
      const def = Math.max(40, ...M.sides[d].onze.filter(o => o.poste === 'DEF').map(o => qj(M, d, o.id).jeu_de_tete));
      const pBut = clamp(K_TIR * 0.3 * ratio(tete.v, (def + (gb ? Q(M, gb).reflexes : 45)) / 2, 1.3) * (consigne === 'proteger' ? 0.7 : 1), 0.04, 0.5);
      M.stats[tete.id].tirs++; ev.tete = tete.id;
      if (rng.chance(pBut)) marquer(M, k, tete.id, b.id, min, out);
      else { if (gb) M.stats[gb.id].arrets++; out.push({ type: 'arret', k, min, tid: tete.id, gid: gb?.id, tete: true }); auGardien(M, d); }
    } else { st.rate++; out.push({ type: 'capte', k: d, min, gid: gardien(M, d)?.id }); auGardien(M, d); }
  } else if (act === 'frappe') {
    st.tirs++; ev.vers = [LARGEUR / 2 + (ok ? 0 : (rng.next() - 0.5) * 14), yDe(k, 0)];
    if (ok) { st.ok++; marquer(M, k, b.id, M.dernierPasseur, min, out); }
    else {
      st.rate++; const gb = gardien(M, d), cadre = rng.chance(0.55);
      if (cadre && gb) M.stats[gb.id].arrets++;
      out.push({ type: cadre ? 'arret' : 'rate', k, min, tid: b.id, gid: gb?.id }); auGardien(M, d);
    }
  }
  M.t++;
  if (M.t >= M.fin) M.fini = true;
  M.events.push(...out);
  return out;
}
function recupere(M, k, id, out, min) {
  const p = M.pos[id];
  M.stats[id].recup++;
  M.balle = { k, id, x: p[0], y: p[1] }; M.recup = true; M.dernierPasseur = null;
  out.push({ type: 'recup', k, min, id });
  placer(M);
}
function marquer(M, k, tid, pid, min, out) {
  M.score[k]++; M.stats[tid].buts++; if (pid && pid !== tid && M.stats[pid]) M.stats[pid].passes++;
  out.push({ type: 'but', k, min, tid, pid: pid !== tid ? pid : null });
  engagement(M, 1 - k);
}
function carton(M, k, id, min) {
  const st = M.stats[id]; st.jaunes++;
  if (st.jaunes < 2) return [{ type: 'jaune', k, min, id }];
  st.rouge = true; st.sorti = min;
  const s = M.sides[k]; s.onze = s.onze.filter(o => o.id !== id); delete M.pos[id]; M.be = null;
  return [{ type: 'rouge', k, min, id }];
}

// mi-temps : l'équipe qui n'a pas engagé engage
export function secondePeriode(M) { M.mt = true; M.be = null; engagement(M, 1); }

export function remplacer(M, k, sortId, entreId) {
  const s = M.sides[k], o = s.onze.find(x => x.id === sortId);
  if (!o || M.changements[k] >= 3 || M.balle.id === sortId) return false;
  o.id = entreId; s.banc = s.banc.filter(x => x !== entreId);
  M.stats[entreId] = stat(minute(M.t));
  if (M.stats[sortId]) M.stats[sortId].sorti = minute(M.t);
  M.pos[entreId] = M.pos[sortId]; delete M.pos[sortId];
  M.changements[k]++; M.be = null;
  return true;
}

// ------------------------------------------------------------------ coach automatique
// valeur d'une position : chance d'aller au but depuis là (grossièrement)
const valeur = (k, y, x = LARGEUR / 2) => 0.32 * Math.exp(-Math.hypot((x - LARGEUR / 2) * 0.6, u(k, y)) / 20);
export function choixAttaque(M, humeur = 0.25) {
  const rng = M.rng, b = M.balle, k = b.k, op = options(M);
  const danger = y => 0.6 * valeur(1 - k, y);           // si on perd le ballon là, l'adversaire attaque d'ici
  const cands = [];
  for (const p of op.passes) { const pr = chance(M, 'passe', p.id), t = M.pos[p.id]; cands.push({ act: 'passe', cible: p.id, v: pr * valeur(k, t[1], t[0]) - (1 - pr) * danger(t[1]) }); }
  if (op.dribble) { const pr = chance(M, 'dribble'), nu = Math.max(5, u(k, b.y) - 15); cands.push({ act: 'dribble', v: pr * valeur(k, yDe(k, nu), b.x) - (1 - pr) * danger(b.y) }); }
  if (op.centre) cands.push({ act: 'centre', v: chance(M, 'centre') * 0.22 });
  if (op.frappe) cands.push({ act: 'frappe', v: chance(M, 'frappe') * 1.2 });
  for (const c of cands) c.v *= 1 + humeur * (rng.next() * 2 - 1);
  cands.sort((a, c) => c.v - a.v);
  return cands[0];
}
export function choixDefense(M) {
  const rng = M.rng, b = M.balle, ub = u(b.k, b.y), s = M.sides[1 - b.k];
  const w = ub < 32 ? { presser: 0.25, couper: 0.3, proteger: 0.45 } : { presser: 0.38, couper: 0.47, proteger: 0.15 };
  if (s.style === 'pressing') w.presser += 0.15;
  if (s.style === 'bloc') w.proteger += 0.15;
  if (s.style === 'possession') w.couper += 0.1;
  return rng.weighted(Object.entries(w));
}
export function jouerIA(M) { const a = choixAttaque(M); return jouer(M, a.act, a.cible, choixDefense(M)); }

// match complet entre deux coachs automatiques (autres matchs de la journée, tests, équilibrage)
export function simulerMatch(dom, ext, rng, auMiTemps = null) { return finirMatch(creerMatch(dom, ext, rng), auMiTemps); }
export function finirMatch(M, auMiTemps = null) {
  while (!M.fini) {
    if (estMiTemps(M)) { if (auMiTemps) auMiTemps(M); secondePeriode(M); }
    jouerIA(M);
  }
  return M;
}

// notes de 3 à 10 en fin de match
export function noter(M, rng) {
  const notes = {};
  M.sides.forEach((s, k) => {
    const diff = M.score[k] - M.score[1 - k], encaisses = M.score[1 - k];
    for (const id of Object.keys(M.stats)) {
      const j = joueur(s, id); if (!j) continue;
      const st = M.stats[id], o = s.onze.find(x => x.id === id), poste = o?.poste || j.poste;
      let n = 6 + clamp(diff * 0.45, -1.2, 1.2) + st.buts * 1.1 + st.passes * 0.6 + st.ok * 0.12 - st.rate * 0.25 + st.recup * 0.3 - st.jaunes * 0.3 - (st.rouge ? 1.5 : 0);
      if (poste === 'GB') n += st.arrets * 0.4 - encaisses * 0.35 + (encaisses === 0 ? 0.6 : 0);
      if (poste === 'DEF') n += -encaisses * 0.25 + (encaisses === 0 ? 0.5 : 0);
      n += (j.niveau - 48) / 25 + (rng.next() - 0.5) * 1;
      notes[id] = Math.max(3, Math.min(10, Math.round(n * 2) / 2));
    }
  });
  return notes;
}

export function phraseStyle(monStyle, sonStyle) {
  const d = duel(monStyle, sonStyle);
  if (d > 0) return { ton: 'bon', txt: `Votre ${STYLES[monStyle].nom} est efficace contre leur ${STYLES[sonStyle].nom} !` };
  if (d < 0) return { ton: 'mauvais', txt: `Leur ${STYLES[sonStyle].nom} contrarie votre ${STYLES[monStyle].nom}…` };
  return { ton: 'neutre', txt: `Même style des deux côtés : ${STYLES[monStyle].nom}. Le niveau fera la différence.` };
}
