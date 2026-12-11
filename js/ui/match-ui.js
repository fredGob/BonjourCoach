// Jour de match façon combat de dresseurs : notre équipe contre la leur, face à face (l'équipe est le Pokémon).
// À chaque tour, on choisit une des 4 attaques de notre style ; l'équipe la plus rapide agit la première.
// Chaque équipe a une barre d'xG ; les attaques Finition déclenchent une frappe (chance de but = xG). Deux mi-temps de 9 tours de 5 minutes.
import { C, $, tap, wait, esc, toast } from '../ctx.js';
import { foot, sfx } from '../audio.js';
import { say, narrate, choice, openPanel, closePanel, bind, whenClosed } from './dialogue.js';
import { ecranTactique, chipStyle, moralIcone, estimation } from './menus.js';
import { ecusson } from './art.js';
import { creerTerrain } from './terrain-match.js';
import { STYLES, CYCLE, duel } from '../engine/tactique.js';
import { TOURS, ATTAQUES, ORIENTATIONS, FAMILLES, joueur, minute, estMiTemps, secondePeriode, jouerTour, choixIA, attaquesDe, attaquesDispo, toursMatch,
  statEffective, remplacer, noter, phraseStyle, souffle, reussite, talent, efficacite, baseXg, chanceBut } from '../engine/combat.js';
import { monClub, prochainMatch, preparerMatch, iaMiTemps, cloturerSemaine, rang } from '../engine/semaine.js';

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
const REACTION = { 1: 'Les regards s\'allument. Le vestiaire est gonflé à bloc.', 0: 'Les joueurs hochent la tête, sans plus.', '-1': 'Quelques regards fuyants. Le message est mal passé.' };

// ------------------------------------------------------------------ le jour de match
export async function jourDeMatch() {
  const G = C.G, pm = prochainMatch(G);
  await narrate([`Dimanche, 15 h. ${pm.dom ? 'Stade municipal, à domicile' : `Déplacement chez ${esc(pm.club.nom)}`}. Journée ${G.semaine + 1} sur ${G.S.cal.length}.`]);
  await ecranTactique({ titre: 'Composition du jour', bouton: 'Valider la compo' });
  const est = estimation(G), r = est.fm.F / est.fl.F;
  const ctxt = r > 1.06 ? 'favori' : r < 0.94 ? 'outsider' : 'serre';
  const ch = await choice('Causerie d\'avant-match', CAUSERIES, { intro: `<p class="muted">${ctxt === 'favori' ? 'Sur le papier, vous êtes favoris.' : ctxt === 'outsider' ? 'Sur le papier, l\'adversaire est plus fort.' : 'Le match s\'annonce serré.'}</p>` });
  await say(REACTION[effetCauserie(G, ch, ctxt)], 'Vestiaire');
  const { M, k } = preparerMatch(G, C.rng);
  await combat(G, M, k, !!G.scout[G.semaine]);
  const notes = noter(M, C.rng);
  await ecranNotes(G, M, k, notes);
  const rangAvant = rang(G.S, G.me);
  cloturerSemaine(G, M, k, notes, C.rng);
  $('match').classList.remove('on');
  return { M, k, rangAvant };
}

// match rapide (débogage, depuis l'écran titre) : compo, puis le combat, puis les notes. Rien n'est enregistré.
export async function matchRapide(G) {
  await ecranTactique({ titre: 'Match rapide', bouton: 'Lancer le match' });
  const { M, k } = preparerMatch(G, C.rng);
  await combat(G, M, k, true);
  await ecranNotes(G, M, k, noter(M, C.rng));
  $('match').classList.remove('on');
}

const NOM_STAT = { att: 'Attaque', def: 'Défense', vit: 'Vitesse' };
const couleurXg = v => v >= 0.3 ? '#e07a4a' : v >= 0.15 ? '#d8b040' : '#8ab0c8';
const fx = v => v.toFixed(2).replace('.', ',');   // 0.18 → « 0,18 »
const rapide = { on: false };
const pause = ms => wait(rapide.on ? Math.min(ms, 180) : ms);

async function combat(G, M, k, connu) {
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
      <div class="bpv bxg"><span>xG</span><div class="bj"><div style="width:${Math.min(100, 100 * xg / 0.6)}%;background:${couleurXg(xg)}"></div></div><b>${fx(xg)}</b></div>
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
      G.scout[G.semaine] = true; connu = true;
      const adapte = iaMiTemps(M, 1 - k, C.rng);
      await miTemps(G, M, k, adapte);
      secondePeriode(M); vu[0] = M.xg[0]; vu[1] = M.xg[1]; T.placer(); T.coupEnvoi(); maj();
      if (adapte) await dire(`${esc(lui.club.court)} change de plan : ${STYLES[lui.style].nom} !`, 1100);
      foot.sifflet(); await dire('Deuxième période ! Les deux barres d\'xG repartent de leur base.', 1000);
    }
    rapide.on = false; T.vitesse = 1;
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
        if (e.tir) { vu[e.k] = e.xg; }   // on montre l'xG de la frappe ; la barre retombe juste après
        maj();
        if (e.rate) { foot.rate(); await dire(`Ballon perdu ! ${nous ? 'Ils partent en contre : leur' : 'Contre pour nous : notre'} xG monte.`, 750); continue; }
        const effTxt = e.eff > 1 ? ' <span class="good">Super efficace !</span>' : e.eff < 1 ? ' <span class="muted">Peu efficace…</span>' : '';
        const dn = e.ap[e.k] - e.av[e.k], de = e.ap[1 - e.k] - e.av[1 - e.k];
        if (!e.tir) {
          const morceaux = [];
          if (Math.abs(dn) >= 0.005) morceaux.push(`${nous ? 'notre' : 'leur'} xG ${dn > 0 ? '+' : '−'}${fx(Math.abs(dn))}`);
          if (Math.abs(de) >= 0.005) morceaux.push(`${nous ? 'le leur' : 'le nôtre'} ${de > 0 ? '+' : '−'}${fx(Math.abs(de))}`);
          foot.passe();
          const txt = morceaux.join(', '); await dire(`${e.genie ? '<b>Éclair de génie !</b> ' : ''}${txt ? txt[0].toUpperCase() + txt.slice(1) + '.' : 'Rien ne bouge.'}${effTxt}`, 850);
        }
      } else if (e.type === 'arret' || e.type === 'manque') {
        vu[e.k] = M.xg[e.k] ; foot.rate();
        const t = joueur(M.sides[e.k], e.tid);
        await dire(`Frappe de ${esc(t.nom)} (xG ${fx(e.xg)})… ${e.type === 'arret' ? 'arrêtée par le gardien !' : 'à côté !'}`, 1000);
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
        await dire(`<b>${e.min}' BUT ${nous ? 'pour nous' : 'pour ' + nom} !</b> ${esc(t.prenom)} ${esc(t.nom)}${pj ? `, passe de ${esc(pj.prenom[0])}. ${esc(pj.nom)}` : ''} (xG ${fx(e.xg)}).`, 1800);
      }
    }
    vu[0] = M.xg[0]; vu[1] = M.xg[1]; sv[0] = M.score[0]; sv[1] = M.score[1]; maj();
  }
  $('mact').innerHTML = '';
  foot.sifflet(3); maj();
  removeEventListener('resize', onResize);
  await dire(`Fin du match : ${M.score[k]} - ${M.score[1 - k]}. Frappes ${M.tirs[k]} - ${M.tirs[1 - k]}, xG ${fx(M.xgTotal[k])} - ${fx(M.xgTotal[1 - k])}.`, 1800);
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
      openPanel(`<h3>Tes attaques (${STYLES[s.style].nom})</h3>${attaquesDispo(M, k).map(a => `<div class="pl wrap"><span class="nm">${a.fam === 'finition' ? '🎯 ' : ''}${esc(a.nom)}<small>${FAMILLES[a.fam]} · notre xG ${sg(a.nous)}, le leur ${sg(a.eux)}${a.fam === 'finition' ? ', puis frappe' : ''} · réussite ${a.sur ? '100' : Math.round(100 * reussite(M, k, a))} %${TALENT_OK(a) ? ` · talent ${Math.round(talent(s, a))}` : ''}</small><small class="desc">${esc(a.desc)}</small></span></div>`).join('')}
        <p style="font-size:13px">Chaque équipe a une <b>barre d'xG</b> : la qualité de la position de frappe qu'elle se crée (0,10 = une chance sur dix de marquer). <b>Construction</b> : ton xG monte. <b>Défense</b> : le leur baisse. <b>Finition</b> 🎯 : ton xG monte un peu, puis tu frappes, avec une chance de but égale à ton xG. Frapper tôt ou construire encore ? Une attaque ratée lance un contre (leur xG monte un peu).</p>
        <p style="font-size:13px">Après une frappe, la barre repart de sa base : ${fx(baseXg(M, k))} pour toi, ${fx(baseXg(M, 1 - k))} pour eux. Offensif : ta base monte, la leur aussi ; défensif : les deux baissent. Les valeurs ci-dessus sont des valeurs de base : ton Attaque contre leur Défense, le talent de tes joueurs, ta maîtrise du ${STYLES[s.style].nom} (${Math.round(s.maitrise?.[s.style] || 0)}/100)${connu ? ` et ton style contre le leur (${efficacite(s.style, M.sides[1 - k].style) > 1 ? '<span class="good">super efficace</span>' : efficacite(s.style, M.sides[1 - k].style) < 1 ? '<span class="bad">peu efficace</span>' : 'neutre'})` : ''} les font varier. En fin de match, l'équipe qui ne gagne pas peut tenter <b>On pousse !</b> : la frappe part à coup sûr, mais leur xG monte aussi.</p>
        <p class="muted" style="font-size:13px">Souffle ${Math.round(souffle(M, k))} (la fatigue fait baisser la réussite ; un remplaçant entre avec 100). Ton Attaque ${Math.round(statEffective(M, k, 'att'))}, Défense ${Math.round(statEffective(M, k, 'def'))}, Vitesse ${Math.round(statEffective(M, k, 'vit'))}.${connu ? ` Eux : Attaque ${Math.round(statEffective(M, 1 - k, 'att'))}, Défense ${Math.round(statEffective(M, 1 - k, 'def'))}, Vitesse ${Math.round(statEffective(M, 1 - k, 'vit'))}.` : ''} Frappes ${M.tirs[k]} - ${M.tirs[1 - k]}, xG cumulé ${fx(M.xgTotal[k])} - ${fx(M.xgTotal[1 - k])}.</p>`, { top: true });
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
        <div class="seg">${CYCLE.map(s => `<button data-s="${s}" class="${moi.style === s ? 'on' : ''}" style="${duel(s, lui.style) > 0 ? 'box-shadow:inset 0 -3px 0 #6fae6a' : duel(s, lui.style) < 0 ? 'box-shadow:inset 0 -3px 0 #c8584a' : ''}">${STYLES[s].court}</button>`).join('')}</div>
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
async function miTemps(G, M, k, adapte) {
  const moi = M.sides[k], lui = M.sides[1 - k], d = M.score[k] - M.score[1 - k];
  const ph = phraseStyle(moi.style, lui.style);
  const i = await choice('Mi-temps · causerie', CAUSERIES, { intro: `<p>Score : <b>${M.score[k]} - ${M.score[1 - k]}</b>. Ils jouent en ${chipStyle(lui.style)}${adapte ? ' <span class="bad">(leur coach vient de changer de plan)</span>' : ''}.</p><p class="${ph.ton === 'bon' ? 'good' : ph.ton === 'mauvais' ? 'bad' : 'muted'}">${ph.txt}</p>` });
  toast(REACTION[effetCauserie(G, i, d > 0 ? 'gagne' : d < 0 ? 'mene' : 'nul')]);
  await changements(M, k, 'Consignes pour la seconde période', true);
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
  tap($('panel').querySelector('[data-x]'), () => closePanel());
  await whenClosed();
}
