// Jour de match : compo, causerie, match en vue de dessus accéléré, 3 moments de décision, notes.
import { C, $, tap, wait, esc, toast } from '../ctx.js';
import { foot, sfx } from '../audio.js';
import { say, narrate, choice, openPanel, closePanel, bind, whenClosed } from './dialogue.js';
import { ecranTactique, chipStyle, formeCouleur, moralIcone, estimation } from './menus.js';
import { dot } from './art.js';
import { STYLES, CYCLE, FORMATIONS, duel, MORAL } from '../engine/tactique.js';
import { TRANCHES, jouerTranche, remplacer, noter, phraseStyle, joueur, forces } from '../engine/match.js';
import { monClub, prochainMatch, preparerMatch, iaMiTemps, cloturerSemaine, scenario, rang } from '../engine/semaine.js';

const mcv = $('mcv'), mx = mcv.getContext('2d');
let MW = 0, MH = 0, vitesse = 1;
tap($('mVit'), () => { vitesse = vitesse === 1 ? 2 : vitesse === 2 ? 4 : 1; $('mVit').textContent = `Vitesse ×${vitesse}`; });
function taille() { const r = mcv.parentElement.getBoundingClientRect(), d = window.devicePixelRatio || 1; MW = r.width; MH = r.height; mcv.width = MW * d; mcv.height = MH * d; mx.setTransform(d, 0, 0, d, 0, 0); }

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

// ------------------------------------------------------------------ positions sur le terrain
function positions(side, haut) {
  const f = FORMATIONS[side.formation], lignes = { GB: [], DEF: [], MIL: [], ATT: [] };
  side.onze.forEach(o => lignes[o.poste].push(o));
  const Y = { GB: 0.95, DEF: 0.8, MIL: 0.63, ATT: 0.47 }, out = {};
  for (const p of ['GB', 'DEF', 'MIL', 'ATT']) {
    const L = lignes[p], n = L.length;
    L.forEach((o, i) => { const x = n === 1 ? 0.5 : 0.12 + 0.76 * i / (n - 1); out[o.id] = { x: haut ? 1 - x : x, y: haut ? 1 - Y[p] : Y[p], poste: p }; });
  }
  return out;
}

// ------------------------------------------------------------------ le jour de match
export async function jourDeMatch() {
  const G = C.G, club = monClub(G), pm = prochainMatch(G);
  await narrate([`Dimanche, 15 h. ${pm.dom ? 'Stade municipal, à domicile' : `Déplacement chez ${esc(pm.club.nom)}`}. Semaine ${G.semaine + 1} sur 22.`]);
  await ecranTactique({ titre: 'Composition du jour', bouton: 'Valider la compo' });
  // causerie d'avant-match
  const est = estimation(G), r = est.fm.F / est.fl.F;
  const ctxt = r > 1.06 ? 'favori' : r < 0.94 ? 'outsider' : 'serre';
  const ch = await choice('Causerie d\'avant-match', CAUSERIES, { intro: `<p class="muted">${ctxt === 'favori' ? 'Sur le papier, vous êtes favoris.' : ctxt === 'outsider' ? 'Sur le papier, l\'adversaire est plus fort.' : 'Le match s\'annonce serré.'}</p>` });
  const eff = effetCauserie(G, ch, ctxt);
  await say(REACTION[eff], 'Vestiaire');

  const rng = C.rng, { M, k } = preparerMatch(G, rng), moi = M.sides[k], lui = M.sides[1 - k];
  const connu = !!G.scout[G.semaine];
  $('match').classList.add('on'); taille(); vitesse = 1; $('mVit').textContent = 'Vitesse ×1';
  const scoreHtml = () => `<div class="eq">${dot(club)}<span>${esc(club.court)}</span></div><div><div class="sc">${M.score[k]} - ${M.score[1 - k]}</div><span class="mn" id="mMin">${Math.min(90, M.t * 5)}'</span></div><div class="eq r"><span>${esc(lui.club.court)}</span>${dot(lui.club)}</div>`;
  const bandeau = () => {
    const el = $('mbandeau');
    if (!connu && M.t < 9) { el.className = 'mbandeau neutre'; el.textContent = `Votre ${STYLES[moi.style].nom} contre un style inconnu…`; return; }
    const ph = phraseStyle(moi.style, lui.style); el.className = 'mbandeau ' + ph.ton; el.textContent = ph.txt;
  };
  $('mscore').innerHTML = scoreHtml(); bandeau();
  const log = [];
  const ajouteLog = t => { log.unshift(t); $('mlog').innerHTML = log.slice(0, 3).map(x => `<div>${x}</div>`).join(''); };
  const nomJ = (s, id) => { const j = joueur(s, id); return j ? `${j.prenom[0]}. ${j.nom}` : '?'; };
  ajouteLog(`Coup d'envoi ! ${esc(club.nom)} en ${STYLES[moi.style].nom}.`);
  foot.sifflet();
  // animation
  let pos = {}, part = 0.5, balle = { x: 0.5, y: 0.5 }, cibleBalle = null, anim = null, flash = 0;
  const majPos = () => { pos = { ...positions(moi, false), ...positions(lui, true) }; };
  majPos();
  const draw = (now) => {
    mx.clearRect(0, 0, MW, MH);
    for (let i = 0; i < 10; i++) { mx.fillStyle = i % 2 ? '#3f7a3a' : '#468442'; mx.fillRect(0, i * MH / 10, MW, MH / 10 + 1); }
    mx.strokeStyle = 'rgba(255,255,255,.7)'; mx.lineWidth = 2; const m = 6;
    mx.strokeRect(m, m, MW - 2 * m, MH - 2 * m); mx.beginPath(); mx.moveTo(m, MH / 2); mx.lineTo(MW - m, MH / 2); mx.stroke();
    mx.beginPath(); mx.arc(MW / 2, MH / 2, MW * 0.13, 0, 7); mx.stroke();
    mx.strokeRect(MW * 0.25, m, MW * 0.5, MH * 0.13); mx.strokeRect(MW * 0.25, MH - m - MH * 0.13, MW * 0.5, MH * 0.13);
    mx.fillStyle = '#fff'; mx.fillRect(MW * 0.42, 0, MW * 0.16, m); mx.fillRect(MW * 0.42, MH - m, MW * 0.16, m);
    const shift = (part - 0.5) * 0.22, r = Math.max(7, Math.min(MW, MH) * 0.028);
    const pt = (id, s) => { const p = pos[id]; if (!p) return null; const j = Math.sin(now / 600 + p.x * 9 + p.y * 7) * 0.012; return { x: (p.x + j) * (MW - 2 * m) + m, y: (p.y - shift + Math.cos(now / 700 + p.x * 5) * 0.01) * (MH - 2 * m) + m }; };
    for (const [s, col, bord] of [[lui, lui.club.c1, lui.club.c2], [moi, club.c1, club.c2]]) for (const o of s.onze) {
      const q = pt(o.id); if (!q) continue;
      mx.fillStyle = 'rgba(0,0,0,.3)'; mx.beginPath(); mx.ellipse(q.x, q.y + r * 0.8, r * 0.9, r * 0.35, 0, 0, 7); mx.fill();
      mx.fillStyle = o.poste === 'GB' ? '#e8d040' : col; mx.strokeStyle = bord; mx.lineWidth = 2.5; mx.beginPath(); mx.arc(q.x, q.y, r, 0, 7); mx.fill(); mx.stroke();
      const j = joueur(s, o.id); if (j) { mx.fillStyle = o.poste === 'GB' ? '#111' : bord; mx.font = `bold ${r * 0.95}px sans-serif`; mx.textAlign = 'center'; mx.fillText(j.num, q.x, q.y + r * 0.34); }
    }
    // ballon
    if (anim) { const t = Math.min(1, (now - anim.t0) / anim.d); balle = { x: anim.a.x + (anim.b.x - anim.a.x) * t, y: anim.a.y + (anim.b.y - anim.a.y) * t }; if (t >= 1) anim = null; }
    else if (cibleBalle) { const q = pt(cibleBalle.id); if (q) { balle.x += ((q.x - m) / (MW - 2 * m) - balle.x) * 0.08; balle.y += ((q.y + r * 0.6 - m) / (MH - 2 * m) - balle.y) * 0.08; } }
    mx.fillStyle = '#fff'; mx.strokeStyle = '#111'; mx.lineWidth = 1.5; mx.beginPath(); mx.arc(balle.x * (MW - 2 * m) + m, balle.y * (MH - 2 * m) + m, r * 0.45, 0, 7); mx.fill(); mx.stroke();
    if (flash > 0) { mx.fillStyle = `rgba(255,240,180,${flash})`; mx.fillRect(0, 0, MW, MH); flash -= 0.02; }
  };
  let running = true;
  const rafLoop = now => { if (!running) return; draw(now); requestAnimationFrame(rafLoop); };
  requestAnimationFrame(rafLoop);
  const passeAuHasard = () => { const s = C.rng.chance(part) === (k === 0) ? M.sides[0] : M.sides[1]; const o = C.rng.pick(s.onze.filter(x => x.poste !== 'GB')); cibleBalle = o; };
  const attendre = async ms => { const fin = performance.now() + ms; while (performance.now() < fin) { await wait(Math.min(400 / vitesse, fin - performance.now())); if (C.rng.chance(0.6)) passeAuHasard(); } };

  for (let changements = 0; !M.fini;) {
    if (M.t === 9) { // mi-temps
      foot.sifflet(2);
      ajouteLog(`Mi-temps : ${M.score[k]} - ${M.score[1 - k]}.`);
      G.scout[G.semaine] = true;
      const adapte = iaMiTemps(M, 1 - k, C.rng);
      changements = await miTemps(G, M, k, changements, adapte);
      bandeau(); majPos();
      if (adapte) ajouteLog(`${esc(lui.club.court)} change de plan : ${STYLES[lui.style].nom} !`);
      foot.sifflet();
    }
    if (M.t === 13) { changements = await momentCle(G, M, k, changements); bandeau(); majPos(); $('mscore').innerHTML = scoreHtml(); }
    const { events, part: p } = jouerTranche(M);
    part = k === 0 ? p : 1 - p;
    $('mdom').style.width = Math.round(part * 100) + '%'; $('mdom').style.background = club.c1; $('mdom').parentElement.style.background = lui.club.c1;
    const duree = 3200 / vitesse; let ecoule = 0;
    for (const ev of events) {
      const at = ((ev.min - (M.t - 1) * 5) / 5) * duree; await attendre(Math.max(0, at - ecoule)); ecoule = Math.max(ecoule, at);
      const s = M.sides[ev.k], nous = ev.k === k;
      const tireur = pos[ev.tid]; const but = { x: 0.5, y: nous ? 0.0 : 1.0 };
      anim = { a: { ...balle }, b: ev.type === 'but' ? but : { x: 0.5 + (C.rng.next() - 0.5) * 0.3, y: nous ? 0.06 : 0.94 }, t0: performance.now(), d: 600 / vitesse };
      foot.frappe(); await wait(650 / vitesse);
      if (ev.type === 'but') {
        foot.but(); flash = 0.6;
        ajouteLog(`<b>${ev.min}' BUT ${nous ? 'pour nous' : 'pour ' + esc(s.club.court)} !</b> ${nomJ(s, ev.tid)}${ev.pid ? ` sur une passe de ${nomJ(s, ev.pid)}` : ''}.`);
        $('mscore').innerHTML = scoreHtml(); if (navigator.vibrate) try { navigator.vibrate(nous ? [60, 40, 120] : 40); } catch (e) { /* rien */ }
        await wait(900 / vitesse);
      } else ajouteLog(`${ev.min}' ${ev.type === 'arret' ? `Arrêt du gardien face à ${nomJ(s, ev.tid)} !` : `${nomJ(s, ev.tid)} manque le cadre.`}`);
      balle = { x: 0.5, y: 0.5 }; cibleBalle = null; ecoule += 1500 / vitesse;
    }
    await attendre(Math.max(0, duree - ecoule));
    const mm = $('mMin'); if (mm) mm.textContent = Math.min(90, M.t * 5) + "'";
  }
  running = false; foot.sifflet(3);
  ajouteLog(`Fin du match : ${M.score[k]} - ${M.score[1 - k]}.`);
  await wait(1200);
  const notes = noter(M, C.rng);
  await ecranNotes(G, M, k, notes);
  const rangAvant = rang(G.S, G.me);
  cloturerSemaine(G, M, k, notes, C.rng);
  $('match').classList.remove('on');
  return { M, k, rangAvant };
}

// ------------------------------------------------------------------ mi-temps
async function miTemps(G, M, k, changements, adapte) {
  const moi = M.sides[k], lui = M.sides[1 - k], d = M.score[k] - M.score[1 - k];
  const ph = phraseStyle(moi.style, lui.style);
  await choice('Mi-temps · causerie', CAUSERIES, { intro: `<p>Score : <b>${M.score[k]} - ${M.score[1 - k]}</b>. Ils jouent en ${chipStyle(lui.style)}${adapte ? ' <span class="bad">(leur coach vient de changer de plan)</span>' : ''}.</p><p class="${ph.ton === 'bon' ? 'good' : ph.ton === 'mauvais' ? 'bad' : 'muted'}">${ph.txt}</p>` }).then(async i => {
    const e = effetCauserie(G, i, d > 0 ? 'gagne' : d < 0 ? 'mene' : 'nul');
    for (const o of moi.onze) { const j = joueur(moi, o.id); if (j) j.moral = Math.max(0, Math.min(4, j.moral)); }
    toast(REACTION[e]);
  });
  return ajustements(G, M, k, changements, 'Consignes pour la seconde période');
}
// panneau compact : style, curseurs, changements
function ajustements(G, M, k, changements, titre) {
  const moi = M.sides[k], lui = M.sides[1 - k], club = monClub(G);
  return new Promise(res => {
    let sortant = null;
    const draw = () => {
      const fs = forces(M), r = fs[k].F / fs[1 - k].F, pct = Math.round(100 * Math.pow(r, 2.3) / (Math.pow(r, 2.3) + 1));
      const p = openPanel(`<h3>${titre}</h3>
        <div class="sect">Style (eux : ${STYLES[lui.style].nom})</div>
        <div class="seg">${CYCLE.map(s => `<button data-s="${s}" class="${moi.style === s ? 'on' : ''}" style="${duel(s, lui.style) > 0 ? 'box-shadow:inset 0 -3px 0 #6fae6a' : duel(s, lui.style) < 0 ? 'box-shadow:inset 0 -3px 0 #c8584a' : ''}">${STYLES[s].court}</button>`).join('')}</div>
        <p class="muted" style="font-size:13px">Vert : fort contre eux. Rouge : faible contre eux. Maîtrise de ${STYLES[moi.style].nom} : ${Math.round(club.maitrise[moi.style])}.</p>
        ${[['largeur', 'Largeur'], ['pressing', 'Pressing'], ['bloc', 'Hauteur du bloc']].map(([c, n]) => `<div class="cur"><span>${n}</span><div class="seg">${[1, 2, 3, 4, 5].map(v => `<button data-c="${c}" data-v="${v}" class="${moi.curseurs[c] === v ? 'on' : ''}">${v}</button>`).join('')}</div></div>`).join('')}
        <div class="force"><div class="f">${pct} %</div><small>Domination attendue avec ces réglages.</small></div>
        <div class="sect">Changements (${changements}/3)${sortant ? ' · choisis le remplaçant' : ' · touche un joueur fatigué'}</div>
        ${moi.onze.map(o => { const j = joueur(moi, o.id); return `<button class="pl${sortant === o.id ? ' sel' : ''}" data-out="${o.id}"><span class="po ${o.poste}">${o.poste}</span><span class="nm">${esc(j.prenom[0])}. ${esc(j.nom)}</span><span class="mo">${moralIcone(j.moral)}</span><span class="fbar"><div style="width:${j.forme}%;background:${formeCouleur(j.forme)}"></div></span><span class="lv">${j.niveau}</span></button>`; }).join('')}
        ${sortant ? moi.banc.map(id => { const j = joueur(moi, id); return `<button class="pl banc" data-in="${id}"><span class="po ${j.poste}">${j.poste}</span><span class="nm">${esc(j.prenom[0])}. ${esc(j.nom)}</span><span class="fbar"><div style="width:${j.forme}%;background:${formeCouleur(j.forme)}"></div></span><span class="lv">${j.niveau}</span></button>`; }).join('') : ''}
        <div class="row"><button class="btn primary" id="aGo">Reprendre le match</button></div>`, { close: false, keep: true });
      bind(p, '[data-s]', el => { moi.style = el.dataset.s; moi.curseurs = { ...STYLES[moi.style].ideal }; sfx.menu(); draw(); });
      bind(p, '[data-c]', el => { moi.curseurs[el.dataset.c] = +el.dataset.v; sfx.menu(); draw(); });
      bind(p, '[data-out]', el => { if (changements >= 3) { toast('Plus de changement possible.'); return; } sortant = sortant === el.dataset.out ? null : el.dataset.out; draw(); });
      bind(p, '[data-in]', el => { remplacer(M, k, sortant, el.dataset.in); changements++; sortant = null; sfx.menu(); draw(); });
      tap(p.querySelector('#aGo'), () => { closePanel(); res(changements); });
    };
    draw();
  });
}

// ------------------------------------------------------------------ moment clé (vers la 65e)
async function momentCle(G, M, k, changements) {
  const moi = M.sides[k], rng = C.rng, d = M.score[k] - M.score[1 - k];
  const cuit = moi.onze.map(o => ({ o, j: joueur(moi, o.id) })).filter(x => x.o.poste !== 'GB').sort((a, b) => a.j.forme - b.j.forme)[0];
  const evts = [];
  if (cuit && cuit.j.forme < 62 && changements < 3) evts.push('cuit');
  evts.push('consigne', 'jaune');
  const ev = rng.pick(evts);
  foot.sifflet();
  if (ev === 'cuit') {
    const i = await choice(`65e · ${esc(cuit.j.prenom)} ${esc(cuit.j.nom)} est cuit`, [
      { t: 'Le remplacer', sub: 'Tu choisis qui entre.' }, { t: 'Le laisser finir', sub: 'Il connaît le système, mais il n\'avance plus (forme ' + Math.round(cuit.j.forme) + ' %).' }],
    { intro: '<p class="muted">Ton adjoint te fait signe : il a les mains sur les hanches depuis dix minutes.</p>' });
    if (i === 0) return ajustements(G, M, k, changements, 'Changement');
    return changements;
  }
  if (ev === 'jaune') {
    const def = rng.pick(moi.onze.filter(o => o.poste === 'DEF' || o.poste === 'MIL')), j = joueur(moi, def.id);
    const opts = [{ t: 'Lui demander de se calmer', sub: 'Il reste, mais un deuxième jaune est possible (1 chance sur 4).' }];
    if (changements < 3) opts.unshift({ t: 'Le sortir tout de suite', sub: 'Plus de risque, un changement utilisé.' });
    const i = await choice(`65e · Carton jaune pour ${esc(j.prenom)} ${esc(j.nom)}`, opts, { intro: '<p class="muted">Il est chaud comme la braise et l\'arbitre l\'a à l\'œil.</p>' });
    if (opts[i].t.startsWith('Le sortir')) {
      const rempl = moi.banc.map(id => joueur(moi, id)).sort((a, b) => (b.poste === def.poste) - (a.poste === def.poste) || b.niveau - a.niveau)[0];
      if (rempl) { remplacer(M, k, def.id, rempl.id); toast(`${rempl.prenom} ${rempl.nom} remplace ${j.prenom} ${j.nom}.`); return changements + 1; }
    } else if (rng.chance(0.25)) { M.dix[k] = true; moi.onze = moi.onze.filter(o => o.id !== def.id); await say(`Deuxième jaune ! ${j.prenom} ${j.nom} est expulsé. Vous finissez à dix.`, 'Arbitre'); }
    return changements;
  }
  const i = await choice('65e · Les joueurs attendent la consigne', [
    { t: 'Tout pour l\'attaque', sub: 'Plus d\'occasions pour nous… et pour eux.' },
    { t: 'Garder le résultat', sub: 'On ferme le jeu : moins d\'occasions des deux côtés.' },
    { t: 'On ne change rien', sub: 'On continue comme ça.' }],
  { intro: `<p>Score : <b>${M.score[k]} - ${M.score[1 - k]}</b>. ${d > 0 ? 'Vous menez.' : d < 0 ? 'Vous êtes menés.' : 'Tout est encore possible.'}</p>` });
  if (i === 0) { M.mods[k] = 1.4; M.mods[1 - k] = 1.25; }
  if (i === 1) { M.mods[k] = 0.7; M.mods[1 - k] = 0.65; }
  return changements;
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
  openPanel(`<h3>${d > 0 ? 'Victoire !' : d < 0 ? 'Défaite' : 'Match nul'} · ${M.score[k]} - ${M.score[1 - k]}</h3>
    <p class="muted" style="font-size:14px">Homme du match : <b>${esc(hj.prenom)} ${esc(hj.nom)}</b> (${homme[1]}).</p>
    <div class="notes">${lignes.map(({ j, n, st }) => `<div class="pl"><span class="po ${j.poste}">${j.poste}</span><span class="nm">${esc(j.prenom)} ${esc(j.nom)}<small>${st.buts ? '⚽'.repeat(st.buts) + ' ' : ''}${st.passes ? `${st.passes} passe${st.passes > 1 ? 's' : ''} déc. ` : ''}${st.entre > 0 ? `entré ${st.entre}' ` : ''}${st.sorti ? `sorti ${st.sorti}'` : ''}</small></span><span class="lv"><span class="nt" style="background:${couleurNote(n)}">${n}</span></span></div>`).join('')}</div>
    <div class="row"><button class="btn primary" data-x>Continuer</button></div>`, { close: false });
  tap($('panel').querySelector('[data-x]'), () => closePanel());
  await whenClosed();
}
