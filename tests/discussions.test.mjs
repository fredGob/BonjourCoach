// Discussions (choix de Fred) : 3 vraies discussions par semaine, seulement avec les joueurs qui ont une raison de parler.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../js/engine/semaine.js';

test('quota de 3 discussions par semaine, remis à zéro la semaine suivante', () => {
  const G = W.nouvellePartie(1, 'staubin', 7);
  assert.equal(W.discussions(G), 0);
  for (let i = 0; i < 3; i++) { assert.ok(W.peutDiscuter(G)); W.compterDiscussion(G); }
  assert.equal(W.peutDiscuter(G), false);
  G.semaine++;
  assert.ok(W.peutDiscuter(G));
});
test('un joueur ne vient parler que s\'il a une raison', () => {
  const G = W.nouvellePartie(1, 'staubin', 8), j = W.monClub(G).joueurs[0];
  j.moral = 2; j.forme = 100; j.nonConvoque = -9; j.promesse = -9; j.dernier = null; j.parle = -1;
  assert.equal(W.raisonDeParler(G, j), null);
  j.forme = 40; assert.equal(W.raisonDeParler(G, j), 'fatigue');
  j.parle = G.semaine; assert.equal(W.raisonDeParler(G, j), null, 'déjà parlé cette semaine');
  j.parle = -1; G.semaine = 3; j.nonConvoque = 2; assert.equal(W.raisonDeParler(G, j), 'nonConvoque');
});
