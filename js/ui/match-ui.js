// Jour de match : compo, causerie, match en vue de dessus accéléré, 3 moments de décision, notes.
import { C, $, tap, wait, esc, toast } from '../ctx.js';
import { foot, sfx } from '../audio.js';
import { say, narrate, choice, openPanel, closePanel, bind, whenClosed } from './dialogue.js';
import { ecranTactique, chipStyle, formeCouleur, moralIcone, estimation } from './menus.js';
import { dot } from './art.js';
import { STYLES, CYCLE, FORMATIONS, duel, MORAL } from '../engine/tactique.js';
import { noter, phraseStyle, joueur, forces } from '../engine/match.js';
import { MOTEUR, MI_TEMPS, MOMENT_CLE, avancer, minute, remplacerPhysique, majTactique } from '../engine/physique.js';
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

// ------------------------------------------------------------------ vue du match (moteur physique)
// Terrain en hauteur : notre équipe attaque toujours vers le haut de l'écran. Repère du moteur : x le long du terrain, y en largeur.
// Match en « temps forts » : entre les actions, le jeu défile en accéléré (SIM : secondes de jeu par seconde réelle) ;
// chaque but et chaque arrêt est rejoué à vitesse réelle (les 7 secondes qui précèdent, puis 1,5 s après).
// ×1 : environ 2 min 30 au total ; ×2 : 1 min 45 (revues plus rapides) ; ×4 : 40 s (seuls les buts sont revus)
const SIM = { 1: 70, 2: 120, 4: 240 };
const REVUE = { 1: 1, 2: 1.5, 4: 2 };        // vitesse de la revue (1 = temps réel)
const AVANT = 5, APRES = 1.2;                // durée revue avant et après l'action (s)
// photo d'un instant du match, pour la revue des actions
const photo = m => ({ t: m.t, p: m.players.map(p => [p.x, p.y, p.team, p.role === 'GK', p.num]), b: [m.ball.x, m.ball.y, m.ball.z], o: m.ball.owner ? m.ball.owner.id : -1 });
function dessinerMatch(F, dir, k, club, lui, flash, bandeauTxt) {
  const PL = MOTEUR.PITCH, marge = 3;
  const s = Math.min(MW / (2 * (PL.HW + marge)), MH / (2 * (PL.HL + marge))), cx = MW / 2, cy = MH / 2;
  const X = (x, y) => cx + y * dir * s, Y = (x, y) => cy - x * dir * s;
  // pelouse
  mx.fillStyle = '#3c7a38'; mx.fillRect(0, 0, MW, MH);
  for (let i = 0; i < 10; i++) { mx.fillStyle = i % 2 ? '#3f7a3a' : '#468442'; mx.fillRect(cx - PL.HW * s, cy - PL.HL * s + i * 10.5 * s, 2 * PL.HW * s, 10.5 * s + 1); }
  mx.strokeStyle = 'rgba(255,255,255,.75)'; mx.lineWidth = Math.max(1.5, 0.15 * s);
  const R = (x0, y0, w, h) => mx.strokeRect(cx + x0 * s, cy + y0 * s, w * s, h * s);
  R(-PL.HW, -PL.HL, 2 * PL.HW, 2 * PL.HL);
  mx.beginPath(); mx.moveTo(cx - PL.HW * s, cy); mx.lineTo(cx + PL.HW * s, cy); mx.stroke();
  mx.beginPath(); mx.arc(cx, cy, PL.CIRCLE_R * s, 0, 7); mx.stroke();
  for (const d of [-1, 1]) {
    R(-PL.BOX_HW, d > 0 ? PL.HL - PL.BOX_D : -PL.HL, 2 * PL.BOX_HW, PL.BOX_D);
    R(-PL.SIX_HW, d > 0 ? PL.HL - PL.SIX_D : -PL.HL, 2 * PL.SIX_HW, PL.SIX_D);
    mx.fillStyle = 'rgba(255,255,255,.85)'; mx.fillRect(cx - PL.GOAL_HW * s, d > 0 ? cy + PL.HL * s : cy - PL.HL * s - 2 * s, 2 * PL.GOAL_HW * s, 2 * s);
  }
  // joueurs
  const r = Math.max(7, 1.6 * s);
  const couleurs = [null, null]; couleurs[k] = maillot(club); couleurs[1 - k] = maillot(lui.club);
  F.p.forEach(([px, py, team, gb, num], id) => {
    const x = X(px, py), y = Y(px, py), [c1, c2] = couleurs[team];
    mx.fillStyle = 'rgba(0,0,0,.28)'; mx.beginPath(); mx.ellipse(x, y + r * 0.8, r * 0.9, r * 0.35, 0, 0, 7); mx.fill();
    if (id === F.o) { mx.strokeStyle = '#ffe680'; mx.lineWidth = 2; mx.beginPath(); mx.arc(x, y, r + 3, 0, 7); mx.stroke(); }
    mx.fillStyle = gb ? (team === k ? '#e8d040' : '#9ad0e8') : c1; mx.strokeStyle = gb ? '#222' : c2; mx.lineWidth = 2;
    mx.beginPath(); mx.arc(x, y, r, 0, 7); mx.fill(); mx.stroke();
    mx.fillStyle = gb ? '#111' : c2; mx.font = `bold ${Math.round(r * 0.95)}px sans-serif`; mx.textAlign = 'center'; mx.fillText(num, x, y + r * 0.34);
  });
  // ballon (l'ombre reste au sol, le ballon monte avec sa hauteur)
  const b = { x: F.b[0], y: F.b[1], z: F.b[2] }, bx = X(b.x, b.y), by = Y(b.x, b.y), br = Math.max(3, 0.55 * s);
  mx.fillStyle = 'rgba(0,0,0,.35)'; mx.beginPath(); mx.ellipse(bx, by + br * 0.6, br, br * 0.45, 0, 0, 7); mx.fill();
  mx.fillStyle = '#fff'; mx.strokeStyle = '#111'; mx.lineWidth = 1.2; mx.beginPath(); mx.arc(bx, by - b.z * s * 0.6, br * (1 + b.z * 0.08), 0, 7); mx.fill(); mx.stroke();
  if (flash > 0) { mx.fillStyle = `rgba(255,240,180,${flash})`; mx.fillRect(0, 0, MW, MH); }
  if (bandeauTxt) {      // « ⏩ accéléré » ou « ▶ Action 34' »
    mx.font = 'bold 15px sans-serif'; const w = mx.measureText(bandeauTxt).width + 20;
    mx.fillStyle = 'rgba(0,0,0,.55)'; mx.fillRect(MW / 2 - w / 2, 6, w, 26); mx.fillStyle = '#fff'; mx.textAlign = 'center'; mx.fillText(bandeauTxt, MW / 2, 24);
  }
}

// maillot lisible sur la pelouse : un club en vert foncé joue avec sa deuxième couleur
function maillot(c) {
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), a = rgb(c.c1), g = [66, 128, 64];
  return Math.hypot(a[0] - g[0], a[1] - g[1], a[2] - g[2]) < 110 ? [c.c2, c.c1] : [c.c1, c.c2];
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

  const rng = C.rng, { M, k } = preparerMatch(G, rng, true), moi = M.sides[k], lui = M.sides[1 - k];
  const connu = !!G.scout[G.semaine];
  $('match').classList.add('on'); taille(); vitesse = 1; $('mVit').textContent = 'Vitesse ×1';
  const scoreHtml = () => `<div class="eq">${dot(club)}<span>${esc(club.court)}</span></div><div><div class="sc">${M.score[k]} - ${M.score[1 - k]}</div><span class="mn" id="mMin">${minute(M)}'</span></div><div class="eq r"><span>${esc(lui.club.court)}</span>${dot(lui.club)}</div>`;
  const bandeau = () => {
    const el = $('mbandeau');
    if (!connu && M.E.t < MI_TEMPS) { el.className = 'mbandeau neutre'; el.textContent = `Votre ${STYLES[moi.style].nom} contre un style inconnu…`; return; }
    const ph = phraseStyle(moi.style, lui.style); el.className = 'mbandeau ' + ph.ton; el.textContent = ph.txt;
  };
  $('mscore').innerHTML = scoreHtml(); bandeau();
  const log = [];
  const ajouteLog = t => { log.unshift(t); $('mlog').innerHTML = log.slice(0, 3).map(x => `<div>${x}</div>`).join(''); };
  const nomJ = (s, id) => { const j = id && joueur(s, id); return j ? `${esc(j.prenom[0])}. ${esc(j.nom)}` : '?'; };
  ajouteLog(`Coup d'envoi ! ${esc(club.nom)} en ${STYLES[moi.style].nom}.`);
  foot.sifflet();

  // boucle d'affichage : le moteur avance en accéléré par petits morceaux (l'écran ne se fige pas) ; un but ou un arrêt est rejoué
  const dir = M.E.teams[k].dir, film = [], scoreVu = [0, 0];
  let flash = 0, cible = 0, arret = MI_TEMPS + 0.1, saut = false, finSegment = null, last = performance.now(), running = true;
  let attente = null, revue = null;      // attente : action vue, on calcule encore APRES secondes ; revue : { images, i, ev, joue }
  const scoreHtmlVu = () => scoreHtml().replace(`${M.score[k]} - ${M.score[1 - k]}`, `${scoreVu[k]} - ${scoreVu[1 - k]}`);
  const evenement = ev => {
    const s = M.sides[ev.k], nous = ev.k === k;
    if (ev.type === 'but') {
      foot.but(); flash = 0.6; scoreVu[ev.k]++;
      ajouteLog(ev.csc ? `<b>${ev.min}' BUT ${nous ? 'pour nous' : 'pour ' + esc(s.club.court)} !</b> Contre son camp.`
        : `<b>${ev.min}' BUT ${nous ? 'pour nous' : 'pour ' + esc(s.club.court)} !</b> ${nomJ(s, ev.tid)}${ev.pid ? ` sur une passe de ${nomJ(s, ev.pid)}` : ''}.`);
      $('mscore').innerHTML = scoreHtmlVu(); if (navigator.vibrate) try { navigator.vibrate(nous ? [60, 40, 120] : 40); } catch (e) { /* rien */ }
    } else if (ev.type === 'arret') { foot.frappe(); ajouteLog(`${ev.min}' Arrêt de ${nomJ(M.sides[1 - ev.k], ev.gid)} !`); }
    else if (ev.type === 'rate') { ajouteLog(`${ev.min}' ${esc(ev.txt)}${nous ? '' : ` (${esc(s.club.court)})`}.`); }
  };
  const filmer = m => { film.push(photo(m)); if (film.length > (AVANT + APRES + 1) / MOTEUR.DT) film.shift(); };
  const boucle = now => {
    if (!running) return;
    const dt = Math.min(100, now - last); last = now;
    let F = null, txt = '';
    if (revue) {
      revue.i += dt / 1000 / MOTEUR.DT * REVUE[vitesse];
      const i = Math.min(revue.images.length - 1, Math.floor(revue.i)); F = revue.images[i];
      if (!revue.joue && F.t >= revue.ev.t) { revue.joue = true; evenement(revue.ev); }
      txt = `▶ Action ${revue.ev.min}'`;
      if (revue.i >= revue.images.length - 1) { if (!revue.joue) evenement(revue.ev); for (const e of revue.suite) evenement(e); revue = null; }
    } else {
      if (finSegment) cible = saut ? arret : Math.min(arret, cible + dt / 1000 * SIM[vitesse]);
      if (attente) cible = Math.min(cible, attente.t + APRES);
      const t0 = performance.now();
      while (M.E.t < cible && !M.fini && performance.now() - t0 < (saut ? 45 : 30)) {
        for (const ev of avancer(M, cible, 20, filmer)) {
          if (!saut && !attente && (ev.type === 'but' || (ev.type === 'arret' && vitesse < 4))) { attente = ev; cible = Math.min(cible, ev.t + APRES); }
          else if (attente) attente.suite = (attente.suite || []).concat(ev);      // montré après la revue de l'action
          else evenement(ev);
        }
      }
      if (attente && (M.E.t >= attente.t + APRES - 1e-6 || M.fini)) {
        revue = { images: film.filter(f => f.t >= attente.t - AVANT), i: 0, ev: attente, joue: false, suite: attente.suite || [] };
        attente = null;
      }
      F = photo(M.E); txt = saut ? '⏩⏩' : '⏩';
    }
    if (flash > 0) flash = Math.max(0, flash - dt / 1500);
    dessinerMatch(F, dir, k, club, lui, flash, txt);
    const mm = $('mMin'); if (mm) mm.textContent = (revue ? revue.ev.min : minute(M)) + "'";
    const pos = M.poss[0] + M.poss[1]; if (pos > 0) { $('mdom').style.width = Math.round(100 * M.poss[k] / pos) + '%'; }
    if (finSegment && !revue && !attente && (M.E.t >= arret || M.fini)) { const f = finSegment; finSegment = null; saut = false; $('mscore').innerHTML = scoreHtml(); f(); }
    requestAnimationFrame(boucle);
  };
  $('mdom').style.background = club.c1; $('mdom').parentElement.style.background = lui.club.c1;
  const jouerJusqua = t => new Promise(ok => { arret = t; finSegment = ok; });
  tap($('mSaut'), () => { if (finSegment) { saut = true; if (revue) revue.i = revue.images.length; } });
  requestAnimationFrame(boucle);

  let changements = 0;
  await jouerJusqua(MI_TEMPS + 0.1);
  foot.sifflet(2);
  ajouteLog(`Mi-temps : ${M.score[k]} - ${M.score[1 - k]}.`);
  G.scout[G.semaine] = true;
  const adapte = iaMiTemps(M, 1 - k, C.rng);
  if (adapte) majTactique(M, 1 - k);
  changements = await miTemps(G, M, k, changements, adapte);
  bandeau();
  if (adapte) ajouteLog(`${esc(lui.club.court)} change de plan : ${STYLES[lui.style].nom} !`);
  foot.sifflet();
  await jouerJusqua(MOMENT_CLE);
  changements = await momentCle(G, M, k, changements); bandeau(); $('mscore').innerHTML = scoreHtml();
  await jouerJusqua(Infinity);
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
// fraîcheur (0..100) d'un joueur pendant le match : celle du moteur s'il est sur le terrain
function fraicheur(M, k, id) {
  const rid = M.ids[k].indexOf(id), p = M.E.teams[k].players.find(x => x.rid === rid), e = M.E.teams[k].roster[rid];
  return Math.round(100 * (p ? p.stam : e ? e.stam : 1));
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
        ${moi.onze.map(o => { const j = joueur(moi, o.id); return `<button class="pl${sortant === o.id ? ' sel' : ''}" data-out="${o.id}"><span class="po ${o.poste}">${o.poste}</span><span class="nm">${esc(j.prenom[0])}. ${esc(j.nom)}</span><span class="mo">${moralIcone(j.moral)}</span><span class="fbar"><div style="width:${fraicheur(M, k, o.id)}%;background:${formeCouleur(fraicheur(M, k, o.id))}"></div></span><span class="lv">${j.niveau}</span></button>`; }).join('')}
        ${sortant ? moi.banc.map(id => { const j = joueur(moi, id); return `<button class="pl banc" data-in="${id}"><span class="po ${j.poste}">${j.poste}</span><span class="nm">${esc(j.prenom[0])}. ${esc(j.nom)}</span><span class="fbar"><div style="width:${j.forme}%;background:${formeCouleur(j.forme)}"></div></span><span class="lv">${j.niveau}</span></button>`; }).join('') : ''}
        <div class="row"><button class="btn primary" id="aGo">Reprendre le match</button></div>`, { close: false, keep: true });
      bind(p, '[data-s]', el => { moi.style = el.dataset.s; moi.curseurs = { ...STYLES[moi.style].ideal }; majTactique(M, k); sfx.menu(); draw(); });
      bind(p, '[data-c]', el => { moi.curseurs[el.dataset.c] = +el.dataset.v; majTactique(M, k); sfx.menu(); draw(); });
      bind(p, '[data-out]', el => { if (changements >= 3) { toast('Plus de changement possible.'); return; } sortant = sortant === el.dataset.out ? null : el.dataset.out; draw(); });
      bind(p, '[data-in]', el => { if (!remplacerPhysique(M, k, sortant, el.dataset.in)) { toast('Pas maintenant : il tire le coup de pied arrêté.'); return; } changements++; sortant = null; sfx.menu(); draw(); });
      tap(p.querySelector('#aGo'), () => { closePanel(); res(changements); });
    };
    draw();
  });
}

// ------------------------------------------------------------------ moment clé (vers la 65e)
async function momentCle(G, M, k, changements) {
  const moi = M.sides[k], rng = C.rng, d = M.score[k] - M.score[1 - k];
  const cuit = moi.onze.filter(o => o.poste !== 'GB').map(o => ({ o, j: joueur(moi, o.id), f: fraicheur(M, k, o.id) })).sort((a, b) => a.f - b.f)[0];
  foot.sifflet();
  if (cuit && cuit.f < 72 && changements < 3 && rng.chance(0.6)) {
    const i = await choice(`65e · ${esc(cuit.j.prenom)} ${esc(cuit.j.nom)} est cuit`, [
      { t: 'Le remplacer', sub: 'Tu choisis qui entre.' }, { t: 'Le laisser finir', sub: 'Il connaît le système, mais il n\'avance plus (fraîcheur ' + cuit.f + ' %).' }],
    { intro: '<p class="muted">Ton adjoint te fait signe : il a les mains sur les hanches depuis dix minutes.</p>' });
    if (i === 0) return ajustements(G, M, k, changements, 'Changement');
    return changements;
  }
  const i = await choice('65e · Les joueurs attendent la consigne', [
    { t: 'Tout pour l\'attaque', sub: 'On monte, on presse, on joue vite. Plus d\'occasions… et de l\'espace dans notre dos.' },
    { t: 'Garder le résultat', sub: 'Bloc bas, on dégage loin, on ne prend aucun risque.' },
    { t: 'On ne change rien', sub: 'On continue comme ça.' },
    { t: 'Faire un changement', sub: 'Style, curseurs ou remplacement.' }],
  { intro: `<p>Score : <b>${M.score[k]} - ${M.score[1 - k]}</b>. ${d > 0 ? 'Vous menez.' : d < 0 ? 'Vous êtes menés.' : 'Tout est encore possible.'}</p>` });
  if (i === 0) majTactique(M, k, { passing: 0, tempo: 1, width: 1, line: 1, press: 1, cross: 1 });
  if (i === 1) majTactique(M, k, { passing: 1, tempo: -1, width: -1, line: -1, press: -1, cross: -1 });
  if (i === 3) return ajustements(G, M, k, changements, 'Ajustements');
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
