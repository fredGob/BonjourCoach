// Jour de match au tour par tour : compo, causerie, puis coach contre coach.
// À ton tour : tu choisis un joueur, puis une de ses actions. L'adversaire répond. Les jauges (Axe, Côtés, Jeu aérien)
// descendent ; une jauge à zéro, c'est une occasion. Mi-temps : causerie, style, curseurs, changements. Puis les notes.
import { C, $, tap, wait, esc, toast } from '../ctx.js';
import { foot, sfx } from '../audio.js';
import { say, narrate, choice, openPanel, closePanel, bind, whenClosed } from './dialogue.js';
import { ecranTactique, chipStyle, moralIcone, estimation } from './menus.js';
import { dot } from './art.js';
import { STYLES, CYCLE, duel } from '../engine/tactique.js';
import { ACTIONS, JAUGES, JAUGE_MAX, TOURS, COUPS, NB_TOURS, joueur, minute, tourDe, estMiTemps, choixPossibles, prevoir,
  jouerAction, choixIA, secondePeriode, remplacer, noter, phraseStyle } from '../engine/combat.js';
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

// ------------------------------------------------------------------ textes des actions
const TXT = {
  uneDeux: { ok: ['Une-deux parfait, ça passe dans l\'axe !', 'Le mur est bien fait, l\'axe s\'ouvre !'], ko: ['La remise est interceptée.', 'Trop appuyé, le défenseur coupe.'] },
  conserver: { ok: ['Ça tourne, ça tourne… ils courent après le ballon.', 'Vingt passes de suite : ils tirent la langue.'], ko: ['Passe ratée, la possession est perdue.'] },
  renversement: { ok: ['Transversale de quarante mètres : l\'autre côté est libre !'], ko: ['La transversale file en touche.'] },
  percee: { ok: ['Il déborde son vis-à-vis !', 'Crochet, accélération : il passe !'], ko: ['Le latéral ne se laisse pas prendre.', 'Il bute sur son défenseur.'] },
  profondeur: { ok: ['Appel parfait dans le dos de la défense !', 'Il prend la profondeur, la ligne est cassée !'], ko: ['Hors-jeu, drapeau levé.', 'La passe est trop longue pour lui.'] },
  centre: { ok: ['Centre au cordeau dans la surface !', 'Bon centre, ça chauffe devant le but !'], ko: ['Centre contré en corner… dégagé.', 'Le centre est trop fort.'] },
  balLong: { ok: ['Ballon long, le duel aérien est gagné !', 'Par-dessus tout le monde : déviation dans la surface !'], ko: ['Le ballon long est pour le gardien.', 'Duel aérien perdu.'] },
  frappe: { ok: [], ko: [] },
  cpa: { ok: ['Coup franc travaillé, ça fait mal !', 'Corner bien tiré au premier poteau !'], ko: ['Le coup franc finit dans le mur.', 'Corner dégagé par la défense.'] },
  temporiser: { ok: ['On calme le jeu, on souffle, on se regroupe.'], ko: [] },
  pressing: { ok: ['Pressing réussi, ballon récupéré haut !', 'Ils sont harcelés, ils paniquent à la relance.'], ko: ['Le pressing est contourné.', 'Il arrive en retard.'] },
};
const pick = a => a[Math.floor(Math.random() * a.length)];
const nomJ = j => j ? `${esc(j.prenom[0])}. ${esc(j.nom)}` : '?';

// ------------------------------------------------------------------ terrain
// Le terrain en hauteur : nous attaquons vers le haut. Positions par ligne, selon la formation (coordonnées 0..1).
const LIGNE = { GB: 0.94, DEF: 0.8, MIL: 0.65, ATT: 0.47 };
function positions(side, nous) {
  const pos = {};
  for (const poste of ['GB', 'DEF', 'MIL', 'ATT']) {
    const l = side.onze.filter(o => o.poste === poste);
    l.forEach((o, i) => { const x = (i + 1) / (l.length + 1); pos[o.id] = nous ? [x, LIGNE[poste]] : [1 - x, 1 - LIGNE[poste]]; });
  }
  return pos;
}
// chemin du ballon (repère de l'équipe qui attaque, vers le haut ; retourné pour l'adversaire)
function chemin(act, d, ok, casse) {
  const cote = d[0] < 0.5 ? 0.1 : 0.9, but = [0.5, 0.04];
  const fin = casse ? [[0.5, 0.12], but] : [];
  switch (act) {
    case 'percee': return ok ? [d, [cote, d[1] - 0.15], [cote, 0.22], ...(casse ? [[0.5, 0.15], but] : [])] : [d, [cote, d[1] - 0.12]];
    case 'centre': return ok ? [d, [cote, 0.25], [0.5, 0.15], ...fin] : [d, [cote, 0.25], [0.3, 0.1]];
    case 'uneDeux': return ok ? [d, [0.4, d[1] - 0.1], [0.55, d[1] - 0.2], [0.5, 0.25], ...fin] : [d, [0.45, d[1] - 0.12]];
    case 'profondeur': return ok ? [d, [0.5, 0.2], ...fin] : [d, [0.5, 0.25]];
    case 'balLong': case 'cpa': return ok ? [d, [0.5, 0.16], ...fin] : [d, [0.5, 0.1]];
    case 'frappe': return [d, ok ? but : [0.6, 0.03]];
    case 'conserver': return [d, [0.3, 0.6], [0.6, 0.55], [0.4, 0.65], [0.7, 0.6], [0.5, 0.58]];
    case 'renversement': return [d, [1 - cote, d[1] - 0.15]];
    case 'temporiser': return [d, [0.4, 0.8], [0.6, 0.85]];
    case 'pressing': return [d, [0.5, 0.18]];
    default: return [d, [0.5, 0.3]];
  }
}
function dessiner(M, k, pos, balle, trace, surbrillance) {
  if (!MW) return;
  const m = 6, W = MW - 2 * m, H = MH - 2 * m, X = x => m + x * W, Y = y => m + y * H;
  mx.fillStyle = '#3c7a38'; mx.fillRect(0, 0, MW, MH);
  for (let i = 0; i < 8; i++) { mx.fillStyle = i % 2 ? '#3f7a3a' : '#468442'; mx.fillRect(m, Y(i / 8), W, H / 8 + 1); }
  mx.strokeStyle = 'rgba(255,255,255,.7)'; mx.lineWidth = 1.5;
  mx.strokeRect(X(0), Y(0), W, H);
  mx.beginPath(); mx.moveTo(X(0), Y(0.5)); mx.lineTo(X(1), Y(0.5)); mx.stroke();
  mx.beginPath(); mx.arc(X(0.5), Y(0.5), H * 0.09, 0, 7); mx.stroke();
  for (const y0 of [0, 1]) { const h = H * 0.16, w = W * 0.56; mx.strokeRect(X(0.22), y0 ? Y(1) - h : Y(0), w, h); mx.fillStyle = '#fff'; mx.fillRect(X(0.42), y0 ? Y(1) : Y(0) - 3, W * 0.16, 3); }
  const r = Math.max(6, Math.min(11, H / 28));
  M.sides.forEach((s, kk) => {
    const c = maillot(s.club);
    for (const o of s.onze) {
      const p = pos[kk][o.id]; if (!p) continue;
      const x = X(p[0]), y = Y(p[1]), gb = o.poste === 'GB';
      if (surbrillance === o.id) { mx.strokeStyle = '#ffe680'; mx.lineWidth = 3; mx.beginPath(); mx.arc(x, y, r + 4, 0, 7); mx.stroke(); }
      mx.fillStyle = gb ? (kk === k ? '#e8d040' : '#9ad0e8') : c[0]; mx.strokeStyle = gb ? '#222' : c[1]; mx.lineWidth = 2;
      mx.beginPath(); mx.arc(x, y, r, 0, 7); mx.fill(); mx.stroke();
      const j = joueur(s, o.id);
      mx.fillStyle = gb ? '#111' : c[1]; mx.font = `bold ${Math.round(r * 0.95)}px sans-serif`; mx.textAlign = 'center'; mx.fillText(j?.num ?? '', x, y + r * 0.34);
    }
  });
  if (trace && trace.length > 1) {
    mx.strokeStyle = 'rgba(255,240,170,.75)'; mx.lineWidth = 2.5; mx.setLineDash([6, 5]); mx.beginPath();
    trace.forEach(([x, y], i) => i ? mx.lineTo(X(x), Y(y)) : mx.moveTo(X(x), Y(y))); mx.stroke(); mx.setLineDash([]);
  }
  if (balle) { mx.fillStyle = '#fff'; mx.strokeStyle = '#111'; mx.lineWidth = 1.2; mx.beginPath(); mx.arc(X(balle[0]), Y(balle[1]), Math.max(4, r * 0.5), 0, 7); mx.fill(); mx.stroke(); }
}
// maillot lisible sur la pelouse : un club en vert foncé joue avec sa deuxième couleur
function maillot(c) {
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), a = rgb(c.c1), g = [66, 128, 64];
  return Math.hypot(a[0] - g[0], a[1] - g[1], a[2] - g[2]) < 110 ? [c.c2, c.c1] : [c.c1, c.c2];
}
// anime le ballon le long du chemin (≈ 0,9 s)
function animer(M, k, pos, kk, id, pts) {
  const mir = p => kk === k ? p : [1 - p[0], 1 - p[1]];
  const P = pts.map(mir);
  const seg = []; let tot = 0;
  for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); seg.push(l); tot += l; }
  const duree = Math.min(1300, 450 + 900 * tot);
  return new Promise(ok => {
    const t0 = performance.now();
    const f = now => {
      const u = Math.min(1, (now - t0) / duree * (passe.vite ? 4 : 1)); let d = u * tot, i = 0;
      while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++; }
      const a = P[i], b = P[i + 1] || a, v = seg[i] ? Math.min(1, d / seg[i]) : 1;
      const balle = [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v];
      dessiner(M, k, pos, balle, [...P.slice(0, i + 1), balle], id);
      if (u < 1) requestAnimationFrame(f); else ok();
    };
    requestAnimationFrame(f);
  });
}
// pause que le joueur peut raccourcir en touchant l'écran
const passe = { vite: false };
const pause = ms => passe.vite ? wait(Math.min(ms, 150)) : wait(ms);

// ------------------------------------------------------------------ affichage des jauges
const couleurJauge = v => v > 55 ? '#6fae6a' : v > 25 ? '#d8b040' : '#c8584a';
function htmlJauges(M, kk, nom) {
  const g = M.jauges[kk], e = M.etat[kk];
  const barre = (lab, v, max = JAUGE_MAX, coul = couleurJauge(100 * v / max)) => `<div class="jg"><span>${lab}</span><div class="jb"><div style="width:${Math.round(100 * v / max)}%;background:${coul}"></div></div><b>${Math.round(v)}</b></div>`;
  const marques = [e.gene ? '<i class="bad">gênés</i>' : '', e.compact ? '<i class="good">regroupés</i>' : '', e.ouvre ? '<i class="good">aile ouverte</i>' : ''].join('');
  return `<div class="jt">${nom}${marques}</div>${Object.entries(JAUGES).map(([c, lab]) => barre(lab, g[c])).join('')}${barre('Souffle', e.souffle, 100, '#7aa0d0')}`;
}

// ------------------------------------------------------------------ le jour de match
export async function jourDeMatch() {
  const G = C.G, club = monClub(G);
  const pm0 = prochainMatch(G);
  await narrate([`Dimanche, 15 h. ${pm0.dom ? 'Stade municipal, à domicile' : `Déplacement chez ${esc(pm0.club.nom)}`}. Semaine ${G.semaine + 1} sur 22.`]);
  await ecranTactique({ titre: 'Composition du jour', bouton: 'Valider la compo' });
  // causerie d'avant-match
  const est = estimation(G), r = est.fm.F / est.fl.F;
  const ctxt = r > 1.06 ? 'favori' : r < 0.94 ? 'outsider' : 'serre';
  const ch = await choice('Causerie d\'avant-match', CAUSERIES, { intro: `<p class="muted">${ctxt === 'favori' ? 'Sur le papier, vous êtes favoris.' : ctxt === 'outsider' ? 'Sur le papier, l\'adversaire est plus fort.' : 'Le match s\'annonce serré.'}</p>` });
  const eff = effetCauserie(G, ch, ctxt);
  await say(REACTION[eff], 'Vestiaire');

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
  await narrate([`Match d'entraînement contre <b>${esc(lui.club.nom)}</b>. Une seule période, ${TOURS} actions chacun.`, 'Chaque action réussie fait progresser le joueur, et le style de l\'action.']);
  await combat(G, M, k, { connu: true, entrainement: true });
  const r = finirEntrainement(G, M, k);
  $('match').classList.remove('on');
  return { M, k, r };
}

// le combat lui-même (vrai match ou entraînement)
async function combat(G, M, k, { connu = false, entrainement = false } = {}) {
  const club = monClub(G), moi = M.sides[k], lui = M.sides[1 - k];
  $('match').classList.add('on'); taille();
  let pos = [null, null];
  const majPos = () => { pos[k] = positions(moi, true); pos[1 - k] = positions(lui, false); };
  majPos();
  const majScore = () => { $('mscore').innerHTML = `<div class="eq">${dot(club)}<span>${esc(club.court)}</span></div><div><div class="sc">${M.score[k]} - ${M.score[1 - k]}</div><span class="mn">${M.fini ? 'Fin' : minute(M.t) + "'"}</span></div><div class="eq r"><span>${esc(lui.club.court)}</span>${dot(lui.club)}</div>`; };
  const majJauges = () => { $('mjEux').innerHTML = htmlJauges(M, 1 - k, esc(lui.club.court)); $('mjNous').innerHTML = htmlJauges(M, k, esc(club.court)); };
  const bandeau = () => {
    const el = $('mbandeau');
    if (!connu) { el.className = 'mbandeau neutre'; el.textContent = `Votre ${STYLES[moi.style].nom} contre un style inconnu…`; return; }
    const ph = phraseStyle(moi.style, lui.style); el.className = 'mbandeau ' + ph.ton; el.textContent = ph.txt;
  };
  const log = [];
  const dire = async (t, ms = 900) => { log.unshift(t); $('mlog').innerHTML = log.slice(0, 3).map(x => `<div>${x}</div>`).join(''); await pause(ms); };
  const accel = () => { passe.vite = true; };
  tap($('mlog'), accel); tap(mcv, accel);
  majScore(); majJauges(); bandeau(); dessiner(M, k, pos, [0.5, 0.5]);
  $('mact').innerHTML = '';
  foot.sifflet();
  await dire(`Coup d'envoi ! ${esc(club.nom)} en ${STYLES[moi.style].nom}.`, 700);

  // raconte une action et ses suites
  const raconter = async evs => {
    const [a, ...suite] = evs, s = M.sides[a.k], j = joueur(s, a.id), A = ACTIONS[a.act], nous = a.k === k;
    const qui = nous ? '' : `<span class="muted">${esc(s.club.court)} ·</span> `;
    const casse = !!a.casse, but = suite.find(e => e.type === 'but');
    await dire(`${qui}${nomJ(j)} : <b>${A.nom}</b> ${chipType(A.type)}`, 250);
    foot.passe();
    await animer(M, k, pos, a.k, a.id, chemin(a.act, pos[a.k][a.id] ? (a.k === k ? pos[a.k][a.id] : [1 - pos[a.k][a.id][0], 1 - pos[a.k][a.id][1]]) : [0.5, 0.6], a.ok, casse || !!but));
    if (a.act !== 'frappe') {
      if (!a.ok) { foot.rate(); await dire(pick(TXT[a.act].ko.length ? TXT[a.act].ko : ['Ça ne passe pas.'])); }
      else {
        let t = pick(TXT[a.act].ok);
        if (a.dmg) t += ` <b class="${nous ? 'good' : 'bad'}">${JAUGES[a.cible]} −${a.dmg}</b>`;
        if (a.souffle) t += ` <b class="${nous ? 'good' : 'bad'}">Souffle ${a.souffle}</b>`;
        majJauges(); await dire(t);
        if (a.eff > 1 && (a.dmg || a.souffle)) await dire(`<span class="${nous ? 'good' : 'bad'}">Super efficace contre leur ${STYLES[M.sides[1 - a.k].style].nom} !</span>`, 750);
        if (a.eff < 1 && (a.dmg || a.souffle)) await dire(`<span class="muted">Peu efficace contre leur ${STYLES[M.sides[1 - a.k].style].nom}…</span>`, 750);
        if (casse) { foot.etoile(); await dire(`<b>La défense ${nous ? 'adverse ' : ''}craque : OCCASION !</b>`, 700); }
      }
    }
    for (const e of suite) {
      const se = M.sides[e.k];
      if (e.type === 'but') {
        foot.but(); flash(); majScore();
        if (navigator.vibrate) try { navigator.vibrate(e.k === k ? [60, 40, 120] : 40); } catch (_) { /* rien */ }
        await dire(`<b>${e.min}' BUT ${e.k === k ? 'pour nous' : 'pour ' + esc(se.club.court)} !</b> ${nomJ(joueur(se, e.tid))}${e.pid ? ` sur une passe de ${nomJ(joueur(se, e.pid))}` : ''}.`, 1600);
      } else if (e.type === 'arret') { foot.frappe(); await dire(`${e.loin ? `Frappe de ${nomJ(joueur(se, e.tid))}… ` : `${nomJ(joueur(se, e.tid))} frappe… `}arrêt de ${nomJ(joueur(M.sides[1 - e.k], e.gid))} !`, 1100); }
      else if (e.type === 'jaune') { await dire(`🟨 Carton jaune pour ${nomJ(joueur(se, e.id))} (${esc(se.club.court)}).`); }
      else if (e.type === 'rouge') { majPos(); await dire(`🟥 <b>Expulsé !</b> ${nomJ(joueur(se, e.id))} (${esc(se.club.court)}) laisse son équipe à dix.`, 1400); }
    }
    majJauges(); majScore();
    dessiner(M, k, pos, null, null, null);
  };
  const flash = () => { const f = $('flash'); f.style.background = '#fff6d0'; f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); setTimeout(() => { f.style.background = '#000'; }, 800); };

  // boucle du match
  while (!M.fini) {
    if (estMiTemps(M)) {
      $('mact').innerHTML = ''; foot.sifflet(2); await dire(`Mi-temps : ${M.score[k]} - ${M.score[1 - k]}.`, 700);
      G.scout[G.semaine] = true; connu = true;
      const adapte = iaMiTemps(M, 1 - k, C.rng);
      await miTemps(G, M, k, adapte);
      secondePeriode(M); majPos(); majJauges(); bandeau();
      if (adapte) await dire(`${esc(lui.club.court)} change de plan : ${STYLES[lui.style].nom} !`);
      foot.sifflet(); await dire('Reprise ! Les joueurs ont retrouvé leurs coups.', 700);
    }
    passe.vite = false;
    const qui = tourDe(M);
    majScore();
    if (qui === k) {
      const c = await choisirAction(G, M, k, connu, pos, () => { majPos(); majJauges(); dessiner(M, k, pos); });
      await raconter(jouerAction(M, k, c.id, c.act));
    } else {
      const c = choixIA(M, qui);
      $('mact').innerHTML = `<div class="mq muted">${esc(lui.club.court)} réfléchit…</div>`;
      await pause(500);
      await raconter(jouerAction(M, qui, c.id, c.act));
      if (!connu) { connu = true; bandeau(); await dire(`<span class="muted">Leur style se dévoile :</span> ${chipStyle(lui.style)}`, 900); }
    }
  }
  foot.sifflet(3); majScore();
  await dire(`Fin du match : ${M.score[k]} - ${M.score[1 - k]}.`, 1200);
}
const chipType = t => `<span class="chip" style="background:${STYLES[t].couleur}">${STYLES[t].court}</span>`;
const points = n => '●'.repeat(Math.max(0, n)) + '○'.repeat(Math.max(0, COUPS - n));

// ------------------------------------------------------------------ choix du coach (joueur, puis action)
function choisirAction(G, M, k, connu, pos, apresChangement) {
  const lui = M.sides[1 - k], moi = M.sides[k], el = $('mact');
  const fait = (M.t % (2 * TOURS) >> 1) + 1, periode = M.fin <= 2 * TOURS ? 'entraînement' : M.t < 2 * TOURS ? '1re période' : '2e période';
  return new Promise(res => {
    let sel = null;
    const draw = () => {
      const ch = choixPossibles(M, k);
      if (!sel) {
        el.innerHTML = `<div class="mq">À toi, coach : <b>quel joueur ?</b> <small class="muted">action ${fait}/${TOURS} · ${periode}</small></div>
          <div class="mgrid">${ch.map(c => `<button class="mj" data-id="${c.id}" ${c.coups <= 0 ? 'disabled' : ''}><span class="po ${c.poste}">${c.poste}</span><span class="nm">${c.j.num}. ${esc(c.j.nom)}</span><span class="pp">${points(c.coups)}</span></button>`).join('')}</div>
          <div class="mrow"><button class="btn small" id="mAuto">L'adjoint choisit</button><button class="btn small" id="mChg">Changements (${M.changements[k]}/3)</button></div>`;
        bind(el, '[data-id]', b => { sel = b.dataset.id; sfx.menu(); dessiner(M, k, pos, null, null, sel); draw(); });
        tap(el.querySelector('#mAuto'), () => { sfx.menu(); res(choixIA(M, k, 0.1)); });
        tap(el.querySelector('#mChg'), async () => { await changements(M, k, 'Changements'); apresChangement(); draw(); });
        return;
      }
      const c = ch.find(x => x.id === sel), j = c.j;
      el.innerHTML = `<div class="mq"><b>${j.num}. ${esc(j.prenom)} ${esc(j.nom)}</b> <small class="muted">${c.poste} · niv. ${j.niveau} · ${points(c.coups)}</small></div>
        <div class="mlist">${c.actions.map(a => {
          const A = ACTIONS[a], pv = prevoir(M, k, sel, a);
          const effTxt = !connu || !(A.cible || A.statut === 'fatigue' || A.statut === 'tir') ? '' : pv.eff > 1 ? '<em class="good">Super efficace</em>' : pv.eff < 1 ? '<em class="bad">Peu efficace</em>' : '';
          const detail = A.cible ? `${JAUGES[A.cible]} · réussite ${Math.round(100 * pv.prec)} % · dégâts ~${Math.round(pv.dmg)}` : A.statut === 'tir' ? `but ${Math.round(100 * pv.prec)} %` : `réussite ${Math.round(100 * pv.prec)} %`;
          return `<button class="ma" data-a="${a}"><span class="mah"><b>${A.nom}</b>${chipType(A.type)}${effTxt}</span><small>${detail}</small><small class="muted">${A.desc}</small></button>`;
        }).join('')}</div>
        <div class="mrow"><button class="btn small" id="mRet">← Autre joueur</button><button class="btn small" id="mFi">Fiche</button></div>`;
      bind(el, '[data-a]', b => { sfx.menu(); el.innerHTML = ''; res({ id: sel, act: b.dataset.a }); });
      tap(el.querySelector('#mRet'), () => { sel = null; sfx.menu(); dessiner(M, k, pos); draw(); });
      tap(el.querySelector('#mFi'), async () => { const { ficheJoueur } = await import('./fiche.js'); ficheJoueur(sel); });
    };
    draw();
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
        <p class="muted" style="font-size:13px">Vert : ton style bat le leur (tes actions de ce type font plus mal, les leurs moins). Maîtrise de ${STYLES[moi.style].nom} : ${Math.round(club.maitrise[moi.style])}.</p>
        ${[['largeur', 'Largeur'], ['pressing', 'Pressing'], ['bloc', 'Hauteur du bloc']].map(([c, n]) => `<div class="cur"><span>${n}</span><div class="seg">${[1, 2, 3, 4, 5].map(v => `<button data-c="${c}" data-v="${v}" class="${moi.curseurs[c] === v ? 'on' : ''}">${v}</button>`).join('')}</div></div>`).join('')}` : ''}
        <div class="sect">Changements (${M.changements[k]}/3)${sortant ? ' · choisis le remplaçant' : ' · touche le joueur qui sort'}</div>
        <p class="muted" style="font-size:13px;margin-top:0">Un joueur qui entre arrive avec tous ses coups (${points(COUPS)}).</p>
        ${moi.onze.map(o => { const j = joueur(moi, o.id), st = M.stats[o.id]; return `<button class="pl${sortant === o.id ? ' sel' : ''}" data-out="${o.id}"><span class="po ${o.poste}">${o.poste}</span><span class="nm">${esc(j.prenom[0])}. ${esc(j.nom)}<small>${st.ok} réussie${st.ok > 1 ? 's' : ''}, ${st.rate} ratée${st.rate > 1 ? 's' : ''}${st.jaunes ? ' · 🟨' : ''}</small></span><span class="mo">${moralIcone(j.moral)}</span><span class="pp">${o.poste === 'GB' ? '' : points(M.coups[o.id] ?? 0)}</span><span class="lv">${j.niveau}</span></button>`; }).join('')}
        ${sortant ? moi.banc.map(id => { const j = joueur(moi, id); return `<button class="pl banc" data-in="${id}"><span class="po ${j.poste}">${j.poste}</span><span class="nm">${esc(j.prenom[0])}. ${esc(j.nom)}</span><span class="lv">${j.niveau}</span></button>`; }).join('') : ''}
        <div class="row"><button class="btn primary" id="aGo">Reprendre le match</button></div>`, { close: false, keep: true });
      bind(p, '[data-s]', el => { moi.style = el.dataset.s; moi.curseurs = { ...STYLES[moi.style].ideal }; sfx.menu(); draw(); });
      bind(p, '[data-c]', el => { moi.curseurs[el.dataset.c] = +el.dataset.v; sfx.menu(); draw(); });
      bind(p, '[data-out]', el => { if (M.changements[k] >= 3) { toast('Plus de changement possible.'); return; } sortant = sortant === el.dataset.out ? null : el.dataset.out; draw(); });
      bind(p, '[data-in]', el => { if (remplacer(M, k, sortant, el.dataset.in)) { sortant = null; sfx.menu(); } draw(); });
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
  const detail = st => [st.buts ? '⚽'.repeat(st.buts) : '', st.passes ? `${st.passes} passe${st.passes > 1 ? 's' : ''} déc.` : '', st.ok + st.rate ? `${st.ok}/${st.ok + st.rate} actions` : '', st.arrets ? `${st.arrets} arrêt${st.arrets > 1 ? 's' : ''}` : '',
    st.jaunes ? '🟨' : '', st.rouge ? '🟥' : '', st.entre > 0 ? `entré ${st.entre}'` : '', st.sorti && !st.rouge ? `sorti ${st.sorti}'` : ''].filter(Boolean).join(' · ');
  openPanel(`<h3>${d > 0 ? 'Victoire !' : d < 0 ? 'Défaite' : 'Match nul'} · ${M.score[k]} - ${M.score[1 - k]}</h3>
    <p class="muted" style="font-size:14px">Homme du match : <b>${esc(hj.prenom)} ${esc(hj.nom)}</b> (${homme[1]}).</p>
    <div class="notes">${lignes.map(({ j, n, st }) => `<div class="pl"><span class="po ${j.poste}">${j.poste}</span><span class="nm">${esc(j.prenom)} ${esc(j.nom)}<small>${detail(st)}</small></span><span class="lv"><span class="nt" style="background:${couleurNote(n)}">${n}</span></span></div>`).join('')}</div>
    <div class="row"><button class="btn primary" data-x>Continuer</button></div>`, { close: false });
  tap($('panel').querySelector('[data-x]'), () => closePanel());
  await whenClosed();
}
export { NB_TOURS };
