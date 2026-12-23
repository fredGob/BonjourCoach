// Le vestiaire du jour de match (idée de Fred, 15/12), dans la vue du complexe : les 14 convoqués sur deux bancs,
// leurs noms sur les casiers, les remplaçants en chasuble jaune. Avant le match et à la mi-temps, on peut parler à
// quelques joueurs (à part du quota de la semaine, effet sur le moral comme en semaine), puis on rejoint le tableau
// (ou le bouton « Causerie ») pour les 3 choix habituels. La causerie lance le match ou la seconde période.
import { C, $, tap, esc } from '../ctx.js';
import { say, narrate } from './dialogue.js';
import * as W from './world.js';
import { lookJoueur } from './art.js';
import { monClub, raisonDeParler } from '../engine/semaine.js';

// main.js branche ici la discussion avec un joueur : parler(jid, cas, sujet) ; sujet = sujet de mi-temps (avec son contexte)
export const hooksVest = { parler: null };

// 7 titulaires en haut ; en bas les 4 autres titulaires et les remplaçants. Y = tableau tactique, D = porte.
const SALLE = [
  'WWWWWWWWW',
  'WKKKKKKKW',
  'WBBBBBBBW',
  'WvvvvvvvW',
  'WvvvYvvvW',
  'WvvvvvvvW',
  'WvvvvvvvW',
  'WBBBBBBBW',
  'WKKKKKKKW',
  'WWWWDWWWW',
];
const MOMO = { manteau: '#3a3a3a', bande: '#d8b040', peau: '#8a5a3a', cheveux: '#1a1414', casquette: '#2a2a2a', jambes: '#2a2a2a' };
const CHASUBLE = '#d4e83a';

// qui a quelque chose à dire (une bulle « … ») : au plus 3 joueurs, toujours au moins un
function bulles(G, gens, mi, souffle, rng, sujets) {
  // mi-temps : les sujets viennent du match (choisis par le jeu, voir ia/mitemps.js)
  if (sujets?.length) {
    for (const su of sujets) { const n = gens.find(g => g.jid === su.jid); if (n) { n.cas = su.cas; n.sujet = su; n.bulle = '…'; } }
    if (gens.some(n => n.bulle)) return;
  }
  const club = monClub(G), j = n => club.joueurs.find(x => x.id === n.jid);
  const avec = [];
  for (const n of gens) {
    const p = j(n); if (!p) continue;
    let cas = null;
    if (mi) cas = n.remplacant ? null : (souffle?.[n.jid] ?? 100) < 60 ? 'fatigueMT' : null;
    else cas = n.remplacant && p.moral <= 2 ? 'banc' : raisonDeParler(G, p);
    if (cas) avec.push([n, cas]);
  }
  if (mi) { const r = gens.filter(n => n.remplacant); if (r.length) avec.push([rng.pick(r), 'entrer']); }
  if (!avec.length) avec.push([rng.pick(gens.filter(n => !n.remplacant)), mi ? 'miTemps' : 'avantMatch']);
  avec.sort(() => rng.next() - 0.5).slice(0, 3).forEach(([n, cas]) => { n.cas = cas; n.bulle = '…'; });
}

// nom sur le casier ; l'initiale du prénom si deux convoqués portent le même nom
const court = t => (t.length > 10 ? t.slice(0, 9) + '.' : t);
const nomCasier = (p, tous) => court(tous.filter(q => q.nom === p.nom).length > 1 ? `${p.prenom[0]}. ${p.nom}` : p.nom);

// onze, banc : identifiants ; causerie : async () => false pour revenir dans le vestiaire ; max : discussions possibles
export async function vestiaire(G, { onze, banc, mi = false, max = 2, souffle = null, sujets = null, causerie, intro = '', momo = '' }) {
  const club = monClub(G), rng = C.rng;
  const ids = [...onze, ...banc].slice(0, 14), etiq = [], gens = [], tous = ids.map(id => club.joueurs.find(x => x.id === id)).filter(Boolean);
  ids.forEach((id, i) => {
    const p = club.joueurs.find(x => x.id === id); if (!p) return;
    const haut = i < 7, x = 1 + (haut ? i : i - 7), dir = haut ? 'down' : 'up', remplacant = i >= onze.length;
    const look = lookJoueur(p, club, dir);
    if (remplacant) Object.assign(look, { manteau: CHASUBLE, bande: club.c1 });
    gens.push({ id: 'joueur', jid: id, x, y: haut ? 2 : 7, dir, look, remplacant });
    etiq.push({ x, y: haut ? 1 : 8, txt: nomCasier(p, tous) });
  });
  gens.push({ id: 'adjoint', x: 6, y: 5, dir: 'left', look: MOMO });
  bulles(G, gens.filter(n => n.id === 'joueur'), mi, souffle, rng, sujets);

  // on quitte le complexe le temps du vestiaire
  const avant = { pnj: W.hooks.pnj, inter: W.hooks.interagir, x: W.P.x, y: W.P.y, dir: W.P.dir, busy: C.busy };
  W.changerCarte(SALLE, etiq); W.hooks.pnj = () => gens; W.placer(4, 6, 'up');
  const app = $('app'), zone = $('zone'), bouton = document.createElement('button');
  bouton.className = 'btn small bjour call'; bouton.id = 'bCauserie'; bouton.textContent = '📋 Causerie';
  $('bJour').after(bouton); app.classList.add('vest');
  let parle = 0;
  const info = () => { zone.textContent = `Vestiaire · ${mi ? 'mi-temps' : 'avant le match'} · discussions ${parle}/${max}`; zone.classList.add('on'); };
  info();
  C.busy = false;
  if (intro) await narrate(intro);

  return new Promise(fin => {
    let fini = false;
    const quitter = () => {
      W.changerCarte(); W.hooks.pnj = avant.pnj; W.hooks.interagir = avant.inter; W.placer(avant.x, avant.y, avant.dir);
      app.classList.remove('vest'); bouton.remove(); zone.classList.remove('on'); C.busy = avant.busy;
      fin();
    };
    const lancer = async () => {
      if (fini) return;
      if ((await causerie()) === false) return;
      fini = true; quitter();
    };
    tap(bouton, async () => { if (C.busy || fini) return; C.busy = true; try { await lancer(); } finally { if (!fini) C.busy = false; } });
    W.hooks.interagir = async ({ pnj: n, objet }) => {
      if (objet === 'Y') return lancer();
      if (!n) return;
      if (n.id === 'adjoint') return say(momo || 'Les gars sont prêts, coach. Quand tu veux, on se retrouve au tableau pour la causerie.', 'Momo');
      const p = club.joueurs.find(x => x.id === n.jid), nom = `${p.prenom} ${p.nom}`;
      if (n.bulle && parle < max && hooksVest.parler) {
        await hooksVest.parler(n.jid, n.cas, n.sujet);
        parle++; n.bulle = null; n.cas = null; n.sujet = null;
        if (parle >= max) for (const g of gens) g.bulle = null;
        info(); return;
      }
      const mots = n.bulle ? ['On en reparlera après le match, coach.']
        : mi ? (n.remplacant ? ['Je suis chaud si tu as besoin de moi, coach.', 'Je m\'échauffe, coach.'] : ['On lâche rien, coach.', 'Ça va le faire en deuxième.', 'Je souffle un peu et j\'y retourne.'])
        : n.remplacant ? ['Je suis prêt si tu as besoin de moi, coach.', 'Je pousserai depuis le banc.'] : ['Prêt, coach !', 'On va leur montrer.', 'J\'ai les jambes, coach.', 'Allez, on y va !'];
      return say([esc(rng.pick(mots))], nom);
    };
  });
}
