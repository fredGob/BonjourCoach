// Jour de match, version minimale : compo, causerie, puis le résultat est calculé à partir de la force des équipes
// (js/engine/match.js). Pas de visualisation ni d'interaction pendant le match : score, buteurs et notes des joueurs.
// (Le moteur de match est retiré en attendant le nouveau système choisi avec Fred.)
import { C, $, tap, esc } from '../ctx.js';
import { foot, sfx } from '../audio.js';
import { say, narrate, choice, openPanel, closePanel, whenClosed } from './dialogue.js';
import { ecranTactique, estimation } from './menus.js';
import { joueur, jouerTranche, noter } from '../engine/match.js';
import { monClub, prochainMatch, preparerMatch, iaMiTemps, cloturerSemaine, rang } from '../engine/semaine.js';

// ------------------------------------------------------------------ causerie
function effetCauserie(G, choix, contexte) {
  // contexte : 'favori' | 'outsider' | 'serre' (avant-match) ; 'mene' | 'gagne' | 'nul' (mi-temps)
  const bon = { favori: 0, serre: 2, outsider: 1, gagne: 0, nul: 1, mene: 2 }[contexte];
  const club = monClub(G), d = choix === bon ? 1 : Math.abs(choix - bon) === 2 ? -1 : 0;
  for (const j of club.joueurs) j.moral = Math.max(0, Math.min(4, j.moral + d));
  return d;
}
const CAUSERIES = [
  { t: 'Calme', sub: 'On respecte le plan, on reste concentrés, pas d\'excès de confiance.' },
  { t: 'Motivante', sub: 'On croit en nous, on peut battre n\'importe qui aujourd\'hui !' },
  { t: 'Rentre-dedans', sub: 'Je veux voir du caractère. Celui qui ne se bat pas sort.' },
];
const REACTION = { 1: 'Les regards s\'allument. Le vestiaire est gonflé à bloc.', 0: 'Les joueurs hochent la tête, sans plus.', '-1': 'Quelques regards fuyants. Le message est mal passé.' };

// ------------------------------------------------------------------ le jour de match
export async function jourDeMatch() {
  const G = C.G, pm = prochainMatch(G);
  await narrate([`Dimanche, 15 h. ${pm.dom ? 'Stade municipal, à domicile' : `Déplacement chez ${esc(pm.club.nom)}`}. Semaine ${G.semaine + 1} sur 22.`]);
  await ecranTactique({ titre: 'Composition du jour', bouton: 'Valider la compo' });
  const est = estimation(G), r = est.fm.F / est.fl.F;
  const ctxt = r > 1.06 ? 'favori' : r < 0.94 ? 'outsider' : 'serre';
  const ch = await choice('Causerie d\'avant-match', CAUSERIES, { intro: `<p class="muted">${ctxt === 'favori' ? 'Sur le papier, vous êtes favoris.' : ctxt === 'outsider' ? 'Sur le papier, l\'adversaire est plus fort.' : 'Le match s\'annonce serré.'}</p>` });
  await say(REACTION[effetCauserie(G, ch, ctxt)], 'Vestiaire');
  // le match est calculé d'un coup
  const { M, k } = preparerMatch(G, C.rng);
  while (!M.fini) { if (M.t === 9) iaMiTemps(M, 1 - k, C.rng); jouerTranche(M); }
  G.scout[G.semaine] = true;
  foot.sifflet(3);
  await ecranResultat(M, k);
  const notes = noter(M, C.rng);
  await ecranNotes(G, M, k, notes);
  const rangAvant = rang(G.S, G.me);
  cloturerSemaine(G, M, k, notes, C.rng);
  return { M, k, rangAvant };
}

// score et buteurs
async function ecranResultat(M, k) {
  const moi = M.sides[k], lui = M.sides[1 - k];
  const ligne = e => { const s = M.sides[e.k], t = joueur(s, e.tid), p = e.pid ? joueur(s, e.pid) : null;
    return `<div class="pl"><span class="nm">${e.min}' ⚽ ${esc(t.prenom[0])}. ${esc(t.nom)}${p ? ` <small>passe de ${esc(p.prenom[0])}. ${esc(p.nom)}</small>` : ''}</span><span class="lv">${esc(s.club.court)}</span></div>`; };
  const buts = M.events.filter(e => e.type === 'but');
  openPanel(`<h3>${esc(moi.club.court)} ${M.score[k]} - ${M.score[1 - k]} ${esc(lui.club.court)}</h3>
    ${buts.length ? buts.map(ligne).join('') : '<p class="muted">Aucun but.</p>'}
    <div class="row"><button class="btn primary" data-x>Voir les notes</button></div>`, { close: false });
  tap($('panel').querySelector('[data-x]'), () => { sfx.menu(); closePanel(); });
  await whenClosed();
}

// ------------------------------------------------------------------ notes
const couleurNote = n => n >= 8 ? '#6fae6a' : n >= 6.5 ? '#a8c870' : n >= 5.5 ? '#d8b040' : '#e07a6a';
async function ecranNotes(G, M, k, notes) {
  const moi = M.sides[k], club = monClub(G);
  const ids = Object.keys(M.stats).filter(id => club.joueurs.some(j => j.id === id));
  const lignes = ids.map(id => ({ j: joueur(moi, id), n: notes[id], st: M.stats[id] })).filter(x => x.j && x.n != null).sort((a, b) => b.n - a.n);
  const homme = Object.entries(notes).sort((a, b) => b[1] - a[1])[0];
  const hj = M.sides.map(s => joueur(s, homme[0])).find(Boolean);
  const d = M.score[k] - M.score[1 - k];
  if (d > 0) sfx.victory?.();
  const detail = st => [st.buts ? '⚽'.repeat(st.buts) : '', st.passes ? `${st.passes} passe${st.passes > 1 ? 's' : ''} déc.` : '', st.arrets ? `${st.arrets} arrêt${st.arrets > 1 ? 's' : ''}` : '',
    st.entre > 0 ? `entré ${st.entre}'` : '', st.sorti && !st.rouge ? `sorti ${st.sorti}'` : ''].filter(Boolean).join(' · ');
  openPanel(`<h3>${d > 0 ? 'Victoire !' : d < 0 ? 'Défaite' : 'Match nul'} · ${M.score[k]} - ${M.score[1 - k]}</h3>
    <p class="muted" style="font-size:14px">Homme du match : <b>${esc(hj.prenom)} ${esc(hj.nom)}</b> (${homme[1]}).</p>
    <div class="notes">${lignes.map(({ j, n, st }) => `<div class="pl"><span class="po ${j.poste}">${j.poste}</span><span class="nm">${esc(j.prenom)} ${esc(j.nom)}<small>${detail(st)}</small></span><span class="lv"><span class="nt" style="background:${couleurNote(n)}">${n}</span></span></div>`).join('')}</div>
    <div class="row"><button class="btn primary" data-x>Continuer</button></div>`, { close: false });
  tap($('panel').querySelector('[data-x]'), () => closePanel());
  await whenClosed();
}
