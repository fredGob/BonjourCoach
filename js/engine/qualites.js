// Les 21 qualités d'un joueur, notées sur 100, tirées de son niveau, de son poste et de sa forme.
// Toujours les mêmes pour un joueur donné (points forts fixes). Servent à la fiche joueur et au match au tour par tour.
// Repère : 70 pour un joueur de niveau 50 en pleine forme ; +2,2 par point de niveau.
export const QUALITES = [['pace', 'vitesse', 'Vitesse'], ['accel', 'acceleration', 'Accélération'], ['stamina', 'endurance', 'Endurance'], ['passing', 'passe', 'Passe'], ['vision', 'vision', 'Vision du jeu'],
  ['firstTouch', 'prise_de_balle', 'Prise de balle'], ['dribbling', 'dribble', 'Dribble'], ['finishing', 'finition', 'Finition'], ['longShots', 'frappe_de_loin', 'Frappe de loin'], ['tackling', 'tacle', 'Tacle'], ['positioning', 'placement', 'Placement'],
  ['anticipation', 'anticipation', 'Anticipation'], ['decisions', 'lucidite', 'Lucidité'], ['composure', 'sang_froid', 'Sang-froid'], ['workRate', 'volume_de_course', 'Volume de course'], ['aggression', 'agressivite', 'Agressivité'],
  ['flair', 'gout_du_risque', 'Goût du risque'], ['heading', 'jeu_de_tete', 'Jeu de tête'], ['offBall', 'appels', 'Appels de balle'], ['reflexes', 'reflexes', 'Réflexes'], ['handling', 'mains', 'Jeu de mains']];
export const ECHELLE = 2.2;
// note de base (sur 100 ; la fiche l'affiche sur 20) d'un joueur de niveau 50 : 45, soit 9/20, un joueur de district moyen
export const BASE = 45;
const FORT = 1.3;   // les points forts et faibles de poste sont un peu plus marqués (+2 à +3 sur 20)
// profil par poste : écart à la note de base, qualité par qualité
const PROFIL = {
  GB: { reflexes: 10, handling: 10, positioning: 4, composure: 2, pace: -12, accel: -8, dribbling: -22, finishing: -35, longShots: -25, offBall: -25, tackling: -15, flair: -15, heading: -8 },
  DEF: { tackling: 9, positioning: 8, heading: 7, anticipation: 4, aggression: 5, finishing: -15, longShots: -8, dribbling: -8, flair: -8, offBall: -10, vision: -4 },
  MIL: { passing: 8, vision: 8, stamina: 6, workRate: 6, decisions: 4, firstTouch: 4, heading: -4, finishing: -4 },
  ATT: { finishing: 10, offBall: 10, pace: 5, accel: 5, dribbling: 5, composure: 3, tackling: -15, positioning: -8, workRate: -3 },
};
// qualités travaillées par l'« école » du club (style dans lequel le joueur a été formé) : +ECOLE
const ECOLE = +(globalThis.process?.env?.BC_ECOLE) || 5;
const QUALITES_ECOLE = {
  possession: ['passing', 'firstTouch', 'vision', 'composure'],
  bloc: ['positioning', 'heading', 'tackling', 'composure'],
  direct: ['heading', 'aggression', 'offBall', 'anticipation'],
  contre: ['pace', 'accel', 'finishing', 'tackling', 'anticipation'],
  pressing: ['workRate', 'aggression', 'stamina', 'anticipation', 'tackling'],
};
const GARDIEN_SEUL = ['reflexes', 'handling'];      // pour un joueur de champ, ces deux qualités restent faibles

function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) / 4294967296; }
const borne = v => Math.max(5, Math.min(99, Math.round(v)));

// renvoie { vitesse, passe, … } (clés françaises)
// sansEcole : qualités « de base », pour les notes d'équipe (l'école ne compte que dans le talent des attaques)
export function qualites(j, coef = 1, sansEcole = false) {
  const eff = j.niveau * (0.85 + 0.15 * (j.forme ?? 100) / 100), base = BASE + ECHELLE * (eff - 50) + 45 * (coef - 1), pr = PROFIL[j.poste] || {};
  const notes = {};
  for (const [cle, fichier] of QUALITES) {
    const perso = (hash(j.id + cle) - 0.5) * 10;      // ±5 : chaque joueur a ses points forts
    let v = base + (pr[cle] || 0) * FORT + perso + (!sansEcole && j.ecole && QUALITES_ECOLE[j.ecole]?.includes(cle) ? ECOLE : 0);
    if (j.poste !== 'GB' && GARDIEN_SEUL.includes(cle)) v = 12 + perso;
    notes[fichier] = borne(v);
  }
  return notes;
}
