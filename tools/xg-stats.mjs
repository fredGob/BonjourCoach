// Statistiques du moteur xG : buts, frappes, xG par frappe, sur des matchs rapides (équipes de même niveau)
// node tools/xg-stats.mjs [matchs]
import { makeRng } from '../js/engine/rng.js';
import * as W from '../js/engine/semaine.js';
import { finirMatch } from '../js/engine/combat.js';
const N = +(process.argv[2] || 600);
let buts = 0, tirs = 0, xg = 0, z = 0, nul = 0, tard = 0, nb = 0, pousse = 0;
for (let s = 0; s < N; s++) {
  const G = W.partieMatchRapide(500 + s), rng = makeRng(9 + s);
  const { M, k } = W.preparerMatch(G, rng);
  M.sides.forEach(sd => sd.ia = true);
  finirMatch(M, m => { W.iaMiTemps(m, 0, rng); W.iaMiTemps(m, 1, rng); });
  buts += M.score[0] + M.score[1]; tirs += M.tirs[0] + M.tirs[1]; xg += M.xgTotal[0] + M.xgTotal[1];
  z += !M.score[0] && !M.score[1]; nul += M.score[0] === M.score[1];
  for (const e of M.events) { if (e.type === 'but') { nb++; if (e.min >= 75) tard++; } if (e.id === 'onPousse') pousse++; }
}
console.log(`${(buts / N).toFixed(2)} buts/match · ${(tirs / N / 4).toFixed(1)} frappes/équipe/mi-temps · xG moyen par frappe ${(xg / tirs).toFixed(2)} · xG total/équipe ${(xg / N / 2).toFixed(2)} · 0-0 ${Math.round(100 * z / N)} % · nuls ${Math.round(100 * nul / N)} % · buts après la 75e ${Math.round(100 * tard / nb)} % · On pousse ${(pousse / N).toFixed(2)}/match`);
