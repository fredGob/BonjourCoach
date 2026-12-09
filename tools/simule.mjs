// Équilibrage : simule des saisons complètes avec un coach automatique.
// node tools/simule.mjs <club> <stratégie: fixe|contre|hasard> <saisons> [étoiles]
import { makeRng } from '../js/engine/rng.js';
import * as W from '../js/engine/semaine.js';
import { CYCLE, batteurs, onzeAuto, STYLES } from '../js/engine/tactique.js';
import { simulerMatch, noter } from '../js/engine/combat.js';

const [club = 'staubin', strat = 'contre', N = '40', et = '2'] = process.argv.slice(2);
const places = [], buts = []; let nuls00 = 0;
for (let s = 0; s < +N; s++) {
  const G = W.nouvellePartie(1, club, 1000 + s), rng = makeRng(77 + s);
  while (!G.fini) {
    const pm = W.prochainMatch(G), adv = pm.club.style;
    const me = W.monClub(G);
    let style = G.moi.style;
    if (strat === 'contre') { const opts = batteurs(adv); style = [...opts].sort((a, b) => me.maitrise[b] - me.maitrise[a])[0] || style; }
    if (strat === 'hasard') style = rng.pick(CYCLE);
    // séances : on travaille le style choisi (ou le jeu d'équipe une fois)
    for (let d = 0; d < 6; d++) {
      if (d % 2 === 1 && W.peutSeance(G)) W.faireSeance(G, d === 5 ? 'equipe' : style, +et, false);
      W.finJournee(G);
    }
    G.moi.style = style; G.moi.curseurs = { ...STYLES[style].ideal };
    G.moi.onze = onzeAuto(me.joueurs, G.moi.formation);
    const { M: M0, k } = W.preparerMatch(G, rng);
    const M = simulerMatch(M0.sides[0], M0.sides[1], rng, m => W.iaMiTemps(m, 1 - k, rng));
    buts.push(M.score[0] + M.score[1]); if (M.score[0] + M.score[1] === 0) nuls00++;
    W.cloturerSemaine(G, M, k, noter(M, rng), rng);
  }
  places.push(W.rang(G.S, G.me));
}
const moy = places.reduce((a, b) => a + b, 0) / places.length;
const pct = n => Math.round(100 * places.filter(p => p <= n).length / places.length) + ' %';
console.log(`${club} / ${strat} / ${et}★ : place moyenne ${moy.toFixed(1)}, titre ${pct(1)}, top 2 ${pct(2)}, top 4 ${pct(4)} · buts/match ${(buts.reduce((a, b) => a + b, 0) / buts.length).toFixed(2)}, 0-0 ${Math.round(100 * nuls00 / buts.length)} %`);
if (process.env.DBG) {
  const G = W.nouvellePartie(1, club, 5); for (let d = 0; d < 6; d++) { if (d % 2) W.faireSeance(G, 'equipe', 2, false); W.finJournee(G); }
  const me = W.monClub(G); console.log('forme moy', me.joueurs.reduce((s, j) => s + j.forme, 0) / me.joueurs.length, 'je', me.je);
  console.log(G.S.clubs.map(c => c.court + ':' + Math.round(c.joueurs.reduce((s, j) => s + j.niveau, 0) / c.joueurs.length)).join(' '));
}
