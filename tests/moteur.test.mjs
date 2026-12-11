// Tests du moteur (aucune installation) : node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { CYCLE, duel, battus, batteurs, bonusStyle } from '../js/engine/tactique.js';
import { calendrier, gagnerXp, PLAFOND_PROGRES } from '../js/engine/saison.js';
import * as W from '../js/engine/semaine.js';
import { makeRng } from '../js/engine/rng.js';
import { noter, finirMatch } from '../js/engine/combat.js';
import { SCENARIOS } from '../js/data.js';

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
test('calendrier : 18 journées à 10 clubs, chaque club joue une fois par journée et rencontre chacun deux fois', () => {
  const cal = calendrier([...Array(10).keys()]);
  assert.equal(cal.length, 18);
  for (const j of cal) assert.equal(new Set(j.flat()).size, 10);
  const paires = new Map();
  for (const j of cal) for (const [a, b] of j) { const k = [a, b].sort().join('-'); paires.set(k, (paires.get(k) || 0) + 1); }
  assert.equal(paires.size, 45); for (const v of paires.values()) assert.equal(v, 2);
});
test('progression individuelle plafonnée à +3 sur la saison', () => {
  const j = { niveau: 40, niveau0: 40, xp: 0 };
  gagnerXp(j, 5000);
  assert.equal(j.niveau, 40 + PLAFOND_PROGRES);
});
test('pas plus de 3 séances par semaine', () => {
  const G = W.nouvellePartie(1, 'staubin', 1);
  let n = 0;
  for (let d = 0; d < 6; d++) { if (W.peutSeance(G)) { W.faireSeance(G, 'circulation', false); n++; } W.finJournee(G); }
  assert.equal(n, 3);
});
test('une saison complète se joue jusqu\'au bout', () => {
  const G = W.nouvellePartie(1, 'tilleuls', 2), rng = makeRng(3);
  while (!G.fini) { for (let d = 0; d < 6; d++) W.finJournee(G); const { M, k } = W.preparerMatch(G, rng); finirMatch(M); W.cloturerSemaine(G, M, k, noter(M, rng), rng); }
  assert.equal(G.S.resultats.length, 18);
  assert.ok(W.verdict(G).fin);
});
test('départ à la trêve : 9 journées jouées, classement de départ du scénario, difficulté', () => {
  for (const club of ['staubin', 'montclar', 'tilleuls']) for (let s = 1; s < 6; s++) {
    const G = W.nouvellePartie(1, club, s), sc = SCENARIOS[club], place = sc.echec?.type === 'place' ? sc.echec.max : 1;
    assert.equal(G.semaine, 9); assert.equal(G.S.resultats.length, 9); assert.equal(G.histo.length, 9);
    const tab = W.classement(G.S), r = tab.findIndex(t => t.i === G.me) + 1;
    assert.equal(r, sc.depart.rang, `${club} ${s}`);
    assert.ok(Math.abs(tab[place - 1].pts - tab[r - 1].pts - sc.depart.ecart) <= 1, `${club} ${s} écart`);
    assert.ok(W.monClub(G).joueurs.some(j => j.buts > 0));
  }
  const n = d => W.monClub(W.nouvellePartie(1, 'staubin', 4, { difficulte: d })).joueurs.reduce((a, j) => a + j.niveau, 0) / 18;
  assert.ok(Math.abs(n('facile') - n('normal') - 3) < 1e-9 && Math.abs(n('normal') - n('difficile') - 2) < 1e-9);
});

// ---- match façon combat : l'équipe est le Pokémon
import * as K from '../js/engine/combat.js';
function unMatch(seed, club = 'staubin') { const G = W.nouvellePartie(1, club, seed), rng = makeRng(seed); return { G, rng, ...W.preparerMatch(G, rng) }; }
test('chaque style a 4 attaques : une seule Finition, au moins une Construction et une Défense', () => {
  for (const s of CYCLE) { const a = K.ATTAQUES[s]; assert.equal(a.length, 4); assert.equal(a.filter(x => x.fam === 'finition').length, 1); assert.ok(a.some(x => x.fam === 'construction')); assert.ok(a.some(x => x.fam === 'defense')); }
});
test('les stats d\'équipe viennent de la compo ; offensif / défensif les déplace', () => {
  const { M } = unMatch(2), s = M.sides[0];
  const eq = K.statsEquipe({ ...s, orientation: 'equilibre' }), of = K.statsEquipe({ ...s, orientation: 'offensif' }), df = K.statsEquipe({ ...s, orientation: 'defensif' });
  assert.ok(of.att > eq.att && of.def < eq.def && df.def > eq.def && df.att < eq.att);
  for (const k of ['att', 'def', 'vit']) assert.ok(eq[k] > 20 && eq[k] < 110, `${k} = ${eq[k]}`);
});
test('2 mi-temps de TOURS tours ; seule une Finition réussie frappe ; xG entre 0 et 1 ; la barre repart de sa base', () => {
  let vuBut = false;
  for (let s = 1; s < 10; s++) {
    const { M } = unMatch(s); let tours = 0;
    while (!M.fini) {
      if (K.estMiTemps(M)) { assert.equal(tours, K.TOURS); K.secondePeriode(M); assert.deepEqual(M.xg, [K.baseXg(M, 0), K.baseXg(M, 1)]); }
      const evs = K.tourIA(M); tours++;
      for (const e of evs.filter(x => x.type === 'attaque')) { if (e.tir) assert.ok(e.fam === 'finition' && !e.rate); else assert.ok(e.fam !== 'finition' || e.rate); }
      for (const v of M.xg) assert.ok(v >= 0 && v <= 1);
      const b = evs.find(e => e.type === 'but'); if (b) vuBut = true;
    }
    assert.equal(tours, 2 * K.TOURS + M.add); assert.ok(M.add >= 0 && M.add <= 2);
  }
  assert.ok(vuBut);
});
test('l\'équipe la plus rapide joue en premier', () => {
  const { M } = unMatch(5);
  M.crans[0].vit = 3; M.crans[1].vit = -3;
  const evs = K.jouerTour(M, [K.ATTAQUES[M.sides[0].style][0].id, K.ATTAQUES[M.sides[1].style][0].id]);
  assert.equal(evs[0].type, 'premier'); assert.equal(evs[0].k, 0);
});
test('un style qui bat l\'autre est plus efficace', () => {
  assert.ok(K.efficacite('pressing', 'possession') > 1); assert.ok(K.efficacite('possession', 'pressing') < 1); assert.equal(K.efficacite('bloc', 'bloc'), 1);
});
test('orientation : offensif monte notre base et la leur ; défensif baisse les deux', () => {
  const { M } = unMatch(4), b = () => [K.baseXg(M, 0), K.baseXg(M, 1)];
  M.sides[0].orientation = 'equilibre'; M.sides[1].orientation = 'equilibre'; const e = b();
  M.sides[0].orientation = 'offensif'; const o = b(); assert.ok(o[0] > e[0] && o[1] > e[1]);
  M.sides[0].orientation = 'defensif'; const d = b(); assert.ok(d[0] < e[0] && d[1] < e[1]);
});

test('fatigue : le souffle baisse, la réussite aussi ; un remplaçant entre avec 100', async () => {
  const C = await import('../js/engine/combat.js');
  const G = W.partieMatchRapide(3), { M, k } = W.preparerMatch(G, makeRng(3));
  const a = C.attaquesDe(M.sides[k])[1], r0 = C.reussite(M, k, a);
  for (let i = 0; i < 6; i++) C.jouerTour(M, [C.attaquesDe(M.sides[0])[0].id, C.attaquesDe(M.sides[1])[0].id]);
  assert.ok(C.souffle(M, k) < 90);
  assert.ok(C.reussite(M, k, a) < r0);
  const s = M.sides[k], sort = s.onze[5].id, entre = s.banc[1];
  assert.ok(C.remplacer(M, k, sort, entre));
  assert.equal(M.souffle[entre], 100);
});

test('talent : l\'école du club rend son style plus fort que la moyenne', async () => {
  const C = await import('../js/engine/combat.js');
  let mieux = 0, n = 0;
  for (let s = 0; s < 10; s++) {
    const G = W.partieMatchRapide(s), sd = W.side(G, G.me), co = CYCLE.map(st => C.coherence(sd, st));
    n++; if (C.coherence(sd, sd.style) >= co.reduce((x, y) => x + y) / co.length) mieux++;
  }
  assert.ok(mieux >= 8, `${mieux}/${n}`);
});
