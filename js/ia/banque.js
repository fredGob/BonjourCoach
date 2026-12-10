// Choix d'une scène dans la banque de répliques (js/data/repliques.js) selon l'état du jeu et du joueur.
// Renvoie le même format que l'IA : { replique, options: [{ t, effet, reaction }] }.
import { SCENES, INITIATIVE, ETAT, PRESIDENT, JOSIANE } from '../data/repliques.js';
import { SCENARIOS } from '../data.js';
import { STYLES, CYCLE } from '../engine/tactique.js';
import * as S from '../engine/semaine.js';
import { personnalite } from './ia.js';

const TONS = { 'blagueur, chambreur': 'chambreur', 'fêtard, toujours en retard': 'chambreur', 'jeune et impatient': 'chambreur', 'timide, parle peu': 'reserve', 'anxieux, doute de lui': 'reserve', 'leader, parle fort': 'leader', 'ambitieux, veut monter de niveau': 'leader', 'sérieux, très appliqué': 'leader', 'râleur mais généreux sur le terrain': 'rouspeteur', 'père de famille, peu de temps': 'rouspeteur' };
export const ton = j => TONS[personnalite(j).caractere] || 'defaut';

// étiquettes décrivant la situation du club (et du joueur si donné)
export function etiquettes(G, j = null) {
  const e = new Set([G.clubId]);
  const h = G.histo, der = h[h.length - 1];
  if (G.semaine === 0) e.add('avantSaison');
  if (G.semaine >= 18) e.add('finSaison');
  if (der) {
    const d = der.score[0] - der.score[1];
    e.add(d > 0 ? 'victoire' : d < 0 ? 'defaite' : 'nul');
    if (d <= -3) e.add('grosseDefaite');
    const deux = h.slice(-2);
    if (deux.length === 2 && deux.every(x => x.score[0] < x.score[1])) e.add('serieDefaites');
    if (deux.length === 2 && deux.every(x => x.score[0] > x.score[1])) e.add('serieVictoires');
    const sc = SCENARIOS[G.clubId], r = S.rang(G.S, G.me);
    e.add(r <= (sc.echec?.max || 2) ? 'haut' : 'bas');
  }
  if (j) {
    const dj = j.dernier && j.dernier.semaine === G.semaine - 1 ? j.dernier : null;
    if (dj?.joue && dj.buts > 0) e.add('aMarque');
    if (dj?.joue && dj.note != null && dj.note >= 7) e.add('bonneNote');
    if (dj?.joue && dj.note != null && dj.note <= 5) e.add('mauvaiseNote');
    if (dj && !dj.joue && dj.convoque) e.add('remplacantNonEntre');
    if (j.nonConvoque === G.semaine - 1) e.add('nonConvoque');
    if (j.promesse === G.semaine - 1) e.add(dj?.joue ? 'promesseTenue' : 'promesseRompue');
    if (j.forme < 60) e.add('fatigue');
    if (j.forme < 45) e.add('tresFatigue');
    if (j.moral <= 1) e.add('moralBas');
    if (j.moral >= 3) e.add('moralHaut');
    e.add(G.moi.onze.some(o => o.id === j.id) ? 'dansLeOnze' : 'pasDansLeOnze');
  }
  return e;
}

const pick = (rng, l) => l[Math.floor(rng.next() * l.length)];
const parTon = (v, t) => Array.isArray(v) ? v : (v[t] && v[t].length ? v[t] : v.defaut);
function remplir(txt, G, j, rng) {
  const club = S.monClub(G), pm = S.prochainMatch(G), der = G.histo[G.histo.length - 1];
  const autres = club.joueurs.filter(x => !j || x.id !== j.id);
  const rumeur = STYLES[rng.chance(0.7) ? pm.club.style : rng.pick(CYCLE)].nom.toLowerCase();
  return txt.replace(/\{(\w+)\}/g, (m, k) => ({
    prenom: j?.prenom, adv: pm?.club.nom, advPrec: der?.adv, score: der ? `${der.score[0]}-${der.score[1]}` : '', metier: j ? personnalite(j).metier : '',
    club: club.nom, buts: j?.dernier?.buts, coequipier: rng.pick(autres).prenom, rumeur,
  })[k] ?? m);
}

// cas imposé (ex. SMS du matin « nonConvoque ») : on le traduit en étiquette nécessaire
const CAS_ETIQUETTE = { nonConvoque: 'nonConvoque', fatigue: 'fatigue', inquiet: 'moralBas' };
export function sceneJoueur(G, j, canal, rng, cas = null) {
  if (cas === 'initiative') {
    const t = ton(j), e = etiquettes(G, j);
    const etat = e.has('fatigue') ? ETAT.fatigue : e.has('moralBas') ? ETAT.moralBas : e.has('moralHaut') ? ETAT.moralHaut : ETAT.defaut;
    return { replique: '', options: INITIATIVE.map(o => ({ effet: o.effet, t: pick(rng, o.t), reaction: o.r === 'etat' ? pick(rng, etat) : remplir(pick(rng, parTon(o.r, t)), G, j, rng) })) };
  }
  const e = etiquettes(G, j), t = ton(j), vus = j.vus || [];
  const exige = CAS_ETIQUETTE[cas];
  let cands = SCENES.filter(s => (!s.canal || s.canal === canal) && s.si.every(x => e.has(x)) && !(s.pas || []).some(x => e.has(x)) && (!exige || s.si.includes(exige)));
  if (cas === 'retard' || cas === 'rumeur' || cas === 'content') cands = SCENES.filter(s => s.id === cas || (cas === 'content' && s.id === 'vie-metier'));
  if (!cands.length) cands = SCENES.filter(s => s.id === 'generique');
  // les scènes précises d'abord ; on évite celles déjà vues récemment par ce joueur
  const poids = s => (1 + s.si.length) ** 2 * (vus.includes(s.id) ? 0.05 : 1);
  const total = cands.reduce((a, s) => a + poids(s), 0);
  let x = rng.next() * total, sc = cands[0];
  for (const s of cands) { x -= poids(s); if (x <= 0) { sc = s; break; } }
  j.vus = vus.concat(sc.id).slice(-6);
  return {
    replique: remplir(pick(rng, parTon(sc.texte, t)), G, j, rng),
    options: sc.reponses.map(o => ({ effet: o.effet, t: remplir(pick(rng, o.t), G, j, rng), reaction: remplir(pick(rng, parTon(o.r, t)), G, j, rng) })),
    scene: sc.id,
  };
}

export function lignesPresident(G, rng) {
  const P = PRESIDENT[G.clubId], e = etiquettes(G), out = [];
  if (e.has('avantSaison')) out.push(...pick(rng, P.avantSaison));
  else {
    for (const k of ['victoire', 'defaite', 'nul']) if (e.has(k)) out.push(...pick(rng, P[k]));
    out.push(...pick(rng, P[e.has('haut') ? 'haut' : 'bas']));
  }
  return out.map(l => remplir(l, G, null, rng));
}
export function ligneJosiane(G, rng) { return remplir(pick(rng, JOSIANE), G, null, rng); }
