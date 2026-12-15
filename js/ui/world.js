// Le complexe sportif vu de dessus : terrain, vestiaire, bureaux, parking.
// Déplacement au toucher (chemin le plus court) ou aux flèches, bouton A pour interagir (repris de Brumes).
import { C, $ } from '../ctx.js';
import { drawPerson, lookJoueur } from './art.js';
import { lookCoach } from './coach.js';
import { sfx } from '../audio.js';
import { advance, dialogOpen } from './dialogue.js';

// Légende : T arbre, . herbe, P pelouse, W mur, K casiers, v carrelage, B banc, f couloir, o parquet,
// D porte, Y tableau tactique, E écran vidéo, A vitrine, X bureau, h plante, L tableau d'affichage,
// = allée, p parking, c voiture, Q portail, S panneau, G but
export const CARTE = [
  'TTTTTTTTTTTTTTT',
  'T.....GGG.....T',
  'T.PPPPPPPPPPP.T',
  'T.PPPPPPPPPPP.T',
  'T.PPPPPPPPPPP.T',
  'T.PPPPPPPPPPP.T',
  'T.PPPPPPPPPPP.T',
  'T.PPPPPPPPPPP.T',
  'T.PPPPPPPPPPP.T',
  'T.............T',
  'T..S...=......T',
  'WWWWWWWDWWWWWWW',
  'WKKKKKWffWYoEAW',
  'WvvvvvWffWooooW',
  'WvBBBvDffDooXoW',
  'WvvvvvWffWooooW',
  'WvBBBvWffLWWWWW',
  'WvvvvvWffWhoooW',
  'WWWWWWWffDooooW',
  'WWWWWWWffWoXXoW',
  'WWWWWWWffWooooW',
  'WWWWWWWDWWWWWWW',
  'Tcpcp..=..pcpcT',
  'TTTTTTTQTTTTTTT',
];
export const DEPART = { x: 7, y: 22, dir: 'up' };
// carte affichée : le complexe, ou une autre salle (le vestiaire du jour de match, js/ui/vestiaire.js)
let carte = CARTE, H = CARTE.length, Wd = CARTE[0].length, etiquettes = [];
export const estComplexe = () => carte === CARTE;
// change de salle ; etiq = [{ x, y, txt }] : petits textes peints sur les tuiles (noms sur les casiers)
export function changerCarte(c = CARTE, etiq = []) { carte = c; H = c.length; Wd = c[0].length; etiquettes = etiq; tiles = null; focus = null; glisse = false; }
const WALK = new Set(['.', 'P', 'v', 'f', 'o', 'D', '=', 'p']);
const OBJ = new Set(['Y', 'E', 'A', 'L', 'Q', 'S', 'X']);
const ZONES = [
  { nom: 'Terrain d\'entraînement', test: (x, y) => y <= 10 },
  { nom: 'Vestiaire', test: (x, y) => y >= 12 && y <= 17 && x <= 5 },
  { nom: 'Bureau du coach', test: (x, y) => y >= 12 && y <= 15 && x >= 10 },
  { nom: 'Bureau du président', test: (x, y) => y >= 17 && y <= 20 && x >= 10 },
  { nom: 'Parking', test: (x, y) => y >= 22 },
];

const cv = $('cv'), ctx = cv.getContext('2d');
let T = 40, VW = 0, VH = 0, DPR = 1, tiles = null;
export const P = { x: 0, y: 0, fx: 0, fy: 0, dir: 'up', moving: false, t: 0, from: null };
let path = [], faceTo = null, held = null, tapMark = null, CAM = { x: 0, y: 0 }, zoneCour = '';
export const hooks = { interagir: null, pnj: () => [] };
// personne qui parle : la caméra glisse vers elle, un projecteur et une flèche la désignent
let focus = null, glisse = false, lastR = 0;
export function setFocus(n) { if (n !== focus) { focus = n; glisse = true; } }

export function placer(x, y, dir) { P.x = P.fx = x; P.y = P.fy = y; P.dir = dir || P.dir; P.moving = false; path = []; faceTo = null; held = null; }
function tileAt(x, y) { return x < 0 || y < 0 || x >= Wd || y >= H ? null : carte[y][x]; }
function pnjAt(x, y) { return hooks.pnj().find(n => n.x === x && n.y === y); }
function walkable(x, y) { const t = tileAt(x, y); return !!t && WALK.has(t) && !pnjAt(x, y); }

// ------------------------------------------------------------------ tuiles
function rnd(x, y, k) { const s = Math.sin(x * 12.9898 + y * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); }
function herbe(c, x, y, s, base = '#4f7040') {
  c.fillStyle = base; c.fillRect(0, 0, s, s);
  c.fillStyle = 'rgba(20,40,10,.22)'; for (let i = 0; i < 4; i++) c.fillRect(rnd(x, y, i) * s * 0.9, rnd(x, y, i + 5) * s * 0.9, s * 0.05, s * 0.1);
  c.fillStyle = 'rgba(200,220,140,.12)'; for (let i = 0; i < 2; i++) c.fillRect(rnd(x, y, i + 9) * s * 0.9, rnd(x, y, i + 12) * s * 0.9, s * 0.04, s * 0.08);
}
function sol(c, s, a, b, n = 2) { for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { c.fillStyle = (i + j) % 2 ? a : b; c.fillRect(i * s / n, j * s / n, s / n, s / n); } }
function parquet(c, x, y, s) {
  c.fillStyle = '#8a6a44'; c.fillRect(0, 0, s, s); c.strokeStyle = 'rgba(40,24,10,.35)'; c.lineWidth = s * 0.03;
  for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(0, s * i / 4); c.lineTo(s, s * i / 4); c.stroke(); }
  for (let i = 0; i < 4; i++) { const xx = ((i * 0.37 + rnd(x, y, i)) % 1) * s; c.beginPath(); c.moveTo(xx, s * i / 4); c.lineTo(xx, s * (i + 1) / 4); c.stroke(); }
}
function drawTile(c, ch, x, y, s) {
  switch (ch) {
    case '.': herbe(c, x, y, s); break;
    case 'P': c.fillStyle = (y % 2) ? '#4c8a3e' : '#559646'; c.fillRect(0, 0, s, s); c.fillStyle = 'rgba(255,255,255,.04)'; c.fillRect(rnd(x, y, 1) * s, rnd(x, y, 2) * s, s * 0.06, s * 0.06); break;
    case 'G': herbe(c, x, y, s); c.fillStyle = 'rgba(255,255,255,.22)'; for (let i = 0; i < 5; i++) { c.fillRect(0, s * (0.35 + i * 0.12), s, s * 0.02); c.fillRect(s * i / 5, s * 0.35, s * 0.02, s * 0.6); }
      c.fillStyle = '#f4f4f0'; c.fillRect(0, s * 0.85, s, s * 0.1); if (x === 6) c.fillRect(0, s * 0.3, s * 0.1, s * 0.65); if (x === 8) c.fillRect(s * 0.9, s * 0.3, s * 0.1, s * 0.65); break;
    case 'T': herbe(c, x, y, s, '#3e5a34'); c.fillStyle = '#3a2c22'; c.fillRect(s * 0.42, s * 0.58, s * 0.16, s * 0.36);
      c.fillStyle = '#25432a'; c.beginPath(); c.arc(s * 0.5, s * 0.42, s * 0.44, 0, 7); c.fill();
      c.fillStyle = '#2f5634'; c.beginPath(); c.arc(s * 0.4, s * 0.34, s * 0.24, 0, 7); c.fill(); break;
    case 'W': // mur vu de dessus : sombre, bien distinct des sols clairs
      c.fillStyle = '#3d3630'; c.fillRect(0, 0, s, s); c.fillStyle = '#4c443c'; c.fillRect(s * 0.08, s * 0.08, s * 0.84, s * 0.84);
      c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = s * 0.03; for (let i = 1; i < 3; i++) { c.beginPath(); c.moveTo(s * 0.08, s * i / 3); c.lineTo(s * 0.92, s * i / 3); c.stroke(); } break;
    case 'v': sol(c, s, '#c8ccc8', '#b4bab6'); break;
    case 'f': sol(c, s, '#a29a8a', '#968e7e', 1); c.fillStyle = 'rgba(0,0,0,.06)'; c.fillRect(0, s * 0.48, s, s * 0.04); break;
    case 'o': parquet(c, x, y, s); break;
    case 'D': sol(c, s, '#b08a5a', '#b08a5a', 1); c.fillStyle = 'rgba(60,40,20,.35)'; for (let i = 1; i < 4; i++) c.fillRect(0, s * i / 4, s, s * 0.03); break;
    case 'K': sol(c, s, '#c8ccc8', '#b4bab6'); c.fillStyle = '#3a5a7a'; c.fillRect(s * 0.05, 0, s * 0.9, s * 0.7); c.strokeStyle = '#1a2a3a'; c.lineWidth = s * 0.04; c.strokeRect(s * 0.05, 0, s * 0.9, s * 0.7);
      c.fillStyle = '#c8c8c8'; c.fillRect(s * 0.7, s * 0.3, s * 0.08, s * 0.12); for (let i = 0; i < 3; i++) c.fillRect(s * 0.2, s * (0.1 + i * 0.06), s * 0.3, s * 0.02); break;
    case 'B': sol(c, s, '#c8ccc8', '#b4bab6'); c.fillStyle = '#8a6a44'; c.fillRect(0, s * 0.3, s, s * 0.4); c.strokeStyle = '#4a3420'; c.lineWidth = s * 0.04; c.strokeRect(0, s * 0.3, s, s * 0.4);
      if ((x + y) % 2) { c.fillStyle = '#e8e8e0'; c.fillRect(s * 0.2, s * 0.36, s * 0.4, s * 0.16); } break;
    case 'Y': parquet(c, x, y, s); c.fillStyle = '#e8ece8'; c.fillRect(s * 0.06, 0, s * 0.88, s * 0.62); c.strokeStyle = '#2a2a2a'; c.lineWidth = s * 0.05; c.strokeRect(s * 0.06, 0, s * 0.88, s * 0.62);
      c.fillStyle = '#2a7a3a'; c.fillRect(s * 0.14, s * 0.06, s * 0.72, s * 0.48); c.fillStyle = '#e04a3a'; c.beginPath(); c.arc(s * 0.35, s * 0.25, s * 0.05, 0, 7); c.fill(); c.fillStyle = '#3a6ae0'; c.beginPath(); c.arc(s * 0.62, s * 0.38, s * 0.05, 0, 7); c.fill();
      c.strokeStyle = '#fff'; c.lineWidth = s * 0.025; c.beginPath(); c.moveTo(s * 0.38, s * 0.28); c.quadraticCurveTo(s * 0.55, s * 0.18, s * 0.6, s * 0.34); c.stroke(); break;
    case 'E': parquet(c, x, y, s); c.fillStyle = '#1a1a20'; c.fillRect(s * 0.06, s * 0.02, s * 0.88, s * 0.56); c.fillStyle = '#2a6a8a'; c.fillRect(s * 0.12, s * 0.08, s * 0.76, s * 0.44);
      c.fillStyle = '#3a8a4a'; c.fillRect(s * 0.12, s * 0.3, s * 0.76, s * 0.22); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(s * 0.44, s * 0.18); c.lineTo(s * 0.58, s * 0.26); c.lineTo(s * 0.44, s * 0.34); c.fill(); break;
    case 'A': parquet(c, x, y, s); c.fillStyle = '#5a3a24'; c.fillRect(s * 0.08, 0, s * 0.84, s * 0.7); c.fillStyle = 'rgba(200,230,255,.25)'; c.fillRect(s * 0.14, s * 0.05, s * 0.72, s * 0.6);
      c.fillStyle = '#d8b040'; c.fillRect(s * 0.25, s * 0.3, s * 0.14, s * 0.25); c.beginPath(); c.arc(s * 0.32, s * 0.25, s * 0.09, 0, 7); c.fill(); c.fillRect(s * 0.55, s * 0.38, s * 0.18, s * 0.17); break;
    case 'X': parquet(c, x, y, s); c.fillStyle = '#5a3e26'; c.fillRect(0, s * 0.18, s, s * 0.6); c.strokeStyle = '#2a1a10'; c.lineWidth = s * 0.04; c.strokeRect(0, s * 0.18, s, s * 0.6);
      c.fillStyle = '#f0ece0'; c.fillRect(s * 0.2, s * 0.3, s * 0.3, s * 0.22); c.fillStyle = '#333'; c.fillRect(s * 0.6, s * 0.28, s * 0.22, s * 0.14); break;
    case 'h': parquet(c, x, y, s); c.fillStyle = '#7a4a2a'; c.fillRect(s * 0.32, s * 0.55, s * 0.36, s * 0.36); c.fillStyle = '#3a7a3a'; for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(s * (0.3 + i * 0.1), s * 0.38, s * 0.08, s * 0.22, (i - 2) * 0.4, 0, 7); c.fill(); } break;
    case 'L': drawTile(c, 'W', x, y, s); c.fillStyle = '#c8a878'; c.fillRect(s * 0.06, s * 0.12, s * 0.88, s * 0.76); c.strokeStyle = '#5a3a24'; c.lineWidth = s * 0.05; c.strokeRect(s * 0.06, s * 0.12, s * 0.88, s * 0.76);
      c.fillStyle = '#fff'; c.fillRect(s * 0.14, s * 0.2, s * 0.32, s * 0.4); c.fillStyle = '#f0e080'; c.fillRect(s * 0.52, s * 0.28, s * 0.3, s * 0.3); c.fillStyle = '#c04040'; c.beginPath(); c.arc(s * 0.3, s * 0.22, s * 0.04, 0, 7); c.fill(); break;
    case '=': c.fillStyle = '#8a7e66'; c.fillRect(0, 0, s, s); c.fillStyle = 'rgba(40,30,20,.2)'; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(rnd(x, y, i) * s, rnd(x, y, i + 3) * s, s * 0.04, 0, 7); c.fill(); } break;
    case 'p': c.fillStyle = '#4a4a50'; c.fillRect(0, 0, s, s); c.fillStyle = '#d8d8d0'; c.fillRect(0, 0, s * 0.05, s); break;
    case 'c': drawTile(c, 'p', x, y, s); { const col = ['#a83a3a', '#3a5aa8', '#d8d8d0', '#2a2a2a'][(x * 7 + y) % 4]; c.fillStyle = col; c.strokeStyle = '#111'; c.lineWidth = s * 0.04;
      c.beginPath(); c.roundRect ? c.roundRect(s * 0.15, s * 0.05, s * 0.7, s * 0.9, s * 0.15) : c.rect(s * 0.15, s * 0.05, s * 0.7, s * 0.9); c.fill(); c.stroke(); c.fillStyle = 'rgba(160,200,230,.7)'; c.fillRect(s * 0.22, s * 0.2, s * 0.56, s * 0.18); c.fillRect(s * 0.22, s * 0.66, s * 0.56, s * 0.12); } break;
    case 'Q': herbe(c, x, y, s); c.fillStyle = '#2a2a2a'; c.fillRect(0, s * 0.3, s * 0.1, s * 0.7); c.fillRect(s * 0.9, s * 0.3, s * 0.1, s * 0.7);
      c.strokeStyle = '#3a3a3a'; c.lineWidth = s * 0.05; for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(s * i / 6, s * 0.35); c.lineTo(s * i / 6, s); c.stroke(); } c.beginPath(); c.moveTo(0, s * 0.4); c.lineTo(s, s * 0.4); c.stroke(); break;
    case 'S': herbe(c, x, y, s); c.fillStyle = '#3e2c20'; c.fillRect(s * 0.45, s * 0.5, s * 0.1, s * 0.44); c.fillStyle = '#e8e0c8'; c.fillRect(s * 0.12, s * 0.18, s * 0.76, s * 0.36);
      c.strokeStyle = '#18161c'; c.lineWidth = s * 0.03; c.strokeRect(s * 0.12, s * 0.18, s * 0.76, s * 0.36); c.fillStyle = '#2a6a3a'; c.fillRect(s * 0.2, s * 0.26, s * 0.6, s * 0.06); c.fillRect(s * 0.2, s * 0.38, s * 0.4, s * 0.06); break;
    default: herbe(c, x, y, s);
  }
}
function buildTiles() {
  const c = document.createElement('canvas'); c.width = Math.ceil(Wd * T * DPR); c.height = Math.ceil(H * T * DPR);
  const x2 = c.getContext('2d'), s = T * DPR;
  for (let y = 0; y < H; y++) for (let x = 0; x < Wd; x++) {
    const t = document.createElement('canvas'); t.width = t.height = Math.ceil(s);
    drawTile(t.getContext('2d'), carte[y][x], x, y, Math.ceil(s)); x2.drawImage(t, Math.round(x * s), Math.round(y * s), Math.ceil(s) + 1, Math.ceil(s) + 1);
  }
  // contour des murs : un trait épais là où un mur touche un sol, pour bien voir par où passer
  const mur = (x, y) => { const t = tileAt(x, y); return t === 'W' || t === 'L'; };
  x2.fillStyle = '#16120f'; const e = Math.max(2, s * 0.09);
  for (let y = 0; y < H; y++) for (let x = 0; x < Wd; x++) {
    if (!mur(x, y)) continue;
    const X = x * s, Y = y * s;
    if (y > 0 && !mur(x, y - 1)) x2.fillRect(X, Y, s, e);
    if (y < H - 1 && !mur(x, y + 1)) { x2.fillRect(X, Y + s - e, s, e); x2.fillStyle = 'rgba(0,0,0,.28)'; x2.fillRect(X, Y + s, s, s * 0.14); x2.fillStyle = '#16120f'; }
    if (x > 0 && !mur(x - 1, y)) x2.fillRect(X, Y, e, s);
    if (x < Wd - 1 && !mur(x + 1, y)) x2.fillRect(X + s - e, Y, e, s);
  }
  // noms sur les casiers (vestiaire du jour de match)
  for (const e of etiquettes) {
    const X = e.x * s + s / 2, Y = e.y * s + s * 0.5, fs = Math.round(s * 0.2);
    x2.font = `bold ${fs}px system-ui,sans-serif`; x2.textAlign = 'center'; x2.textBaseline = 'middle';
    const w = Math.min(s * 0.92, x2.measureText(e.txt).width + s * 0.12);
    x2.fillStyle = '#f0ead8'; x2.fillRect(X - w / 2, Y - fs * 0.7, w, fs * 1.4); x2.fillStyle = '#18161c'; x2.fillText(e.txt, X, Y + 1, s * 0.86);
  }
  if (!estComplexe()) { tiles = c; return; }
  // lignes du terrain d'entraînement
  x2.strokeStyle = 'rgba(255,255,255,.75)'; x2.lineWidth = Math.max(2, s * 0.06);
  x2.strokeRect(2 * s + s * 0.1, 2 * s + s * 0.05, 11 * s - s * 0.2, 7 * s - s * 0.1);
  x2.beginPath(); x2.moveTo(2 * s, 5.5 * s); x2.lineTo(13 * s, 5.5 * s); x2.stroke();
  x2.beginPath(); x2.arc(7.5 * s, 5.5 * s, s * 1.2, 0, 7); x2.stroke();
  x2.strokeRect(5 * s, 2 * s + s * 0.05, 5 * s, s * 1.4); x2.strokeRect(5 * s, 9 * s - s * 1.45, 5 * s, s * 1.4);
  // plots
  for (const [px, py] of [[4, 4], [5, 4], [9, 7], [10, 7], [3, 7], [11, 3]]) { x2.fillStyle = '#f07a2a'; x2.beginPath(); x2.moveTo(px * s + s / 2, py * s + s * 0.3); x2.lineTo(px * s + s * 0.68, py * s + s * 0.7); x2.lineTo(px * s + s * 0.32, py * s + s * 0.7); x2.fill(); }
  tiles = c;
}

export function resize() {
  const w = $('world'); VW = w.clientWidth; VH = w.clientHeight; DPR = window.devicePixelRatio || 1;
  T = Math.max(34, Math.min(58, Math.floor(VW / 9)));
  cv.width = VW * DPR; cv.height = VH * DPR; ctx.setTransform(DPR, 0, 0, DPR, 0, 0); tiles = null;
}
function render(now) {
  if (!tiles) buildTiles();
  const hud = document.querySelector('.hud'), wr = $('world').getBoundingClientRect();
  const padT = hud ? Math.max(0, hud.getBoundingClientRect().bottom - wr.top + 8) : 70;
  const dt = Math.min(0.1, (now - (lastR || now)) / 1000); lastR = now;
  const cible = focus || { x: P.fx, y: P.fy };
  const tx = Wd * T < VW ? (Wd * T - VW) / 2 : Math.max(0, Math.min(Wd * T - VW, cible.x * T + T / 2 - VW / 2));
  const ty = H * T < VH ? (H * T - VH) / 2 : Math.max(-padT, Math.min(H * T - VH, cible.y * T + T / 2 - VH / 2));
  if (glisse) {
    const k = 1 - Math.exp(-dt * 5); CAM.x += (tx - CAM.x) * k; CAM.y += (ty - CAM.y) * k;
    if (!focus && Math.abs(tx - CAM.x) + Math.abs(ty - CAM.y) < 2) glisse = false;
  } else { CAM.x = tx; CAM.y = ty; }
  ctx.fillStyle = '#1a2a1e'; ctx.fillRect(0, 0, VW, VH);
  ctx.drawImage(tiles, 0, 0, tiles.width, tiles.height, Math.round(-CAM.x), Math.round(-CAM.y), Wd * T, H * T);
  if (tapMark && now - tapMark.t < 800) { const a = 1 - (now - tapMark.t) / 800; ctx.strokeStyle = `rgba(216,176,64,${a})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(tapMark.x * T - CAM.x + T / 2, tapMark.y * T - CAM.y + T / 2, T * (0.25 + 0.2 * (1 - a)), 0, 7); ctx.stroke(); }
  // ballon qui rebondit sur le terrain
  if (estComplexe()) { const bx = 7.5 + Math.sin(now / 1300) * 3, by = 5.5 + Math.sin(now / 900) * 1.5;
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(bx * T - CAM.x, by * T - CAM.y - Math.abs(Math.sin(now / 250)) * T * 0.15, T * 0.11, 0, 7); ctx.fill(); ctx.stroke(); }
  const gens = hooks.pnj().map(n => ({ x: n.x, y: n.y, dir: n.dirNow || n.dir, look: n.look, step: 0, bulle: n.bulle }));
  gens.push({ x: P.fx, y: P.fy, dir: P.dir, look: lookCoach(C.G?.coach), step: P.moving ? (Math.floor(P.t * 2) % 2 ? 1 : 2) : 0, moi: true });
  gens.sort((a, b) => a.y - b.y);
  if (focus) {
    // projecteur : le reste du complexe s'assombrit
    const fx = focus.x * T - CAM.x + T / 2, fy = focus.y * T - CAM.y + T * 0.4;
    ctx.save(); ctx.fillStyle = 'rgba(8,12,10,.5)'; ctx.beginPath(); ctx.rect(0, 0, VW, VH); ctx.moveTo(fx + T * 1.15, fy); ctx.arc(fx, fy, T * 1.15, 0, Math.PI * 2, true); ctx.fill('evenodd'); ctx.restore();
    const pul = 0.5 + 0.5 * Math.sin(now / 220);
    ctx.strokeStyle = `rgba(216,176,64,${0.55 + 0.4 * pul})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(fx, focus.y * T - CAM.y + T * 0.92, T * (0.42 + 0.06 * pul), T * 0.16, 0, 0, 7); ctx.stroke();
  }
  for (const p of gens) {
    const sx = p.x * T - CAM.x + T / 2, sy = p.y * T - CAM.y + T * 0.55;
    if (sx < -T || sy < -T || sx > VW + T || sy > VH + T) continue;
    drawPerson(ctx, sx, sy, T * 1.05, p.dir, p.step, p.look);
    if (focus && p.x === focus.x && p.y === focus.y && !p.moi) {
      const ay = sy - T * 1.05 - Math.abs(Math.sin(now / 260)) * T * 0.18;
      ctx.fillStyle = '#d8b040'; ctx.strokeStyle = '#18161c'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sx - T * 0.2, ay - T * 0.22); ctx.lineTo(sx + T * 0.2, ay - T * 0.22); ctx.lineTo(sx, ay + T * 0.06); ctx.closePath(); ctx.fill(); ctx.stroke();
      continue;
    }
    if (p.bulle) { const yy = sy - T * 0.85 + Math.sin(now / 300) * 2; ctx.fillStyle = '#f0e8d8'; ctx.strokeStyle = '#18161c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx + T * 0.3, yy, T * 0.17, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#c8584a'; ctx.font = `bold ${T * 0.26}px serif`; ctx.textAlign = 'center'; ctx.fillText(p.bulle, sx + T * 0.3, yy + T * 0.09); }
  }
  const tk = talkable(); $('bA').classList.toggle('call', !!tk && !C.busy && !P.moving);
}

// ------------------------------------------------------------------ déplacement
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const dirName = (dx, dy) => dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up';
let lastT = performance.now();
export function actif() { return C.G && !document.querySelector('.full.on'); }
function loop(now) {
  const dt = Math.min(50, now - lastT); lastT = now;
  if (actif() && !C.busy) {
    if (P.moving) {
      P.t += dt / 150;
      if (P.t >= 1) { P.moving = false; P.fx = P.x; P.fy = P.y; arrive(); }
      else { P.fx = P.from[0] + (P.x - P.from[0]) * P.t; P.fy = P.from[1] + (P.y - P.from[1]) * P.t; }
    }
    if (!P.moving && !C.busy) {
      let step = null;
      if (path.length) step = path.shift(); else if (held) step = [P.x + held[0], P.y + held[1]];
      if (step) {
        const dx = step[0] - P.x, dy = step[1] - P.y; P.dir = dirName(dx, dy);
        if (walkable(step[0], step[1])) { P.from = [P.x, P.y]; P.x = step[0]; P.y = step[1]; P.moving = true; P.t = 0; }
        else path = [];
      } else if (faceTo) { const dx = faceTo[0] - P.x, dy = faceTo[1] - P.y; if (Math.abs(dx) + Math.abs(dy) === 1) P.dir = dirName(dx, dy); faceTo = null; }
    }
  }
  if (actif() && !document.querySelector('.ov.on')) { try { render(now); } catch (e) { console.error(e); } }
  requestAnimationFrame(loop);
}
export function startLoop() { requestAnimationFrame(loop); }
export function showZone(t) { const z = $('zone'); z.textContent = t; z.classList.add('on'); clearTimeout(showZone.tm); showZone.tm = setTimeout(() => z.classList.remove('on'), 2000); }
function arrive() {
  C.G.x = P.x; C.G.y = P.y; C.G.dir = P.dir;
  if (!estComplexe()) return;
  const z = ZONES.find(z => z.test(P.x, P.y))?.nom || 'Couloir';
  if (z !== zoneCour) { zoneCour = z; if (z !== 'Couloir') showZone(z); }
}
export function zoneActuelle() { return zoneCour; }

function findPath(tx, ty) {
  const goals = new Set(); let face = null;
  if (walkable(tx, ty)) goals.add(tx + ',' + ty);
  else { face = [tx, ty]; for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const x = tx + dx, y = ty + dy; if (walkable(x, y) || (x === P.x && y === P.y)) goals.add(x + ',' + y); } }
  if (!goals.size) return null;
  if (goals.has(P.x + ',' + P.y)) return { steps: [], face };
  const prev = new Map([[P.x + ',' + P.y, null]]), q = [[P.x, P.y]];
  while (q.length) {
    const [x, y] = q.shift();
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
      if (prev.has(k) || !walkable(nx, ny)) continue;
      prev.set(k, x + ',' + y);
      if (goals.has(k)) { const steps = []; let c = k; while (c && c !== P.x + ',' + P.y) { steps.unshift(c.split(',').map(Number)); c = prev.get(c); } return { steps, face }; }
      q.push([nx, ny]);
    }
  }
  return null;
}
export function allerVers(tx, ty) { const r = findPath(tx, ty); if (r) { path = r.steps; faceTo = r.face; } return !!r; }
$('world').addEventListener('pointerdown', e => {
  if (!C.G || !actif()) return;
  if (e.target.closest('button') || e.target.closest('.dlg')) return;
  if (dialogOpen()) { advance(); return; }
  if (C.busy) return;
  const r = cv.getBoundingClientRect();
  const tx = Math.floor((e.clientX - r.left + CAM.x) / T), ty = Math.floor((e.clientY - r.top + CAM.y) / T);
  if (tx < 0 || ty < 0 || tx >= Wd || ty >= H) return;
  const res = findPath(tx, ty);
  tapMark = { x: tx, y: ty, t: performance.now() };
  if (!res) { sfx.bump(); return; }
  path = res.steps; faceTo = res.face; held = null; sfx.step();
  // toucher un PNJ ou un objet déjà en face : on interagit directement
  if (!res.steps.length && res.face && (pnjAt(tx, ty) || OBJ.has(tileAt(tx, ty)))) { P.dir = dirName(tx - P.x, ty - P.y); faceTo = null; interagir(); }
});
const KEYS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
addEventListener('keydown', e => {
  if (!C.G || e.target.closest?.('input, textarea')) return;
  if (KEYS[e.key]) { e.preventDefault(); held = KEYS[e.key]; path = []; }
  if (e.key === ' ' || e.key === 'Enter') { if (document.querySelector('.ov.on') || document.querySelector('.full.on')) return; e.preventDefault(); if (!advance()) interagir(); }
});
addEventListener('keyup', e => { if (KEYS[e.key]) held = null; });
$('bA').addEventListener('pointerdown', e => { e.preventDefault(); $('bA').classList.add('press'); if (!advance()) interagir(); });
['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => $('bA').addEventListener(ev, () => $('bA').classList.remove('press')));

function facing() { const [dx, dy] = DIRS[P.dir]; return [P.x + dx, P.y + dy]; }
function talkable() { if (!C.G) return null; const [fx, fy] = facing(); return pnjAt(fx, fy) || OBJ.has(tileAt(fx, fy)) ? [fx, fy] : null; }
async function interagir() {
  if (C.busy || P.moving || !actif()) return;
  const [fx, fy] = facing(), n = pnjAt(fx, fy), t = tileAt(fx, fy);
  if (!n && !OBJ.has(t)) return;
  C.busy = true;
  try {
    if (n) { n.dirNow = { up: 'down', down: 'up', left: 'right', right: 'left' }[P.dir]; await hooks.interagir({ pnj: n }); n.dirNow = null; }
    else await hooks.interagir({ objet: t, x: fx, y: fy });
  } finally { C.busy = false; }
}
export { lookJoueur };
