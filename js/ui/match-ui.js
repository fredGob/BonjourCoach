// Jour de match au tour par tour, autour du porteur du ballon.
// Le terrain occupe l'écran en vertical, à ses vraies proportions (68 × 105 m), avec les 22 joueurs ; nous attaquons vers le haut.
// Quand nous avons le ballon : on touche un coéquipier pour lui passer, ou on choisit Dribbler, Centrer, Frapper.
// Quand ils l'ont : on donne une consigne au défenseur le plus proche (Presser, Couper les lignes, Protéger la surface).
// Les deux choix se font « en même temps », comme dans un combat : on ne connaît pas celui de l'autre.
import { C, $, tap, wait, esc, toast } from '../ctx.js';
import { foot, sfx } from '../audio.js';
import { say, narrate, choice, openPanel, closePanel, bind, whenClosed } from './dialogue.js';
import { ecranTactique, chipStyle, moralIcone, estimation } from './menus.js';
import { dot } from './art.js';
import { STYLES, CYCLE, duel } from '../engine/tactique.js';
import { LARGEUR, LONGUEUR, TOURS, CONSIGNES, joueur, minute, estMiTemps, options, chance, jouer, choixAttaque, choixDefense,
  defenseurFace, secondePeriode, remplacer, noter, phraseStyle } from '../engine/combat.js';
import { monClub, prochainMatch, preparerMatch, preparerEntrainement, finirEntrainement, iaMiTemps, cloturerSemaine, rang } from '../engine/semaine.js';

const mcv = $('mcv'), mx = mcv.getContext('2d');
let MW = 0, MH = 0;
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

// ------------------------------------------------------------------ terrain (vraies proportions)
// repère écran : on garde le rapport 68 × 105 et on centre ; nous (équipe k) attaquons toujours vers le haut
const MARGE = 10;
function echelle() {
  const s = Math.min((MW - 2 * MARGE) / LARGEUR, (MH - 2 * MARGE) / LONGUEUR);
  return { s, ox: (MW - LARGEUR * s) / 2, oy: (MH - LONGUEUR * s) / 2 };
}
let vue = { k: 0 };
function ecran(p) {      // [x, y] terrain → [px, py] écran
  const { s, ox, oy } = echelle(), x = vue.k === 0 ? p[0] : LARGEUR - p[0], y = vue.k === 0 ? p[1] : LONGUEUR - p[1];
  return [ox + x * s, oy + y * s];
}
// maillots : lisibles sur la pelouse, et l'adversaire prend sa tenue la plus différente de la nôtre
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const ecart = (a, b) => { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
const HERBE = '#428040';
function maillots(M, k) {
  const nous = M.sides[k].club, eux = M.sides[1 - k].club;
  const a = ecart(nous.c1, HERBE) < 90 ? [nous.c2, nous.c1] : [nous.c1, nous.c2];
  const opts = [[eux.c1, eux.c2], [eux.c2, eux.c1]].filter(t => ecart(t[0], HERBE) >= 90);
  const b = (opts.length ? opts : [[eux.c1, eux.c2]]).sort((x, y) => ecart(y[0], a[0]) - ecart(x[0], a[0]))[0];
  const t = []; t[k] = a; t[1 - k] = ecart(b[0], a[0]) < 80 ? ['#1a1a1a', '#f0f0f0'] : b;
  return t;
}
function pelouse() {
  const { s, ox, oy } = echelle(), W = LARGEUR * s, H = LONGUEUR * s;
  mx.fillStyle = '#2f6a2e'; mx.fillRect(0, 0, MW, MH);
  for (let i = 0; i < 12; i++) { mx.fillStyle = i % 2 ? '#3f7a3a' : '#468442'; mx.fillRect(ox, oy + i * H / 12, W, H / 12 + 1); }
  mx.strokeStyle = 'rgba(255,255,255,.8)'; mx.lineWidth = Math.max(1.2, s * 0.15);
  mx.strokeRect(ox, oy, W, H);
  mx.beginPath(); mx.moveTo(ox, oy + H / 2); mx.lineTo(ox + W, oy + H / 2); mx.stroke();
  mx.beginPath(); mx.arc(ox + W / 2, oy + H / 2, 9.15 * s, 0, 7); mx.stroke();
  for (const bas of [0, 1]) {
    const y0 = bas ? oy + H : oy, sg = bas ? -1 : 1;
    mx.strokeRect(ox + (LARGEUR / 2 - 20.15) * s, bas ? y0 - 16.5 * s : y0, 40.3 * s, 16.5 * s);
    mx.strokeRect(ox + (LARGEUR / 2 - 9.15) * s, bas ? y0 - 5.5 * s : y0, 18.3 * s, 5.5 * s);
    mx.beginPath(); mx.arc(ox + W / 2, y0 + sg * 11 * s, Math.max(1.5, s * 0.3), 0, 7); mx.fillStyle = '#fff'; mx.fill();
    mx.fillStyle = 'rgba(255,255,255,.9)'; mx.fillRect(ox + (LARGEUR / 2 - 3.66) * s, bas ? y0 : y0 - 4, 7.32 * s, 4);
  }
}
// etat : { pos, balle:[x,y], porteur, face, cibles:[{id,pr}], sel }
function dessiner(M, k, etat) {
  if (!MW) return;
  pelouse();
  const { s } = echelle(), r = Math.max(7, Math.min(12, s * 1.7));
  // flèche de la dernière action
  if (etat.trace) {
    const [a, b] = etat.trace.map(ecran);
    mx.strokeStyle = 'rgba(255,240,170,.8)'; mx.lineWidth = 2.5; mx.setLineDash([7, 5]); mx.beginPath(); mx.moveTo(a[0], a[1]); mx.lineTo(b[0], b[1]); mx.stroke(); mx.setLineDash([]);
  }
  const tenues = maillots(M, k);
  M.sides.forEach((sd, kk) => {
    const c = tenues[kk];
    for (const o of sd.onze) {
      const p = etat.pos[o.id]; if (!p) continue;
      const [x, y] = ecran(p), gb = o.poste === 'GB';
      if (etat.porteur === o.id) { mx.strokeStyle = '#ffe680'; mx.lineWidth = 3; mx.beginPath(); mx.arc(x, y, r + 4, 0, 7); mx.stroke(); }
      if (etat.face === o.id) { mx.strokeStyle = '#ff7a6a'; mx.lineWidth = 2.5; mx.beginPath(); mx.arc(x, y, r + 4, 0, 7); mx.stroke(); }
      mx.fillStyle = 'rgba(0,0,0,.3)'; mx.beginPath(); mx.ellipse(x, y + r * 0.85, r * 0.9, r * 0.35, 0, 0, 7); mx.fill();
      mx.fillStyle = gb ? (kk === k ? '#e8d040' : '#9ad0e8') : c[0]; mx.strokeStyle = gb ? '#222' : c[1]; mx.lineWidth = 2;
      mx.beginPath(); mx.arc(x, y, r, 0, 7); mx.fill(); mx.stroke();
      mx.fillStyle = gb ? '#111' : c[1]; mx.font = `bold ${Math.round(r * 0.95)}px sans-serif`; mx.textAlign = 'center'; mx.fillText(joueur(sd, o.id)?.num ?? '', x, y + r * 0.35);
    }
  });
  // passes possibles : pourcentage au-dessus du coéquipier
  for (const c of etat.cibles || []) {
    const [x, y] = ecran(etat.pos[c.id]), t = `${Math.round(100 * c.pr)}%`;
    mx.font = 'bold 11px sans-serif'; const w = mx.measureText(t).width + 8;
    mx.fillStyle = c.pr >= 0.7 ? 'rgba(40,110,50,.92)' : c.pr >= 0.45 ? 'rgba(150,120,20,.92)' : 'rgba(150,50,40,.92)';
    mx.fillRect(x - w / 2, y - r - 17, w, 14); mx.fillStyle = '#fff'; mx.textAlign = 'center'; mx.fillText(t, x, y - r - 6);
  }
  if (etat.balle) {
    const [bx, by] = ecran(etat.balle), br = Math.max(3.5, r * 0.42), h = etat.hauteur || 0;
    mx.fillStyle = 'rgba(0,0,0,.35)'; mx.beginPath(); mx.ellipse(bx, by + br, br, br * 0.45, 0, 0, 7); mx.fill();
    mx.fillStyle = '#fff'; mx.strokeStyle = '#111'; mx.lineWidth = 1.2; mx.beginPath(); mx.arc(bx + r * 0.6, by + r * 0.5 - h, br * (1 + h / 40), 0, 7); mx.fill(); mx.stroke();
  }
}
// copie des positions
const copie = pos => Object.fromEntries(Object.entries(pos).map(([i, p]) => [i, [...p]]));
const lerp = (a, b, t) => a + (b - a) * t, doux = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
function tween(ms, f) {
  return new Promise(ok => {
    const t0 = performance.now(), dur = rapide.on ? ms / 3 : ms;
    const pas = now => { const t = Math.min(1, (now - t0) / dur); f(doux(t)); if (t < 1) requestAnimationFrame(pas); else ok(); };
    requestAnimationFrame(pas);
  });
}
const rapide = { on: false };
const pause = ms => wait(rapide.on ? Math.min(ms, 200) : ms);

// ------------------------------------------------------------------ textes
const nomJ = j => j ? `${j.num}. ${esc(j.nom)}` : '?';
const pick = a => a[Math.floor(Math.random() * a.length)];
const TXT_CONSIGNE = { presser: 'il pressait', couper: 'il coupait les lignes', proteger: 'ils protégeaient la surface' };

// ------------------------------------------------------------------ le jour de match
export async function jourDeMatch() {
  const G = C.G, pm0 = prochainMatch(G);
  await narrate([`Dimanche, 15 h. ${pm0.dom ? 'Stade municipal, à domicile' : `Déplacement chez ${esc(pm0.club.nom)}`}. Semaine ${G.semaine + 1} sur 22.`]);
  await ecranTactique({ titre: 'Composition du jour', bouton: 'Valider la compo' });
  const est = estimation(G), r = est.fm.F / est.fl.F;
  const ctxt = r > 1.06 ? 'favori' : r < 0.94 ? 'outsider' : 'serre';
  const ch = await choice('Causerie d\'avant-match', CAUSERIES, { intro: `<p class="muted">${ctxt === 'favori' ? 'Sur le papier, vous êtes favoris.' : ctxt === 'outsider' ? 'Sur le papier, l\'adversaire est plus fort.' : 'Le match s\'annonce serré.'}</p>` });
  await say(REACTION[effetCauserie(G, ch, ctxt)], 'Vestiaire');
  const { M, k } = preparerMatch(G, C.rng);
  await combat(G, M, k, { connu: !!G.scout[G.semaine] });
  const notes = noter(M, C.rng);
  await ecranNotes(G, M, k, notes);
  const rangAvant = rang(G.S, G.me);
  cloturerSemaine(G, M, k, notes, C.rng);
  $('match').classList.remove('on');
  return { M, k, rangAvant };
}

// match d'entraînement : une seule période contre un adversaire de passage ; compte comme une séance
export async function jourEntrainement() {
  const G = C.G, { M, k } = preparerEntrainement(G, C.rng), lui = M.sides[1 - k];
  await narrate([`Match d'entraînement contre <b>${esc(lui.club.nom)}</b>. Une seule période.`, 'Chaque action réussie fait progresser le joueur, et le style qui va avec.']);
  await combat(G, M, k, { connu: true });
  const r = finirEntrainement(G, M, k);
  $('match').classList.remove('on');
  return { M, k, r };
}

// ------------------------------------------------------------------ le combat (vrai match ou entraînement)
async function combat(G, M, k, { connu = false } = {}) {
  const club = monClub(G), moi = M.sides[k], lui = M.sides[1 - k];
  vue = { k };
  $('match').classList.add('on'); taille();
  let pos = copie(M.pos);
  const majScore = () => { $('mscore').innerHTML = `<div class="eq">${dot(club)}<span>${esc(club.court)}</span></div><div><div class="sc">${M.score[k]} - ${M.score[1 - k]}</div><span class="mn">${M.fini ? 'Fin' : minute(M.t) + "'"}</span></div><div class="eq r"><span>${esc(lui.club.court)}</span>${dot(lui.club)}</div>`; };
  const bandeau = () => {
    const el = $('mbandeau');
    if (!connu) { el.className = 'mbandeau neutre'; el.textContent = `Votre ${STYLES[moi.style].nom} contre un style inconnu…`; return; }
    const ph = phraseStyle(moi.style, lui.style); el.className = 'mbandeau ' + ph.ton; el.textContent = ph.txt;
  };
  const log = [];
  const dire = async (t, ms = 800) => { log.unshift(t); $('mlog').innerHTML = log.slice(0, 2).map(x => `<div>${x}</div>`).join(''); await pause(ms); };
  const etatBase = () => ({ pos, balle: M.pos[M.balle.id] ? [...pos[M.balle.id]] : [M.balle.x, M.balle.y], porteur: M.balle.id, face: defenseurFace(M) });
  const redessiner = (extra = {}) => dessiner(M, k, { ...etatBase(), ...extra });
  tap($('mlog'), () => { rapide.on = true; });
  majScore(); bandeau(); redessiner();
  $('mact').innerHTML = '';
  foot.sifflet();
  await dire(`Coup d'envoi ! ${esc(club.nom)} en ${STYLES[moi.style].nom}.`, 600);

  // joue l'action et l'anime : le ballon part, puis les 22 joueurs se replacent
  const jouerEtMontrer = async (act, cible, consigne) => {
    const sk = M.sides[M.balle.k], nous = M.balle.k === k, porteur = joueur(sk, M.balle.id), avant = copie(pos);
    const evs = jouer(M, act, cible, consigne), a = evs[0], de = a.de;
    const qui = nous ? '' : `<span class="muted">${esc(sk.club.court)} ·</span> `;
    const cj = cible ? joueur(sk, cible) : null;
    await dire(`${qui}${nomJ(porteur)} : <b>${act === 'passe' ? `passe vers ${nomJ(cj)}` : act === 'dribble' ? 'dribble !' : act === 'centre' ? 'centre !' : 'frappe !'}</b>`, 150);
    foot.passe();
    // trajet du ballon
    let vers = a.vers || de;
    if (!a.ok && (act === 'passe' || act === 'dribble')) { const rec = evs.find(e => e.type === 'recup'); if (rec) vers = avant[rec.id] || vers; }
    const porteurAvant = a.id, longue = Math.hypot(vers[0] - de[0], vers[1] - de[1]);
    await tween(Math.min(900, 300 + longue * 14), t => {
      const p = { ...avant }; if (act === 'dribble' && a.ok) p[porteurAvant] = [lerp(de[0], vers[0], t), lerp(de[1], vers[1], t)];
      const h = act === 'centre' || (act === 'passe' && longue > 28) ? Math.sin(Math.PI * t) * 18 : 0;
      dessiner(M, k, { pos: p, balle: [lerp(de[0], vers[0], t), lerp(de[1], vers[1], t)], hauteur: h, porteur: porteurAvant, trace: [de, vers] });
    });
    // résultat
    const conTxt = consigne ? TXT_CONSIGNE[consigne] : '';
    if (act === 'passe' || act === 'dribble') {
      if (a.ok) await dire(`<span class="${nous ? 'good' : 'bad'}">${act === 'passe' ? 'Passe réussie.' : 'Il passe !'}</span> <span class="muted">(${conTxt})</span>`, 500);
      else { const rec = evs.find(e => e.type === 'recup'); foot.rate(); await dire(`<span class="${nous ? 'bad' : 'good'}">${act === 'passe' ? 'Interceptée' : 'Ballon perdu'} par ${nomJ(joueur(M.sides[rec.k], rec.id))} !</span> <span class="muted">(${conTxt})</span>`, 800); }
    }
    for (const e of evs.slice(1)) {
      const se = M.sides[e.k];
      if (e.type === 'but') {
        foot.but(); flash(); majScore();
        if (navigator.vibrate) try { navigator.vibrate(e.k === k ? [60, 40, 120] : 40); } catch (_) { /* rien */ }
        await dire(`<b>${e.min}' BUT ${e.k === k ? 'pour nous' : 'pour ' + esc(se.club.court)} !</b> ${nomJ(joueur(se, e.tid))}${e.pid ? `, passe de ${nomJ(joueur(se, e.pid))}` : ''}.`, 1700);
      } else if (e.type === 'arret') { foot.frappe(); await dire(`${e.tete ? `Tête de ${nomJ(joueur(se, e.tid))}… ` : ''}Arrêt de ${nomJ(joueur(M.sides[1 - e.k], e.gid))} ! <span class="muted">(${conTxt})</span>`, 1000); }
      else if (e.type === 'rate') { foot.rate(); await dire(`À côté ! <span class="muted">(${conTxt})</span>`, 900); }
      else if (e.type === 'capte') { foot.rate(); await dire(`Centre capté par ${nomJ(joueur(se, e.gid))}. <span class="muted">(${conTxt})</span>`, 900); }
      else if (e.type === 'jaune') await dire(`🟨 Carton jaune pour ${nomJ(joueur(se, e.id))} (${esc(se.club.court)}).`, 900);
      else if (e.type === 'rouge') await dire(`🟥 <b>Expulsé !</b> ${nomJ(joueur(se, e.id))} (${esc(se.club.court)}) laisse son équipe à dix.`, 1300);
    }
    // les 22 se replacent
    const apres = copie(M.pos), depart = { ...avant };
    for (const id in apres) if (!depart[id]) depart[id] = apres[id];
    if (evs.some(e => e.type === 'but')) { pos = apres; redessiner(); }
    else await tween(450, t => { const p = {}; for (const id in apres) p[id] = [lerp(depart[id][0], apres[id][0], t), lerp(depart[id][1], apres[id][1], t)]; pos = p; redessiner(); });
    pos = apres; majScore(); redessiner();
  };
  const flash = () => { const f = $('flash'); f.style.background = '#fff6d0'; f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); setTimeout(() => { f.style.background = '#000'; }, 800); };

  while (!M.fini) {
    if (estMiTemps(M)) {
      $('mact').innerHTML = ''; foot.sifflet(2); await dire(`Mi-temps : ${M.score[k]} - ${M.score[1 - k]}.`, 700);
      G.scout[G.semaine] = true; connu = true;
      const adapte = iaMiTemps(M, 1 - k, C.rng);
      await miTemps(G, M, k, adapte);
      secondePeriode(M); pos = copie(M.pos); bandeau(); redessiner();
      if (adapte) await dire(`${esc(lui.club.court)} change de plan : ${STYLES[lui.style].nom} !`);
      foot.sifflet(); await dire('Reprise !', 500);
    }
    rapide.on = false; majScore(); redessiner();
    if (M.balle.k === k) {
      const c = await choixAttaqueHumain(M, k, () => { pos = copie(M.pos); redessiner(); }, redessiner);
      await jouerEtMontrer(c.act, c.cible, choixDefense(M));
    } else {
      const consigne = await choixDefenseHumain(M, k, () => { pos = copie(M.pos); redessiner(); });
      const a = choixAttaque(M);
      await jouerEtMontrer(a.act, a.cible, consigne);
      if (!connu) { connu = true; bandeau(); await dire(`<span class="muted">Leur style se dévoile :</span> ${chipStyle(lui.style)}`, 900); }
    }
  }
  $('mact').innerHTML = '';
  foot.sifflet(3); majScore();
  await dire(`Fin du match : ${M.score[k]} - ${M.score[1 - k]}.`, 1200);
}

// ------------------------------------------------------------------ nous avons le ballon
function choixAttaqueHumain(M, k, apresChangement, redessiner) {
  const el = $('mact'), sk = M.sides[k], porteur = joueur(sk, M.balle.id), op = options(M);
  const cibles = op.passes.map(p => ({ id: p.id, pr: chance(M, 'passe', p.id) }));
  const face = defenseurFace(M), jf = face ? joueur(M.sides[1 - k], face) : null;
  redessiner({ cibles });
  mcv.dataset.cibles = JSON.stringify(cibles.map(c => ecran(M.pos[c.id]).map(Math.round)));      // pour les tests
  return new Promise(res => {
    const fini = c => { mcv.onpointerup = null; mcv.dataset.cibles = '[]'; el.innerHTML = ''; sfx.menu(); res(c); };
    const pct = a => `${Math.round(100 * chance(M, a))} %`;
    el.innerHTML = `<div class="mq">⚽ <b>${nomJ(porteur)}</b> <small class="muted">${M.sides[k].onze.find(o => o.id === porteur.id)?.poste} · niv. ${porteur.niveau}${jf ? ` · face à ${nomJ(jf)}` : ''}</small><br><small>Touche un coéquipier pour lui passer le ballon, ou :</small></div>
      <div class="mbtns2">
        ${op.dribble ? `<button class="btn small" data-a="dribble">Dribbler <small>${pct('dribble')}</small></button>` : ''}
        ${op.centre ? `<button class="btn small" data-a="centre">Centrer <small>${pct('centre')}</small></button>` : ''}
        ${op.frappe ? `<button class="btn small" data-a="frappe">Frapper <small>but ${pct('frappe')}</small></button>` : ''}
        <button class="btn small" id="mAuto">L'adjoint</button><button class="btn small" id="mChg">Changer (${M.changements[k]}/3)</button>
      </div>`;
    bind(el, '[data-a]', b => fini({ act: b.dataset.a }));
    tap(el.querySelector('#mAuto'), () => { const a = choixAttaque(M, 0.05); fini({ act: a.act, cible: a.cible }); });
    tap(el.querySelector('#mChg'), async () => { await changements(M, k, 'Changements'); apresChangement(); redessiner({ cibles }); });
    // toucher un coéquipier sur le terrain
    mcv.onpointerup = ev => {
      const r = mcv.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
      let best = null;
      for (const c of cibles) { const [px, py] = ecran(M.pos[c.id]), d = Math.hypot(px - x, py - y); if (d < 30 && (!best || d < best.d)) best = { ...c, d }; }
      if (best) fini({ act: 'passe', cible: best.id });
    };
  });
}

// ------------------------------------------------------------------ ils ont le ballon
function choixDefenseHumain(M, k, apresChangement) {
  const el = $('mact'), sl = M.sides[1 - k], porteur = joueur(sl, M.balle.id), face = defenseurFace(M), jf = face ? joueur(M.sides[k], face) : null;
  return new Promise(res => {
    el.innerHTML = `<div class="mq">🛡️ <b>${esc(sl.club.court)}</b> a le ballon : <b>${nomJ(porteur)}</b>${jf ? ` <small class="muted">· en face : ${nomJ(jf)}</small>` : ''}<br><small>Ta consigne :</small></div>
      <div class="mcons">${Object.entries(CONSIGNES).map(([c, C2]) => `<button class="btn small" data-c="${c}"><b>${C2.nom}</b><small>${C2.desc}</small></button>`).join('')}</div>
      <div class="mbtns2"><button class="btn small" id="mAuto">L'adjoint</button><button class="btn small" id="mChg">Changer (${M.changements[k]}/3)</button></div>`;
    bind(el, '[data-c]', b => { el.innerHTML = ''; sfx.menu(); res(b.dataset.c); });
    tap(el.querySelector('#mAuto'), () => { el.innerHTML = ''; res(choixDefense(M)); });
    tap(el.querySelector('#mChg'), async () => { await changements(M, k, 'Changements'); apresChangement(); });
  });
}

// ------------------------------------------------------------------ changements (pendant le match et à la mi-temps)
function changements(M, k, titre, avecStyle = false) {
  const moi = M.sides[k], lui = M.sides[1 - k];
  return new Promise(res => {
    let sortant = null;
    const draw = () => {
      const club = moi.club;
      const p = openPanel(`<h3>${titre}</h3>
        ${avecStyle ? `<div class="sect">Style (eux : ${STYLES[lui.style].nom})</div>
        <div class="seg">${CYCLE.map(s => `<button data-s="${s}" class="${moi.style === s ? 'on' : ''}" style="${duel(s, lui.style) > 0 ? 'box-shadow:inset 0 -3px 0 #6fae6a' : duel(s, lui.style) < 0 ? 'box-shadow:inset 0 -3px 0 #c8584a' : ''}">${STYLES[s].court}</button>`).join('')}</div>
        <p class="muted" style="font-size:13px">Vert : ton style bat le leur (+3 % sur toutes tes actions). Maîtrise de ${STYLES[moi.style].nom} : ${Math.round(club.maitrise[moi.style])}.</p>
        ${[['largeur', 'Largeur'], ['pressing', 'Pressing'], ['bloc', 'Hauteur du bloc']].map(([c, n]) => `<div class="cur"><span>${n}</span><div class="seg">${[1, 2, 3, 4, 5].map(v => `<button data-c="${c}" data-v="${v}" class="${moi.curseurs[c] === v ? 'on' : ''}">${v}</button>`).join('')}</div></div>`).join('')}` : ''}
        <div class="sect">Changements (${M.changements[k]}/3)${sortant ? ' · choisis le remplaçant' : ' · touche le joueur qui sort'}</div>
        ${moi.onze.map(o => { const j = joueur(moi, o.id), st = M.stats[o.id]; return `<button class="pl${sortant === o.id ? ' sel' : ''}" data-out="${o.id}"><span class="po ${o.poste}">${o.poste}</span><span class="nm">${esc(j.prenom[0])}. ${esc(j.nom)}<small>${st.ok} réussie${st.ok > 1 ? 's' : ''}, ${st.rate} ratée${st.rate > 1 ? 's' : ''}${st.recup ? `, ${st.recup} ballon${st.recup > 1 ? 's' : ''} récupéré${st.recup > 1 ? 's' : ''}` : ''}${st.jaunes ? ' · 🟨' : ''}</small></span><span class="mo">${moralIcone(j.moral)}</span><span class="lv">${j.niveau}</span></button>`; }).join('')}
        ${sortant ? moi.banc.map(id => { const j = joueur(moi, id); return `<button class="pl banc" data-in="${id}"><span class="po ${j.poste}">${j.poste}</span><span class="nm">${esc(j.prenom[0])}. ${esc(j.nom)}</span><span class="lv">${j.niveau}</span></button>`; }).join('') : ''}
        <div class="row"><button class="btn primary" id="aGo">Reprendre le match</button></div>`, { close: false, keep: true });
      bind(p, '[data-s]', el => { moi.style = el.dataset.s; moi.curseurs = { ...STYLES[moi.style].ideal }; sfx.menu(); draw(); });
      bind(p, '[data-c]', el => { moi.curseurs[el.dataset.c] = +el.dataset.v; sfx.menu(); draw(); });
      bind(p, '[data-out]', el => { if (M.changements[k] >= 3) { toast('Plus de changement possible.'); return; } sortant = sortant === el.dataset.out ? null : el.dataset.out; draw(); });
      bind(p, '[data-in]', el => { if (remplacer(M, k, sortant, el.dataset.in)) { sortant = null; sfx.menu(); } else toast('Pas maintenant : il a le ballon.'); draw(); });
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
  const e = effetCauserie(G, i, d > 0 ? 'gagne' : d < 0 ? 'mene' : 'nul');
  toast(REACTION[e]);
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
  const detail = st => [st.buts ? '⚽'.repeat(st.buts) : '', st.passes ? `${st.passes} passe${st.passes > 1 ? 's' : ''} déc.` : '', st.ok + st.rate ? `${st.ok}/${st.ok + st.rate} actions` : '', st.recup ? `${st.recup} récup.` : '', st.arrets ? `${st.arrets} arrêt${st.arrets > 1 ? 's' : ''}` : '',
    st.jaunes ? '🟨' : '', st.rouge ? '🟥' : '', st.entre > 0 ? `entré ${st.entre}'` : '', st.sorti && !st.rouge ? `sorti ${st.sorti}'` : ''].filter(Boolean).join(' · ');
  openPanel(`<h3>${d > 0 ? 'Victoire !' : d < 0 ? 'Défaite' : 'Match nul'} · ${M.score[k]} - ${M.score[1 - k]}</h3>
    <p class="muted" style="font-size:14px">Homme du match : <b>${esc(hj.prenom)} ${esc(hj.nom)}</b> (${homme[1]}).</p>
    <div class="notes">${lignes.map(({ j, n, st }) => `<div class="pl"><span class="po ${j.poste}">${j.poste}</span><span class="nm">${esc(j.prenom)} ${esc(j.nom)}<small>${detail(st)}</small></span><span class="lv"><span class="nt" style="background:${couleurNote(n)}">${n}</span></span></div>`).join('')}</div>
    <div class="row"><button class="btn primary" data-x>Continuer</button></div>`, { close: false });
  tap($('panel').querySelector('[data-x]'), () => closePanel());
  await whenClosed();
}
