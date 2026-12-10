// La banque de répliques : toujours une scène, jamais de joker oublié, des effets connus, au fil d'une saison simulée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/engine/rng.js';
import * as W from '../js/engine/semaine.js';
import { onzeAuto } from '../js/engine/tactique.js';
import { noter, finirMatch } from '../js/engine/combat.js';
import { sceneJoueur, lignesPresident, ligneJosiane } from '../js/ia/banque.js';
import { EFFETS } from '../js/ia/ia.js';

test('chaque joueur a une scène complète à chaque semaine de la saison', () => {
  for (const club of ['staubin', 'montclar', 'tilleuls']) {
    const G = W.nouvellePartie(1, club, 42, { miSaison: false }), rng = makeRng(7), vus = new Set();
    while (!G.fini) {
      for (const j of W.monClub(G).joueurs) for (const canal of ['sms', 'vestiaire']) for (const cas of [null, 'initiative', 'nonConvoque', 'retard', 'rumeur', 'libre']) {
        const sc = sceneJoueur(G, j, canal, rng, cas);
        const textes = [sc.replique, ...sc.options.flatMap(o => [o.t, o.reaction])];
        for (const t of textes) assert.ok(!/\{\w+\}|undefined/.test(t), `joker non rempli : ${t}`);
        assert.ok(sc.options.length >= 2 && sc.options.every(o => EFFETS[o.effet]));
        if (sc.scene) vus.add(sc.scene);
      }
      for (const l of [...lignesPresident(G, rng), ligneJosiane(G, rng)]) assert.ok(!/\{\w+\}|undefined/.test(l), l);
      const me = W.monClub(G); G.moi.onze = onzeAuto(me.joueurs, G.moi.formation);
      for (let d = 0; d < 6; d++) W.finJournee(G);
      const { M, k } = W.preparerMatch(G, rng);
      finirMatch(M);
      W.cloturerSemaine(G, M, k, noter(M, rng), rng);
    }
    assert.ok(vus.size >= 15, `${club} : seulement ${vus.size} scènes différentes vues`);
  }
});
