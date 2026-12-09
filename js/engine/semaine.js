// Déroulé de la saison sans affichage : nouvelle partie, séances, fin de journée, jour de match.
// Toute la partie tient dans l'objet G (sauvegardé tel quel).
import { makeRng } from './rng.js';
import { SCENARIOS } from '../data.js';
import { STYLES, onzeAuto, FORMATIONS } from './tactique.js';
import { creerSaison, creerEffectif, classement, rang, gagnerXp, gagnerMaitrise, onzeIA, bancAuto, NB_SEANCES, NB_REMPLACANTS, RECUP_JOUR, COUT_MATCH } from './saison.js';
import { creerMatch, simulerMatch, noter } from './combat.js';

export function nouvellePartie(slot, clubId, seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0) {
  const rng = makeRng(seed);
  const S = creerSaison(clubId, rng);
  const me = S.clubs.findIndex(c => c.id === clubId), club = S.clubs[me];
  const onze = onzeAuto(club.joueurs, club.formation);
  return {
    v: 1, slot, seed, debut: Date.now(), temps: 0, clubId, me,
    semaine: 0, jour: 0, x: 7, y: 22, dir: 'up',
    S, moi: {
      formation: club.formation, style: club.style, curseurs: { ...STYLES[club.style].ideal },
      onze, banc: bancAuto(club.joueurs, onze), seances: 0, seanceJour: false, bureauJour: false, faveur: -1,
    },
    scout: {}, flags: {}, fini: false, histo: [], tel: { fils: {}, groupe: -1 },
  };
}
export const monClub = G => G.S.clubs[G.me];
export const scenario = G => SCENARIOS[G.clubId];

export function prochainMatch(G, semaine = G.semaine) {
  const j = G.S.cal[semaine]; if (!j) return null;
  const m = j.find(([a, b]) => a === G.me || b === G.me);
  const dom = m[0] === G.me;
  return { adv: dom ? m[1] : m[0], dom, club: G.S.clubs[dom ? m[1] : m[0]] };
}

// ------------------------------------------------------------------ séances
export const THEMES = {
  possession: { nom: 'Possession', jeu: 'toro', style: 'possession' },
  pressing: { nom: 'Pressing haut', jeu: 'chasse', style: 'pressing' },
  bloc: { nom: 'Bloc bas', jeu: 'chasse', style: 'bloc' },
  contre: { nom: 'Contre-attaque', jeu: 'toro', style: 'contre', rapide: true },
  direct: { nom: 'Jeu direct', jeu: 'toro', style: 'direct', rapide: true },
  equipe: { nom: 'Jeu d\'équipe', jeu: 'toro', style: null },
};
export function peutSeance(G) { return !G.fini && G.jour < 6 && !G.moi.seanceJour && G.moi.seances < NB_SEANCES; }

// etoiles : 0..3, intense : bool. Renvoie le détail des gains.
export function faireSeance(G, theme, etoiles, intense) {
  const club = monClub(G), T = THEMES[theme], k = intense ? 1.5 : 1, sc = scenario(G);
  const res = { theme, etoiles, intense, maitrise: 0, je: 0, montees: [] };
  if (T.style) {
    const avant = club.maitrise[T.style];
    club.maitrise[T.style] = gagnerMaitrise(avant, (3 + 1.7 * etoiles) * k);
    res.maitrise = club.maitrise[T.style] - avant;
  }
  const gainJe = (theme === 'equipe' ? 2 + 1.4 * etoiles : 0.5 + 0.5 * etoiles) * k;
  const avantJe = club.je; club.je = Math.min(100, club.je + gainJe * (1 - club.je / 130)); res.je = club.je - avantJe;
  const cout = (intense ? 18 : 10) * (sc.fatigue || 1);
  for (const j of club.joueurs) {
    j.forme = Math.max(5, j.forme - cout);
    const m = gagnerXp(j, Math.round((2 + 2 * etoiles) * k));
    if (m) res.montees.push({ id: j.id, nom: j.prenom + ' ' + j.nom, niveau: j.niveau });
  }
  G.moi.seances++; G.moi.seanceJour = true;
  return res;
}

// ------------------------------------------------------------------ matchs d'entraînement
// Comme les rencontres dans les hautes herbes : un adversaire de passage, un peu plus faible, une seule période.
// Ça compte comme une séance. Ce qui sert dans le match progresse : les joueurs qui réussissent leurs actions
// gagnent de l'expérience (plafond de la saison inchangé), chaque style utilisé avec succès gagne de la maîtrise.
export const SPARRINGS = [
  { nom: 'La réserve du club', court: 'RES', c1: '#5a5a5a', c2: '#e0e0e0', ecart: -7 },
  { nom: 'Les vétérans', court: 'VET', c1: '#7a5a3a', c2: '#f0e0c0', ecart: -5, style: 'bloc' },
  { nom: 'Les U19', court: 'U19', c1: '#2a7a8a', c2: '#ffffff', ecart: -6, style: 'pressing' },
  { nom: 'Sélection du dimanche matin', court: 'DIM', c1: '#8a2a4a', c2: '#f0d060', ecart: -3 },
  { nom: 'Les pompiers de la caserne', court: 'POM', c1: '#b0281c', c2: '#202020', ecart: -4, style: 'direct' },
];
export function adversaireEntrainement(G, rng) {
  const club = monClub(G), sp = rng.pick(SPARRINGS), style = sp.style || rng.pick(Object.keys(STYLES));
  const titulaires = club.joueurs.filter(j => G.moi.onze.some(o => o.id === j.id));
  const niveau = Math.round(titulaires.reduce((s, j) => s + j.niveau, 0) / (titulaires.length || 1)) + sp.ecart + rng.int(-1, 2);
  const def = { id: `sp${G.semaine}-${G.jour}`, niveau };
  const formation = { possession: '4-3-3', bloc: '5-3-2', direct: '4-4-2', contre: '4-5-1', pressing: '4-3-3' }[style];
  const c = { id: def.id, nom: sp.nom, court: sp.court, c1: sp.c1, c2: sp.c2, style, formation, je: 40, curseurs: { ...STYLES[style].ideal },
    maitrise: Object.fromEntries(Object.keys(STYLES).map(s => [s, s === style ? 45 : 15])), joueurs: creerEffectif(def, rng, 1) };
  for (const j of c.joueurs) j.forme = 100;
  const onze = onzeAuto(c.joueurs, formation);
  return { club: c, onze, style, curseurs: { ...c.curseurs }, formation, maitrise: c.maitrise, je: c.je, banc: bancAuto(c.joueurs, onze), ia: true };
}
export function preparerEntrainement(G, rng) {
  const moi = side(G, G.me), lui = adversaireEntrainement(G, rng);
  return { M: creerMatch(moi, lui, rng, 1), k: 0 };
}
// gains d'un match d'entraînement (appelé à la fin) ; compte comme une séance
export function finirEntrainement(G, M, k) {
  const club = monClub(G), sc = scenario(G), res = { maitrise: {}, je: 0, montees: [], xp: {} };
  const gagne = M.score[k] > M.score[1 - k];
  // chaque action réussie fait travailler le style qui lui ressemble ; chaque ballon récupéré, le pressing ou le bloc bas
  const styleDe = e => e.act === 'passe' ? (Math.hypot(e.vers[0] - e.de[0], e.vers[1] - e.de[1]) >= 26 ? 'direct' : 'possession') : e.act === 'dribble' ? 'contre' : 'direct';
  const gagnerStyle = (t, g) => { const avant = club.maitrise[t]; club.maitrise[t] = gagnerMaitrise(avant, g); res.maitrise[t] = (res.maitrise[t] || 0) + club.maitrise[t] - avant; };
  let derniere = null;
  for (const e of M.events) {
    if (e.type === 'action') derniere = e;
    if (e.type === 'action' && e.k === k && e.ok) gagnerStyle(styleDe(e), 0.9);
    if (e.type === 'recup' && e.k === k) gagnerStyle(derniere?.consigne === 'proteger' ? 'bloc' : 'pressing', 0.9);
  }
  const avantJe = club.je; club.je = Math.min(100, club.je + (2 + (gagne ? 1 : 0)) * (1 - club.je / 130)); res.je = club.je - avantJe;
  for (const j of club.joueurs) {
    const st = M.stats[j.id];
    if (!st) { j.forme = Math.min(100, j.forme + 3); continue; }        // repos pour ceux qui n'ont pas joué
    const xp = 4 + 3 * st.ok + 6 * st.buts + 3 * st.passes + 3 * st.arrets + 3 * st.recup + (gagne ? 3 : 0);
    res.xp[j.id] = xp;
    if (gagnerXp(j, xp)) res.montees.push({ id: j.id, nom: j.prenom + ' ' + j.nom, niveau: j.niveau });
    j.forme = Math.max(5, j.forme - 12 * (sc.fatigue || 1));
  }
  G.moi.seances++; G.moi.seanceJour = true;
  return res;
}

// ------------------------------------------------------------------ journées
export function finJournee(G) {
  for (const c of G.S.clubs) for (const j of c.joueurs) j.forme = Math.min(100, j.forme + RECUP_JOUR);
  G.jour++; G.moi.seanceJour = false; G.moi.bureauJour = false;
}
export function faveurPresident(G) {
  const f = scenario(G).faveur, club = monClub(G);
  if (f.effet.je) club.je = Math.min(100, club.je + f.effet.je);
  for (const j of club.joueurs) {
    if (f.effet.moral) j.moral = Math.min(4, j.moral + f.effet.moral);
    if (f.effet.forme) j.forme = Math.max(5, j.forme + f.effet.forme);
  }
  G.moi.faveur = G.semaine; G.moi.bureauJour = true;
}
export function parler(G, j) {
  if (j.parle === G.semaine) return false;
  j.parle = G.semaine; if (j.moral < 3) j.moral++;
  return true;
}
// promettre une place de titulaire (par message) : le moral monte, mais s'il ne joue pas dimanche il chute de 2
export function promettre(G, j) {
  j.promesse = G.semaine; if (j.moral < 4) j.moral++;
  j.parle = G.semaine;
  return true;
}

// ------------------------------------------------------------------ match
export function side(G, i, tactique = null) {
  const club = G.S.clubs[i], sc = scenario(G);
  if (i === G.me) {
    const t = tactique || G.moi;
    const onze = t.onze.map(o => ({ ...o }));
    return { club, onze, style: t.style, curseurs: { ...t.curseurs }, formation: t.formation, maitrise: club.maitrise, je: club.je,
      banc: bancAuto(club.joueurs, onze, t.banc || []), fatigue: sc.fatigue || 1, ia: false };
  }
  const onze = onzeIA(club);
  return { club, onze, style: club.style, curseurs: { ...club.curseurs }, formation: club.formation, maitrise: club.maitrise, je: club.je,
    banc: bancAuto(club.joueurs, onze), ia: true, adapte: club.adapte };
}

// match au tour par tour du coach (voir combat.js)
export function preparerMatch(G, rng) {
  const pm = prochainMatch(G);
  const a = side(G, pm.dom ? G.me : pm.adv), b = side(G, pm.dom ? pm.adv : G.me);
  return { M: creerMatch(a, b, rng), k: pm.dom ? 0 : 1, pm };
}

// IA à la mi-temps : un club « adaptable » qui est mené ou à égalité choisit un style qui bat le nôtre
export function iaMiTemps(M, kIA, rng) {
  const s = M.sides[kIA], moi = M.sides[1 - kIA];
  if (!s.adapte || M.score[kIA] > M.score[1 - kIA]) return null;
  if (!rng.chance(0.7)) return null;
  const CY = ['possession', 'bloc', 'direct', 'contre', 'pressing'];
  const i = CY.indexOf(moi.style), nouveau = CY[(i + 4) % 5]; // celui qui précède bat le nôtre
  if (nouveau === s.style) return null;
  s.style = nouveau; s.curseurs = { ...STYLES[nouveau].ideal };
  return nouveau;
}

// applique le résultat du match du joueur, simule les autres, passe à la semaine suivante
export function cloturerSemaine(G, M, k, notes, rng) {
  const club = monClub(G), moi = M.sides[k];
  const ont = new Set(Object.keys(M.stats).filter(id => club.joueurs.some(j => j.id === id)));
  const diff = M.score[k] - M.score[1 - k];
  const convoques = new Set([...G.moi.onze.map(o => o.id), ...bancAuto(club.joueurs, G.moi.onze, G.moi.banc || [])]);
  for (const j of club.joueurs) {
    if (ont.has(j.id)) {
      j.matchs++; j.sansJouer = 0;
      const st = M.stats[j.id]; j.buts += st.buts; j.passes += st.passes;
      if (notes[j.id] != null) j.notes.push(notes[j.id]);
      j.dernier = { semaine: G.semaine, joue: true, buts: st.buts, note: notes[j.id] ?? null, titulaire: !st.entre };
      gagnerXp(j, 3);
      const titulaire = st.entre === 0 || st.entre == null;
      if (!titulaire) j.forme = Math.max(5, j.forme - 8);
      j.moral = Math.max(0, Math.min(4, j.moral + (diff > 0 ? 1 : diff < 0 ? -1 : 0)));
    } else {
      if (j.promesse === G.semaine) j.moral = Math.max(0, j.moral - 2); // promesse non tenue
      j.dernier = { semaine: G.semaine, joue: false, convoque: convoques.has(j.id) };
      j.sansJouer++;
      if (!convoques.has(j.id)) { j.nonConvoque = G.semaine; j.moral = Math.max(0, j.moral - 1); } // pas dans le groupe : déçu
      else if (j.sansJouer % 2 === 0) j.moral = Math.max(0, j.moral - 1); // sur le banc sans entrer
      j.forme = Math.min(100, j.forme + RECUP_JOUR);
    }
  }
  // les titulaires ont déjà perdu de la forme pendant le match ; on cale la perte totale sur COUT_MATCH
  for (const o of moi.onze) { const j = club.joueurs.find(x => x.id === o.id); if (j) j.forme = Math.max(5, Math.min(j.forme, 100 - COUT_MATCH)); }
  if (diff > 0) club.je = Math.min(100, club.je + 1);
  // résultats de la journée
  const res = [];
  for (const [a, b] of G.S.cal[G.semaine]) {
    if (a === G.me || b === G.me) { res.push({ d: a, e: b, bd: M.score[a === G.me ? k : 1 - k], be: M.score[b === G.me ? k : 1 - k] }); continue; }
    const m = simulerMatch(side(G, a), side(G, b), rng, M2 => { iaMiTemps(M2, 0, rng); iaMiTemps(M2, 1, rng); });
    res.push({ d: a, e: b, bd: m.score[0], be: m.score[1] });
    for (const c of [G.S.clubs[a], G.S.clubs[b]]) for (const j of c.joueurs) j.forme = 100;
  }
  for (const c of G.S.clubs) if (c !== club) for (const j of c.joueurs) j.forme = 100;
  G.S.resultats.push(res);
  G.histo.push({ semaine: G.semaine, adv: M.sides[1 - k].club.nom, score: [M.score[k], M.score[1 - k]], dom: k === 0 });
  G.semaine++; G.jour = 0; G.moi.seances = 0; G.moi.seanceJour = false; G.moi.bureauJour = false;
  if (G.semaine >= G.S.cal.length) G.fini = true;
  return res;
}

// conditions d'échec et de victoire du scénario
export function verdict(G) {
  const sc = scenario(G), r = rang(G.S, G.me);
  if (sc.echec?.type === 'mi-saison' && G.semaine === sc.echec.journee && r > sc.echec.max) return { fin: true, gagne: false, raison: 'renvoi', rang: r };
  if (!G.fini) return { fin: false, rang: r };
  if (r === 1) return { fin: true, gagne: true, raison: 'titre', rang: r };
  if (sc.echec?.type === 'place' && r > sc.echec.max) return { fin: true, gagne: false, raison: 'disparition', rang: r };
  return { fin: true, gagne: sc.echec?.type === 'place' ? true : false, raison: 'fin', rang: r };
}
export { classement, rang, NB_SEANCES, NB_REMPLACANTS, FORMATIONS, noter, bancAuto };
