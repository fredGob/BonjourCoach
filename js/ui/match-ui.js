// Jour de match façon combat de dresseurs : notre équipe contre la leur, face à face (l'équipe est le Pokémon).
// À chaque tour, on choisit une des 4 attaques de notre style ; l'équipe la plus rapide agit la première.
// Chaque équipe a une jauge « Chance de marquer » ; les attaques Finition déclenchent une frappe avec cette chance. Deux mi-temps de 9 tours de 5 minutes.
import { C, $, tap, wait, esc, toast } from '../ctx.js';
import { foot, sfx } from '../audio.js';
import { say, narrate, choice, openPanel, closePanel, bind, whenClosed } from './dialogue.js';
import { ecranTactique, chipStyle, moralIcone, estimation } from './menus.js';
import { ecusson } from './art.js';
import { creerTerrain } from './terrain-match.js';
import { vestiaire } from './vestiaire.js';
import { sujetsMiTemps, contexteMiTemps, secoursMiTemps } from '../ia/mitemps.js';
import { STYLES, CYCLE, duel } from '../engine/tactique.js';
import { TOURS, ATTAQUES, ORIENTATIONS, FAMILLES, joueur, minute, estMiTemps, secondePeriode, jouerTour, choixIA, attaquesDe, attaquesDispo, toursMatch,
  statEffective, remplacer, noter, phraseStyle, souffle, reussite, talent, efficacite, baseXg, chanceBut, XG_MAX } from '../engine/combat.js';
import { side, monClub, prochainMatch, preparerMatch, preparerAmical, adversaireAmical, iaMiTemps, cloturerSemaine, rang } from '../engine/semaine.js';

// ------------------------------------------------------------------ causerie
function effetCauserie(G, choix, contexte) {
  // contexte : 'favori' | 'outsider' | 'serre' (avant-match) ; 'mene' | 'gagne' | 'nul' (mi-temps)
  const bon = { favori: 0, serre: 2, outsider: 1, gagne: 0, nul: 1, mene: 2 }[contexte];
  const club = monClub(G), d = choix === bon ? 1 : Math.abs(choix - bon) === 2 ? -1 : 0;
  for (const j of club.joueurs) j.moral = Math.max(0, Math.min(4, j.moral + d));
  return d;
}
const CAUSERIES = [
  { t: 'Calme', sub: 'On respecte le plan, on reste concentrés, pas d\'excès de confiance.' },
  { t: 'Motivante', sub: 'On croit en nous, on peut battre n\'importe qui aujourd\'hui !' },
  { t: 'Rentre-dedans', sub: 'Je veux voir du caractère. Celui qui ne se bat pas sort.' },
];
const PAS_ENCORE = { t: 'Pas encore', sub: 'Je fais encore un tour dans le vestiaire.' };
const REACTION = { 1: 'Les regards s\'allument. Le vestiaire est gonflé à bloc.', 0: 'Les joueurs hochent la tête, sans plus.', '-1': 'Quelques regards fuyants. Le message est mal passé.' };

// ------------------------------------------------------------------ le jour de match
export async function jourDeMatch() {
  const G = C.G, pm = prochainMatch(G);
  await narrate([`Dimanche, 15 h. ${pm.dom ? 'Stade municipal, à domicile' : `Déplacement chez ${esc(pm.club.nom)}`}. Journée ${G.semaine + 1} sur ${G.S.cal.length}.`]);
  await ecranTactique({ titre: 'Composition du jour', bouton: 'Valider la compo' });
  const est = estimation(G), r = est.fm.F / est.fl.F;
  const ctxt = r > 1.06 ? 'favori' : r < 0.94 ? 'outsider' : 'serre';
  const papier = ctxt === 'favori' ? 'Sur le papier, vous êtes favoris.' : ctxt === 'outsider' ? 'Sur le papier, l\'adversaire est plus fort.' : 'Le match s\'annonce serré.';
  // le vestiaire (choix de Fred, 15/12) : on parle à 2 joueurs au plus, puis la causerie au tableau lance le match
  const moi = side(G, G.me);
  await vestiaire(G, { onze: moi.onze.map(o => o.id), banc: moi.banc, max: 2,
    intro: ['Dans le vestiaire, les gars se changent. Les noms sont sur les casiers, les remplaçants ont la chasuble jaune.', 'Va voir un ou deux joueurs si tu veux, puis rejoins le tableau pour la causerie.'],
    momo: `${papier} Quand tu veux, on se retrouve au tableau.`,
    causerie: async () => {
      const ch = await choice('Causerie d\'avant-match', [...CAUSERIES, PAS_ENCORE], { intro: `<p class="muted">${papier}</p>` });
      if (ch === CAUSERIES.length) return false;
      await say(REACTION[effetCauserie(G, ch, ctxt)], 'Vestiaire');
    } });
  const { M, k } = preparerMatch(G, C.rng);
  await combat(G, M, k, !!G.scout[G.semaine]);
  const notes = noter(M, C.rng);
  await ecranNotes(G, M, k, notes);
  await ecranStats(M, k);
  const rangAvant = rang(G.S, G.me);
  cloturerSemaine(G, M, k, notes, C.rng);
  $('match').classList.remove('on');
  return { M, k, rangAvant };
}

// match rapide (débogage, depuis l'écran titre) : compo, puis le combat, puis les notes. Rien n'est enregistré.
// match amical de reprise : pseudo-tutoriel avec les conseils de Momo ; rien n'est enregistré
export async function matchAmical(G) {
  const nom = G.coach?.prenom || 'coach';
  await conseil([`Avant la reprise, ${esc(nom)}, on a calé un amical contre l'AS Petit-Bourg. Ils jouent trois divisions en dessous : c'est parfait pour prendre tes repères.`,
    'Ça ne compte pas pour le classement et les gars ne se fatigueront pas pour la suite. Je te glisserai des conseils pendant le match.']);
  const lui = adversaireAmical(G, C.rng);
  await ecranTactique({ titre: 'Match amical', bouton: 'Lancer le match', adversaire: { club: lui.club, dom: true } });
  const { M, k } = preparerAmical(G, C.rng, lui);
  await combat(G, M, k, true, true);
  await ecranNotes(G, M, k, noter(M, C.rng));
  await ecranStats(M, k);
  $('match').classList.remove('on');
  await conseil(['Voilà pour l\'échauffement ! Le vrai championnat reprend dimanche. Retiens : construire fait monter ta chance de marquer, défendre fait baisser la leur, et c\'est toi qui choisis quand frapper.']);
}
// conseil de Momo par-dessus l'écran de match (un panneau, comme les causeries)
function conseil(lignes) {
  openPanel(`<h3>Momo, ton adjoint</h3>${lignes.map(l => `<p>${l}</p>`).join('')}<div class="row"><button class="btn primary" data-x>Compris</button></div>`, { close: false, top: true });
  return whenClosed(true);   // openPanel branche déjà [data-x] sur la fermeture : ne pas en ajouter un second (il fermerait le panneau suivant)
}
// conseils du tutoriel, une fois chacun, selon la situation avant notre choix
async function astuces(M, k, vus) {
  const fois = async (id, ok, lignes) => { if (!vus.has(id) && ok) { vus.add(id); await conseil(lignes); } };
  const fx = v => `${Math.round(100 * v)} %`;
  await fois('debut', M.mitemps === 1 && M.t === 0, ['Le match se joue en tours de 5 minutes. À chaque tour, tu choisis une action, l\'adversaire aussi.',
    'Regarde la jauge « Chance » de chaque équipe : c\'est la chance de marquer de sa prochaine frappe.',
    'Les actions <b>Construction</b> font monter la tienne. Les actions <b>Défense</b> font baisser la leur. La <b>Finition</b> 🎯, c\'est la frappe : elle part avec ta chance du moment.',
    'Commence par construire : une frappe à 6 %, ça ne rentre presque jamais.']);
  await fois('frappe', M.xg[k] >= 0.25, [`Ta chance de marquer est à ${fx(M.xg[k])} ! Tu peux frapper maintenant avec ta Finition 🎯, ou construire encore un tour pour une plus grosse occasion. C'est toi qui vois.`]);
  await fois('danger', M.xg[1 - k] >= 0.25, [`Attention, leur chance monte (${fx(M.xg[1 - k])}). Une action <b>Défense</b> la fera baisser.`]);
  await fois('rate', M.tirs[k] > 0 && M.score[k] === 0, ['Frappe ratée ? Pas grave : ta chance de marquer ne baisse pas. Mais eux relancent vite, leur chance monte un peu. Tu peux refrapper ou construire encore.']);
  await fois('but', M.score[k] > 0, ['But ! Après un but, ta jauge repart de son point de départ : on recommence à construire. La leur ne bouge pas, alors surveille-la.']);
  await fois('pousse', attaquesDispo(M, k).some(a => a.tout), ['Fin de match : si on ne gagne pas, le bouton rouge <b>On pousse !</b> fait partir une frappe à coup sûr, une seule fois. Mais derrière, leur chance monte.']);
  await fois('aide', M.mitemps === 1 && M.t === 3, ['Le bouton « ? » en bas explique chaque action : ce qu\'elle fait monter ou baisser, et sa réussite. « L\'adjoint choisit » me laisse décider à ta place.']);
}

export async function matchRapide(G) {
  await ecranTactique({ titre: 'Match rapide', bouton: 'Lancer le match' });
  const { M, k } = preparerMatch(G, C.rng);
  await combat(G, M, k, true);
  await ecranNotes(G, M, k, noter(M, C.rng));
  await ecranStats(M, k);
  $('match').classList.remove('on');
}

const NOM_STAT = { att: 'Attaque', def: 'Défense', vit: 'Vitesse' };
const couleurXg = v => v >= 0.35 ? '#e07a4a' : v >= 0.2 ? '#d8b040' : '#8ab0c8';
const fx = v => `${Math.round(100 * v)} %`;   // 0.18 → « 18 % »
const rapide = { on: false };
const pause = ms => wait(rapide.on ? Math.min(ms, 180) : ms);

async function combat(G, M, k, connu, tuto = false) {
  const vus = new Set();
  const moi = M.sides[k], lui = M.sides[1 - k];
  $('match').classList.add('on');
  const T = creerTerrain($('mterrain'), M, k); T.demarrer(); window.__terrain = T;
  const onResize = () => T.redim(); addEventListener('resize', onResize);
  const vu = [...M.xg], sv = [...M.score];   // xG et score affichés : ils suivent les animations
  // fiche d'une équipe, comme dans un combat : nom, style, xG, souffle, crans
  const carte = kk => {
    const s = M.sides[kk], cr = M.crans[kk], xg = vu[kk], styleVu = kk === k || connu, so = Math.round(souffle(M, kk));
    const crans = Object.entries(cr).filter(([, v]) => v).map(([st, v]) => `<i class="${v > 0 ? 'good' : 'bad'}">${NOM_STAT[st]} ${v > 0 ? '▲'.repeat(v) : '▼'.repeat(-v)}</i>`).join(' ');
    return `<div class="bnom"><b>${esc(s.club.nom)}</b>${styleVu ? chipStyle(s.style) : '<span class="chip" style="background:#555">?</span>'}</div>
      <div class="bpv bxg"><span>Chance</span><div class="bj"><div style="width:${Math.min(100, 100 * xg)}%;background:${couleurXg(xg)}"></div></div><b>${fx(xg)}</b></div>
      <div class="bpv bso"><span>Souffle</span><div class="bj"><div style="width:${so}%;background:#6a9ac8"></div></div><b>${so}</b></div>
      <div class="bcrans">${crans || '&nbsp;'}</div>`;
  };
  const maj = () => {
    $('cNous').innerHTML = carte(k); $('cEux').innerHTML = carte(1 - k);
    $('mscore').innerHTML = `<span>${esc(moi.club.court)}</span><b>${sv[k]} - ${sv[1 - k]}</b><span>${esc(lui.club.court)}</span><small>${M.fini ? 'Fin du match' : `${M.mitemps === 1 ? '1re' : '2e'} mi-temps · tour ${M.mitemps === 2 && M.add != null ? `${Math.min(toursMatch(M), M.t + 1)}/${TOURS}${M.add ? `+${M.add}` : ''}` : `${Math.min(TOURS, M.t + 1)}/${TOURS}`} · ${minute(M)}'`}</small>`;
  };
  const dire = async (t, ms = 900) => { $('mlog').innerHTML = t; await pause(ms); };
  tap($('mlog'), () => { rapide.on = true; T.vitesse = 3; });
  maj();
  foot.sifflet();
  await dire(`Coup d'envoi ! ${esc(moi.club.nom)} contre ${esc(lui.club.nom)}.`, 1000);
  if (connu) await dire(phraseStyle(moi.style, lui.style).txt, 1200);

  while (!M.fini) {
    if (estMiTemps(M)) {
      $('mact').innerHTML = ''; foot.sifflet(2);
      await dire(`Mi-temps : ${M.score[k]} - ${M.score[1 - k]}.`, 900);
      if (!tuto) G.scout[G.semaine] = true; connu = true;
      const adapte = iaMiTemps(M, 1 - k, C.rng);
      if (tuto) await conseil(['C\'est la mi-temps. Tu peux faire entrer des remplaçants (ils arrivent avec 100 de souffle), changer de style ou d\'orientation. Offensif : ta chance de départ monte, mais la leur aussi.']);
      await miTemps(G, M, k, adapte, tuto);
      secondePeriode(M); vu[0] = M.xg[0]; vu[1] = M.xg[1]; T.redim(); T.placer(); T.coupEnvoi(); maj();
      if (adapte) await dire(`${esc(lui.club.court)} change de plan : ${STYLES[lui.style].nom} !`, 1100);
      foot.sifflet(); await dire('Deuxième période ! Les deux chances de marquer repartent de leur base.', 1000);
    }
    rapide.on = false; T.vitesse = 1;
    if (tuto) await astuces(M, k, vus);
    const monChoix = await choisirAttaque(M, k, connu);
    T.placer();
    const choix = []; choix[k] = monChoix; choix[1 - k] = choixIA(M, 1 - k);
    const evs = jouerTour(M, choix);
    for (const [i, e] of evs.entries()) {
      const nous = e.k === k, nom = e.k == null ? "" : esc(M.sides[e.k].club.court);
      if (e.type === 'premier') await dire(`${nom} est ${nous ? 'plus rapide : vous jouez' : 'plus rapide : ils jouent'} en premier.`, 700);
      else if (e.type === 'attaque') {
        $('mlog').innerHTML = `${nous ? '' : `<span class="muted">${nom} :</span> `}<b>${esc(e.nom)}</b> !`;
        await T.attaque(e, !!e.ko, e.tid);
        vu[0] = e.ap[0]; vu[1] = e.ap[1];
        maj();
        if (e.rate) { foot.rate(); await dire(`Ballon perdu ! ${nous ? 'Ils partent en contre : leur' : 'Contre pour nous : notre'} chance de marquer monte.`, 750); continue; }
        const effTxt = e.eff > 1 ? ' <span class="good">Super efficace !</span>' : e.eff < 1 ? ' <span class="muted">Peu efficace…</span>' : '';
        const dn = e.ap[e.k] - e.av[e.k], de = e.ap[1 - e.k] - e.av[1 - e.k];
        if (!e.tir) {
          const morceaux = [];
          if (Math.abs(dn) >= 0.005) morceaux.push(`${nous ? 'notre' : 'leur'} chance de marquer ${dn > 0 ? '+' : '−'}${fx(Math.abs(dn))}`);
          if (Math.abs(de) >= 0.005) morceaux.push(`${nous ? 'le leur' : 'le nôtre'} ${de > 0 ? '+' : '−'}${fx(Math.abs(de))}`);
          foot.passe();
          const txt = morceaux.join(', '); await dire(`${e.genie ? '<b>Éclair de génie !</b> ' : ''}${txt ? txt[0].toUpperCase() + txt.slice(1) + '.' : 'Rien ne bouge.'}${effTxt}`, 850);
        }
      } else if (e.type === 'arret' || e.type === 'manque') {
        vu[e.k] = M.xg[e.k] ; foot.rate();
        const t = joueur(M.sides[e.k], e.tid);
        await dire(`Frappe de ${esc(t.nom)} (${fx(e.xg)} de chance)… ${e.type === 'arret' ? 'arrêtée par le gardien !' : 'à côté !'} La pression continue.`, 1000);
        vu[0] = M.xg[0]; vu[1] = M.xg[1]; maj();
      } else if (e.type === 'additionnel') {
        await dire(e.tours ? `<b>Temps additionnel : ${e.min} minutes</b> (${e.tours} tour${e.tours > 1 ? 's' : ''} de plus).` : 'Pas de temps additionnel.', 1100);
        maj();
      } else if (e.type === 'cran') {
        maj(); foot.passe();
        await dire(`${e.k === k ? 'Notre' : 'Leur'} ${NOM_STAT[e.stat]} ${e.de > 0 ? 'monte' : 'baisse'}${Math.abs(e.de) > 1 ? ' beaucoup' : ''} !`, 800);
      } else if (e.type === 'but') {
        await T.but(e.k, e.tid, M.sides[e.k].club);
        sv[e.k]++; vu[0] = M.xg[0]; vu[1] = M.xg[1]; maj();
        const se = M.sides[e.k], t = joueur(se, e.tid), pj = e.pid ? joueur(se, e.pid) : null;
        if (navigator.vibrate) try { navigator.vibrate(nous ? [60, 40, 120] : 40); } catch (_) { /* rien */ }
        await dire(`<b>${e.min}' BUT ${nous ? 'pour nous' : 'pour ' + nom} !</b> ${esc(t.prenom)} ${esc(t.nom)}${pj ? `, passe de ${esc(pj.prenom[0])}. ${esc(pj.nom)}` : ''} (${fx(e.xg)} de chance).`, 1800);
      }
    }
    vu[0] = M.xg[0]; vu[1] = M.xg[1]; sv[0] = M.score[0]; sv[1] = M.score[1]; maj();
  }
  $('mact').innerHTML = '';
  foot.sifflet(3); maj();
  removeEventListener('resize', onResize);
  await dire(`Fin du match : ${M.score[k]} - ${M.score[1 - k]}. Frappes ${M.tirs[k]} - ${M.tirs[1 - k]}.`, 1800);
  T.arreter();
}

const TALENT_OK = a => a.fam !== 'defense';
// les 4 attaques de notre style, en 2 × 2 comme un menu de combat
function choisirAttaque(M, k, connu) {
  const el = $('mact'), s = M.sides[k];
  return new Promise(res => {
    const dispo = attaquesDispo(M, k);
    el.innerHTML = `<div class="batt${dispo.length > 4 ? ' b5' : ''}">${dispo.map(a =>
      `<button class="ba${a.tout ? ' btout' : ''} f-${a.fam}" data-a="${a.id}"><b>${esc(a.nom)}</b><small>${a.fam === 'finition' ? '🎯 ' : ''}${FAMILLES[a.fam]} · ${a.sur ? 'frappe sûre' : `${Math.round(100 * reussite(M, k, a))} %`}</small></button>`).join('')}</div>
      <div class="bbas"><button class="btn small" id="bInfo">?</button><button class="btn small" id="bAuto">L'adjoint choisit</button><button class="btn small" id="bChg">Changements (${M.changements[k]}/3)</button></div>`;
    bind(el, '[data-a]', b => { sfx.menu(); el.innerHTML = ''; res(b.dataset.a); });
    tap(el.querySelector('#bAuto'), () => { sfx.menu(); el.innerHTML = ''; res(choixIA(M, k, 0.05)); });
    tap(el.querySelector('#bInfo'), async () => {
      const sg = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fx(Math.abs(v))}`;
      openPanel(`<h3>Tes attaques (${STYLES[s.style].nom})</h3>${attaquesDispo(M, k).map(a => `<div class="pl wrap"><span class="nm">${a.fam === 'finition' ? '🎯 ' : ''}${esc(a.nom)}<small>${FAMILLES[a.fam]}${a.nous || a.eux ? ` · notre chance ${sg(a.nous)}, la leur ${sg(a.eux)}` : ''}${a.fam === 'finition' ? ' · frappe' : ''} · réussite ${a.sur ? '100' : Math.round(100 * reussite(M, k, a))} %${TALENT_OK(a) && a.fam !== 'finition' ? ` · talent ${Math.round(talent(s, a))}` : ''}</small><small class="desc">${esc(a.desc)}</small></span></div>`).join('')}
        <p style="font-size:13px">Chaque équipe a une jauge <b>Chance de marquer</b> : la chance de but de sa prochaine frappe. <b>Construction</b> : la tienne monte. <b>Défense</b> : la leur baisse. <b>Finition</b> 🎯 : tu frappes avec ta chance du moment. Frapper tout de suite ou construire encore ? Une frappe ratée ne fait pas baisser ta chance, mais ils relancent vite (la leur monte). Une attaque ratée lance un contre. Après un but, la jauge de l'équipe qui a marqué repart de sa base (${fx(baseXg(M, k))} pour toi, ${fx(baseXg(M, 1 - k))} pour eux) ; celle de l'autre équipe ne bouge pas (offensif : les deux montent ; défensif : les deux baissent).</p>
        <p style="font-size:13px">Les valeurs ci-dessus sont des valeurs de base : ton Attaque contre leur Défense, le talent de tes joueurs, ta maîtrise du ${STYLES[s.style].nom} (${Math.round(s.maitrise?.[s.style] || 0)}/100)${connu ? ` et ton style contre le leur (${efficacite(s.style, M.sides[1 - k].style) > 1 ? '<span class="good">super efficace</span>' : efficacite(s.style, M.sides[1 - k].style) < 1 ? '<span class="bad">peu efficace</span>' : 'neutre'})` : ''} les font varier. En fin de match, une fois, l'équipe qui ne gagne pas peut tenter <b>On pousse !</b> : la frappe part à coup sûr, mais leur chance monte aussi.</p>
        <p class="muted" style="font-size:13px">Souffle ${Math.round(souffle(M, k))} (la fatigue fait baisser la réussite ; un remplaçant entre avec 100). Ton Attaque ${Math.round(statEffective(M, k, 'att'))}, Défense ${Math.round(statEffective(M, k, 'def'))}, Vitesse ${Math.round(statEffective(M, k, 'vit'))}.${connu ? ` Eux : Attaque ${Math.round(statEffective(M, 1 - k, 'att'))}, Défense ${Math.round(statEffective(M, 1 - k, 'def'))}, Vitesse ${Math.round(statEffective(M, 1 - k, 'vit'))}.` : ''} Frappes ${M.tirs[k]} - ${M.tirs[1 - k]}.</p>`, { top: true });
      await whenClosed(true);
    });
    tap(el.querySelector('#bChg'), async () => { await changements(M, k, 'Changements'); res(choisirAttaque(M, k, connu)); });
  });
}

// ------------------------------------------------------------------ changements (pendant le match et à la mi-temps)
function changements(M, k, titre, miTemps = false) {
  const moi = M.sides[k], lui = M.sides[1 - k];
  return new Promise(res => {
    let sortant = null;
    const draw = () => {
      const p = openPanel(`<h3>${titre}</h3>
        ${miTemps ? `<div class="sect">Style (eux : ${STYLES[lui.style].nom})</div>
        <div class="seg">${CYCLE.map(s => `<button data-s="${s}" class="${moi.style === s ? 'on' : ''}" style="${moi.style === s ? '' : duel(s, lui.style) > 0 ? 'color:#8fd08a' : duel(s, lui.style) < 0 ? 'color:#e88a7a' : ''}">${STYLES[s].court}</button>`).join('')}</div>
        <p class="muted" style="font-size:13px">Vert : ton style bat le leur. Changer de style change tes 4 attaques. Maîtrise de ${STYLES[moi.style].nom} : ${Math.round(moi.maitrise[moi.style])}.</p>
        <div class="sect">Orientation</div>
        <div class="seg">${Object.entries(ORIENTATIONS).map(([o, O]) => `<button data-or="${o}" class="${moi.orientation === o ? 'on' : ''}">${O.nom}</button>`).join('')}</div>` : ''}
        <div class="sect">Remplaçants · ${M.changements[k]}/3 changements faits</div>
        <p class="muted" style="font-size:13px;margin:0 2px 6px">${M.changements[k] >= 3 ? 'Plus de changement possible.' : sortant ? `<b>${esc(joueur(moi, sortant).nom)}</b> sort : touche le remplaçant qui entre.` : 'Touche le titulaire qui sort (les plus fatigués sont en rouge), puis le remplaçant. Un remplaçant entre avec 100 de souffle.'}</p>
        ${moi.banc.length ? moi.banc.map(id => { const j = joueur(moi, id); return `<button class="pl banc${sortant ? ' cible' : ''}" data-in="${id}"><span class="po ${j.poste}">${j.poste}</span><span class="nm">${esc(j.prenom[0])}. ${esc(j.nom)}<small>sur le banc · souffle 100</small></span><span class="lv">${j.niveau}</span></button>`; }).join('') : '<p class="muted">Plus personne sur le banc.</p>'}
        <div class="sect">Sur le terrain</div>
        ${moi.onze.map(o => { const j = joueur(moi, o.id), so = Math.round(M.souffle[o.id] ?? 100); return `<button class="pl${sortant === o.id ? ' sel' : ''}" data-out="${o.id}"><span class="po ${o.poste}">${o.poste}</span><span class="nm">${esc(j.prenom[0])}. ${esc(j.nom)}<small class="${so < 55 ? 'bad' : so < 75 ? '' : 'good'}">souffle ${so}</small></span><span class="mo">${moralIcone(j.moral)}</span><span class="lv">${j.niveau}</span></button>`; }).join('')}
        <div class="row"><button class="btn primary" id="aGo">Reprendre le match</button></div>`, { close: false, keep: true });
      if (sortant) p.querySelector('.cible')?.scrollIntoView({ block: 'center' });
      bind(p, '[data-s]', el => { moi.style = el.dataset.s; sfx.menu(); draw(); });
      bind(p, '[data-or]', el => { moi.orientation = el.dataset.or; sfx.menu(); draw(); });
      bind(p, '[data-out]', el => { if (M.changements[k] >= 3) { toast('Plus de changement possible.'); return; } sortant = sortant === el.dataset.out ? null : el.dataset.out; draw(); });
      bind(p, '[data-in]', el => { if (!sortant) { toast('Touche d\'abord le joueur qui sort.'); return; } if (remplacer(M, k, sortant, el.dataset.in)) { sortant = null; sfx.menu(); } draw(); });
      tap(p.querySelector('#aGo'), () => { closePanel(); res(); });
    };
    draw();
  });
}

// ------------------------------------------------------------------ mi-temps
async function miTemps(G, M, k, adapte, amical = false) {
  const moi = M.sides[k], lui = M.sides[1 - k], d = M.score[k] - M.score[1 - k];
  const ph = phraseStyle(moi.style, lui.style);
  const intro = `<p>Score : <b>${M.score[k]} - ${M.score[1 - k]}</b>. Ils jouent en ${chipStyle(lui.style)}${adapte ? ' <span class="bad">(leur coach vient de changer de plan)</span>' : ''}.</p><p class="${ph.ton === 'bon' ? 'good' : ph.ton === 'mauvais' ? 'bad' : 'muted'}">${ph.txt}</p>`;
  if (amical) { await choice('Mi-temps · causerie', CAUSERIES, { intro }); return changements(M, k, 'Consignes pour la seconde période', true); }   // en amical, la causerie ne touche pas le moral
  // mi-temps au vestiaire (choix de Fred, 15/12) : une discussion possible, puis la causerie
  const etat = d > 0 ? `vous menez ${M.score[k]}-${M.score[1 - k]}` : d < 0 ? `vous êtes menés ${M.score[k]}-${M.score[1 - k]}` : `c'est ${M.score[k]}-${M.score[1 - k]}`;
  // les sujets viennent du match (piste C de Fred, 23/12) : le jeu choisit, l'IA reformule, réponses de secours écrites à la main
  const club = monClub(G);
  const sujets = sujetsMiTemps(M, k, C.rng).map(su => {
    const j = club.joueurs.find(x => x.id === su.jid);
    return j ? { ...su, ctx: contexteMiTemps(G, M, k, j, su), secours: secoursMiTemps(M, k, su, C.rng) } : null;
  }).filter(Boolean);
  $('match').classList.remove('on');
  await vestiaire(G, { onze: moi.onze.map(o => o.id), banc: moi.banc, mi: true, max: 1, souffle: M.souffle, sujets,
    intro: [`Mi-temps. ${etat[0].toUpperCase() + etat.slice(1)}. Les gars rentrent au vestiaire.`],
    momo: `${ph.txt} On se retrouve au tableau pour la causerie.`,
    causerie: async () => {
      const i = await choice('Mi-temps · causerie', [...CAUSERIES, PAS_ENCORE], { intro });
      if (i === CAUSERIES.length) return false;
      toast(REACTION[effetCauserie(G, i, d > 0 ? 'gagne' : d < 0 ? 'mene' : 'nul')]);
    } });
  $('match').classList.add('on');
  await changements(M, k, 'Consignes pour la seconde période', true);
}

// ------------------------------------------------------------------ statistiques (après les notes)
const C_NOUS = '#d8b040', C_EUX = '#8ab0c8';
function ecranStats(M, k) {
  const moi = M.sides[k], lui = M.sides[1 - k], E = M.events;
  const nom = id => { const j = M.sides.map(sd => joueur(sd, id)).find(Boolean); return j ? `${j.prenom[0]}. ${j.nom}` : '?'; };
  const fin = 90 + 5 * (M.add || 0);
  const att = E.filter(e => e.type === 'attaque'), buts = E.filter(e => e.type === 'but');
  const par = q => { const a = att.filter(e => e.k === q), tirs = a.filter(e => e.tir);
    return { n: a.length, ok: a.filter(e => !e.rate).length, tirs: tirs.length, cadres: E.filter(e => (e.type === 'but' || e.type === 'arret') && e.k === q).length,
      buts: M.score[q], xg: M.xgTotal[q], best: tirs.reduce((m, e) => Math.max(m, e.xg || 0), 0),
      fam: f => a.filter(e => e.fam === f).length, liste: a }; };
  const P = [par(k), par(1 - k)];
  const mn = e => e.add ? `90+${Math.max(1, e.min - 90 || 2)}'` : `${e.min}'`;

  // 1. frise des buts
  const X = m => 20 + 400 * Math.min(m, fin) / fin;
  const frise = `<svg viewBox="0 0 440 92" class="stsvg">
    <line x1="20" y1="46" x2="420" y2="46" stroke="#5a665e" stroke-width="2"/>
    <line x1="${X(45)}" y1="34" x2="${X(45)}" y2="58" stroke="#5a665e" stroke-dasharray="3 3"/>
    ${fin > 90 ? `<rect x="${X(90)}" y="43" width="${X(fin) - X(90)}" height="6" fill="#5a665e"/>` : ''}
    <text x="20" y="66" class="stax">0'</text><text x="${X(45)}" y="72" class="stax" text-anchor="middle">MT</text><text x="${X(90)}" y="66" class="stax" text-anchor="middle">90'</text>
    ${buts.map(e => { const nous = e.k === k, x = X(e.add ? 90 + (fin - 90) / 2 : e.min), y = nous ? 22 : 70;
      return `<line x1="${x}" y1="46" x2="${x}" y2="${y}" stroke="${nous ? C_NOUS : C_EUX}"/><circle cx="${x}" cy="${y}" r="7" fill="${nous ? C_NOUS : C_EUX}"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-size="9" fill="#111">⚽</text>`; }).join('')}
    <text x="430" y="22" class="stax" text-anchor="end" fill="${C_NOUS}">${esc(moi.club.court)}</text><text x="430" y="76" class="stax" text-anchor="end" fill="${C_EUX}">${esc(lui.club.court)}</text>
  </svg>`;
  const listeButs = buts.length ? `<div class="stbuts">${buts.map(e => `<div class="${e.k === k ? 'n' : 'e'}"><b>${mn(e)}</b> ${esc(nom(e.tid))}${e.pid ? ` <small>(passe ${esc(nom(e.pid))})</small>` : ''}</div>`).join('')}</div>` : '<p class="muted" style="text-align:center">Aucun but.</p>';

  // 2. face-à-face
  const ligne = (lib, a, b, txt = v => v) => { const t = a + b || 1;
    return `<div class="stl"><div class="stv"><span>${txt(a, 0)}</span><em>${lib}</em><span>${txt(b, 1)}</span></div>
      <div class="stb"><i style="width:${100 * a / t}%;background:${C_NOUS}"></i><i style="width:${100 * b / t}%;background:${C_EUX}"></i></div></div>`; };
  const pc = v => `${Math.round(100 * v)} %`;
  const face = [
    ligne('Frappes', P[0].tirs, P[1].tirs),
    ligne('Frappes cadrées', P[0].cadres, P[1].cadres),
    ligne('Chances cumulées (xG)', P[0].xg, P[1].xg, v => v.toFixed(2).replace('.', ',')),
    ligne('Meilleure occasion', P[0].best, P[1].best, pc),
    ligne('Attaques réussies', P[0].n ? P[0].ok / P[0].n : 0, P[1].n ? P[1].ok / P[1].n : 0, (v, i) => `${P[i].ok}/${P[i].n}`),
    ...Object.entries(FAMILLES).map(([f, lib]) => ligne(`Actions ${lib === "Défense" ? "de défense" : lib === "Finition" ? "de finition" : "de construction"}`, P[0].fam(f), P[1].fam(f))),
  ].join('');

  // 3. courbe des « Chance de marquer » (le momentum)
  const pts = M.courbe || [], H = 120, Y = v => 10 + H * (1 - Math.min(1, v) / ymax);
  const ymax = Math.max(0.3, Math.ceil(Math.max(...pts.map(p => Math.max(p.xg[0], p.xg[1])), 0) * 10) / 10);
  const chemin = q => pts.map((p, i) => i === 0 ? `M${X(p.min)},${Y(p.xg[q])}` : (pts[i - 1].min === p.min || p.min === 45 && pts[i - 1].min <= 45) ? `M${X(p.min)},${Y(p.xg[q])}` : `H${X(p.min)}V${Y(p.xg[q])}`).join('');
  const courbe = `<svg viewBox="0 0 440 ${H + 34}" class="stsvg">
    ${[0, 0.5, 1].map(f => `<line x1="20" x2="420" y1="${Y(f * ymax)}" y2="${Y(f * ymax)}" stroke="#35423b"/><text x="16" y="${Y(f * ymax) + 4}" class="stax" text-anchor="end">${Math.round(100 * f * ymax)}</text>`).join('')}
    <line x1="${X(45)}" x2="${X(45)}" y1="10" y2="${10 + H}" stroke="#5a665e" stroke-dasharray="3 3"/>
    <path d="${chemin(1 - k)}" fill="none" stroke="${C_EUX}" stroke-width="2.5"/>
    <path d="${chemin(k)}" fill="none" stroke="${C_NOUS}" stroke-width="2.5"/>
    ${buts.map(e => `<circle cx="${X(e.add ? 90 + (fin - 90) / 2 : e.min)}" cy="${10 + H + 8}" r="5" fill="${e.k === k ? C_NOUS : C_EUX}"/>`).join('')}
    <text x="20" y="${H + 32}" class="stax">0'</text><text x="${X(45)}" y="${H + 32}" class="stax" text-anchor="middle">45'</text><text x="${X(90)}" y="${H + 32}" class="stax" text-anchor="middle">90'</text>
  </svg>
  <p class="muted" style="font-size:12px;margin-top:2px"><b style="color:${C_NOUS}">${esc(moi.club.court)}</b> et <b style="color:${C_EUX}">${esc(lui.club.court)}</b> : chance de marquer de la prochaine frappe (en %), tour après tour. Points en bas : les buts.</p>`;

  // 4. attaques jouées par chaque équipe
  const detail = liste => { const m = new Map();
    for (const e of liste) { const r = m.get(e.nom) || { nom: e.nom, fam: e.fam, n: 0, ok: 0, buts: 0 }; r.n++; if (!e.rate) r.ok++; if (e.ko) r.buts++; m.set(e.nom, r); }
    const rows = [...m.values()].sort((a, b) => b.n - a.n);
    return rows.length ? `<table class="sttab"><tr><th>Attaque</th><th>Jouée</th><th>Réussie</th></tr>${rows.map(r => `<tr><td>${esc(r.nom)}${r.fam === 'finition' ? ' 🎯' : ''}${r.buts ? ` <small>${'⚽'.repeat(r.buts)}</small>` : ''}<br><small class="muted">${FAMILLES[r.fam] || ''}</small></td><td>${r.n}</td><td>${r.ok}</td></tr>`).join('')}</table>` : '<p class="muted">Aucune.</p>'; };

  openPanel(`<h3>Statistiques du match</h3>
    <p style="text-align:center;font-size:18px;margin:4px 0"><b style="color:${C_NOUS}">${esc(moi.club.court)}</b> ${M.score[k]} - ${M.score[1 - k]} <b style="color:${C_EUX}">${esc(lui.club.court)}</b></p>
    <div class="sect">Les buts</div>${frise}${listeButs}
    <div class="sect">Face-à-face</div>${face}
    <div class="sect">Chance de marquer pendant le match</div>${courbe}
    <div class="sect">Attaques de ${esc(moi.club.nom)}</div>${detail(P[0].liste)}
    <div class="sect">Attaques de ${esc(lui.club.nom)}</div>${detail(P[1].liste)}
    <div class="row"><button class="btn primary" data-x>Continuer</button></div>`, { close: false });
  return whenClosed();
}

// ------------------------------------------------------------------ notes
const couleurNote = n => n >= 8 ? '#6fae6a' : n >= 6.5 ? '#a8c870' : n >= 5.5 ? '#d8b040' : '#e07a6a';
async function ecranNotes(G, M, k, notes) {
  const moi = M.sides[k], club = monClub(G);
  const ids = Object.keys(M.stats).filter(id => club.joueurs.some(j => j.id === id));
  const lignes = ids.map(id => ({ j: joueur(moi, id), n: notes[id], st: M.stats[id] })).filter(x => x.j && x.n != null).sort((a, b) => b.n - a.n);
  const homme = Object.entries(notes).sort((a, b) => b[1] - a[1])[0];
  const hj = M.sides.map(s => joueur(s, homme[0])).find(Boolean);
  const d = M.score[k] - M.score[1 - k];
  if (d > 0) sfx.victory?.();
  const detail = st => [st.buts ? '⚽'.repeat(st.buts) : '', st.passes ? `${st.passes} passe${st.passes > 1 ? 's' : ''} déc.` : '', st.arrets ? `${st.arrets} arrêt${st.arrets > 1 ? 's' : ''}` : '',
    st.entre > 0 ? `entré ${st.entre}'` : '', st.sorti && !st.rouge ? `sorti ${st.sorti}'` : ''].filter(Boolean).join(' · ');
  openPanel(`<h3>${d > 0 ? 'Victoire !' : d < 0 ? 'Défaite' : 'Match nul'} · ${M.score[k]} - ${M.score[1 - k]}</h3>
    <p class="muted" style="font-size:14px">Homme du match : <b>${esc(hj.prenom)} ${esc(hj.nom)}</b> (${homme[1]}).</p>
    <div class="notes">${lignes.map(({ j, n, st }) => `<div class="pl"><span class="po ${j.poste}">${j.poste}</span><span class="nm">${esc(j.prenom)} ${esc(j.nom)}<small>${detail(st)}</small></span><span class="lv"><span class="nt" style="background:${couleurNote(n)}">${n}</span></span></div>`).join('')}</div>
    <div class="row"><button class="btn primary" data-x>Continuer</button></div>`, { close: false });
  // openPanel branche déjà [data-x] sur closePanel : pas de second tap (il fermerait l'écran suivant)
  await whenClosed();
}
