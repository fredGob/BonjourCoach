// Pont vers le moteur physique (foot-match-engine) : traduction des joueurs, des styles et des événements.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../js/engine/semaine.js';
import { makeRng } from '../js/engine/rng.js';
import { qualites, consignes, FORM_ID, MOTEUR, avancer, remplacerPhysique, majTactique, minute } from '../js/engine/physique.js';
import { FORMATIONS } from '../js/engine/tactique.js';

test('21 qualités notées de 5 à 99, plus fortes pour un meilleur joueur', () => {
  const j = { id: 'x-1', poste: 'ATT', niveau: 50, forme: 100 }, q = qualites(j);
  assert.equal(Object.keys(q).length, MOTEUR.QUALITIES.length);
  for (const v of Object.values(q)) assert.ok(v >= 5 && v <= 99);
  const fort = qualites({ ...j, niveau: 60 }), bonus = qualites(j, 1.15);
  assert.ok(fort.finition > q.finition && bonus.finition > q.finition);
  assert.ok(q.finition > qualites({ ...j, poste: 'DEF' }).finition, 'un attaquant finit mieux qu\'un défenseur');
});
test('chaque formation et chaque style ont leur équivalent dans le moteur', () => {
  for (const f of Object.keys(FORMATIONS)) assert.ok(MOTEUR.FORMATIONS.some(x => x.id === FORM_ID[f]), f);
  const t = consignes('pressing', { largeur: 3, pressing: 5, bloc: 1 });
  assert.equal(t.press, 1); assert.equal(t.line, -1); assert.equal(t.width, 0);
  assert.equal(consignes('possession').passing, -1);
});
test('un match physique se joue, se suit et accepte un changement', () => {
  const G = W.nouvellePartie(1, 'staubin', 4), rng = makeRng(5);
  for (let d = 0; d < 6; d++) W.finJournee(G);
  const { M, k } = W.preparerMatch(G, rng, true);
  // les onze du moteur sont bien nos onze, chacun à une place de son poste
  const ids = M.E.teams[k].players.map(p => M.ids[k][p.rid]);
  assert.deepEqual([...ids].sort(), M.sides[k].onze.map(o => o.id).sort());
  const evs = avancer(M, 600);
  assert.equal(minute(M), 10);
  for (const e of evs) assert.ok(['but', 'arret', 'rate'].includes(e.type));
  const moi = M.sides[k], sort = moi.onze.find(o => o.poste === 'ATT').id, entre = moi.banc[moi.banc.length - 1];
  let ok = remplacerPhysique(M, k, sort, entre);
  if (!ok) { avancer(M, 640); ok = remplacerPhysique(M, k, sort, entre); }
  assert.ok(ok);
  assert.ok(moi.onze.some(o => o.id === entre) && !moi.onze.some(o => o.id === sort));
  assert.equal(M.stats[entre].entre, minute(M)); assert.equal(M.stats[sort].sorti, minute(M));
  moi.style = 'bloc'; majTactique(M, k);
  assert.equal(M.E.teams[k].order.line, (moi.curseurs.bloc - 3) / 2);
  avancer(M, 900);
  const buts = Object.entries(M.stats).filter(([id]) => moi.club.joueurs.some(j => j.id === id)).reduce((s, [, st]) => s + st.buts, 0);
  assert.ok(buts <= M.score[k]);
});
