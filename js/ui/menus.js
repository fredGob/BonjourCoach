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
// Écran tactique, sur une seule page : en haut le style, la formation et l'orientation, puis le onze sur le terrain,
// puis les attaques que donne ce style ; le banc et les non convoqués en bas.
// Toucher un joueur ouvre sa fiche. Appui long : on le prend pour l'échanger (puis on touche l'autre joueur).
const APPUI_LONG = 450;
function appuiLong(el, court, long) {
  let tm = null, depart = null, fait = false;
  const pos = e => ({ x: e.clientX, y: e.clientY });
  el.addEventListener('contextmenu', e => e.preventDefault());
  el.addEventListener('pointerdown', e => { depart = pos(e); fait = false; clearTimeout(tm); tm = setTimeout(() => { fait = true; tm = null; long(); }, APPUI_LONG); });
  el.addEventListener('pointermove', e => { if (depart && tm && Math.hypot(e.clientX - depart.x, e.clientY - depart.y) > 10) { clearTimeout(tm); tm = null; depart = null; } });
  el.addEventListener('pointercancel', () => { clearTimeout(tm); tm = null; depart = null; });
  el.addEventListener('pointerup', e => {
    if (tm) { clearTimeout(tm); tm = null; if (depart && Math.hypot(e.clientX - depart.x, e.clientY - depart.y) <= 10) court(); }
    depart = null;
  });
  el.addEventListener('click', e => { if (e.detail === 0 && !fait) court(); });   // clavier
}
export async function ecranTactique({ titre = 'Tactique', bouton = null, adversaire = null } = {}) {
  const G = C.G, club = monClub(G), t = G.moi;
  let sel = null;
  const pm = adversaire || prochainMatch(G), connu = adversaire ? true : styleConnu(G), adv = connu ? pm.club.style : null;   // adversaire : match amical
  const par = Object.fromEntries(club.joueurs.map(j => [j.id, j]));
  const nomCourt = j => `${j.prenom[0]}. ${j.nom}`;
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
    return `<button class="pion${sel === j.id ? ' sel' : ''}${hors ? ' hors' : ''}" data-id="${j.id}"><span class="pnum">${j.num}</span><span class="pnom">${esc(nomCourt(j))}</span><span class="pniv">${nv}${hors ? ` <small>(${j.poste})</small>` : ''} <span class="pfo" style="background:${formeCouleur(j.forme)}"></span>${moralIcone(j.moral)}</span></button>`;
  };
  let defile = 0;
  const draw = () => {
    t.banc = bancAuto(club.joueurs, t.onze, t.banc || []);
    const conv = new Set([...t.onze.map(o => o.id), ...t.banc]), tri = (a, b) => POSTE_ORDRE[a.poste] - POSTE_ORDRE[b.poste] || b.niveau - a.niveau;
    const banc = t.banc.map(id => par[id]).sort(tri), nc = club.joueurs.filter(j => !conv.has(j.id)).sort(tri);
    const lignes = ['ATT', 'MIL', 'DEF', 'GB'].map(po => t.onze.filter(o => o.poste === po));
    const sd = side(G, G.me), coh = Object.fromEntries(CYCLE.map(s => [s, coherence(sd, s)])), meilleur = CYCLE.reduce((m, s) => coh[s] > coh[m] ? s : m, CYCLE[0]);
    const html = `<h3>${titre}</h3>
      <div class="tresume">${dot(pm.club)} <div class="tadv">${pm.dom ? 'Contre' : 'Chez'} <b>${esc(pm.club.nom)}</b> · ${adv ? chipStyle(adv) : '<span class="muted">style inconnu</span>'}</div><button class="btn small" id="tAide">?</button></div>
      <div class="sect">Style</div>
      <div class="tstyles">${CYCLE.map(s => {
        const d = adv ? duel(s, adv) : 0;
        return `<button class="tst${t.style === s ? ' on' : ''}" data-s="${s}" style="--c:${STYLES[s].couleur}"><b>${STYLES[s].court}</b><small>${d > 0 ? '<span class="ok">fort</span>' : d < 0 ? '<span class="ko">faible</span>' : '&nbsp;'}${s === meilleur ? ' ★' : ''}</small></button>`;
      }).join('')}</div>
      <div class="trow"><div class="seg">${Object.keys(FORMATIONS).map(f => `<button data-f="${f}" class="${t.formation === f ? 'on' : ''}">${f}</button>`).join('')}</div></div>
      <div class="trow"><div class="seg">${Object.entries(ORIENTATIONS).map(([k, o]) => `<button data-or="${k}" class="${(t.orientation || 'equilibre') === k ? 'on' : ''}">${o.nom}</button>`).join('')}</div></div>
      <div class="terrain">${lignes.map(l => `<div class="tligne">${l.map(pion).join('')}</div>`).join('')}</div>
      <p class="muted tastuce">Touche un joueur pour sa fiche · appui long pour l'échanger · <button class="lien" id="tAuto">onze automatique</button></p>
      <div class="sect">Remplaçants (${NB_REMPLACANTS})</div>
      ${banc.map(j => ligneJoueur(j, { banc: true, sel: sel === j.id })).join('')}
      <div class="sect">Non convoqués (${nc.length}) <small class="muted">· leur moral baissera</small></div>
      ${nc.map(j => ligneJoueur(j, { banc: true, sel: sel === j.id, extra: j.nonConvoque === G.semaine - 1 ? ' · <span class="bad">déjà écarté la semaine dernière</span>' : '' })).join('')}
      <div class="sect">Attaques · ${STYLES[t.style].nom}</div>
      ${carteEquipe(G)}
      ${sel ? `<div class="tsel"><span>Échanger <b>${esc(nomCourt(par[sel]))}</b> : touche l'autre joueur.</span><button class="btn small" id="tAnn">Annuler</button></div>` : ''}
      ${bouton ? `<div class="row"><button class="btn primary" id="tGo">${bouton}</button></div>` : ''}`;
    const p = openPanel(html, { keep: true, close: !bouton });
    p.scrollTop = defile;
    const redraw = () => { defile = p.scrollTop; draw(); };
    bind(p, '[data-s]', el => { t.style = el.dataset.s; sfx.menu(); redraw(); });
    bind(p, '[data-or]', el => { t.orientation = el.dataset.or; sfx.menu(); redraw(); });
    bind(p, '[data-f]', el => { t.formation = el.dataset.f; t.onze = onzeAuto(club.joueurs, t.formation); t.banc = bancAuto(club.joueurs, t.onze, t.banc); sel = null; sfx.menu(); redraw(); });
    tap(p.querySelector('#tAuto'), () => { t.onze = onzeAuto(club.joueurs, t.formation); t.banc = bancAuto(club.joueurs, t.onze); sel = null; sfx.menu(); redraw(); });
    tap(p.querySelector('#tAide'), async () => {
      openPanel(`<h3>Le style et les attaques</h3><p>Chaque style bat les deux suivants : POS → BLO → DIR → CON → PRE → POS. « fort » / « faible » : contre le style de l'adversaire (s'il est connu : visionne son dernier match au bureau).</p>
        <p>★ : le style qui va le mieux à tes titulaires (leur talent dans ses attaques). La maîtrise, travaillée à l'entraînement, renforce ses attaques.</p>
        <p>Offensif : Attaque +6 %, Défense −6 % ; défensif : l'inverse. La formation et le moral jouent aussi.</p>`, { top: true });
      await whenClosed(true);
    });
    const ann = p.querySelector('#tAnn'); if (ann) tap(ann, () => { sel = null; sfx.menu(); redraw(); });
    p.querySelectorAll('.pion, .pl').forEach(el => appuiLong(el,
      () => {
        const id = el.dataset.id;
        if (!sel) { ficheJoueur(id); return; }
        if (sel === id) { sel = null; sfx.menu(); redraw(); return; }
        if (!echanger(sel, id)) { toast('Échange impossible entre ces deux joueurs.'); return; }
        sel = null; sfx.menu(); redraw();
      },
      () => { sel = el.dataset.id; if (navigator.vibrate) try { navigator.vibrate(30); } catch (_) { /* rien */ } sfx.menu(); redraw(); }));
    const go = p.querySelector('#tGo'); if (go) tap(go, () => { sfx.menu(); closePanel(); });
  };
  draw();
  await whenClosed();
}
// carte de l'équipe : style (son élément), stats tirées de la compo, et ses 4 attaques
const pctB = x => x ? ` <small class="${x > 0 ? 'good' : 'bad'}">${x > 0 ? '+' : ''}${Math.round(100 * x)} %</small>` : '';
export function carteEquipe(G) {
  const sd = side(G, G.me), st = statsEquipe(sd), t = G.moi;
  const barre = (nom, cle) => `<div class="cstat"><span>${nom}</span><div class="cb"><div style="width:${Math.min(100, st[cle])}%"></div></div><b>${st[cle]}</b>${pctB(st.bonus[cle])}</div>`;
  return `<div class="carte">
    <div class="ctete"><span>Maîtrise ${Math.round(monClub(G).maitrise[t.style])} · moral ${MORAL[Math.round(st.moral)].toLowerCase()}</span></div>
    ${barre('Attaque', 'att')}${barre('Défense', 'def')}${barre('Vitesse', 'vit')}
    <div class="catt">${ATTAQUES[t.style].map(a => { const ta = a.fam === 'defense' ? null : talent(sd, a); return `<div><b>${a.fam === 'finition' ? '🎯 ' : ''}${a.nom}</b><small>${FAMILLES[a.fam]} · ${Math.round(100 * a.prec)} %${ta != null ? ` · talent ${Math.round(ta)}` : ''}<br>${a.desc}</small></div>`; }).join('')}</div>
  </div>`;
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
