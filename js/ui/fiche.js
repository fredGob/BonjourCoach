// Fiche joueur : identité, niveau et progression, forme, moral, statistiques de la saison, dernières notes, qualités (sur 20).
// S'ouvre par-dessus l'écran en cours (calque du haut) : tactique, effectif, téléphone.
import { C, esc } from '../ctx.js';
import { sfx } from '../audio.js';
import { openPanel, closePanel, whenClosed } from './dialogue.js';
import { MORAL } from '../engine/tactique.js';
import { XP_NIVEAU, PLAFOND_PROGRES } from '../engine/saison.js';
import { monClub } from '../engine/semaine.js';
import { qualites } from '../engine/qualites.js';
import { personnalite } from '../ia/ia.js';

const POSTES = { GB: 'Gardien', DEF: 'Défenseur', MIL: 'Milieu', ATT: 'Attaquant' };
const moralIcone = m => ['😞', '🙁', '😐', '🙂', '😄'][m];
const formeCouleur = f => f >= 85 ? '#6fae6a' : f >= 65 ? '#c8b040' : '#c8584a';
const couleurNote = n => n >= 8 ? '#6fae6a' : n >= 6.5 ? '#a8c870' : n >= 5.5 ? '#d8b040' : '#e07a6a';
const couleurQ = v => v >= 15 ? '#8fd08a' : v >= 12 ? '#c8d070' : v >= 9 ? '#e0b050' : '#e07a6a';
// les qualités, rangées comme dans un carnet d'entraîneur (clés du fichier des équipes du moteur)
const GROUPES = [
  ['Physique', [['vitesse', 'Vitesse'], ['acceleration', 'Accélération'], ['endurance', 'Endurance'], ['volume_de_course', 'Volume de course'], ['agressivite', 'Agressivité'], ['jeu_de_tete', 'Jeu de tête']]],
  ['Technique', [['passe', 'Passe'], ['prise_de_balle', 'Prise de balle'], ['dribble', 'Dribble'], ['finition', 'Finition'], ['frappe_de_loin', 'Frappe de loin'], ['tacle', 'Tacle']]],
  ['Mental', [['vision', 'Vision du jeu'], ['placement', 'Placement'], ['anticipation', 'Anticipation'], ['lucidite', 'Lucidité'], ['sang_froid', 'Sang-froid'], ['appels', 'Appels de balle'], ['gout_du_risque', 'Goût du risque']]],
];
const GARDIEN = ['Gardien', [['reflexes', 'Réflexes'], ['mains', 'Jeu de mains']]];

function hash(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
export const age = j => 18 + (hash(j.id + 'âge') % 17);       // de 18 à 34 ans, toujours le même

function statut(G, j) {
  const t = G.moi;
  if (t.onze.some(o => o.id === j.id)) { const o = t.onze.find(x => x.id === j.id); return `Titulaire dimanche${o.poste !== j.poste ? ` <span class="bad">(hors poste : ${POSTES[o.poste].toLowerCase()})</span>` : ''}`; }
  if ((t.banc || []).includes(j.id)) return 'Remplaçant dimanche';
  return '<span class="bad">Non convoqué dimanche</span>';
}
function dernierMatch(j) {
  const d = j.dernier; if (!d) return 'Pas encore joué cette saison.';
  if (!d.joue) return d.convoque ? 'Resté sur le banc au dernier match.' : 'Pas convoqué au dernier match.';
  return `${d.titulaire ? 'Titulaire' : 'Entré en jeu'} au dernier match${d.buts ? `, ${d.buts} but${d.buts > 1 ? 's' : ''}` : ''}${d.note != null ? `, note ${d.note}` : ''}.`;
}

export function htmlFiche(G, j) {
  const p = personnalite(j), prog = j.niveau - j.niveau0, plafond = prog >= PLAFOND_PROGRES;
  const moy = j.notes.length ? (j.notes.reduce((a, b) => a + b, 0) / j.notes.length).toFixed(1) : '–';
  const q = qualites({ ...j, forme: 100 }), sur20 = k => Math.max(1, Math.min(20, Math.round(q[k] / 5)));
  const groupes = j.poste === 'GB' ? [GARDIEN, ...GROUPES] : GROUPES;
  const promesse = j.promesse === G.semaine ? '<p class="fpromesse">🤝 Tu lui as promis une place de titulaire dimanche.</p>' : '';
  return `<div class="fiche">
    <div class="fhead"><span class="fnum">${j.num}</span><div><h3>${esc(j.prenom)} ${esc(j.nom)}</h3>
      <small>${POSTES[j.poste]} · ${age(j)} ans · ${esc(p.metier)}</small><small class="muted">${esc(p.caractere)}</small></div></div>
    <p class="fstatut">${statut(G, j)}</p>${promesse}
    <div class="fjauges">
      <div><span>Niveau</span><b>${j.niveau}${prog > 0 ? ` <sup>+${prog}</sup>` : ''}</b><div class="fbarre"><div style="width:${plafond ? 100 : Math.round(100 * j.xp / XP_NIVEAU)}%;background:#7aa0d0"></div></div><small>${plafond ? 'au maximum de la saison' : 'vers le point suivant'}</small></div>
      <div><span>Forme</span><b style="color:${formeCouleur(j.forme)}">${Math.round(j.forme)} %</b><div class="fbarre"><div style="width:${j.forme}%;background:${formeCouleur(j.forme)}"></div></div>${j.blesse ? '<small class="bad">blessé</small>' : '<small>&nbsp;</small>'}</div>
      <div><span>Moral</span><b>${moralIcone(j.moral)}</b><div class="fbarre"><div style="width:${25 * j.moral}%;background:#d8b040"></div></div><small>${MORAL[j.moral]}</small></div>
    </div>
    <div class="sect">Saison</div>
    <div class="fstats"><div><b>${j.matchs}</b><small>matchs</small></div><div><b>${j.buts}</b><small>buts</small></div><div><b>${j.passes}</b><small>passes déc.</small></div><div><b>${moy}</b><small>note moy.</small></div></div>
    <p class="muted fder">${dernierMatch(j)}${j.notes.length ? ` Dernières notes : ${j.notes.slice(-5).map(n => `<span class="nt" style="background:${couleurNote(n)}">${n}</span>`).join(' ')}` : ''}</p>
    <div class="sect">Qualités <small>(sur 20)</small></div>
    <div class="fqual">${groupes.map(([titre, l]) => `<div><b>${titre}</b>${l.map(([k, n]) => { const v = sur20(k); return `<div class="fq"><span>${n}</span><i style="color:${couleurQ(v)}">${v}</i></div>`; }).join('')}</div>`).join('')}</div>
  </div>`;
}

// ouvre la fiche d'un joueur de mon club par-dessus l'écran en cours ; se ferme d'elle-même
export async function ficheJoueur(id) {
  const G = C.G, j = monClub(G).joueurs.find(x => x.id === id);
  if (!j) return;
  sfx.menu();
  openPanel(htmlFiche(G, j), { top: true });
  await whenClosed(true);
}
export { closePanel };
