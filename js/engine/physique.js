// Pont entre Bonjour Coach et le moteur physique de foot-match-engine (js/engine/moteur/engine.js, copie du dépôt de Fred).
// Le moteur simule 22 joueurs et le ballon (mètres, secondes). Ici, on traduit :
//   - un joueur de Bonjour Coach (niveau, poste, forme) en 21 qualités notées sur 100 ;
//   - le style (préréglage du moteur) et les curseurs (largeur, pressing, hauteur du bloc) en consignes ;
//   - le bonus « façon RPG » (style contre style, maîtrise, jeu d'équipe, curseurs, moral) en coup de pouce sur les qualités
//     (choix de Fred, 9 décembre 2026) ;
//   - les événements du moteur (buts, arrêts, changements) en statistiques de Bonjour Coach (M.stats, M.score).
// Aucun affichage ici : la vue du match est dans js/ui/match-ui.js.
import E from './moteur/engine.js';
import { forceEquipe } from './tactique.js';
import { creerMatch, joueur } from './match.js';

export const MOTEUR = E;
export const DUREE = 5400;                 // 90 minutes de jeu
export const MI_TEMPS = DUREE / 2;
export const MOMENT_CLE = 65 * 60;
// formations de Bonjour Coach → formations du moteur (pas de 4-5-1 dans le moteur : le 4-2-3-1 est le plus proche)
export const FORM_ID = { '4-4-2': '442', '4-3-3': '433', '4-5-1': '4231', '3-5-2': '352', '5-3-2': '532' };
// styles → tactiques prédéfinies du moteur
export const PRESET = { possession: 'possession', bloc: 'blocbas', direct: 'direct', contre: 'contre', pressing: 'pressing' };
const ROLE = { GK: 'GB', DEF: 'DEF', MID: 'MIL', FWD: 'ATT' };
const NAT = { GB: 'G', DEF: 'DC', MIL: 'MC', ATT: 'AT' };

// Note sur 100 d'une qualité : 70 (la note standard du moteur) pour un joueur de niveau 50 en pleine forme, sans bonus.
// ECHELLE : points de note par point de niveau (le moteur n'en garde ensuite que 40 %, voir NOTE_DOSE).
// BONUS : points de note pour +1 % de bonus d'équipe (style, maîtrise, jeu d'équipe, curseurs, moral).
// Réglés avec tools/calibre.mjs (variables BC_ECHELLE et BC_BONUS pour essayer d'autres valeurs).
const env = globalThis.process?.env || {};
export const ECHELLE = +env.BC_ECHELLE || 2.2;
export const BONUS = +env.BC_BONUS || 0.45;
// profil par poste : écart à la note de base, qualité par qualité (nom du moteur)
const PROFIL = {
  GB: { reflexes: 10, handling: 10, positioning: 4, composure: 2, pace: -12, accel: -8, dribbling: -22, finishing: -35, longShots: -25, offBall: -25, tackling: -15, flair: -15, heading: -8 },
  DEF: { tackling: 9, positioning: 8, heading: 7, anticipation: 4, aggression: 5, finishing: -15, longShots: -8, dribbling: -8, flair: -8, offBall: -10, vision: -4 },
  MIL: { passing: 8, vision: 8, stamina: 6, workRate: 6, decisions: 4, firstTouch: 4, heading: -4, finishing: -4 },
  ATT: { finishing: 10, offBall: 10, pace: 5, accel: 5, dribbling: 5, composure: 3, tackling: -15, positioning: -8, workRate: -3 },
};
const GARDIEN_SEUL = ['reflexes', 'handling'];      // pour un joueur de champ, ces deux qualités restent faibles

function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) / 4294967296; }
const borne = v => Math.max(5, Math.min(99, Math.round(v)));

// les 21 qualités d'un joueur, notées de 1 à 100 (clés du fichier des équipes du moteur : vitesse, passe…)
// coef : 1 + bonus de l'équipe (style, maîtrise, jeu d'équipe, curseurs, moral)
export function qualites(j, coef = 1) {
  const eff = j.niveau * (0.85 + 0.15 * (j.forme ?? 100) / 100), base = 70 + ECHELLE * (eff - 50) + BONUS * 100 * (coef - 1), pr = PROFIL[j.poste] || {};
  const notes = {};
  for (const [cle, fichier] of E.QUALITIES) {
    const perso = (hash(j.id + cle) - 0.5) * 10;      // ±5 : chaque joueur a ses points forts, toujours les mêmes
    let v = base + (pr[cle] || 0) + perso;
    if (j.poste !== 'GB' && GARDIEN_SEUL.includes(cle)) v = 20 + perso;
    notes[fichier] = borne(v);
  }
  return notes;
}
const enMoteur = notes => { const a = {}; for (const [cle, fichier] of E.QUALITIES) a[cle] = E.dose(notes[fichier] / 100); return a; };

// consignes du moteur : le préréglage du style, puis les trois curseurs (1..5 → −1..+1)
export function consignes(style, curseurs) {
  const p = E.PRESETS.find(x => x.id === PRESET[style]) || E.PRESETS[0], t = { ...p.t };
  if (curseurs) { t.width = (curseurs.largeur - 3) / 2; t.press = (curseurs.pressing - 3) / 2; t.line = (curseurs.bloc - 3) / 2; }
  return t;
}

// bonus de l'équipe face à son adversaire (mêmes règles que l'ancien moteur : voir forceEquipe)
export function coefEquipe(side, adv) {
  const r = forceEquipe({ onze: side.onze.map(o => ({ j: joueur(side, o.id), poste: o.poste })), style: side.style, curseurs: side.curseurs,
    formation: side.formation, maitrise: side.maitrise, jeuEquipe: side.je, adverse: adv.style });
  return 1 + r.total;
}

// ordre des onze joueurs aux places du moteur : chaque ligne de la compo, de gauche à droite, va aux places de même rôle
function placer(side) {
  const fid = FORM_ID[side.formation] || '442', places = E.formationPlaces(fid), libres = { GB: [], DEF: [], MIL: [], ATT: [] };
  places.forEach((p, i) => libres[ROLE[p.role]].push(i));
  for (const k in libres) libres[k].sort((a, b) => places[a].x - places[b].x);
  const ordre = new Array(11).fill(null), reste = [];
  for (const o of side.onze) { const i = libres[o.poste]?.shift(); if (i != null) ordre[i] = o.id; else reste.push(o.id); }
  for (let i = 0; i < 11; i++) if (ordre[i] == null) ordre[i] = reste.shift();
  return { fid, places, ordre };
}
const nomCourt = j => `${j.prenom[0]}. ${j.nom}`;

function equipeMoteur(side, coef) {
  const { fid, places, ordre } = placer(side);
  const fiche = id => { const j = joueur(side, id); return { nom: nomCourt(j), numero: j.num, poste_naturel: NAT[j.poste], notes: qualites(j, coef) }; };
  return {
    fid, ids: [...ordre, ...side.banc],
    def: { nom: side.club.nom, formation: fid, consignes: consignes(side.style, side.curseurs),
      joueurs: places.map((p, i) => ({ poste: p.code, ...fiche(ordre[i]) })), remplacants: side.banc.map(fiche) },
  };
}

// Prépare un match : M a la forme de l'ancien moteur (sides, score, stats…), plus M.E (le match du moteur physique).
export function creerMatchPhysique(dom, ext, rng, seed = Math.floor(rng.next() * 1e9)) {
  const M = creerMatch(dom, ext, rng);
  M.physique = true; M.coef = [coefEquipe(dom, ext), coefEquipe(ext, dom)];
  const eq = [equipeMoteur(dom, M.coef[0]), equipeMoteur(ext, M.coef[1])];
  M.ids = eq.map(e => e.ids);       // M.ids[k][rid] : identifiant Bonjour Coach de la personne n° rid de l'effectif du moteur
  M.E = E.createMatch({ seed, duration: DUREE, teams: eq.map(e => e.def), formations: eq.map(e => e.fid), autoSubs: [!!dom.ia, !!ext.ia] });
  M.sides.forEach((s, k) => { const T = M.E.teams[k]; T.name = s.club.court; T.color = s.club.c1; T.color2 = s.club.c2; });
  M.lu = M.E.teams.map(T => T.players.map(p => p.rid));
  M.evI = M.E.events.length;
  return M;
}

export const minute = M => Math.min(90, Math.floor(M.E.t / 60));
export const idDe = (M, p) => M.ids[p.team][p.rid];

// fait avancer le match jusqu'à l'instant t (secondes) ou pendant au plus maxPas pas ; renvoie les événements traduits
export function avancer(M, t, maxPas = Infinity, apresPas = null) {
  const m = M.E, out = [];
  for (let n = 0; n < maxPas && m.mode !== 'over' && m.t < t; n++) {
    E.step(m);
    if (apresPas) apresPas(m);
    if (m.events.length > M.evI) out.push(...traduire(M));
    if (m.lineupAt === m.tick) suivreCompos(M);
  }
  M.score = m.teams.map(T => T.score);
  M.poss = m.teams.map(T => T.stats.possT);
  if (m.mode === 'over' && !M.fini) { M.fini = true; fatigue(M); }
  return out;
}
function traduire(M) {
  const m = M.E, out = [];
  for (; M.evI < m.events.length; M.evI++) {
    const ev = m.events[M.evI], min = Math.min(90, Math.floor(ev.t / 60) + 1), t = ev.t;
    if (ev.kind === 'goal') {
      const p = m.players[ev.by], csc = p && p.team !== ev.team, tid = p ? idDe(M, p) : null;
      let pid = null;
      if (p && !csc) {      // passeur décisif : le dernier partenaire à avoir donné le ballon au buteur
        const L = ev.touches || [];
        for (let i = L.length - 1; i >= 0; i--) {
          const q = m.players[L[i][1]];
          if (q === p) continue;
          if (q.team === ev.team && ['pass', 'lob', 'head', 'throw'].includes(L[i][2])) pid = idDe(M, q);
          break;
        }
      }
      if (tid && !csc && M.stats[tid]) M.stats[tid].buts++;
      if (pid && M.stats[pid]) M.stats[pid].passes++;
      out.push({ type: 'but', k: ev.team, min, t, tid, pid, csc });
    } else if (ev.kind === 'save') {
      const gk = m.teams[ev.team].players.find(p => p.role === 'GK'), gid = gk && idDe(M, gk);
      if (gid && M.stats[gid]) M.stats[gid].arrets++;
      out.push({ type: 'arret', k: 1 - ev.team, min, t, gid, txt: ev.text });
    } else if (ev.kind === 'shot') out.push({ type: 'rate', k: ev.team, min, t, txt: ev.text });
    else if (ev.kind === 'half') out.push({ type: 'mi-temps', min: 45 });
    else if (ev.kind === 'end') out.push({ type: 'fin', min: 90 });
  }
  return out;
}
// après un changement (le nôtre ou celui de l'adversaire géré par le moteur) : onze, banc et minutes jouées à jour
function suivreCompos(M) {
  const m = M.E, mn = minute(M);
  m.teams.forEach((T, k) => {
    const s = M.sides[k], av = M.lu[k], ap = T.players.map(p => p.rid);
    for (let i = 0; i < 11; i++) if (av[i] !== ap[i] && !av.includes(ap[i])) {
      const sort = M.ids[k][av[i]], entre = M.ids[k][ap[i]], o = s.onze.find(x => x.id === sort);
      if (o) o.id = entre;
      s.banc = s.banc.filter(x => x !== entre);
      M.stats[entre] = M.stats[entre] || { buts: 0, passes: 0, arrets: 0, entre: 0, sorti: null };
      M.stats[entre].entre = mn; if (M.stats[sort]) M.stats[sort].sorti = mn;
    }
    M.lu[k] = ap;
  });
}
// remplacement demandé par le coach ; false si impossible maintenant (le moteur refuse pendant un coup de pied arrêté du joueur)
export function remplacerPhysique(M, k, sortId, entreId) {
  const T = M.E.teams[k], rs = M.ids[k].indexOf(sortId), re = M.ids[k].indexOf(entreId);
  if (rs < 0 || re < 0) return false;
  const ok = E.setLineup(M.E, k, T.players.map(p => p.rid === rs ? re : p.rid));
  if (ok) suivreCompos(M);
  return ok;
}
// nouveau style ou nouveaux curseurs en cours de match : consignes et coup de pouce sur les qualités recalculés
export function majTactique(M, k, extra = null) {
  const s = M.sides[k], T = M.E.teams[k];
  E.setTactics(M.E, k, { ...consignes(s.style, s.curseurs), ...(extra || {}) }, extra ? null : s.style);
  M.coef = [coefEquipe(M.sides[0], M.sides[1]), coefEquipe(M.sides[1], M.sides[0])];
  for (let kk = 0; kk < 2; kk++) for (const e of M.E.teams[kk].roster) {
    const j = joueur(M.sides[kk], M.ids[kk][e.rid]); if (!j) continue;
    e.a = enMoteur(qualites(j, M.coef[kk]));
    const p = M.E.teams[kk].players.find(x => x.rid === e.rid);
    if (p) { p.a = e.a; p.top = 7.1 + 1.7 * e.a.pace; p.acc = 3.3 + 2.2 * e.a.accel; }      // mêmes formules que le moteur (topOf, accOf)
  }
  void T;
}
// en fin de match, la fraîcheur perdue dans le moteur devient de la forme en moins
function fatigue(M) {
  M.E.teams.forEach((T, k) => {
    for (const p of T.players) T.roster[p.rid].stam = p.stam;
    for (const e of T.roster) {
      if (e.stam >= 1) continue;
      const j = joueur(M.sides[k], M.ids[k][e.rid]); if (!j) continue;
      j.forme = Math.max(5, j.forme - (1 - e.stam) * 70 * (M.sides[k].fatigue || 1));
    }
  });
}

// match complet sans affichage (tests, équilibrage)
export function simulerMatchPhysique(dom, ext, rng, seed) {
  const M = creerMatchPhysique(dom, ext, rng, seed);
  avancer(M, Infinity);
  return M;
}
