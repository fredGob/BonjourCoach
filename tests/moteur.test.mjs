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

// ---- match au tour par tour
import * as K from '../js/engine/combat.js';
function unMatch(seed) {
  const G = W.nouvellePartie(1, 'staubin', seed), rng = makeRng(seed);
  return { G, rng, ...W.preparerMatch(G, rng) };
}
test('tour par tour : alternance, 6 actions par équipe et par mi-temps, coups limités', () => {
  const { M } = unMatch(4);
  const parEquipe = [0, 0];
  while (!M.fini) {
    if (K.estMiTemps(M)) { assert.deepEqual(parEquipe, [K.TOURS, K.TOURS]); K.secondePeriode(M); }
    const k = K.tourDe(M); parEquipe[k]++;
    const c = K.choixIA(M, k);
    assert.ok(M.coups[c.id] > 0);
    K.jouerAction(M, k, c.id, c.act);
    for (const v of Object.values(M.coups)) assert.ok(v >= 0);
  }
  assert.deepEqual(parEquipe, [2 * K.TOURS, 2 * K.TOURS]);
});
test('tour par tour : jouer hors de son tour ou sans coup est refusé', () => {
  const { M } = unMatch(5);
  const autre = 1 - K.tourDe(M), id = M.sides[autre].onze.find(o => o.poste !== 'GB').id;
  assert.throws(() => K.jouerAction(M, autre, id, K.actionsDe(K.joueur(M.sides[autre], id))[0]));
});
test('efficacité des types : super efficace ×1,5, peu efficace ×0,6', () => {
  assert.equal(K.efficacite('pressing', 'possession'), 1.5);
  assert.equal(K.efficacite('possession', 'pressing'), 0.6);
  assert.equal(K.efficacite('bloc', 'bloc'), 1);
});
test('chaque joueur de champ a 3 actions, le gardien aucune', () => {
  const { M } = unMatch(6);
  for (const c of K.choixPossibles(M, 0)) assert.equal(c.actions.length, 3);
  assert.ok(!K.choixPossibles(M, 0).some(c => c.poste === 'GB'));
});
test('une jauge à zéro donne une occasion (but ou arrêt), puis la défense se replace', () => {
  let vu = false;
  for (let s = 1; s < 30 && !vu; s++) {
    const { M } = unMatch(s);
    while (!M.fini && !vu) {
      if (K.estMiTemps(M)) K.secondePeriode(M);
      const k = K.tourDe(M), c = K.choixIA(M, k), evs = K.jouerAction(M, k, c.id, c.act);
      if (evs[0].casse) { vu = true; assert.ok(['but', 'arret'].includes(evs[1].type)); assert.equal(M.jauges[1 - k][evs[0].cible], K.JAUGE_MAX); }
    }
  }
  assert.ok(vu);
});
