// Écrans de gestion : choix du club, effectif, tactique, classement, scouting.
import { C, $, tap, esc, toast } from '../ctx.js';
import { sfx } from '../audio.js';
import { openPanel, closePanel, bind, whenClosed } from './dialogue.js';
import { ecusson, dot } from './art.js';
import { CLUBS, SCENARIOS, JOURS } from '../data.js';
import { STYLES, CYCLE, FORMATIONS, MORAL, duel, battus, batteurs, onzeAuto, niveauAuPoste, forceEquipe } from '../engine/tactique.js';
import { bancAuto, NB_REMPLACANTS } from '../engine/saison.js';
import { monClub, prochainMatch, classement, NB_SEANCES, side, scenario, discussions, NB_DISCUSSIONS, activiteDuJour, ACTIVITES } from '../engine/semaine.js';
import { ficheJoueur } from './fiche.js';
import { statsEquipe, ATTAQUES, ORIENTATIONS, FAMILLES, talent, coherence } from '../engine/combat.js';

const POSTE_ORDRE = { GB: 0, DEF: 1, MIL: 2, ATT: 3 };
export const formeCouleur = f => f >= 85 ? '#6fae6a' : f >= 65 ? '#c8b040' : '#c8584a';
export const moralIcone = m => ['😞', '🙁', '😐', '🙂', '😄'][m];
export function chipStyle(s) { return `<span class="chip" style="background:${STYLES[s].couleur}">${STYLES[s].nom}</span>`; }
export function styleConnu(G, adv) { return !!G.scout[G.semaine]; }

// ------------------------------------------------------------------ HUD
export function majHud() {
  const G = C.G; if (!G) return;
  const pm = prochainMatch(G);
  $('hinfo').innerHTML = G.fini ? '<b>Saison terminée</b>'
    : `<div><b>${JOURS[G.jour]}</b> · Journée ${G.semaine + 1}/${G.S.cal.length}</div><div><small>Dimanche : ${pm.dom ? '' : '@ '}${esc(pm.club.nom)}</small></div>`
    + `<div><small>Séances ${G.moi.seances}/${NB_SEANCES} · Discussions ${discussions(G)}/${NB_DISCUSSIONS}${activiteDuJour(G) ? ` · Aujourd'hui : ${ACTIVITES[activiteDuJour(G)].toLowerCase()} ✓` : ''}</small></div>`;
  $('bJour')?.classList.toggle('call', !G.fini && !!activiteDuJour(G));
  document.dispatchEvent(new Event('majhud'));
}

// ------------------------------------------------------------------ choix du club (le « starter »)
export function choixClub() {
  return new Promise(res => {
    const html = ['staubin', 'montclar', 'tilleuls'].map(id => {
      const c = CLUBS.find(x => x.id === id), s = SCENARIOS[id];
      return `<button class="clubc" data-id="${id}">${ecusson(c, 60)}<div><b>${c.nom}</b><i>${s.titre}</i><small>${s.pitch}</small><small style="margin-top:4px"><b style="display:inline;font-size:13px;color:var(--ink)">Objectif :</b> ${s.objectif}</small></div></button>`;
    }).join('');
    const p = openPanel(`<h3>Quel club entraîner ?</h3><p class="muted">Tu arrives à la trêve : il reste 9 matchs. Choisis ton défi.</p><div class="clubs">${html}</div>`, { close: false });
    bind(p, '.clubc', el => { sfx.menu(); closePanel(); res(el.dataset.id); });
  });
}

// ------------------------------------------------------------------ effectif
function ligneJoueur(j, { sel = false, banc = false, poste = null, extra = '' } = {}) {
  const prog = j.niveau - j.niveau0, nv = poste ? Math.round(niveauAuPoste(j, poste)) : j.niveau;
  const hors = poste && poste !== j.poste;
  return `<button class="pl${sel ? ' sel' : ''}${banc ? ' banc' : ''}" data-id="${j.id}"><span class="po ${poste || j.poste}">${poste || j.poste}</span>`
    + `<span class="nm">${j.num}. ${esc(j.prenom)} ${esc(j.nom)}<small>${hors ? `<span class="bad">Hors poste (${j.poste})</span> · ` : ''}${j.matchs} m · ${j.buts} b${j.notes.length ? ` · moy. ${(j.notes.reduce((a, b) => a + b, 0) / j.notes.length).toFixed(1)}` : ''}${extra}</small></span>`
    + `<span class="mo" title="Moral : ${MORAL[j.moral]}">${moralIcone(j.moral)}</span>`
    + `<span class="fbar" title="Forme ${Math.round(j.forme)} %"><div style="width:${j.forme}%;background:${formeCouleur(j.forme)}"></div></span>`
    + `<span class="lv"${hors ? ' style="color:#e88a7a"' : ''}>${nv}${prog > 0 ? `<sup>+${prog}</sup>` : ''}</span></button>`;
}
export function ecranEffectif() {
  const club = monClub(C.G), js = club.joueurs.slice().sort((a, b) => POSTE_ORDRE[a.poste] - POSTE_ORDRE[b.poste] || b.niveau - a.niveau);
  const formeMoy = Math.round(js.reduce((s, j) => s + j.forme, 0) / js.length);
  openPanel(`<h3>Effectif · ${esc(club.nom)}</h3>
    <p class="muted" style="font-size:14px">Niveau (progression sur la saison, +3 au maximum), forme, moral. Forme moyenne : <b style="color:${formeCouleur(formeMoy)}">${formeMoy} %</b>. Jeu d'équipe : <b>${Math.round(club.je)}</b>/100.</p>
    <p class="muted" style="font-size:13px;margin:0 2px 6px">Touche un joueur pour ouvrir sa fiche.</p>
    ${js.map(j => ligneJoueur(j)).join('')}`);
  bind($('panel'), '.pl', el => ficheJoueur(el.dataset.id));
}

// ------------------------------------------------------------------ tactique
export function estimation(G) {
  const pm = prochainMatch(G); if (!pm) return null;
  const club = monClub(G), connu = styleConnu(G);
  const moi = side(G, G.me), lui = side(G, pm.adv);
  const fm = forceEquipe({ onze: moi.onze.map(o => ({ j: club.joueurs.find(x => x.id === o.id), poste: o.poste })), style: moi.style, curseurs: moi.curseurs, formation: moi.formation, maitrise: club.maitrise, jeuEquipe: club.je, adverse: connu ? lui.style : null });
  const fl = forceEquipe({ onze: lui.onze.map(o => ({ j: pm.club.joueurs.find(x => x.id === o.id), poste: o.poste })), style: lui.style, curseurs: lui.curseurs, formation: lui.formation, maitrise: pm.club.maitrise, jeuEquipe: pm.club.je, adverse: connu ? moi.style : null });
  return { fm, fl, connu, pm };
}
// Écran tactique en 3 onglets qu'on fait glisser, sans défilement (maquette v2 validée par Fred, 16/12) :
// 1 Dispositif (formation + onze + remplaçants + non convoqués), 2 Style de jeu (cycle des styles), 3 État d'esprit
// (orientation, bilan de l'équipe et ses 4 actions). Échange en 2 touches : un joueur, puis celui qui prend sa place.
const ONGLETS = ['Dispositif', 'Style de jeu', 'État d\'esprit'];
const POSTES_LIGNES = ['ATT', 'MIL', 'DEF', 'GB'];
// petits dessins en pixels (une chaîne par ligne, X = pixel plein)
function pixels(motif, w, h, cls = '') {
  let s = `<svg class="${cls}" viewBox="0 0 ${motif[0].length} ${motif.length}" width="${w}" height="${h}" shape-rendering="crispEdges" aria-hidden="true">`;
  motif.forEach((l, y) => { for (let x = 0; x < l.length; x++) if (l[x] === 'X') s += `<rect x="${x}" y="${y}" width="1" height="1"/>`; });
  return s + '</svg>';
}
const MAILLOT = ['..XXX..XXX..', '.XXXXXXXXXX.', 'XXXXXXXXXXXX', 'XXXXXXXXXXXX', 'XX.XXXXXX.XX', '...XXXXXX...', '...XXXXXX...', '...XXXXXX...', '...XXXXXX...', '...XXXXXX...', '...XXXXXX...'];
const ICONES_ESPRIT = {
  offensif: ['....XX....', '...XXXX...', '..XXXXXX..', '.XXXXXXXX.', 'XXXXXXXXXX', '...XXXX...', '...XXXX...', '...XXXX...'],
  equilibre: ['..........', 'XX......XX', 'XXXX..XXXX', 'XXXXXXXXXX', 'XXXXXXXXXX', 'XXXX..XXXX', 'XX......XX', '..........'],
  defensif: ['XXXXXXXXXX', 'XXXXXXXXXX', 'XXXXXXXXXX', 'XXXXXXXXXX', '.XXXXXXXX.', '..XXXXXX..', '...XXXX...', '....XX....'],
};
// mini terrain d'une formation (points des joueurs)
function miniTerrain(f) {
  const n = FORMATIONS[f], W = 24, H = 32;
  let s = `<svg viewBox="0 0 ${W} ${H}" width="34" height="44" shape-rendering="crispEdges" aria-hidden="true"><rect width="${W}" height="${H}" class="mtf"/><rect x="1" y="${H / 2}" width="${W - 2}" height="1" fill="#ffffff50"/>`;
  [[n.ATT, 4], [n.MIL, 12], [n.DEF, 20], [n.GB, 27]].forEach(([c, y]) => { for (let k = 0; k < c; k++) s += `<rect x="${Math.round((k + 1) * W / (c + 1)) - 1}" y="${y}" width="2" height="2" fill="#f4ecd8"/>`; });
  return s + '</svg>';
}
// cycle des styles en pentagone : chaque style bat les deux suivants
function cycleSvg(moi, adv) {
  const cx = 180, cy = 120, R = 94, w = 78, P = CYCLE.map((s, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / 5; return [cx + R * Math.cos(a), cy + R * Math.sin(a)]; });
  const court = { possession: 'Possession', bloc: 'Bloc bas', direct: 'Direct', contre: 'Contre', pressing: 'Pressing' };
  let s = '<svg class="tqcyc" viewBox="0 0 360 236" preserveAspectRatio="xMidYMid meet" aria-hidden="true">';
  for (let i = 0; i < 5; i++) {
    const [x1, y1] = P[i], [x2, y2] = P[(i + 1) % 5], L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L;
    const t = Math.min(w / 2 / Math.max(Math.abs(ux), 1e-3), 13 / Math.max(Math.abs(uy), 1e-3)) + 5;
    const a = [x1 + ux * t, y1 + uy * t], b = [x2 - ux * t, y2 - uy * t], px = -uy, py = ux;
    s += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0] - ux * 6}" y2="${b[1] - uy * 6}" stroke="#a9b0a6" stroke-width="3"/>`;
    s += `<polygon fill="#a9b0a6" points="${b[0] + ux * 2},${b[1] + uy * 2} ${b[0] - ux * 9 + px * 6},${b[1] - uy * 9 + py * 6} ${b[0] - ux * 9 - px * 6},${b[1] - uy * 9 - py * 6}"/>`;
  }
  CYCLE.forEach((st, i) => {
    const [x, y] = P[i], on = st === moi;
    s += `<rect x="${x - w / 2}" y="${y - 13}" width="${w}" height="26" fill="${on ? '#d8b040' : STYLES[st].couleur}"/>`;
    s += `<text x="${x}" y="${y + 5}" text-anchor="middle" font-size="14" fill="${on ? '#17171c' : '#fff'}">${court[st]}</text>`;
    if (st === adv) s += `<text x="${x}" y="${y - 18}" text-anchor="middle" font-size="11" fill="#e39a8c">EUX</text>`;
    if (on) s += `<text x="${x}" y="${y + 28}" text-anchor="middle" font-size="11" fill="#d8b040">TOI</text>`;
  });
  return s + `<text x="${cx}" y="${cy + 2}" text-anchor="middle" font-size="11" fill="#a9b0a6">chaque style</text><text x="${cx}" y="${cy + 16}" text-anchor="middle" font-size="11" fill="#a9b0a6">bat les 2 suivants</text></svg>`;
}

export async function ecranTactique({ titre = 'Tactique', bouton = null, adversaire = null } = {}) {
  const G = C.G, club = monClub(G), t = G.moi;
  let sel = null, onglet = 0;
  const pm = adversaire || prochainMatch(G), connu = adversaire ? true : styleConnu(G), adv = connu ? pm.club.style : null;   // adversaire : match amical
  const par = Object.fromEntries(club.joueurs.map(j => [j.id, j]));
  const grp = x => t.onze.some(o => o.id === x) ? 'tit' : t.banc.includes(x) ? 'banc' : 'nc';
  const echanger = (a, b) => {
    const ga = grp(a), gb = grp(b);
    const place = (x, g, y) => { if (g === 'tit') t.onze.find(o => o.id === x).id = y; else if (g === 'banc') t.banc[t.banc.indexOf(x)] = y; };
    if (ga === 'tit' && gb === 'tit') { const A = t.onze.find(o => o.id === a), B = t.onze.find(o => o.id === b); [A.id, B.id] = [B.id, A.id]; }
    else if (ga === gb) return false;
    else { place(a, ga, b); place(b, gb, a); }
    return true;
  };
  const pion = o => {
    const j = par[o.id], hors = o.poste !== j.poste, nv = Math.round(niveauAuPoste(j, o.poste));
    return `<button class="tqpn${sel === j.id ? ' sel' : ''}${hors ? ' hors' : ''}" data-id="${j.id}"><span class="tqmj">${pixels(MAILLOT, 34, 31)}<i>${j.num}</i></span>`
      + `<b>${esc(j.nom)}</b><small><span class="tqfo" style="background:${formeCouleur(j.forme)}"></span>${nv}${hors ? ` <em>${j.poste}</em>` : ''} ${moralIcone(j.moral)}</small></button>`;
  };
  const puce = j => `<button class="tqch${sel === j.id ? ' sel' : ''}" data-id="${j.id}"><span class="po ${j.poste}">${j.poste}</span><b>${esc(j.nom)}</b><em>${j.niveau}</em></button>`;
  const draw = () => {
    t.banc = bancAuto(club.joueurs, t.onze, t.banc || []);
    t.orientation = t.orientation || 'equilibre';
    const conv = new Set([...t.onze.map(o => o.id), ...t.banc]), tri = (a, b) => POSTE_ORDRE[a.poste] - POSTE_ORDRE[b.poste] || b.niveau - a.niveau;
    const banc = t.banc.map(id => par[id]).sort(tri), nc = club.joueurs.filter(j => !conv.has(j.id)).sort(tri);
    const sd = side(G, G.me), coh = Object.fromEntries(CYCLE.map(s => [s, coherence(sd, s)])), meilleur = CYCLE.reduce((m, s) => coh[s] > coh[m] ? s : m, CYCLE[0]);
    const st = statsEquipe(sd), dejaEcarte = nc.some(j => j.nonConvoque === G.semaine - 1);
    // --- onglet 1 : dispositif
    const p1 = `<div class="tqlab">Formation</div>
      <div class="tqforms">${Object.keys(FORMATIONS).map(f => `<button class="tqfo-b${t.formation === f ? ' on' : ''}" data-f="${f}">${miniTerrain(f)}<b>${f}</b></button>`).join('')}</div>
      ${sel ? `<div class="tqcons"><span><b>${esc(par[sel].nom)}</b> choisi : touche qui prend sa place</span><button id="tFiche">Fiche</button><button id="tAnn">Annuler</button></div>`
        : '<div class="tqcons calme"><span>Touche un joueur, puis celui qui prend sa place</span><button id="tAuto">Onze auto</button></div>'}
      <div class="tqpitch">${POSTES_LIGNES.map(po => `<div class="tqtl">${t.onze.filter(o => o.poste === po).map(pion).join('')}</div>`).join('')}</div>
      <div class="tqlab">Remplaçants <small>${NB_REMPLACANTS}</small></div>
      <div class="tqchips c3">${banc.map(puce).join('')}</div>
      <div class="tqlab">Non convoqués <small>${dejaEcarte ? '<span class="bad">un joueur déjà écarté la semaine dernière</span>' : 'leur moral baissera'}</small></div>
      <div class="tqchips c2 dim">${nc.map(puce).join('')}</div>`;
    // --- onglet 2 : style de jeu
    const p2 = `<div class="tqcycw">${cycleSvg(t.style, adv)}</div>
      ${CYCLE.map(s => {
        const d = adv ? duel(s, adv) : null, vs = d == null ? ['', '?'] : d > 0 ? ['ok', 'fort'] : d < 0 ? ['ko', 'faible'] : ['', 'égal'];
        return `<button class="tqsc${t.style === s ? ' on' : ''}" data-s="${s}"><span class="tqpa" style="background:${STYLES[s].couleur}"></span><span class="tx"><b>${STYLES[s].nom}${s === meilleur ? ' <span class="tqstar">★</span>' : ''}</b><small>${STYLES[s].desc}</small></span>`
          + `<span class="tqmt"><small>maîtrise</small><b>${Math.round(club.maitrise[s])}</b></span><span class="tqvs ${vs[0]}">${vs[1]}</span></button>`;
      }).join('')}
      <p class="tqnote">★ le style qui va le mieux à tes titulaires${adv ? '' : ' · ? : style adverse inconnu (visionne son match au bureau)'}</p>`;
    // --- onglet 3 : état d'esprit, bilan, actions
    const pc = x => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.round(Math.abs(x) * 100)} %`;
    const barre = (nom, k) => `<div class="tqbs"><span>${nom}</span><div class="tqbb"><i style="width:${Math.min(100, st[k])}%"></i></div><b>${st[k]}</b></div>`;
    const dv = adv ? duel(t.style, adv) : null;
    const p3 = `<div class="tqlab">Comment on aborde le match ?</div>
      <div class="tqesp">${Object.entries(ORIENTATIONS).map(([k, o]) => `<button class="${t.orientation === k ? 'on' : ''}" data-or="${k}">${pixels(ICONES_ESPRIT[k], 40, 32)}<b>${o.nom}</b><small>${o.att || o.def ? `Attaque ${pc(o.att)}<br>Défense ${pc(o.def)}` : 'aucun<br>effet'}</small></button>`).join('')}</div>
      <div class="tqlab">Ton équipe</div>
      <div class="tqbilan"><div class="tqrec"><span>${t.formation}</span><span><i class="tqpa s" style="background:${STYLES[t.style].couleur}"></i>${STYLES[t.style].nom}${dv == null ? '' : ` <em class="tqvs ${dv > 0 ? 'ok' : dv < 0 ? 'ko' : ''}">${dv > 0 ? 'fort' : dv < 0 ? 'faible' : 'égal'}</em>`}</span><span>Moral ${MORAL[Math.round(st.moral)].toLowerCase()}</span></div>
        ${barre('Attaque', 'att')}${barre('Défense', 'def')}${barre('Vitesse', 'vit')}</div>
      <div class="tqlab">Tes 4 actions en match <small>maîtrise ${Math.round(club.maitrise[t.style])}</small></div>
      <div class="tqag">${ATTAQUES[t.style].map(a => { const ta = a.fam === 'defense' ? null : talent(sd, a); return `<div><b>${a.fam === 'finition' ? '🎯 ' : ''}${a.nom}</b><small>${FAMILLES[a.fam]} · ${Math.round(100 * a.prec)} %${ta != null ? ` · talent ${Math.round(ta)}` : ''}</small><small class="d">${a.desc}</small></div>`; }).join('')}</div>`;
    const dernier = onglet === 2;
    const html = `<div class="tqhd"><div class="tqadv">${dot(pm.club)}<div><b>${esc(titre)} · ${pm.dom ? 'contre' : 'chez'} ${esc(pm.club.nom)}</b><small>${adv ? `Ils jouent : <em>${STYLES[adv].nom}</em>` : 'Leur style est inconnu'}</small></div>
        <button class="tqx" id="tAide" aria-label="Aide">?</button>${bouton ? '' : '<button class="tqx" id="tFerme" aria-label="Fermer">✕</button>'}</div>
      <div class="tqtabs">${ONGLETS.map((n, i) => `<button class="${onglet === i ? 'on' : ''}" data-o="${i}"><span>${i + 1}</span>${n}</button>`).join('')}</div></div>
      <div class="tqvue"><div class="tqpiste" style="transform:translateX(${-100 * onglet}%)"><div class="tqpage">${p1}</div><div class="tqpage">${p2}</div><div class="tqpage">${p3}</div></div></div>
      <div class="tqft"><div class="tqdots">${ONGLETS.map((_, i) => `<i class="${onglet === i ? 'on' : ''}"></i>`).join('')}</div>
        ${dernier ? `<button class="tqgo" id="tGo">${bouton || 'Valider la tactique'}</button>` : `<button class="tqgo" id="tNext">Suivant : ${ONGLETS[onglet + 1].toLowerCase()} ›</button>`}</div>`;
    const p = openPanel(html, { close: false, cls: 'tq' });
    const redraw = () => draw();
    const aller = i => { if (i < 0 || i > 2 || i === onglet) return; onglet = i; sel = null; sfx.menu(); redraw(); };
    bind(p, '[data-o]', el => aller(+el.dataset.o));
    bind(p, '[data-s]', el => { t.style = el.dataset.s; sfx.menu(); redraw(); });
    bind(p, '[data-or]', el => { t.orientation = el.dataset.or; sfx.menu(); redraw(); });
    bind(p, '[data-f]', el => { t.formation = el.dataset.f; t.onze = onzeAuto(club.joueurs, t.formation); t.banc = bancAuto(club.joueurs, t.onze, t.banc); sel = null; sfx.menu(); redraw(); });
    const au = p.querySelector('#tAuto'); if (au) tap(au, () => { t.onze = onzeAuto(club.joueurs, t.formation); t.banc = bancAuto(club.joueurs, t.onze); sel = null; sfx.menu(); redraw(); });
    bind(p, '.tqpn, .tqch', el => {
      const id = el.dataset.id;
      if (!sel || sel === id) { sel = sel === id ? null : id; sfx.menu(); redraw(); return; }
      if (!echanger(sel, id)) { toast('Échange impossible entre ces deux joueurs.'); return; }
      sel = null; sfx.menu(); redraw();
    });
    const fi = p.querySelector('#tFiche'); if (fi) tap(fi, () => ficheJoueur(sel));
    const ann = p.querySelector('#tAnn'); if (ann) tap(ann, () => { sel = null; sfx.menu(); redraw(); });
    const fe = p.querySelector('#tFerme'); if (fe) tap(fe, () => { sfx.menu(); closePanel(); });
    tap(p.querySelector('#tAide'), async () => {
      openPanel(`<h3>La tactique en 3 étapes</h3><p><b>1 Dispositif</b> : la formation, puis qui joue. Touche un joueur, puis celui qui prend sa place (titulaire, remplaçant ou non convoqué).</p>
        <p><b>2 Style de jeu</b> : chaque style bat les deux suivants. « fort » / « faible » : contre le style de l'adversaire, s'il est connu (visionne son dernier match au bureau). ★ : le style qui va le mieux à tes titulaires. La maîtrise, travaillée à l'entraînement, renforce ses actions.</p>
        <p><b>3 État d'esprit</b> : offensif, Attaque +6 % et Défense −6 % ; défensif, l'inverse. La formation et le moral jouent aussi.</p>`, { top: true });
      await whenClosed(true);
    });
    const nx = p.querySelector('#tNext'); if (nx) tap(nx, () => aller(onglet + 1));
    const go = p.querySelector('#tGo'); if (go) tap(go, () => { sfx.menu(); closePanel(); });
    // glisser à gauche / à droite pour changer d'onglet
    const vue = p.querySelector('.tqvue'), piste = p.querySelector('.tqpiste');
    let d0 = null;
    vue.addEventListener('pointerdown', e => { d0 = { x: e.clientX, y: e.clientY, h: null }; });
    vue.addEventListener('pointermove', e => {
      if (!d0) return;
      const dx = e.clientX - d0.x, dy = e.clientY - d0.y;
      if (d0.h == null && Math.hypot(dx, dy) > 10) d0.h = Math.abs(dx) > Math.abs(dy);
      if (d0.h) { piste.style.transition = 'none'; piste.style.transform = `translateX(calc(${-100 * onglet}% + ${dx}px))`; }
    });
    const fin = e => {
      if (!d0) return;
      const dx = e.clientX - d0.x, h = d0.h; d0 = null;
      piste.style.transition = ''; piste.style.transform = `translateX(${-100 * onglet}%)`;
      if (h && Math.abs(dx) > 50) aller(onglet + (dx < 0 ? 1 : -1));
    };
    vue.addEventListener('pointerup', fin); vue.addEventListener('pointercancel', fin);
  };
  draw();
  await whenClosed();
}
const fmt = x => `<span class="${x > 0.001 ? 'good' : x < -0.001 ? 'bad' : 'muted'}">${x >= 0 ? '+' : ''}${Math.round(x * 100)} %</span>`;

// ------------------------------------------------------------------ classement et calendrier
export function ecranClassement(onglet = 'cl') {
  const G = C.G, S = G.S, cl = classement(S), sc = scenario(G);
  const zone = sc.echec?.max || 1;
  const tab = `<div class="seg" style="margin-bottom:8px"><button data-o="cl" class="${onglet === 'cl' ? 'on' : ''}">Classement</button><button data-o="cal" class="${onglet === 'cal' ? 'on' : ''}">Calendrier</button></div>`;
  let body;
  if (onglet === 'cl') {
    body = `<table class="tbl"><tr><th>#</th><th>Club</th><th>J</th><th>G-N-P</th><th>Diff</th><th>Pts</th></tr>${cl.map((r, k) => `<tr class="${r.i === G.me ? 'me' : ''}${k === zone - 1 ? ' zcut' : ''}"><td>${k + 1}</td><td>${dot(S.clubs[r.i])} ${esc(r.nom)}</td><td>${r.j}</td><td>${r.g}-${r.n}-${r.p}</td><td>${r.bp - r.bc > 0 ? '+' : ''}${r.bp - r.bc}</td><td><b>${r.pts}</b></td></tr>`).join('')}</table>
      <p class="muted" style="font-size:13px">Objectif : ${sc.objectif}</p>`;
  } else {
    body = S.cal.map((j, w) => {
      const m = j.find(([a, b]) => a === G.me || b === G.me), dom = m[0] === G.me, adv = S.clubs[dom ? m[1] : m[0]];
      const r = S.resultats[w]?.find(x => x.d === m[0] && x.e === m[1]);
      let sc = '';
      if (r) { const a = dom ? r.bd : r.be, b = dom ? r.be : r.bd; sc = `<b class="${a > b ? 'good' : a < b ? 'bad' : ''}">${a}-${b}</b>`; }
      return `<div class="pl${w === G.semaine ? ' sel' : ''}" style="cursor:default"><span style="width:28px" class="muted">J${w + 1}</span><span class="nm">${dom ? '' : '@ '}${dot(adv)} ${esc(adv.nom)}</span>${sc}</div>`;
    }).join('');
  }
  const p = openPanel(`<h3>Championnat</h3>${tab}${body}`, { keep: true });
  bind(p, '[data-o]', el => ecranClassement(el.dataset.o));
}

// ------------------------------------------------------------------ scouting (bureau du coach)
export function rapportScouting(G) {
  const pm = prochainMatch(G), c = pm.club, s = c.style;
  const top = c.joueurs.slice().sort((a, b) => b.niveau - a.niveau)[0];
  const niv = Math.round(c.joueurs.reduce((x, j) => x + j.niveau, 0) / c.joueurs.length);
  return [
    `Tu passes la vidéo de leur dernier match. ${esc(c.nom)} joue en <b>${STYLES[s].nom}</b> (${c.formation}).`,
    `${STYLES[s].desc} Ils sont <span class="bad">faibles contre ${batteurs(s).map(x => STYLES[x].nom).join(' et ')}</span>, et <span class="good">forts contre ${battus(s).map(x => STYLES[x].nom).join(' et ')}</span>.`,
    `Niveau moyen de l'effectif : environ <b>${niv}</b>. Joueur clé : ${esc(top.prenom)} ${esc(top.nom)} (${top.poste}, ${top.niveau}).${c.adapte ? ' Leur coach a l\'habitude de changer de plan à la mi-temps.' : ''}`,
  ];
}
