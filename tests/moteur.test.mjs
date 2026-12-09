// Tests du moteur (aucune installation) : node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { CYCLE, duel, battus, batteurs, bonusStyle } from '../js/engine/tactique.js';
import { calendrier, gagnerXp, PLAFOND_PROGRES } from '../js/engine/saison.js';
import * as W from '../js/engine/semaine.js';
import { makeRng } from '../js/engine/rng.js';
import { jouerTranche, noter } from '../js/engine/match.js';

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
  while (!G.fini) { for (let d = 0; d < 6; d++) W.finJournee(G); const { M, k } = W.preparerMatch(G, rng); while (!M.fini) jouerTranche(M); W.cloturerSemaine(G, M, k, noter(M, rng), rng); }
  assert.equal(G.S.resultats.length, 22);
  assert.ok(W.verdict(G).fin);
});
