// Jour de match façon combat de dresseurs : notre équipe contre la leur, face à face (l'équipe est le Pokémon).
// À chaque tour, on choisit une des 4 attaques de notre style ; l'équipe la plus rapide agit la première.
// Une équipe mise KO encaisse un but (courte animation), puis sa jauge revient à fond. Deux combats : un par mi-temps.
import { C, $, tap, wait, esc, toast } from '../ctx.js';
import { foot, sfx } from '../audio.js';
import { say, narrate, choice, openPanel, closePanel, bind, whenClosed } from './dialogue.js';
import { ecranTactique, chipStyle, moralIcone, estimation } from './menus.js';
import { ecusson } from './art.js';
import { creerTerrain } from './terrain-match.js';
import { STYLES, CYCLE, duel } from '../engine/tactique.js';
import { TOURS, PV_MAX, ATTAQUES, ORIENTATIONS, joueur, minute, estMiTemps, secondePeriode, jouerTour, choixIA, attaquesDe, attaquesDispo, toursMatch,
  degatsMoyens, statEffective, remplacer, RECUP_PV, noter, phraseStyle, souffle, reussite, talent, efficacite } from '../engine/combat.js';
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
const couleurPV = v => v > 55 ? '#6fae6a' : v > 25 ? '#d8b040' : '#c8584a';
const rapide = { on: false };
const pause = ms => wait(rapide.on ? Math.min(ms, 180) : ms);

async function combat(G, M, k, connu) {
  const moi = M.sides[k], lui = M.sides[1 - k];
  $('match').classList.add('on');
  const T = creerTerrain($('mterrain'), M, k); T.demarrer(); window.__terrain = T;
  const onResize = () => T.redim(); addEventListener('resize', onResize);
  const vu = [...M.pv], sv = [...M.score];   // PV et score affichés : ils suivent les animations
  // fiche d'une équipe, comme dans un combat : nom, style, PV, souffle, crans
  const carte = kk => {
    const s = M.sides[kk], cr = M.crans[kk], pv = vu[kk], styleVu = kk === k || connu, so = Math.round(souffle(M, kk));
    const crans = Object.entries(cr).filter(([, v]) => v).map(([st, v]) => `<i class="${v > 0 ? 'good' : 'bad'}">${NOM_STAT[st]} ${v > 0 ? '▲'.repeat(v) : '▼'.repeat(-v)}</i>`).join(' ');
    return `<div class="bnom"><b>${esc(s.club.nom)}</b>${styleVu ? chipStyle(s.style) : '<span class="chip" style="background:#555">?</span>'}</div>
      <div class="bpv"><span>PV</span><div class="bj"><div style="width:${100 * pv / PV_MAX}%;background:${couleurPV(100 * pv / PV_MAX)}"></div></div><b>${pv}</b></div>
      <div class="bpv bso"><span>Souffle</span><div class="bj"><div style="width:${so}%;background:#6a9ac8"></div></div><b>${so}</b></div>
      <div class="bcrans">${M.ouvert?.[1 - kk] ? '<i class="bad">Découverte !</i> ' : ''}${crans || '&nbsp;'}</div>`;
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
      secondePeriode(M); vu[0] = M.pv[0]; vu[1] = M.pv[1]; T.placer(); T.coupEnvoi(); maj();
      if (adapte) await dire(`${esc(lui.club.court)} change de plan : ${STYLES[lui.style].nom} !`, 1100);
      foot.sifflet(); await dire(`Deuxième période ! Chaque équipe récupère ${RECUP_PV} PV à la pause.`, 1000);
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
        const ko = evs.slice(i + 1).some(x => x.type === 'but' && x.k === e.k) && !evs.slice(i + 1).some(x => x.type === 'attaque' && x.k === e.k);
        const eb = ko ? evs.slice(i + 1).find(x => x.type === 'but' && x.k === e.k) : null;
        await T.attaque(e, ko, eb?.tid);
        if (e.rate) { foot.rate(); await dire(e.tout ? `Raté ! ${nous ? 'Vous êtes découverts derrière…' : 'Ils sont découverts derrière !'}` : 'C\'est raté ! Ballon perdu.', e.tout ? 900 : 650); continue; }
        if (e.degats) {
          foot.frappe(); vu[1 - e.k] = Math.max(0, vu[1 - e.k] - e.degats); maj();
          await dire(`${e.genie ? '<b>Coup critique !</b> ' : ''}${impact(e.degats)}${e.eff > 1 ? ' <span class="good">Super efficace !</span>' : e.eff < 1 ? ' <span class="muted">Peu efficace…</span>' : ''}`, ko ? 350 : 900);
        }
        if (e.franche) { foot.frappe(); await dire(`<b>Occasion franche${e.tout ? '' : ' !'}</b>${e.tout ? ' : tout le monde est monté…' : ''} Et ça va au bout !`, 600); }
        else if (e.tout && !ko) await dire(`Le bloc ${nous ? 'adverse' : 'de votre équipe'} tient. ${nous ? 'Attention, vous êtes découverts !' : 'Ils sont découverts derrière !'}`, 900);
      } else if (e.type === 'additionnel') {
        await dire(e.tours ? `<b>Temps additionnel : ${e.min} minutes</b> (${e.tours} tour${e.tours > 1 ? 's' : ''} de plus).` : 'Pas de temps additionnel.', 1100);
        maj();
      } else if (e.type === 'cran') {
        maj(); foot.passe();
        await dire(`${e.k === k ? 'Notre' : 'Leur'} ${NOM_STAT[e.stat]} ${e.de > 0 ? 'monte' : 'baisse'}${Math.abs(e.de) > 1 ? ' beaucoup' : ''} !`, 800);
      } else if (e.type === 'soin') { vu[e.k] = Math.min(PV_MAX, vu[e.k] + e.pv); maj(); await dire(`${nous ? 'Vous récupérez' : `${nom} récupère`} ${e.pv} PV.`, 800); }
      else if (e.type === 'but') {
        await T.but(e.k, e.tid, M.sides[e.k].club);
        vu[1 - e.k] = PV_MAX; sv[e.k]++; maj();
        const se = M.sides[e.k], t = joueur(se, e.tid), pj = e.pid ? joueur(se, e.pid) : null;
        if (navigator.vibrate) try { navigator.vibrate(nous ? [60, 40, 120] : 40); } catch (_) { /* rien */ }
        await dire(`<b>${e.min}' BUT ${nous ? 'pour nous' : 'pour ' + nom} !</b> ${esc(t.prenom)} ${esc(t.nom)}${pj ? `, passe de ${esc(pj.prenom[0])}. ${esc(pj.nom)}` : ''}. La jauge ${nous ? 'adverse' : 'de votre équipe'} revient à fond.`, 1800);
      }
    }
    vu[0] = M.pv[0]; vu[1] = M.pv[1]; sv[0] = M.score[0]; sv[1] = M.score[1]; maj();
  }
  $('mact').innerHTML = '';
  foot.sifflet(3); maj();
  removeEventListener('resize', onResize);
  await dire(`Fin du match : ${M.score[k]} - ${M.score[1 - k]}.`, 1300);
  T.arreter();
}

// effet d'un coup, sans chiffre : on voit la jauge baisser, pas un nombre annoncé
const impact = d => d >= 24 ? 'Énorme impact !' : d >= 17 ? 'Gros impact.' : d >= 10 ? 'Touché.' : 'Ça passe de peu.';

// les 4 attaques de notre style, en 2 × 2 comme un menu de combat
function choisirAttaque(M, k, connu) {
  const el = $('mact'), s = M.sides[k];
  return new Promise(res => {
    const dispo = attaquesDispo(M, k);
    el.innerHTML = `<div class="batt${dispo.length > 4 ? ' b5' : ''}">${dispo.map(a =>
      `<button class="ba${a.tout ? ' btout' : ''}" data-a="${a.id}"><b>${esc(a.nom)}</b><small>${a.p ? `Puissance ${a.p} · ${Math.round(100 * reussite(M, k, a))} %` : `Statut · ${Math.round(100 * reussite(M, k, a))} %`}</small></button>`).join('')}</div>
      <div class="bbas"><button class="btn small" id="bInfo">?</button><button class="btn small" id="bAuto">L'adjoint choisit</button><button class="btn small" id="bChg">Changements (${M.changements[k]}/3)</button></div>`;
    bind(el, '[data-a]', b => { sfx.menu(); el.innerHTML = ''; res(b.dataset.a); });
    tap(el.querySelector('#bAuto'), () => { sfx.menu(); el.innerHTML = ''; res(choixIA(M, k, 0.05)); });
    tap(el.querySelector('#bInfo'), async () => {
      openPanel(`<h3>Tes attaques (${STYLES[s.style].nom})</h3>${attaquesDispo(M, k).map(a => `<div class="pl wrap"><span class="nm">${esc(a.nom)}<small>${a.p ? `Puissance ${a.p} · talent ${Math.round(talent(s, a))} · ` : 'Statut · '}réussite ${Math.round(100 * reussite(M, k, a))} %</small><small class="desc">${esc(a.desc)}</small></span></div>`).join('')}
        <p style="font-size:13px">Plus une attaque est puissante, plus elle fait mal… et plus elle rate souvent. Chaque attaque réussie peut aussi créer une <b>occasion franche</b> et finir au fond, même si leur jauge n'est pas vide. Les coups critiques sont plus fréquents quand ton Attaque domine leur Défense. En fin de match, l'équipe qui ne gagne pas peut tenter <b>Tout pour l'attaque</b> : grosse chance de marquer, mais si ça ne passe pas, elle est découverte au tour suivant.</p>
        <p style="font-size:13px">Ce qui fait ta puissance réelle : ton Attaque contre leur Défense, le talent de tes joueurs pour chaque attaque, ta maîtrise du ${STYLES[s.style].nom} (${Math.round(s.maitrise?.[s.style] || 0)}/100)${connu ? `, et ton style contre le leur (${efficacite(s.style, M.sides[1 - k].style) > 1 ? '<span class="good">super efficace</span>' : efficacite(s.style, M.sides[1 - k].style) < 1 ? '<span class="bad">peu efficace</span>' : 'neutre'})` : ''}. Jouer un style que ton effectif ne connaît pas coûte cher.</p>
        <p class="muted" style="font-size:13px">Souffle ${Math.round(souffle(M, k))} (la fatigue fait baisser la réussite ; un remplaçant entre avec 100). Ton Attaque ${Math.round(statEffective(M, k, 'att'))}, Défense ${Math.round(statEffective(M, k, 'def'))}, Vitesse ${Math.round(statEffective(M, k, 'vit'))}.${connu ? ` Eux : Attaque ${Math.round(statEffective(M, 1 - k, 'att'))}, Défense ${Math.round(statEffective(M, 1 - k, 'def'))}, Vitesse ${Math.round(statEffective(M, 1 - k, 'vit'))}.` : ''}</p>`, { top: true });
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
