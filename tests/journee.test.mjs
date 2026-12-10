// Une activité par jour (idée de Fred, 10/12)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../js/engine/semaine.js';

test('une seule activité par jour, remise à zéro le lendemain', () => {
  const G = S.nouvellePartie(0, 'staubin', 7);
  assert.ok(S.journeeLibre(G));
  S.regarderVideo(G);
  assert.equal(S.activiteDuJour(G), 'video');
  assert.ok(!S.peutSeance(G) && !S.journeeLibre(G));
  S.finJournee(G);
  assert.ok(S.peutSeance(G));
  S.faireSeance(G, 'match', false);
  assert.ok(!S.journeeLibre(G));
});
test('repas : moral +1 et jeu d\'équipe +2 ; repos : forme', () => {
  const G = S.nouvellePartie(0, 'tilleuls', 3), c = S.monClub(G);
  const je = c.je, moral = c.joueurs.map(j => j.moral);
  S.repasEquipe(G);
  assert.ok(Math.abs(c.je - Math.min(100, je + 2)) < 1e-9);
  c.joueurs.forEach((j, i) => assert.equal(j.moral, Math.min(4, moral[i] + 1)));
  assert.ok(S.repasFait(G));
  S.finJournee(G);
  for (const j of c.joueurs) j.forme = 50;
  S.repos(G);
  for (const j of c.joueurs) assert.equal(j.forme, 50 + S.REPOS_FORME);
});
test('la vidéo donne un bonus au dimanche', () => {
  const G = S.nouvellePartie(0, 'montclar', 5);
  assert.ok(!S.preparerMatch(G, { next: Math.random, chance: () => false, pick: a => a[0] }).M.sides.some(s => s.video));
  S.regarderVideo(G);
  assert.ok(S.preparerMatch(G, { next: Math.random, chance: () => false, pick: a => a[0] }).M.sides.some(s => s.video));
});

test('les étoiles multiplient les gains de la séance', () => {
  assert.equal(S.multEtoiles(0), 0.5); assert.equal(S.multEtoiles(1.5), 1); assert.equal(S.multEtoiles(3), 1.5);
  const gain = e => { const G = S.nouvellePartie(0, 'staubin', 11), c = S.monClub(G), a = c.maitrise.possession; S.faireSeance(G, 'circulation', false, e); return c.maitrise.possession - a; };
  assert.ok(gain(3) > gain(1.5) && gain(1.5) > gain(0));
});
