// Discussions de mi-temps (piste C de Fred, 23/12) : sujets tirés du match, contexte limité au match, secours écrits à la main.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../js/engine/semaine.js';
import { estMiTemps, jouerTour, choixIA } from '../js/engine/combat.js';
import { makeRng } from '../js/engine/rng.js';
import { sujetsMiTemps, contexteMiTemps, secoursMiTemps, appliquerMiTemps } from '../js/ia/mitemps.js';

function premiereMiTemps(seed) {
  const G = W.nouvellePartie(1, 'staubin', seed), rng = makeRng(seed), { M, k } = W.preparerMatch(G, rng);
  while (!estMiTemps(M)) { const c = []; c[k] = choixIA(M, k); c[1 - k] = choixIA(M, 1 - k); jouerTour(M, c); }
  return { G, M, k, rng };
}

test('1 à 3 sujets, tous liés au match, sur des joueurs du groupe', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const { G, M, k, rng } = premiereMiTemps(seed), moi = M.sides[k];
    const su = sujetsMiTemps(M, k, rng);
    assert.ok(su.length >= 1 && su.length <= 3);
    assert.equal(new Set(su.map(s => s.jid)).size, su.length, 'un sujet par joueur');
    for (const s of su) {
      assert.ok([...moi.onze.map(o => o.id), ...moi.banc].includes(s.jid));
      if (s.cas === 'entrer') assert.ok(moi.banc.includes(s.jid), 'seul un remplaçant demande à entrer');
      if (s.cas === 'but') assert.ok(M.events.some(e => e.type === 'but' && e.k === k && e.tid === s.jid));
      const j = W.monClub(G).joueurs.find(x => x.id === s.jid);
      const ctx = contexteMiTemps(G, M, k, j, s);
      assert.match(ctx.situation, /MI-TEMPS/);
      assert.ok(!/Dimanche|rumeur|métier/i.test(ctx.situation + JSON.stringify(ctx.joueur)), 'pas de contexte de semaine');
      assert.equal(ctx.fil, null);
      assert.deepEqual(ctx.effets, ['encourager', 'recadrer', 'neutre']);
      const sec = secoursMiTemps(M, k, s, rng);
      assert.ok(sec.replique && !/\{\w+\}/.test(sec.replique), sec.replique);
      assert.equal(sec.options.length, 3);
      for (const o of sec.options) assert.ok(!/\{\w+\}/.test(o.t + o.reaction));
    }
  }
});

test('effet sur le moral seulement, même si on a déjà parlé au joueur cette semaine', () => {
  const j = { prenom: 'Test', moral: 2, parle: 0 };
  appliquerMiTemps(j, 'encourager'); assert.equal(j.moral, 3);
  appliquerMiTemps(j, 'recadrer'); assert.equal(j.moral, 3, 'un joueur en confiance encaisse');
  j.moral = 1; appliquerMiTemps(j, 'recadrer'); assert.equal(j.moral, 0);
  appliquerMiTemps(j, 'neutre'); assert.equal(j.moral, 0);
});
