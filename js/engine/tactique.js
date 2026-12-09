// Règles tactiques pures (aucun affichage) : styles, cycle fort/faible, curseurs, force d'une équipe.
// Le cycle : chaque style bat les deux suivants et perd contre les deux précédents.

export const STYLES = {
  possession: { nom: 'Possession', court: 'POS', couleur: '#4f8fc0', ideal: { largeur: 4, pressing: 3, bloc: 4 },
    desc: 'Garder le ballon, user l\'adversaire par la patience.' },
  bloc: { nom: 'Bloc bas', court: 'BLO', couleur: '#7a8a5a', ideal: { largeur: 2, pressing: 2, bloc: 1 },
    desc: 'Défendre près de son but, fermer les espaces.' },
  direct: { nom: 'Jeu direct', court: 'DIR', couleur: '#c07a3a', ideal: { largeur: 3, pressing: 3, bloc: 3 },
    desc: 'Ballons longs vers l\'avant, deuxièmes ballons.' },
  contre: { nom: 'Contre-attaque', court: 'CON', couleur: '#b84a5a', ideal: { largeur: 3, pressing: 2, bloc: 2 },
    desc: 'Laisser venir puis frapper vite dans le dos.' },
  pressing: { nom: 'Pressing haut', court: 'PRE', couleur: '#8a5ab0', ideal: { largeur: 3, pressing: 5, bloc: 5 },
    desc: 'Harceler la relance, récupérer haut.' },
};
export const CYCLE = ['possession', 'bloc', 'direct', 'contre', 'pressing'];

// +1 : a bat b ; -1 : a perd contre b ; 0 : neutre (même style)
export function duel(a, b) {
  if (a === b) return 0;
  const i = CYCLE.indexOf(a), j = CYCLE.indexOf(b), d = (j - i + 5) % 5;
  return d === 1 || d === 2 ? 1 : -1;
}
export function battus(s) { return CYCLE.filter(x => duel(s, x) === 1); }
export function batteurs(s) { return CYCLE.filter(x => duel(s, x) === -1); }

export const FORMATIONS = {
  '4-4-2': { GB: 1, DEF: 4, MIL: 4, ATT: 2 },
  '4-3-3': { GB: 1, DEF: 4, MIL: 3, ATT: 3 },
  '4-5-1': { GB: 1, DEF: 4, MIL: 5, ATT: 1 },
  '3-5-2': { GB: 1, DEF: 3, MIL: 5, ATT: 2 },
  '5-3-2': { GB: 1, DEF: 5, MIL: 3, ATT: 2 },
};
// petit bonus de formation selon le style (cohérence)
const FORM_STYLE = {
  possession: ['4-3-3', '3-5-2'], bloc: ['5-3-2', '4-5-1'], direct: ['4-4-2', '3-5-2'],
  contre: ['4-5-1', '5-3-2', '4-4-2'], pressing: ['4-3-3', '4-4-2'],
};

// bonus de style selon la maîtrise (0..100)
export function bonusStyle(monStyle, sonStyle, maitrise = 0) {
  const m = Math.max(0, Math.min(100, maitrise)) / 100, d = duel(monStyle, sonStyle);
  if (d > 0) return 0.10 + 0.10 * m;
  if (d < 0) return -0.15 + 0.10 * m;
  return 0.02 * m;
}
export function bonusCurseurs(style, c) {
  const id = STYLES[style].ideal;
  const ecart = Math.abs(c.largeur - id.largeur) + Math.abs(c.pressing - id.pressing) + Math.abs(c.bloc - id.bloc); // 0..12
  return 0.05 * Math.max(0, 1 - ecart / 6);
}
export function bonusFormation(style, f) { return FORM_STYLE[style]?.includes(f) ? 0.02 : 0; }
export function bonusEquipe(je) { return 0.08 * Math.max(0, Math.min(100, je)) / 100; }
export const MORAL = ['Au plus bas', 'Morose', 'Correct', 'Bon', 'Excellent']; // 0..4
export function bonusMoral(m) { return (m - 2) * 0.025; }

// niveau effectif d'un joueur à un poste (hors poste : -25 %, gardien hors cage : -50 %)
export function niveauAuPoste(j, poste) {
  if (j.poste === poste) return j.niveau;
  if (j.poste === 'GB' || poste === 'GB') return j.niveau * 0.5;
  return j.niveau * 0.75;
}

// onze = [{ j, poste }] ; renvoie le détail de la force
export function forceEquipe({ onze, style, curseurs, formation, maitrise, jeuEquipe, adverse }) {
  const n = onze.length || 1;
  const N = onze.reduce((s, o) => s + niveauAuPoste(o.j, o.poste), 0) / n;
  const f = onze.reduce((s, o) => s + o.j.forme, 0) / n / 100;
  const moral = Math.round(onze.reduce((s, o) => s + o.j.moral, 0) / n);
  const b = {
    style: adverse ? bonusStyle(style, adverse, maitrise?.[style] || 0) : 0,
    equipe: bonusEquipe(jeuEquipe),
    curseurs: bonusCurseurs(style, curseurs),
    formation: bonusFormation(style, formation),
    moral: bonusMoral(moral),
  };
  const total = b.style + b.equipe + b.curseurs + b.formation + b.moral;
  const F = N * (0.85 + 0.15 * f) * (1 + total);
  return { F, N, forme: f, moral, b, total };
}

// choix automatique du onze : meilleurs joueurs par poste, selon niveau × forme
export function onzeAuto(joueurs, formation, exclus = new Set()) {
  const besoin = FORMATIONS[formation], pris = new Set(), onze = [];
  const val = j => j.niveau * (0.85 + 0.15 * j.forme / 100) - (j.blesse ? 999 : 0);
  for (const poste of ['GB', 'DEF', 'MIL', 'ATT']) {
    const cand = joueurs.filter(j => j.poste === poste && !exclus.has(j.id) && !j.blesse).sort((a, b) => val(b) - val(a));
    for (let k = 0; k < besoin[poste]; k++) {
      let j = cand.find(x => !pris.has(x.id));
      if (!j) j = joueurs.filter(x => !pris.has(x.id) && !exclus.has(x.id) && x.poste !== 'GB').sort((a, b) => val(b) - val(a))[0];
      if (j) { pris.add(j.id); onze.push({ id: j.id, poste }); }
    }
  }
  return onze;
}
