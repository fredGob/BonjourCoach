// Profil d'entraîneur : prénom, nom, âge, genre et un portrait pixel-art choisi parmi 8 tout faits.
// Le même avatar donne le portrait (écran titre, téléphone) et le personnage qui marche dans le complexe.
import { $, tap, esc } from '../ctx.js';
import { sfx } from '../audio.js';
import { openPanel, closePanel } from './dialogue.js';
import { PEAUX, CHEVEUX, TENUES, PORTRAITS, portraitsDe, avatarHasard, coachHasard, coachParDefaut } from '../engine/coach.js';
export * from '../engine/coach.js';

// ------------------------------------------------------------------ personnage du complexe (vu de dessus)
export function lookCoach(c) {
  const a = (c || coachParDefaut()).avatar, chauve = a.coupe === 'degarnie' || a.coupe === 'rase';
  const t = TENUES[a.tenue], clair = a.tenue === 4;
  return {
    manteau: t, peau: PEAUX[a.peau], cheveux: chauve ? (a.coupe === 'rase' ? mix(CHEVEUX[a.cheveux], PEAUX[a.peau]) : PEAUX[a.peau]) : CHEVEUX[a.cheveux],
    bande: a.habit === 'survet' ? (clair ? '#24384e' : '#d8b040') : a.habit === 'veste' ? '#e8e4dc' : null,
    jambes: a.habit === 'survet' ? t : '#22262e', barbe: a.barbe === 'courte', longs: a.coupe === 'longue',
    casquette: a.casquette ? '#2a2a2a' : null,
  };
}
function mix(h1, h2) {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const a = p(h1), b = p(h2);
  return '#' + a.map((v, i) => Math.round((v + b[i]) / 2).toString(16).padStart(2, '0')).join('');
}
function fonce(h, k = 0.7) { return '#' + [1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join(''); }

// ------------------------------------------------------------------ portrait pixel-art (grille 24 × 24, ombres et reflets)
const eclaire = (h, k = 0.25) => mixk(h, '#ffffff', k);
function mixk(h1, h2, k) {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const a = p(h1), b = p(h2);
  return '#' + a.map((v, i) => Math.round(v * (1 - k) + b[i] * k).toString(16).padStart(2, '0')).join('');
}
function mix2(h1, h2, k = 0.5) { return mixk(h1, h2, k); }
export function dessinePortrait(cv, c) {
  const a = (c || coachParDefaut()).avatar, x = cv.getContext('2d');
  cv.width = 24; cv.height = 24; x.clearRect(0, 0, 24, 24);
  const px = (col, i, j, w = 1, h = 1) => { x.fillStyle = col; x.fillRect(i, j, w, h); };
  const peau = PEAUX[a.peau], ombre = fonce(peau, 0.8), lum = eclaire(peau, 0.18);
  const chev = CHEVEUX[a.cheveux], chevO = fonce(chev, 0.7), chevL = mix2(chev, '#ffffff', 0.28);
  const tenue = TENUES[a.tenue], tO = fonce(tenue, 0.72), tL = mix2(tenue, '#ffffff', 0.18), L = '#16141a';
  // cheveux longs : derrière la tête et sur les épaules
  if (a.coupe === 'longue') { px(L, 5, 6, 14, 14); px(chev, 6, 6, 12, 13); px(chevO, 6, 12, 2, 7); px(chevO, 16, 12, 2, 7); }
  // buste : contour, volume (gauche éclairée, droite dans l'ombre)
  px(L, 4, 18, 16, 6); px(L, 2, 20, 20, 4);
  px(tenue, 5, 19, 14, 5); px(tenue, 3, 21, 18, 3);
  px(tL, 4, 21, 3, 3); px(tL, 6, 19, 2, 2); px(tO, 17, 21, 3, 3); px(tO, 16, 19, 2, 2);
  if (a.habit === 'survet') {
    const liseré = a.tenue === 4 ? '#24384e' : '#f0ece0';
    px(liseré, 4, 21, 1, 3); px(liseré, 19, 21, 1, 3);
    px(tO, 9, 18, 6, 2); px(tenue, 10, 18, 4, 1); px('#d8d0b8', 12, 20, 1, 4); px('#e8e0c8', 12, 20, 1, 1);
  } else if (a.habit === 'doudoune') {
    px(tO, 3, 22, 18, 1); px(tO, 5, 20, 14, 1); px(tL, 5, 21, 4, 1); px(tO, 8, 18, 8, 2); px(tenue, 9, 18, 6, 1); px(tO, 12, 20, 1, 4);
  } else {
    px('#ece8de', 10, 18, 4, 6); px('#c8c4b8', 13, 19, 1, 5); px(tO, 9, 19, 1, 5); px(tO, 14, 19, 1, 5);
    const cr = TENUES[a.tenue === 2 ? 0 : 2]; px(cr, 11, 20, 2, 3); px(fonce(cr, 0.75), 11, 23, 2, 1); px(eclaire(cr), 11, 20, 1, 1);
  }
  // cou
  px(L, 9, 15, 6, 4); px(ombre, 10, 15, 4, 4); px(fonce(peau, 0.7), 10, 16, 4, 1);
  if (a.echarpe) { const e = a.echarpe; px(L, 7, 17, 10, 3); px(e, 8, 17, 8, 2); px(fonce(e, 0.72), 8, 19, 8, 0); px(fonce(e, 0.75), 13, 17, 1, 2); px(L, 13, 19, 3, 4); px(e, 14, 19, 1, 3); px(fonce(e, 0.75), 13, 19, 1, 3); px(eclaire(e, 0.3), 9, 17, 2, 1); }
  if (a.sifflet) { const cd = '#c8c4bc'; px(cd, 9, 18); px(cd, 9, 19); px(cd, 10, 20); px(cd, 15, 18); px(cd, 15, 19); px(cd, 14, 20); px(L, 10, 21, 4, 2); px('#d8dce0', 11, 21, 2, 1); px('#9aa0a8', 11, 22, 2, 1); }
  // tête
  px(L, 7, 4, 10, 1); px(L, 6, 5, 12, 11); px(L, 7, 16, 10, 1); px(L, 5, 9, 14, 4);
  px(peau, 7, 5, 10, 11); px(peau, 6, 10, 1, 2); px(peau, 17, 10, 1, 2);
  px(lum, 8, 6, 3, 2); px(ombre, 16, 6, 1, 9); px(ombre, 17, 11); px(ombre, 7, 15, 10, 1); px(ombre, 8, 14, 1, 1);
  // yeux (blanc + pupille), sourcils, nez, joues, bouche
  px('#f4f0e6', 9, 10, 2, 2); px('#f4f0e6', 13, 10, 2, 2); px(L, 10, 10, 1, 2); px(L, 13, 10, 1, 2);
  px(fonce(chev, 0.85), 8, 8, 3, 1); px(fonce(chev, 0.85), 13, 8, 3, 1);
  px(ombre, 12, 11, 1, 2); px(lum, 11, 11, 1, 1);
  x.globalAlpha = 0.35; px('#e0605a', 8, 13); px('#e0605a', 15, 13); x.globalAlpha = 1;
  px('#7a3a30', 10, 14, 4, 1); px('#7a3a30', 9, 13); px('#7a3a30', 14, 13);
  if (c?.genre === 'f') { px('#b04a4a', 10, 14, 4, 1); px('#d0706a', 11, 14, 2, 1); px(L, 8, 10); px(L, 15, 10); px(L, 9, 9); px(L, 14, 9); }
  // pilosité
  if (a.barbe === 'moustache') { px(chev, 9, 13, 6, 1); px(chevO, 9, 13); px(chevO, 14, 13); }
  if (a.barbe === 'courte') { px(chev, 7, 12, 1, 4); px(chev, 16, 12, 1, 4); px(chev, 8, 14, 2, 2); px(chev, 14, 14, 2, 2); px(chev, 9, 15, 6, 1); px(chev, 9, 13, 6, 1); px(chevO, 16, 12, 1, 4); px('#7a3a30', 10, 14, 4, 1); }
  if (a.barbe === 'bouc') { px(chev, 10, 13, 4, 1); px(chev, 10, 15, 4, 1); px(chev, 11, 16, 2, 1); px(chevO, 12, 16); }
  // coupes
  const haut = () => { px(chev, 7, 4, 10, 2); px(chev, 6, 5, 12, 2); px(chev, 6, 7, 1, 3); px(chev, 17, 7, 1, 3); px(chevO, 15, 5, 3, 2); px(chevL, 8, 4, 3, 1); };
  switch (a.coupe) {
    case 'courte': haut(); px(chev, 8, 7, 3, 1); px(chevO, 17, 7, 1, 3); break;
    case 'rase': px(mix(chev, peau), 7, 4, 10, 2); px(mix(chev, peau), 6, 5, 12, 2); px(fonce(mix(chev, peau), 0.85), 15, 5, 3, 2); break;
    case 'degarnie': px(chev, 6, 7, 1, 4); px(chev, 17, 7, 1, 4); px(chev, 6, 6, 2, 1); px(chev, 16, 6, 2, 1); px(chevO, 17, 8, 1, 3); px(mix(peau, '#ffffff'), 9, 5, 3, 1); break;
    case 'boucles': px(L, 6, 2, 12, 1); px(L, 5, 3, 14, 1); haut(); px(chev, 6, 3, 12, 2); px(chev, 5, 4, 1, 6); px(chev, 18, 4, 1, 6);
      [[7, 3], [10, 2], [13, 3], [16, 4], [8, 6], [12, 6], [15, 6], [5, 8], [18, 7]].forEach(([i, j]) => px(chevO, i, j));
      [[8, 3], [11, 3], [6, 5]].forEach(([i, j]) => px(chevL, i, j)); break;
    case 'longue': haut(); px(chev, 6, 7, 2, 7); px(chev, 16, 7, 2, 7); px(chev, 8, 7, 4, 1); px(chevO, 16, 9, 2, 5); px(chevL, 6, 8, 1, 4); break;
    case 'chignon': px(L, 9, 0, 6, 1); px(L, 8, 1, 8, 3); px(chev, 9, 1, 6, 3); haut(); px(chevO, 11, 2, 2, 1); px(chevL, 9, 1, 2, 1); break;
  }
  if (a.lunettes) {
    const g = '#1a1a22';
    px(g, 8, 9, 3, 1); px(g, 13, 9, 3, 1); px(g, 8, 12, 3, 1); px(g, 13, 12, 3, 1);
    px(g, 7, 10, 1, 2); px(g, 11, 10, 2, 1); px(g, 16, 10, 1, 2); px(g, 11, 10, 1, 2); px(g, 12, 10, 1, 2);
    x.globalAlpha = 0.3; px('#c8e6ff', 8, 10, 3, 2); px('#c8e6ff', 13, 10, 3, 2); x.globalAlpha = 1;
    px('#ffffff', 8, 10); px('#ffffff', 13, 10);
  }
  if (a.casquette) {
    const k = '#2a2a2e';
    px(L, 6, 2, 12, 1); px(k, 6, 3, 12, 4); px(L, 5, 3, 1, 4); px(L, 18, 3, 1, 4); px('#3c3c42', 7, 3, 4, 1);
    px('#d8b040', 11, 4, 2, 2); px(L, 5, 7, 15, 1); px('#3a3a3e', 6, 7, 13, 1);
  }
  return cv;
}
// portrait en image (pour les listes) : cache par avatar
const cache = new Map();
export function portraitURL(c) {
  const k = (c?.genre || '') + JSON.stringify(c?.avatar || null);
  if (!cache.has(k)) cache.set(k, dessinePortrait(document.createElement('canvas'), c).toDataURL());
  return cache.get(k);
}
export const portraitImg = (c, cls = 'pport') => `<img class="${cls}" src="${portraitURL(c)}" alt="">`;

// ------------------------------------------------------------------ écran de création / modification
// renvoie le profil validé, ou null si on revient en arrière
// difficulte : liste { id: { nom, sub } } affichée seulement à la création d'une partie (sans effet une fois la partie lancée)
export function ecranProfil(initial = null, { titre = 'Qui es-tu, coach ?', valider = 'C\'est moi', difficultes = null } = {}) {
  const c = initial && !initial.defaut ? JSON.parse(JSON.stringify(initial)) : coachHasard(initial?.genre);
  delete c.defaut;
  let diff = 'normal';
  if (!PORTRAITS.some(p => p.id === c.avatar.portrait)) c.avatar = avatarHasard(c.genre);
  return new Promise(res => {
    const p = openPanel(`<h3>${titre}</h3>
      <div class="prof">
        <div class="pvue"><canvas id="pCv" class="pgrand"></canvas><small id="pNomPortrait" class="muted"></small></div>
        <div class="pid">
          <label>Prénom<input id="pPrenom" maxlength="16" autocomplete="off" value="${esc(c.prenom)}"></label>
          <label>Nom<input id="pNom" maxlength="18" autocomplete="off" value="${esc(c.nom)}"></label>
          <div class="pligne"><span>Âge</span><div class="pstep"><button data-age="-1" aria-label="Moins">−</button><b id="pAge">${c.age}</b><button data-age="1" aria-label="Plus">+</button></div></div>
          <div class="seg pgenre"><button data-g="h">Homme</button><button data-g="f">Femme</button></div>
        </div>
      </div>
      <div class="sect">Ton portrait</div>
      <div class="pgrille" id="pGrille"></div>
      ${difficultes ? `<div class="sect">Difficulté</div><div class="seg pdiff">${Object.entries(difficultes).map(([id, d]) => `<button data-d="${id}">${esc(d.nom)}</button>`).join('')}</div><p class="muted" id="pDiffSub" style="font-size:13px;margin:4px 0 0"></p>` : ''}
      <div class="row"><button class="btn small" id="pHasard">🎲 Au hasard</button><button class="btn primary" id="pOk">${valider}</button></div>`);
    const cv = p.querySelector('#pCv');
    const grille = () => {
      const g = p.querySelector('#pGrille');
      g.innerHTML = portraitsDe(c.genre).map(pt => `<button class="pchoix${pt.id === c.avatar.portrait ? ' on' : ''}" data-p="${pt.id}" aria-label="${esc(pt.nom)}"><canvas></canvas></button>`).join('');
      g.querySelectorAll('[data-p]').forEach(b => {
        const pt = PORTRAITS.find(x => x.id === b.dataset.p); dessinePortrait(b.querySelector('canvas'), { genre: pt.genre, avatar: pt.avatar });
        tap(b, () => { const pt = PORTRAITS.find(x => x.id === b.dataset.p); c.avatar = { ...pt.avatar, portrait: pt.id }; maj(); });
      });
    };
    const maj = () => {
      sfx.menu(); dessinePortrait(cv, c); grille();
      p.querySelector('#pNomPortrait').textContent = PORTRAITS.find(x => x.id === c.avatar.portrait)?.nom || '';
      p.querySelectorAll('[data-g]').forEach(b => b.classList.toggle('on', b.dataset.g === c.genre));
      p.querySelector('#pAge').textContent = c.age;
      if (difficultes) { p.querySelectorAll('[data-d]').forEach(b => b.classList.toggle('on', b.dataset.d === diff)); p.querySelector('#pDiffSub').textContent = difficultes[diff].sub; }
    };
    const champ = id => p.querySelector(id);
    champ('#pPrenom').addEventListener('input', e => { c.prenom = e.target.value; });
    champ('#pNom').addEventListener('input', e => { c.nom = e.target.value; });
    p.querySelectorAll('[data-age]').forEach(b => tap(b, () => { c.age = Math.max(22, Math.min(75, c.age + +b.dataset.age)); maj(); }));
    p.querySelectorAll('[data-g]').forEach(b => tap(b, () => { if (c.genre !== b.dataset.g) { c.genre = b.dataset.g; c.avatar = avatarHasard(c.genre); } maj(); }));
    p.querySelectorAll('[data-d]').forEach(b => tap(b, () => { diff = b.dataset.d; maj(); }));
    tap(p.querySelector('#pHasard'), () => { Object.assign(c, coachHasard(c.genre)); champ('#pPrenom').value = c.prenom; champ('#pNom').value = c.nom; maj(); });
    tap(p.querySelector('#pOk'), () => {
      c.prenom = nettoie(c.prenom); c.nom = nettoie(c.nom);
      if (!c.prenom || !c.nom) { champ(c.prenom ? '#pNom' : '#pPrenom').classList.add('manque'); champ(c.prenom ? '#pNom' : '#pPrenom').focus(); return; }
      closePanel(); res(difficultes ? { ...c, difficulte: diff } : c);
    });
    const x = p.querySelector('[data-x]'); if (x) tap(x, () => res(null));
    maj();
  });
}
const nettoie = s => String(s || '').replace(/\s+/g, ' ').trim().replace(/^./, m => m.toUpperCase()).slice(0, 18);
