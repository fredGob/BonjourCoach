// Tests du moteur (aucune installation) : node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { CYCLE, duel, battus, batteurs, bonusStyle } from '../js/engine/tactique.js';
import { calendrier, gagnerXp, PLAFOND_PROGRES } from '../js/engine/saison.js';
import * as W from '../js/engine/semaine.js';
import { makeRng } from '../js/engine/rng.js';
import { noter, finirMatch } from '../js/engine/combat.js';

test('chaque style bat exactement deux styles et perd contre deux', () => {
  for (const s of CYCLE) { assert.equal(battus(s).length, 2); assert.equal(batteurs(s).length, 2); }
  assert.equal(duel('pressing', 'possession'), 1);
  assert.equal(duel('possession', 'pressing'), -1);
});
test('le bonus de style reste dans les fourchettes de la spec', () => {
  assert.equal(bonusStyle('pressing', 'possession', 0), 0.10);
  assert.ok(Math.abs(bonusStyle('pressing', 'possession', 100) - 0.20) < 1e-9);
  assert.equal(bonusStyle('possession', 'pressing', 0), -0.15);
});
test('calendrier : 22 journées, chaque club joue une fois par journée et rencontre chacun deux fois', () => {
  const cal = calendrier([...Array(12).keys()]);
  assert.equal(cal.length, 22);
  for (const j of cal) assert.equal(new Set(j.flat()).size, 12);
  const paires = new Map();
  for (const j of cal) for (const [a, b] of j) { const k = [a, b].sort().join('-'); paires.set(k, (paires.get(k) || 0) + 1); }
  assert.equal(paires.size, 66); for (const v of paires.values()) assert.equal(v, 2);
});
test('progression individuelle plafonnée à +3 sur la saison', () => {
  const j = { niveau: 40, niveau0: 40, xp: 0 };
  gagnerXp(j, 5000);
  assert.equal(j.niveau, 40 + PLAFOND_PROGRES);
});
test('pas plus de 3 séances par semaine', () => {
  const G = W.nouvellePartie(1, 'staubin', 1);
  let n = 0;
  for (let d = 0; d < 6; d++) { if (W.peutSeance(G)) { W.faireSeance(G, 'possession', 2, false); n++; } W.finJournee(G); }
  assert.equal(n, 3);
});
test('une saison complète se joue jusqu\'au bout', () => {
  const G = W.nouvellePartie(1, 'tilleuls', 2), rng = makeRng(3);
  while (!G.fini) { for (let d = 0; d < 6; d++) W.finJournee(G); const { M, k } = W.preparerMatch(G, rng); finirMatch(M); W.cloturerSemaine(G, M, k, noter(M, rng), rng); }
  assert.equal(G.S.resultats.length, 22);
  assert.ok(W.verdict(G).fin);
});

// ---- match au tour par tour autour du porteur du ballon
import * as K from '../js/engine/combat.js';
function unMatch(seed) {
  const G = W.nouvellePartie(1, 'staubin', seed), rng = makeRng(seed);
  return { G, rng, ...W.preparerMatch(G, rng) };
}
test('le ballon est toujours dans les pieds d\'un joueur de l\'équipe qui attaque', () => {
  const { M } = unMatch(4);
  while (!M.fini) {
    if (K.estMiTemps(M)) K.secondePeriode(M);
    const b = M.balle;
    assert.ok(M.sides[b.k].onze.some(o => o.id === b.id), 'porteur dans le onze');
    for (const p of Object.values(M.pos)) assert.ok(p[0] >= 0 && p[0] <= K.LARGEUR && p[1] >= 0 && p[1] <= K.LONGUEUR, 'joueur sur le terrain');
    K.jouerIA(M);
  }
  assert.equal(M.t, 2 * K.TOURS);
});
test('passe réussie : le coéquipier devient porteur ; ratée : l\'adversaire récupère', () => {
  let vuOk = false, vuKo = false;
  for (let s = 1; s < 20 && !(vuOk && vuKo); s++) {
    const { M } = unMatch(s);
    while (!M.fini && !(vuOk && vuKo)) {
      if (K.estMiTemps(M)) K.secondePeriode(M);
      const op = K.options(M); if (!op.passes.length) { K.jouerIA(M); continue; }
      const k = M.balle.k, cible = op.passes[0].id, evs = K.jouer(M, 'passe', cible, 'couper');
      if (evs[0].ok) { vuOk = true; assert.equal(M.balle.id, cible); assert.equal(M.balle.k, k); }
      else { vuKo = true; assert.equal(M.balle.k, 1 - k); assert.equal(evs[1].type, 'recup'); }
    }
  }
  assert.ok(vuOk && vuKo);
});
test('les consignes défensives contrent chacune une action', () => {
  const { M } = unMatch(7);
  // on amène le ballon près du but adverse pour pouvoir tout tenter
  let n = 0;
  while ((!K.options(M).frappe || !K.options(M).passes.length) && n++ < 400) { if (K.estMiTemps(M)) K.secondePeriode(M); if (M.fini) break; K.jouerIA(M); }
  const cible = K.options(M).passes[0].id;
  assert.ok(K.chance(M, 'dribble', null, 'presser') < K.chance(M, 'dribble', null, 'couper'));
  assert.ok(K.chance(M, 'passe', cible, 'couper') <= K.chance(M, 'passe', cible, 'presser'));
  assert.ok(K.chance(M, 'frappe', null, 'proteger') < K.chance(M, 'frappe', null, 'couper'));
});
test('le gardien ne dribble pas et ne frappe pas', () => {
  const { M } = unMatch(8);
  let vu = false;
  while (!M.fini && !vu) {
    if (K.estMiTemps(M)) K.secondePeriode(M);
    if (M.sides[M.balle.k].onze.find(o => o.id === M.balle.id).poste === 'GB') { const op = K.options(M); assert.ok(!op.dribble && !op.frappe); vu = true; }
    K.jouerIA(M);
  }
});
test('un match fait entre 1,5 et 4 buts en moyenne', () => {
  let buts = 0;
  for (let s = 0; s < 40; s++) { const { M } = unMatch(100 + s); K.finirMatch(M); buts += M.score[0] + M.score[1]; }
  assert.ok(buts / 40 > 1.5 && buts / 40 < 4, `moyenne ${buts / 40}`);
});
