// Équilibrage du moteur physique : matchs entre deux clubs de la saison, en parallèle.
// node tools/calibre.mjs <clubA> <clubB> <matchs> [styleA] [styleB] [échelle]
import { makeRng } from '../js/engine/rng.js';
import * as W from '../js/engine/semaine.js';
import { STYLES } from '../js/engine/tactique.js';
import { simulerMatchPhysique } from '../js/engine/physique.js';
import * as P from '../js/engine/physique.js';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';

const [a = 'staubin', b = 'corbieres', N = '8', sa = '', sb = ''] = process.argv.slice(2);
if (isMainThread) {
  const n = +N, nw = Math.min(n, os.cpus().length), res = [];
  await Promise.all([...Array(nw).keys()].map(w => new Promise(ok => {
    const wk = new Worker(new URL(import.meta.url), { workerData: { ids: [...Array(n).keys()].filter(i => i % nw === w) }, argv: process.argv.slice(2) });
    wk.on('message', r => res.push(r)); wk.on('exit', ok); wk.on('error', e => { console.error(e); ok(); });
  })));
  const v = res.filter(r => r.s[0] > r.s[1]).length, nul = res.filter(r => r.s[0] === r.s[1]).length;
  const buts = res.reduce((s, r) => s + r.s[0] + r.s[1], 0) / res.length;
  console.log(`${a}${sa ? ' (' + sa + ')' : ''} – ${b}${sb ? ' (' + sb + ')' : ''} : ${v} V / ${nul} N / ${res.length - v - nul} D sur ${res.length}, ${buts.toFixed(2)} buts/match, coef ${res[0]?.coef.map(c => c.toFixed(3)).join(' / ')}`);
  console.log('scores', res.map(r => r.s.join('-')).join(' '), ' tirs', (res.reduce((s, r) => s + r.tirs, 0) / res.length).toFixed(1), ' forme après', (res.reduce((s, r) => s + r.forme, 0) / res.length).toFixed(0));
} else {
  for (const i of workerData.ids) {
    const G = W.nouvellePartie(1, 'staubin', 500 + i), S = G.S;
    const ia = S.clubs.findIndex(c => c.id === a), ib = S.clubs.findIndex(c => c.id === b);
    const A = W.side(G, ia), B = W.side(G, ib);
    A.ia = B.ia = true;
    if (sa) { A.style = sa; A.curseurs = { ...STYLES[sa].ideal }; }
    if (sb) { B.style = sb; B.curseurs = { ...STYLES[sb].ideal }; }
    const M = simulerMatchPhysique(A, B, makeRng(9 + i), 1000 + i);
    const tirs = M.E.teams.reduce((s, T) => s + T.stats.shots, 0);
    const forme = A.onze.reduce((s, o) => s + A.club.joueurs.find(j => j.id === o.id).forme, 0) / 11;
    parentPort.postMessage({ s: M.score, coef: M.coef, tirs, forme });
  }
}
