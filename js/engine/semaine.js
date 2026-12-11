// Déroulé de la saison sans affichage : nouvelle partie, séances, fin de journée, jour de match.
// Toute la partie tient dans l'objet G (sauvegardé tel quel).
import { makeRng } from './rng.js';
import { SCENARIOS } from '../data.js';
import { STYLES, CYCLE, onzeAuto, FORMATIONS, battus } from './tactique.js';
import { creerEffectif, onzeIA as onzeAutoIA, creerSaison, jouerAller, statsAller, classement, rang, gagnerXp, gagnerMaitrise, onzeIA, bancAuto, NB_SEANCES, NB_REMPLACANTS, RECUP_JOUR, COUT_MATCH } from './saison.js';
import { creerMatch, simulerMatch, noter } from './combat.js';

// difficulté choisie avec le profil de l'entraîneur : points de niveau ajoutés à tout notre effectif
export const DIFFICULTES = {
  facile: { nom: 'Facile', niveau: 3, sub: 'Effectif plus fort (+3 de niveau).' },
  normal: { nom: 'Normal', niveau: 0, sub: 'Le défi prévu.' },
  difficile: { nom: 'Difficile', niveau: -2, sub: 'Effectif un peu plus faible (−2 de niveau).' },
};
export function nouvellePartie(slot, clubId, seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0, { difficulte = 'normal', miSaison = true } = {}) {
  const rng = makeRng(seed);
  const S = creerSaison(clubId, rng);
  const me = S.clubs.findIndex(c => c.id === clubId), club = S.clubs[me];
  const bonus = DIFFICULTES[difficulte]?.niveau || 0;
  for (const j of club.joueurs) { j.niveau += bonus; j.niveau0 += bonus; }
  // départ à la trêve : les matchs aller sont déjà joués, classement proche de l'objectif (ou un peu en dessous)
  const sc = SCENARIOS[clubId], histo = [];
  let depart = 0;
  if (miSaison && sc?.depart) {
    const place = sc.echec?.type === 'place' ? sc.echec.max : 1;
    jouerAller(S, me, { ...sc.depart, place }, rng);
    statsAller(S, rng);
    depart = S.resultats.length;
    S.resultats.forEach((jr, w) => { const r = jr.find(x => x.d === me || x.e === me), dom = r.d === me;
      histo.push({ semaine: w, adv: S.clubs[dom ? r.e : r.d].nom, score: dom ? [r.bd, r.be] : [r.be, r.bd], dom, ancien: true }); });
  }
  const onze = onzeAuto(club.joueurs, club.formation);
  return {
    v: 1, slot, seed, debut: Date.now(), temps: 0, clubId, me, difficulte, depart,
    semaine: depart, jour: 0, x: 7, y: 22, dir: 'up',
    S, moi: {
      formation: club.formation, style: club.style, orientation: 'equilibre', curseurs: { ...STYLES[club.style].ideal },
      onze, banc: bancAuto(club.joueurs, onze), seances: 0, seanceJour: false, bureauJour: false, faveur: -1,
    },
    scout: {}, flags: {}, fini: false, histo, tel: { fils: {}, groupe: -1 },
  };
}
// partie jetable pour un match rapide : un club jouable contre le club de niveau le plus proche,
// niveaux alignés, moral neutre (2) et forme pleine des deux côtés, styles connus.
// niveau du match rapide (demande de Fred) : écart de niveau de notre effectif sur l'adversaire
export const NIVEAUX_RAPIDE = {
  facile: { nom: 'Facile', ecart: +(globalThis.process?.env?.BC_RF) || 5, sub: 'Ton effectif est bien meilleur que le leur.' },
  moyen: { nom: 'Moyen', ecart: +(globalThis.process?.env?.BC_RM) || 1, sub: 'Ton effectif est très légèrement meilleur.' },
  difficile: { nom: 'Difficile', ecart: +(globalThis.process?.env?.BC_RD) || -2, sub: 'Ton effectif est un peu moins bon que le leur.' },
};
export function partieMatchRapide(seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0, niveau = 'moyen') {
  const rng = makeRng(seed), id = rng.pick(['staubin', 'montclar', 'tilleuls']);
  const G = nouvellePartie(0, id, seed, { miSaison: false }), moi = G.S.clubs[G.me];
  // niveau d'un club = moyenne de ses 11 meilleurs joueurs
  const niv = c => c.joueurs.map(j => j.niveau).sort((a, b) => b - a).slice(0, 11).reduce((a, b) => a + b, 0) / 11;
  const nm = niv(moi), autres = G.S.clubs.map((c, i) => ({ c, i, e: Math.abs(niv(c) - nm) })).filter(x => x.i !== G.me && x.c.style !== moi.style);
  const ecart = Math.min(...autres.map(x => x.e));
  const { c: adv, i: ia } = rng.pick(autres.filter(x => x.e - ecart < 1));
  const d = Math.round(nm - niv(adv) - (NIVEAUX_RAPIDE[niveau]?.ecart ?? 0));
  for (const j of adv.joueurs) { j.niveau += d; j.niveau0 += d; }
  for (const c of [moi, adv]) for (const j of c.joueurs) { j.moral = 2; j.forme = 100; }
  G.S.cal = [[rng.chance(0.5) ? [G.me, ia] : [ia, G.me]]];
  G.scout[0] = true; G.debug = true;
  return G;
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
// Séances à thème (validé par Fred, 10/12) : chaque thème fait progresser plusieurs styles, avec des poids.
// Le match d'entraînement fait un peu tout et soude le groupe, mais il coûte beaucoup de forme.
// Plus de mini-jeu (supprimés pour l'instant) : une séance vaut une séance « standard ».
export const THEMES = {
  circulation: { nom: 'Circulation du ballon', poids: { possession: 0.6, contre: 0.3, direct: 0.1 }, forme: 10, je: 1.5 },
  defense: { nom: 'Défense en équipe', poids: { bloc: 0.6, pressing: 0.25, contre: 0.15 }, forme: 10, je: 1.5 },
  but: { nom: 'Devant le but', poids: { direct: 0.5, contre: 0.3, possession: 0.2 }, forme: 8, je: 1.5 },
  transitions: { nom: 'Transitions rapides', poids: { contre: 0.6, direct: 0.25, pressing: 0.15 }, forme: 12, je: 1.5 },
  pressing: { nom: 'Pressing et récupération', poids: { pressing: 0.6, contre: 0.25, bloc: 0.15 }, forme: 14, je: 1.5 },
  match: { nom: 'Match d\'entraînement', poids: { possession: 0.2, bloc: 0.2, direct: 0.2, contre: 0.2, pressing: 0.2 }, forme: 20, je: 4, xp: 8 },
};
// anciens noms de thème (outils d'équilibrage, vieilles sauvegardes) : le thème qui travaille le plus ce style
export const THEME_DU_STYLE = { possession: 'circulation', bloc: 'defense', direct: 'but', contre: 'transitions', pressing: 'pressing', equipe: 'match' };
export const MAITRISE_SEANCE = 6.4;   // points de maîtrise répartis par séance (même total qu'avant)
export const INTENSE = { gain: 1.5, forme: 1.8 };
export function peutSeance(G) { return journeeLibre(G) && G.moi.seances < NB_SEANCES; }

// ------------------------------------------------------------------ une activité par jour
// Idée de Fred (10/12) : toute action qui change l'équipe prend la journée. Du lundi au samedi,
// UNE activité par jour : séance (3 max/semaine), vidéo de l'adversaire, repas d'équipe, rendez-vous
// avec le président (1 fois chacun par semaine) ou repos. Discussions, compo et tactique restent libres.
export const ACTIVITES = {
  seance: 'Séance d\'entraînement', video: 'Vidéo de l\'adversaire', repas: 'Repas d\'équipe',
  president: 'Rendez-vous avec le président', repos: 'Journée de repos',
};
export const REPAS = { moral: 1, je: 2 };      // repas d'équipe : moral +1 pour tous, jeu d'équipe +2
export const REPOS_FORME = 15;                  // repos : forme en plus de la récupération normale
// anciennes sauvegardes : seanceJour / bureauJour comptent comme une journée prise
export const activiteDuJour = G => G.moi.activite || (G.moi.seanceJour ? 'seance' : G.moi.bureauJour ? 'video' : null);
export const journeeLibre = G => !G.fini && G.jour < 6 && !activiteDuJour(G);
export const videoFaite = G => G.moi.video === G.semaine;
export const repasFait = G => G.moi.repas === G.semaine;
function prendreJournee(G, a) { G.moi.activite = a; }
export function regarderVideo(G) { G.scout[G.semaine] = true; G.moi.video = G.semaine; prendreJournee(G, 'video'); } // bonus du dimanche : voir degatsMoyens (combat.js)
export function repasEquipe(G) {
  const club = monClub(G);
  club.je = Math.min(100, club.je + REPAS.je);
  for (const j of club.joueurs) j.moral = Math.min(4, j.moral + REPAS.moral);
  G.moi.repas = G.semaine; prendreJournee(G, 'repas');
}
export function repos(G) {
  for (const j of monClub(G).joueurs) j.forme = Math.min(100, j.forme + REPOS_FORME);
  prendreJournee(G, 'repos');
}

// étoiles (0 à 3) : la qualité de la séance (adjoint 1,5 ; carte tirée 0-3 ; quiz : 1 par bonne réponse).
// Elles multiplient les gains : 0 ★ ×0,5 · 1,5 ★ ×1 · 3 ★ ×1,5. La perte de forme ne change pas.
export const multEtoiles = e => 0.5 + e / 3;
export const ETOILES_ADJOINT = 1.5;
// intense : gains ×1,5, forme ×1,8. Renvoie le détail des gains.
export function faireSeance(G, theme, intense = false, etoiles = ETOILES_ADJOINT) {
  if (!THEMES[theme]) theme = THEME_DU_STYLE[theme] || 'match';
  const club = monClub(G), T = THEMES[theme], k = (intense ? INTENSE.gain : 1) * multEtoiles(etoiles), sc = scenario(G);
  const res = { theme, intense, etoiles, maitrises: {}, je: 0, cout: 0, montees: [] };
  for (const [style, p] of Object.entries(T.poids)) {
    const avant = club.maitrise[style];
    club.maitrise[style] = gagnerMaitrise(avant, MAITRISE_SEANCE * p * k);
    res.maitrises[style] = club.maitrise[style] - avant;
  }
  const avantJe = club.je; club.je = Math.min(100, club.je + T.je * k * (1 - club.je / 130)); res.je = club.je - avantJe;
  res.cout = Math.round(T.forme * (intense ? INTENSE.forme : 1) * (sc.fatigue || 1));
  for (const j of club.joueurs) {
    j.forme = Math.max(5, j.forme - res.cout);
    const m = gagnerXp(j, Math.round((T.xp || 6) * k));
    if (m) res.montees.push({ id: j.id, nom: j.prenom + ' ' + j.nom, niveau: j.niveau });
  }
  G.moi.seances++; G.moi.seanceJour = true; prendreJournee(G, 'seance');
  return res;
}

// ------------------------------------------------------------------ journées
export function finJournee(G) {
  for (const c of G.S.clubs) for (const j of c.joueurs) j.forme = Math.min(100, j.forme + RECUP_JOUR);
  G.jour++; G.moi.seanceJour = false; G.moi.bureauJour = false; G.moi.activite = null;
}
export function faveurPresident(G) {
  const f = scenario(G).faveur, club = monClub(G);
  if (f.effet.je) club.je = Math.min(100, club.je + f.effet.je);
  for (const j of club.joueurs) {
    if (f.effet.moral) j.moral = Math.min(4, j.moral + f.effet.moral);
    if (f.effet.forme) j.forme = Math.max(5, j.forme + f.effet.forme);
  }
  G.moi.faveur = G.semaine; G.moi.bureauJour = true; prendreJournee(G, 'president');
}
// Discussions (choix de Fred, 10/12) : 3 vraies discussions par semaine, vestiaire et téléphone confondus.
// Un joueur ne vient te parler que s'il a une raison (raisonDeParler) ; les autres te saluent seulement.
export const NB_DISCUSSIONS = 3;
export const discussions = G => G.moi.discuSemaine === G.semaine ? (G.moi.discussions || 0) : 0;
export const peutDiscuter = G => discussions(G) < NB_DISCUSSIONS;
export function compterDiscussion(G) { G.moi.discussions = discussions(G) + 1; G.moi.discuSemaine = G.semaine; }
export function raisonDeParler(G, j) {
  if (j.parle === G.semaine) return null;
  if (j.nonConvoque === G.semaine - 1) return 'nonConvoque';
  if (j.promesse === G.semaine) return 'promesse';
  if (j.moral <= 1) return 'inquiet';
  if (j.forme < 55) return 'fatigue';
  const d = j.dernier;
  if (d && d.semaine === G.semaine - 1 && d.joue && ((d.buts || 0) >= 2 || (d.note != null && (d.note >= 8 || d.note <= 4.5)))) return 'match';
  return null;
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
    return { club, onze, style: t.style, curseurs: { ...t.curseurs }, formation: t.formation, orientation: t.orientation || 'equilibre', maitrise: club.maitrise, je: club.je,
      banc: bancAuto(club.joueurs, onze, t.banc || []), fatigue: sc.fatigue || 1, ia: false };
  }
  const onze = onzeIA(club);
  const orientation = { bloc: 'defensif', contre: 'defensif', pressing: 'offensif', direct: 'offensif' }[club.style] || 'equilibre';
  return { club, onze, style: club.style, curseurs: { ...club.curseurs }, formation: club.formation, orientation, maitrise: club.maitrise, je: club.je,
    banc: bancAuto(club.joueurs, onze), ia: true, adapte: club.adapte };
}

// match façon combat de dresseurs (js/engine/combat.js)
// match amical de reprise (idée de Fred) : contre une équipe très faible, pour apprendre le match avec les conseils de Momo.
// Rien n'est enregistré : ni classement, ni forme, ni statistiques.
export function adversaireAmical(G, rng) {
  const moi = monClub(G), niv = moi.joueurs.reduce((s, j) => s + j.niveau, 0) / moi.joueurs.length;
  const style = battus(G.moi.style)[0] || CYCLE[0];
  const club = { id: 'amical', nom: 'AS Petit-Bourg', court: 'ASP', c1: '#8a8a7a', c2: '#f0ead8', style, adapte: false, je: 30,
    maitrise: Object.fromEntries(CYCLE.map(s => [s, s === style ? 30 : 10])), formation: '4-4-2', curseurs: { ...STYLES[style].ideal } };
  club.joueurs = creerEffectif({ id: 'amical', niveau: niv - 10, style }, rng, 1);
  const onze = onzeAutoIA(club);
  const lui = { club, onze, style, curseurs: { ...club.curseurs }, formation: club.formation, orientation: 'equilibre', maitrise: club.maitrise, je: club.je,
    banc: bancAuto(club.joueurs, onze), ia: true, erreur: 0.6, handicap: 0.6 };
  return lui;
}
export function preparerAmical(G, rng, lui = adversaireAmical(G, rng)) { return { M: creerMatch(side(G, G.me), lui, rng), k: 0 }; }

// part des choix au hasard du coach adverse (pour que le match ne soit pas trop dur)
const envS = globalThis.process?.env || {};
export const NIVEAU_IA = {
  facile: { erreur: 0.6, handicap: +envS.BC_HANDF || 0.6 },
  normal: { erreur: 0.3, handicap: +envS.BC_HAND || 0.8 },
  difficile: { erreur: 0.1, handicap: 1 },
};
export function preparerMatch(G, rng) {
  const pm = prochainMatch(G);
  const a = side(G, pm.dom ? G.me : pm.adv), b = side(G, pm.dom ? pm.adv : G.me);
  if (videoFaite(G)) (pm.dom ? a : b).video = true;
  const adv = pm.dom ? b : a, nv = NIVEAU_IA[G.difficulte] || NIVEAU_IA.normal;   // le coach adverse est plus ou moins malin selon la difficulté
  adv.erreur = nv.erreur; adv.handicap = nv.handicap;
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
  G.semaine++; G.jour = 0; G.moi.seances = 0; G.moi.seanceJour = false; G.moi.bureauJour = false; G.moi.activite = null;
  if (G.semaine >= G.S.cal.length) G.fini = true;
  return res;
}

// conditions d'échec et de victoire du scénario
export function verdict(G) {
  const sc = scenario(G), r = rang(G.S, G.me);
  if (sc.echec?.type === 'mi-saison' && G.semaine === sc.echec.journee && r > sc.echec.max) return { fin: true, gagne: false, raison: 'renvoi', rang: r };
  if (!G.fini) return { fin: false, rang: r };
  if (r === 1) return { fin: true, gagne: true, raison: 'titre', rang: r };
  if (sc.echec?.type === 'place' && r > sc.echec.max) return { fin: true, gagne: false, raison: sc.echec.raison || 'disparition', rang: r };
  return { fin: true, gagne: sc.echec?.type === 'place' ? true : false, raison: 'fin', rang: r };
}
export { classement, rang, NB_SEANCES, NB_REMPLACANTS, FORMATIONS, noter, bancAuto };
