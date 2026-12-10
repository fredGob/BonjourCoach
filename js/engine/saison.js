// Saison : création des effectifs, calendrier aller-retour, classement, progression des joueurs.
import { CLUBS, PRENOMS, NOMS } from '../data.js';
import { CYCLE, STYLES, onzeAuto } from './tactique.js';

export const NB_SEANCES = 3;          // séances par semaine
export const PLAFOND_PROGRES = 3;     // points de niveau gagnés au maximum sur la saison
export const XP_NIVEAU = 100;         // expérience pour un point de niveau
export const RECUP_JOUR = 9;          // forme regagnée par jour
export const COUT_MATCH = 27;         // forme perdue par un titulaire
export const NB_REMPLACANTS = 3;      // remplaçants sur la feuille de match (les autres ne sont pas convoqués)

// 18 joueurs par club : 11 titulaires + 3 remplaçants sur la feuille (règle du district), 4 non convoqués chaque dimanche
const POSTES = ['GB', 'GB', 'DEF', 'DEF', 'DEF', 'DEF', 'DEF', 'DEF', 'MIL', 'MIL', 'MIL', 'MIL', 'MIL', 'MIL', 'ATT', 'ATT', 'ATT', 'ATT'];
const NUMS = [1, 16, 2, 3, 4, 5, 13, 14, 6, 8, 10, 7, 15, 17, 9, 11, 12, 18];
const TITULAIRES = [0, 2, 3, 4, 5, 8, 9, 10, 11, 14, 15];

export function creerEffectif(club, rng, uid) {
  const vus = new Set();
  return POSTES.map((poste, i) => {
    let prenom, nom;
    do { prenom = rng.pick(PRENOMS); nom = rng.pick(NOMS); } while (vus.has(prenom + nom));
    vus.add(prenom + nom);
    // 11 titulaires autour du niveau du club, remplaçants un peu en dessous
    const titulaire = TITULAIRES.includes(i);
    const niveau = Math.round(club.niveau + (titulaire ? 2 : -4) + (rng.next() + rng.next() - 1) * 7);
    return {
      id: `${club.id}-${uid++}`, prenom, nom, poste, num: NUMS[i],
      ecole: club.style,   // formé au style du club : ses qualités utiles à ce style sont plus fortes
      niveau, niveau0: niveau, xp: 0, forme: 100, moral: 2 + (rng.chance(0.3) ? 1 : 0),
      matchs: 0, buts: 0, passes: 0, notes: [], sansJouer: 0, parle: -1,
    };
  });
}

export function creerSaison(clubJoueur, rng) {
  const clubs = CLUBS.map(c => {
    const maitrise = Object.fromEntries(CYCLE.map(s => [s, s === c.style ? c.maitrise : 15]));
    return {
      id: c.id, nom: c.nom, court: c.court, c1: c.c1, c2: c.c2, style: c.style, adapte: !!c.adapte,
      maitrise, je: c.je, formation: { possession: '4-3-3', bloc: '5-3-2', direct: '4-4-2', contre: '4-5-1', pressing: '4-3-3' }[c.style],
      curseurs: { ...STYLES[c.style].ideal }, joueurs: creerEffectif(c, rng, 1),
    };
  });
  // le club du joueur repart d'une maîtrise moyenne partout (c'est au coach de construire)
  const moi = clubs.find(c => c.id === clubJoueur);
  for (const s of CYCLE) moi.maitrise[s] = s === moi.style ? 30 : 15;
  // ordre aléatoire pour le calendrier
  const ordre = clubs.map((_, i) => i);
  for (let i = ordre.length - 1; i > 0; i--) { const j = rng.int(0, i); [ordre[i], ordre[j]] = [ordre[j], ordre[i]]; }
  return { clubs, cal: calendrier(ordre), resultats: [] };
}

// méthode du cercle : n-1 journées aller, puis le retour en inversant domicile et extérieur
export function calendrier(ids) {
  const n = ids.length, t = ids.slice(), aller = [];
  for (let r = 0; r < n - 1; r++) {
    const j = [];
    for (let k = 0; k < n / 2; k++) {
      const a = t[k], b = t[n - 1 - k];
      j.push(r % 2 === 0 ? [a, b] : [b, a]);
    }
    aller.push(j);
    t.splice(1, 0, t.pop()); // rotation (le premier reste fixe)
  }
  return aller.concat(aller.map(j => j.map(([a, b]) => [b, a])));
}

export function classement(S) {
  const t = S.clubs.map((c, i) => ({ i, nom: c.nom, court: c.court, j: 0, g: 0, n: 0, p: 0, bp: 0, bc: 0, pts: 0, forme: [] }));
  for (const journee of S.resultats) for (const r of journee) {
    const A = t[r.d], B = t[r.e];
    A.j++; B.j++; A.bp += r.bd; A.bc += r.be; B.bp += r.be; B.bc += r.bd;
    if (r.bd > r.be) { A.g++; B.p++; A.pts += 3; A.forme.push('V'); B.forme.push('D'); }
    else if (r.bd < r.be) { B.g++; A.p++; B.pts += 3; A.forme.push('D'); B.forme.push('V'); }
    else { A.n++; B.n++; A.pts++; B.pts++; A.forme.push('N'); B.forme.push('N'); }
  }
  return t.sort((a, b) => b.pts - a.pts || (b.bp - b.bc) - (a.bp - a.bc) || b.bp - a.bp || a.nom.localeCompare(b.nom));
}
export function rang(S, i) { return classement(S).findIndex(r => r.i === i) + 1; }

// progression : l'expérience se transforme en niveau, dans la limite du plafond de saison
export function gagnerXp(j, xp) {
  j.xp += xp;
  let monte = 0;
  while (j.xp >= XP_NIVEAU && j.niveau - j.niveau0 < PLAFOND_PROGRES) { j.xp -= XP_NIVEAU; j.niveau++; monte++; }
  if (j.niveau - j.niveau0 >= PLAFOND_PROGRES) j.xp = Math.min(j.xp, XP_NIVEAU - 1);
  return monte;
}
// rendement décroissant de la maîtrise
export function gagnerMaitrise(m, gain) { return Math.min(100, m + gain * (1 - m / 125)); }

// clubs gérés par l'ordinateur : forme stable, onze automatique
export function onzeIA(club) { return onzeAuto(club.joueurs, club.formation); }
// remplaçants : on garde ceux déjà choisis (hors onze), puis on complète par les meilleurs, avec un gardien si possible
export function bancAuto(joueurs, onze, garde = []) {
  const pris = new Set(onze.map(o => o.id)), banc = garde.filter(id => !pris.has(id) && joueurs.some(j => j.id === id)).slice(0, NB_REMPLACANTS);
  const val = j => j.niveau * (0.85 + 0.15 * j.forme / 100) - (j.blesse ? 999 : 0);
  const libres = joueurs.filter(j => !pris.has(j.id) && !banc.includes(j.id)).sort((a, b) => val(b) - val(a));
  const gbBanc = banc.some(id => joueurs.find(j => j.id === id).poste === 'GB');
  if (!gbBanc && banc.length < NB_REMPLACANTS) { const g = libres.find(j => j.poste === 'GB'); if (g) { banc.push(g.id); libres.splice(libres.indexOf(g), 1); } }
  while (banc.length < NB_REMPLACANTS && libres.length) banc.push(libres.shift().id);
  return banc;
}
