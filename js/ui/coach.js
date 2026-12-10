// Profil d'entraîneur : prénom, nom, âge, genre et avatar pixel-art composé (peau, coupe, barbe, lunettes, casquette, tenue).
// Le même avatar donne le portrait (écran titre, téléphone) et le personnage qui marche dans le complexe.
import { $, tap, esc } from '../ctx.js';
import { sfx } from '../audio.js';
import { openPanel, closePanel } from './dialogue.js';
import { PEAUX, CHEVEUX, TENUES, COUPES, BARBES, HABITS, ORDRE, coachHasard, coachParDefaut } from '../engine/coach.js';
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

// ------------------------------------------------------------------ portrait pixel-art (grille 24 × 24)
export function dessinePortrait(cv, c) {
  const a = (c || coachParDefaut()).avatar, x = cv.getContext('2d');
  cv.width = 24; cv.height = 24; x.clearRect(0, 0, 24, 24);
  const px = (col, i, j, w = 1, h = 1) => { x.fillStyle = col; x.fillRect(i, j, w, h); };
  const peau = PEAUX[a.peau], ombre = fonce(peau, 0.82), chev = CHEVEUX[a.cheveux], tenue = TENUES[a.tenue], L = '#16141a';
  const long = a.coupe === 'longue';
  // cheveux longs : derrière la tête et sur les épaules
  if (long) { px(L, 5, 7, 14, 13); px(chev, 6, 7, 12, 12); }
  // buste
  px(L, 4, 18, 16, 6); px(L, 2, 20, 20, 4);
  px(tenue, 5, 19, 14, 5); px(tenue, 3, 21, 18, 3);
  const sombre = fonce(tenue, 0.75);
  if (a.habit === 'survet') {
    px(a.tenue === 4 ? '#24384e' : '#f0ece0', 4, 21, 1, 3); px(a.tenue === 4 ? '#24384e' : '#f0ece0', 19, 21, 1, 3);
    px(sombre, 9, 18, 6, 2); px('#d8d0b8', 12, 20, 1, 4); // col montant et fermeture éclair
  } else if (a.habit === 'doudoune') {
    px(sombre, 3, 22, 18, 1); px(sombre, 5, 20, 14, 1); px(sombre, 8, 18, 8, 2); px(sombre, 12, 20, 1, 4);
  } else {
    px('#ece8de', 10, 18, 4, 6); px(sombre, 9, 19, 1, 5); px(sombre, 14, 19, 1, 5); px(TENUES[a.tenue === 2 ? 0 : 2], 11, 20, 2, 4);
  }
  // cou, oreilles, tête
  px(L, 9, 15, 6, 4); px(ombre, 10, 15, 4, 4);
  px(L, 7, 4, 10, 1); px(L, 6, 5, 12, 11); px(L, 7, 16, 10, 1); px(L, 5, 9, 14, 4);
  px(peau, 7, 5, 10, 11); px(peau, 8, 16, 8, 0); px(peau, 6, 10, 1, 2); px(peau, 17, 10, 1, 2);
  px(ombre, 7, 15, 10, 1);
  // yeux, sourcils, nez, bouche
  px(L, 9, 10, 1, 2); px(L, 14, 10, 1, 2);
  px(fonce(chev, 0.9), 8, 8, 3, 1); px(fonce(chev, 0.9), 13, 8, 3, 1);
  px(ombre, 11, 11, 2, 2);
  px('#8a4a3a', 10, 14, 4, 1);
  // pilosité
  if (a.barbe === 'moustache') px(chev, 9, 13, 6, 1);
  if (a.barbe === 'courte') { px(chev, 7, 12, 1, 4); px(chev, 16, 12, 1, 4); px(chev, 8, 14, 2, 2); px(chev, 14, 14, 2, 2); px(chev, 9, 15, 6, 1); px(chev, 9, 13, 6, 1); px('#8a4a3a', 10, 14, 4, 1); }
  if (a.barbe === 'bouc') { px(chev, 10, 13, 4, 1); px(chev, 10, 15, 4, 1); px(chev, 11, 16, 2, 1); }
  // coupes
  const haut = () => { px(chev, 7, 4, 10, 2); px(chev, 6, 5, 12, 2); px(chev, 6, 7, 1, 3); px(chev, 17, 7, 1, 3); };
  switch (a.coupe) {
    case 'courte': haut(); px(chev, 8, 7, 3, 1); break;
    case 'rase': px(mix(chev, peau), 7, 4, 10, 2); px(mix(chev, peau), 6, 5, 12, 2); break;
    case 'degarnie': px(chev, 6, 7, 1, 4); px(chev, 17, 7, 1, 4); px(chev, 6, 6, 2, 1); px(chev, 16, 6, 2, 1); px(mix(peau, '#ffffff'), 10, 5, 3, 1); break;
    case 'boucles': px(L, 6, 2, 12, 1); px(L, 5, 3, 14, 1); haut(); px(chev, 6, 3, 12, 2); px(chev, 5, 4, 1, 6); px(chev, 18, 4, 1, 6);
      [[7, 3], [10, 2], [13, 3], [16, 4], [8, 6], [12, 6], [15, 6], [5, 8]].forEach(([i, j]) => px(fonce(chev, 0.75), i, j)); break;
    case 'longue': haut(); px(chev, 6, 7, 2, 7); px(chev, 16, 7, 2, 7); px(chev, 8, 7, 4, 1); break;
    case 'chignon': px(L, 9, 0, 6, 1); px(L, 8, 1, 8, 3); px(chev, 9, 1, 6, 3); haut(); px(fonce(chev, 0.8), 11, 2, 2, 1); break;
  }
  if (a.lunettes) {
    const g = '#1a1a22';
    px(g, 8, 9, 3, 1); px(g, 13, 9, 3, 1); px(g, 8, 12, 3, 1); px(g, 13, 12, 3, 1);
    px(g, 7, 10, 1, 2); px(g, 11, 10, 1, 2); px(g, 12, 10, 1, 2); px(g, 16, 10, 1, 2);
    px('rgba(200,230,255,.35)', 8, 10, 3, 2); px('rgba(200,230,255,.35)', 13, 10, 3, 2);
    px(L, 9, 10, 1, 2); px(L, 14, 10, 1, 2);
  }
  if (a.casquette) {
    const k = '#2a2a2a';
    px(L, 6, 2, 12, 1); px(k, 6, 3, 12, 4); px(L, 5, 3, 1, 4); px(L, 18, 3, 1, 4);
    px('#d8b040', 11, 4, 2, 2); px(L, 5, 7, 15, 1); px('#3a3a3a', 6, 7, 13, 1);
  }
  return cv;
}
// portrait en image (pour les listes) : cache par avatar
const cache = new Map();
export function portraitURL(c) {
  const k = JSON.stringify(c?.avatar || null);
  if (!cache.has(k)) cache.set(k, dessinePortrait(document.createElement('canvas'), c).toDataURL());
  return cache.get(k);
}
export const portraitImg = (c, cls = 'pport') => `<img class="${cls}" src="${portraitURL(c)}" alt="">`;

// ------------------------------------------------------------------ écran de création / modification
// renvoie le profil validé, ou null si on revient en arrière
export function ecranProfil(initial = null, { titre = 'Qui es-tu, coach ?', valider = 'C\'est moi' } = {}) {
  const c = initial && !initial.defaut ? JSON.parse(JSON.stringify(initial)) : (initial ? { ...coachHasard(), avatar: { ...initial.avatar } } : coachHasard());
  delete c.defaut;
  return new Promise(res => {
    const p = openPanel(`<h3>${titre}</h3>
      <div class="prof">
        <div class="pvue"><canvas id="pCv" class="pgrand"></canvas><button class="btn small" id="pHasard">🎲 Au hasard</button></div>
        <div class="pid">
          <label>Prénom<input id="pPrenom" maxlength="16" autocomplete="off" value="${esc(c.prenom)}"></label>
          <label>Nom<input id="pNom" maxlength="18" autocomplete="off" value="${esc(c.nom)}"></label>
          <div class="pligne"><span>Âge</span><div class="pstep"><button data-age="-1" aria-label="Moins">−</button><b id="pAge">${c.age}</b><button data-age="1" aria-label="Plus">+</button></div></div>
          <div class="seg pgenre"><button data-g="h">Homme</button><button data-g="f">Femme</button></div>
        </div>
      </div>
      <div class="sect">Apparence</div>
      <div class="popts" id="pOpts"></div>
      <div class="row"><button class="btn primary" id="pOk">${valider}</button></div>`);
    const cv = p.querySelector('#pCv');
    const opts = () => {
      const a = c.avatar;
      const nuancier = (cle, cols) => `<div class="prow"><span>${{ peau: 'Peau', cheveux: 'Cheveux', tenue: 'Couleur' }[cle]}</span><div class="pnu">${cols.map((col, i) => `<button class="pcol${a[cle] === i ? ' on' : ''}" data-cle="${cle}" data-i="${i}" style="background:${col}" aria-label="${cle} ${i + 1}"></button>`).join('')}</div></div>`;
      const liste = (cle, lib, noms) => `<div class="prow"><span>${lib}</span><div class="pcyc"><button data-cyc="${cle}" data-d="-1" aria-label="Précédent">‹</button><b>${noms[a[cle]]}</b><button data-cyc="${cle}" data-d="1" aria-label="Suivant">›</button></div></div>`;
      const oui = (cle, lib) => `<div class="prow"><span>${lib}</span><div class="seg pmini"><button data-oui="${cle}" data-v="0" class="${a[cle] ? '' : 'on'}">Non</button><button data-oui="${cle}" data-v="1" class="${a[cle] ? 'on' : ''}">Oui</button></div></div>`;
      p.querySelector('#pOpts').innerHTML = nuancier('peau', PEAUX) + liste('coupe', 'Coupe', COUPES) + nuancier('cheveux', CHEVEUX) + liste('barbe', 'Pilosité', BARBES)
        + oui('lunettes', 'Lunettes') + oui('casquette', 'Casquette') + liste('habit', 'Tenue', HABITS) + nuancier('tenue', TENUES);
      p.querySelectorAll('[data-cle]').forEach(b => tap(b, () => { a[b.dataset.cle] = +b.dataset.i; maj(); }));
      p.querySelectorAll('[data-cyc]').forEach(b => tap(b, () => { const k = b.dataset.cyc, l = ORDRE[k]; a[k] = l[(l.indexOf(a[k]) + +b.dataset.d + l.length) % l.length]; maj(); }));
      p.querySelectorAll('[data-oui]').forEach(b => tap(b, () => { a[b.dataset.oui] = b.dataset.v === '1'; maj(); }));
    };
    const maj = () => {
      sfx.menu(); dessinePortrait(cv, c); opts();
      p.querySelectorAll('[data-g]').forEach(b => b.classList.toggle('on', b.dataset.g === c.genre));
      p.querySelector('#pAge').textContent = c.age;
    };
    const champ = id => p.querySelector(id);
    champ('#pPrenom').addEventListener('input', e => { c.prenom = e.target.value; });
    champ('#pNom').addEventListener('input', e => { c.nom = e.target.value; });
    p.querySelectorAll('[data-age]').forEach(b => tap(b, () => { c.age = Math.max(22, Math.min(75, c.age + +b.dataset.age)); maj(); }));
    p.querySelectorAll('[data-g]').forEach(b => tap(b, () => { if (c.genre !== b.dataset.g) { c.genre = b.dataset.g; if (c.genre === 'f') c.avatar.barbe = 'non'; } maj(); }));
    tap(p.querySelector('#pHasard'), () => { const n = coachHasard(c.genre); Object.assign(c, n); champ('#pPrenom').value = c.prenom; champ('#pNom').value = c.nom; maj(); });
    tap(p.querySelector('#pOk'), () => {
      c.prenom = nettoie(c.prenom); c.nom = nettoie(c.nom);
      if (!c.prenom || !c.nom) { champ(c.prenom ? '#pNom' : '#pPrenom').classList.add('manque'); champ(c.prenom ? '#pNom' : '#pPrenom').focus(); return; }
      closePanel(); res(c);
    });
    const x = p.querySelector('[data-x]'); if (x) tap(x, () => res(null));
    maj();
  });
}
const nettoie = s => String(s || '').replace(/\s+/g, ' ').trim().replace(/^./, m => m.toUpperCase()).slice(0, 18);
