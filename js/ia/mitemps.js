// Discussions du vestiaire à la mi-temps (piste C validée par Fred, 23/12) : LE JEU choisit le sujet à partir de
// ce qui s'est passé en 1re période (but, occasion ratée, joueur cuit, remplaçant chaud, remarque sur l'adversaire),
// l'IA ne fait que le dire avec les mots du joueur. Toujours 3 réponses proposées ; effet sur le moral seulement.
// Sans IA (ou si elle ne répond pas), des répliques écrites à la main sur le même sujet.
import { STYLES, duel, MORAL } from '../engine/tactique.js';
import { joueur } from '../engine/combat.js';
import { personnalite } from './ia.js';

const POSTE = { GB: 'gardien', DEF: 'défenseur', MIL: 'milieu', ATT: 'attaquant' };
// comment le style adverse nous gêne (ou comment le nôtre leur fait mal), dit comme sur le terrain
const GENE = {
  possession: 'ils gardent le ballon et nous font courir dans le vide',
  bloc: 'ils défendent tous devant leur but, on ne trouve aucun espace',
  direct: 'leurs longs ballons passent au-dessus de notre défense et on perd les deuxièmes ballons',
  contre: 'dès qu\'on perd le ballon, ils filent en contre dans notre dos',
  pressing: 'ils nous pressent très haut, on n\'a pas le temps de relancer',
};
const PERCE = {
  possession: 'quand on garde le ballon, ils finissent par lâcher',
  bloc: 'notre bloc les étouffe, ils ne trouvent rien devant',
  direct: 'nos longs ballons les mettent en difficulté derrière',
  contre: 'chaque contre les met en danger, il faut continuer à partir vite',
  pressing: 'notre pressing les fait paniquer à la relance',
};

const nomDe = p => `${p.prenom} ${p.nom}`;
export const etatScore = (M, k) => { const d = M.score[k] - M.score[1 - k]; return d > 0 ? 'gagne' : d < 0 ? 'mene' : 'nul'; };
const scoreTxt = (M, k) => { const d = M.score[k] - M.score[1 - k], s = `${M.score[k]}-${M.score[1 - k]}`; return d > 0 ? `on mène ${s}` : d < 0 ? `on est menés ${s}` : `c'est ${s}`; };
const souffleTxt = v => v >= 80 ? 'encore frais' : v >= 60 ? 'commence à fatiguer' : v >= 45 ? 'cuit, les jambes lourdes' : 'complètement à bout de souffle';

// ce qui s'est passé en 1re période, lisible par l'IA
function faitsPremiere(M, k) {
  const ev = M.events.filter(e => e.min <= 47), nous = M.sides[k], eux = M.sides[1 - k];
  const nm = (s, id) => { const p = joueur(s, id); return p ? nomDe(p) : '?'; };
  const buts = ev.filter(e => e.type === 'but').map(e => `${e.min}e : but de ${nm(M.sides[e.k], e.tid)} (${M.sides[e.k] === nous ? 'nous' : 'eux'})${e.pid ? `, passe de ${nm(M.sides[e.k], e.pid)}` : ''}`);
  const rates = ev.filter(e => (e.type === 'arret' || e.type === 'manque')).map(e => `${e.min}e : frappe de ${nm(M.sides[e.k], e.tid)} (${M.sides[e.k] === nous ? 'nous' : 'eux'}) ${e.type === 'arret' ? 'arrêtée par le gardien' : 'à côté'}`);
  return { buts, rates, tirs: `frappes ${M.tirs[k]} pour nous, ${M.tirs[1 - k]} pour eux`, eux };
}

// les sujets de la mi-temps : au plus 3 joueurs, toujours au moins un. Chaque sujet : { jid, cas, fait, ... }
export function sujetsMiTemps(M, k, rng) {
  const moi = M.sides[k], lui = M.sides[1 - k], ev = M.events.filter(e => e.min <= 47);
  const onze = moi.onze.map(o => o.id), so = id => M.souffle[id] ?? 100, cands = [];
  const p = id => joueur(moi, id);
  // 1. un but, sinon une passe décisive (pas les deux sur la même action)
  const butsNous = ev.filter(e => e.type === 'but' && e.k === k);
  for (const id of onze) {
    const b = butsNous.filter(e => e.tid === id);
    if (b.length) cands.push({ jid: id, cas: 'but', min: b[0].min, n: b.length,
      fait: b.length > 1 ? `il a marqué deux fois en 1re période (${b.map(e => e.min + 'e').join(' et ')}), il est sur un nuage` : `il a marqué à la ${b[0].min}e minute, il est content et veut en remettre une` });
  }
  if (!cands.length) {
    const pa = butsNous.find(e => e.pid && onze.includes(e.pid));
    if (pa) cands.push({ jid: pa.pid, cas: 'passe', min: pa.min, cible: p(pa.tid)?.prenom, fait: `il a fait la passe décisive à la ${pa.min}e pour ${p(pa.tid)?.prenom}, il est fier de l'action` });
  }
  // 2. une occasion ratée
  for (const id of onze) {
    if (cands.some(c => c.jid === id)) continue;
    const r = ev.find(e => (e.type === 'arret' || e.type === 'manque') && e.k === k && e.tid === id);
    if (r) cands.push({ jid: id, cas: 'rate', min: r.min, arret: r.type === 'arret',
      fait: `il a eu une occasion à la ${r.min}e (frappe ${r.type === 'arret' ? 'arrêtée par le gardien' : 'à côté'}) et il s'en veut` });
  }
  // 3. le plus cuit, s'il est vraiment à plat
  const cuit = onze.filter(id => !cands.some(c => c.jid === id) && p(id)?.poste !== 'GB').sort((a, b) => so(a) - so(b))[0];
  if (cuit && so(cuit) < 60) cands.push({ jid: cuit, cas: 'fatigue', fait: `il est cuit physiquement (${souffleTxt(so(cuit))}) et doute de tenir 45 minutes de plus ; il le dit franchement` });
  // 4. un remplaçant chaud, de préférence au poste du joueur cuit
  const banc = moi.banc.filter(id => p(id) && p(id).poste !== 'GB');   // le gardien remplaçant ne réclame pas d'entrer
  if (banc.length) {
    const posteCuit = cuit && so(cuit) < 70 ? p(cuit)?.poste : null;
    const meme = banc.filter(id => p(id)?.poste === posteCuit), r = rng.pick(meme.length ? meme : banc);
    cands.push({ jid: r, cas: 'entrer', cible: meme.length && cuit ? p(cuit)?.prenom : null,
      fait: `il est remplaçant, il s'est échauffé et il est chaud ; il demande à entrer en 2e période${meme.length && cuit ? ` (il joue au même poste que ${p(cuit)?.prenom}, qui commence à fatiguer)` : ''}` });
  }
  // 5. une remarque sur l'adversaire, par un titulaire (un leader de préférence)
  const libres = onze.filter(id => !cands.some(c => c.jid === id) && p(id));
  if (libres.length) {
    const lead = libres.filter(id => /leader|sérieux|râleur/.test(personnalite(p(id)).caractere));
    const id = rng.pick(lead.length ? lead : libres), d = duel(moi.style, lui.style);
    const butEux = ev.find(e => e.type === 'but' && e.k !== k), dang = butEux ? joueur(lui, butEux.tid) : null;
    const fait = d < 0 ? `il a remarqué que leur ${STYLES[lui.style].nom} nous fait mal : ${GENE[lui.style]}`
      : d > 0 ? `il sent que notre ${STYLES[moi.style].nom} prend le dessus : ${PERCE[moi.style]}`
      : dang ? `il prévient que leur numéro ${dang.num || ''} (${dang.prenom}, le buteur) est dangereux et qu'il faut le surveiller de près`
      : `il trouve le match très serré, ça se jouera sur un détail ou un coup de pied arrêté`;
    cands.push({ jid: id, cas: 'adversaire', duel: d, style: d < 0 ? lui.style : moi.style, danger: dang && !d ? dang.prenom : null, fait });
  }
  if (!cands.length) cands.push({ jid: onze.find(id => p(id)?.poste !== 'GB') || onze[0], cas: 'score', fait: 'il réagit au score de la 1re période et dit ce qu\'il ressent pour la suite' });
  // les 3 premiers dans l'ordre de priorité
  return cands.slice(0, 3);
}

// contexte donné à l'IA : uniquement le match en cours (pas de boulot, pas de semaine, pas de rumeur)
export function contexteMiTemps(G, M, k, j, sujet) {
  const moi = M.sides[k], lui = M.sides[1 - k], f = faitsPremiere(M, k), so = Math.round(M.souffle[j.id] ?? 100);
  const titulaire = moi.onze.some(o => o.id === j.id), d = duel(moi.style, lui.style);
  const situation = `C'EST LA MI-TEMPS d'un match de championnat en cours, ${moi.club.nom} contre ${lui.club.nom}. Score : ${scoreTxt(M, k)}. `
    + `Buts : ${f.buts.join(' ; ') || 'aucun'}. Occasions ratées : ${f.rates.join(' ; ') || 'aucune'}. ${f.tirs[0].toUpperCase() + f.tirs.slice(1)}. `
    + `Nous jouons en ${STYLES[moi.style].nom}, eux en ${STYLES[lui.style].nom} (${d > 0 ? 'notre style prend le dessus' : d < 0 ? 'leur style nous gêne' : 'aucun style ne domine'}). `
    + `Les joueurs sont assis dans le vestiaire, ils boivent et soufflent ; la 2e période reprend dans quelques minutes.`;
  const joueurInfo = { prenom: j.prenom, nom: j.nom, poste: POSTE[j.poste], caractere: personnalite(j).caractere, moral: MORAL[j.moral].toLowerCase(),
    role: titulaire ? 'titulaire, a joué la 1re période' : 'remplaçant, n\'a pas encore joué', etat_physique: titulaire ? souffleTxt(so) : 'frais' };
  const equipe = `Sur le terrain : ${moi.onze.map(o => joueur(moi, o.id)).filter(Boolean).map(nomDe).join(', ')}. Remplaçants : ${moi.banc.map(id => joueur(moi, id)).filter(Boolean).map(nomDe).join(', ') || 'aucun'}.`;
  return { canal: 'miTemps', joueur: joueurInfo, situation, equipe, fil: null, cas: sujet.fait, effets: ['encourager', 'recadrer', 'neutre'], miTemps: true, prioritaire: true };
}

// effet de la réponse : le moral seulement (choix de Fred), même si on a déjà parlé au joueur cette semaine
export function appliquerMiTemps(j, effet) {
  const avant = j.moral;
  if (effet === 'encourager' && j.moral < 4) j.moral++;
  else if (effet === 'recadrer' && j.moral < 3) j.moral = Math.max(0, j.moral - 1);   // les joueurs en confiance encaissent
  if (j.moral > avant) return `Moral de ${j.prenom} : <b>${MORAL[j.moral].toLowerCase()}</b> ↑`;
  if (j.moral < avant) return `Moral de ${j.prenom} : <b>${MORAL[j.moral].toLowerCase()}</b> ↓`;
  return '';
}

// ------------------------------------------------------------------ répliques écrites à la main (sans IA)
const R = {
  but: {
    replique: ['Elle est rentrée, coach ! J\'en veux une deuxième.', 'T\'as vu ma frappe ? Je me sens trop bien aujourd\'hui.', 'Ça fait du bien de marquer. On continue pareil en deuxième ?'],
    options: [
      { effet: 'encourager', t: 'Superbe but. Continue à demander le ballon, tu es dans un grand jour.', r: 'Compte sur moi, coach !' },
      { effet: 'recadrer', t: 'Bien, mais tu as oublié de défendre. Je veux les deux en deuxième.', r: 'Ok, ok… je vais faire les efforts.' },
      { effet: 'neutre', t: 'C\'est bien. Reste concentré, rien n\'est fait.', r: 'Oui coach, je reste dedans.' },
    ],
  },
  passe: {
    replique: ['T\'as vu le ballon que j\'ai mis à {cible} ? Il n\'avait plus qu\'à la pousser.', 'Ma passe pour {cible}, coach… je l\'ai vue avant tout le monde.'],
    options: [
      { effet: 'encourager', t: 'Magnifique passe. Continue à jouer la tête levée.', r: 'Merci coach, je vais en remettre.' },
      { effet: 'recadrer', t: 'Bien vu, mais tu perds trop de ballons à côté. Simplifie.', r: 'Ouais… je vais jouer plus simple.' },
      { effet: 'neutre', t: 'Bonne action. On en veut d\'autres comme ça.', r: 'Ça marche, coach.' },
    ],
  },
  rate: {
    replique: ['Je m\'en veux pour ma frappe, coach. Je devais la mettre.', 'Mon occasion de la {min}e… je l\'ai dans la tête.', 'Je l\'avais au bout du pied, coach. Pardon.'],
    options: [
      { effet: 'encourager', t: 'Oublie-la. Si tu en as une autre, frappe sans réfléchir.', r: 'Merci coach. La prochaine, elle rentre.' },
      { effet: 'recadrer', t: 'Ces ballons-là, il faut les mettre. Je compte sur toi.', r: 'Je sais, coach… je vais me rattraper.' },
      { effet: 'neutre', t: 'Ça arrive. Continue à te créer des occasions.', r: 'Ouais. Je reste dedans.' },
    ],
  },
  fatigue: {
    replique: ['Coach, je suis cuit. J\'ai les cuisses qui brûlent.', 'Je ne sais pas si je tiens encore 45 minutes, coach.', 'J\'ai tout donné, coach. Je suis à plat.'],
    options: [
      { effet: 'encourager', t: 'Tu as fait une grosse première. Je te surveille, je te sors s\'il faut.', r: 'Merci coach, je donne tout ce qui reste.' },
      { effet: 'recadrer', t: 'Tout le monde est fatigué. Serre les dents.', r: 'Ok coach… je vais essayer.' },
      { effet: 'neutre', t: 'Bois, souffle. On verra pour un changement.', r: 'D\'accord, je récupère.' },
    ],
  },
  entrer: {
    replique: ['Je suis chaud, coach. Fais-moi entrer, je peux apporter.', 'Je me suis bien échauffé, coach. Je suis prêt.', 'Si tu as besoin de jambes fraîches, je suis là, coach.'],
    options: [
      { effet: 'encourager', t: 'Garde cette envie. Tu vas avoir ta chance.', r: 'Je serai prêt, coach !' },
      { effet: 'recadrer', t: 'C\'est moi qui décide. Reste prêt et ne râle pas.', r: '…D\'accord, coach.' },
      { effet: 'neutre', t: 'Continue à t\'échauffer, je décide dans une minute.', r: 'Ok, je reste chaud.' },
    ],
  },
  adversaire: {
    replique: { gene: ['Coach, leur {style} nous fait mal : {detail}.', 'Il faut changer un truc, coach : {detail}.'],
      perce: ['Coach, on les tient : {detail}.', 'On a trouvé la faille, coach : {detail}.'],
      danger: ['Leur {danger}, c\'est lui le danger, coach. Il faut le serrer.'],
      serre: ['C\'est serré, coach. Ça va se jouer sur un détail.'] },
    options: [
      { effet: 'encourager', t: 'Bien vu. Merci, ça m\'aide pour la deuxième.', r: 'De rien coach, on va le faire.' },
      { effet: 'recadrer', t: 'Laisse-moi la tactique, toi concentre-toi sur ton jeu.', r: 'Ok, ok… c\'était juste une idée.' },
      { effet: 'neutre', t: 'Je l\'ai vu aussi. On en parle au tableau.', r: 'D\'accord, coach.' },
    ],
  },
  score: {
    replique: { gagne: ['On est bien, coach. Il faut tenir.'], mene: ['On peut encore revenir, coach. Il faut y croire.'], nul: ['Tout est encore possible, coach.'] },
    options: [
      { effet: 'encourager', t: 'Exactement. On a les moyens, on y va ensemble.', r: 'Allez, on y va !' },
      { effet: 'recadrer', t: 'Les paroles, c\'est bien. Je veux voir plus sur le terrain.', r: 'Compris, coach.' },
      { effet: 'neutre', t: 'On reste calmes et on applique le plan.', r: 'Ça marche.' },
    ],
  },
};
export function secoursMiTemps(M, k, sujet, rng) {
  const sc = R[sujet.cas] || R.score;
  let l = sc.replique;
  if (sujet.cas === 'adversaire') l = l[sujet.duel < 0 ? 'gene' : sujet.duel > 0 ? 'perce' : sujet.danger ? 'danger' : 'serre'];
  else if (sujet.cas === 'score') l = l[etatScore(M, k)];
  const detail = sujet.cas === 'adversaire' ? (sujet.duel < 0 ? GENE : PERCE)[sujet.style] : '';
  const fill = t => t.replace(/\{(\w+)\}/g, (m, x) => ({ cible: sujet.cible || 'lui', min: sujet.min, style: STYLES[sujet.style]?.nom || '', detail, danger: sujet.danger })[x] ?? m);
  return { replique: fill(rng.pick(l)), options: sc.options.map(o => ({ effet: o.effet, t: fill(o.t), reaction: fill(o.r) })) };
}
