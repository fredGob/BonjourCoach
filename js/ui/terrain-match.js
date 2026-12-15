// Terrain du match aux vraies proportions (105 × 68), vu de la tribune latérale en pixel-art : les 22 joueurs en petits bonshommes,
// le numéro du porteur du ballon au-dessus de sa tête. Notre équipe attaque de gauche à droite (dans le code : « vers le haut »). Chaque attaque a sa petite animation (le ballon passe de joueur en joueur),
// une attaque ratée finit chez l'adversaire, un KO finit au fond des filets.
// Coordonnées « terrain » : x de 0 à 68 (gauche → droite), y de 0 (but du haut) à 105 (notre but).
import { joueur } from '../engine/combat.js';

const LARG = 68, LONG = 105;
const LIGNE_Y = { GB: 100, DEF: 87, MIL: 70, ATT: 57 };   // notre équipe au repos (eux : en miroir)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const doux = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

// couleurs d'un club ; si les deux maillots se ressemblent, l'extérieur joue avec sa 2e couleur
function teinte(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
const ecart = (a, b) => { const x = teinte(a), y = teinte(b); return Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2]); };

export function creerTerrain(cv, M, k) {
  const ctx = cv.getContext('2d');
  const T = { M, k, ballon: { x: 34, y: 52.5, h: 0 }, joueurs: [[], []], bloc: [{ dy: 0, sx: 1 }, { dy: 0, sx: 1 }], texte: null, actif: null, filet: 0, vitesse: 1 };
  const coul = [M.sides[0].club, M.sides[1].club].map(c => ({ fond: c.c1, bord: c.c2 }));
  if (ecart(coul[0].fond, coul[1].fond) < 120) coul[1] = { fond: M.sides[1].club.c2, bord: M.sides[1].club.c1 };
  // gardiens en jaune, sauf si l'équipe joue déjà dans une couleur proche (alors en turquoise)
  for (const c of coul) c.gb = ecart(c.fond, '#d8b040') < 160 ? '#5ac8d8' : '#d8b040';
  let W = 0, H = 0, ox = 0, oy = 0, ech = 1;

  // ------------------------------------------------------------------ placement
  // pions rangés par ligne dans l'ordre du onze ; base = position au repos (pour notre sens d'attaque)
  T.placer = () => {
    for (const kk of [0, 1]) {
      const s = M.sides[kk], lignes = { GB: [], DEF: [], MIL: [], ATT: [] };
      for (const o of s.onze) (lignes[o.poste] || lignes.MIL).push(o);
      const anc = new Map(T.joueurs[kk].map(p => [p.id, p]));
      T.joueurs[kk] = [];
      for (const [poste, os] of Object.entries(lignes)) os.forEach((o, i) => {
        const n = os.length, bx = n === 1 ? 34 : 7 + (LARG - 14) * i / (n - 1), by = LIGNE_Y[poste] + (poste === 'MIL' && n === 5 && (i === 0 || i === 4) ? -3 : 0);
        const p = anc.get(o.id) || { x: bx, y: by };
        const j = joueur(s, o.id);
        T.joueurs[kk].push({ id: o.id, poste, num: j?.num || '', bx, by, x: p.x, y: p.y, cible: null });
      });
    }
  };
  // position au repos d'un pion, dans le sens de son équipe (nous vers le haut, eux vers le bas)
  const repos = (kk, p) => {
    const b = T.bloc[kk], y = p.by - b.dy, x = 34 + (p.bx - 34) * b.sx;
    return kk === k ? { x, y } : { x: LARG - x, y: LONG - y };
  };
  // vers le but adverse : y décroît pour nous, croît pour eux
  T.versBut = (kk, y) => kk === k ? y : LONG - y;
  T.pion = (kk, poste, i = 0) => { const l = T.joueurs[kk].filter(p => p.poste === poste); return l.length ? l[((i % l.length) + l.length) % l.length] : T.joueurs[kk][1]; };
  T.proche = (kk, pt) => T.joueurs[kk].filter(p => p.poste !== 'GB').reduce((b, p) => Math.hypot(p.x - pt.x, p.y - pt.y) < Math.hypot(b.x - pt.x, b.y - pt.y) ? p : b);

  // ------------------------------------------------------------------ dessin
  // Vue de la tribune latérale, en pixel-art : la longueur à l'horizontale (notre but à gauche), la largeur s'enfonce vers le haut
  // avec un léger décalage vers la droite (projection oblique). On dessine sur une petite toile (1 pixel d'art = PIX px à l'écran),
  // agrandie sans lissage.
  const PIX = 2, SH = 0.3, KY = 0.95, HAUT_SPRITE = 12;
  const art = document.createElement('canvas'), ac = art.getContext('2d');
  let AW = 0, AH = 0;
  T.redim = () => {
    const r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0);
    AW = Math.ceil(W / PIX); AH = Math.ceil(H / PIX); art.width = AW; art.height = AH;
    ech = Math.min((AW - 8) / (LONG + LARG * SH), (AH - HAUT_SPRITE - 4) / (LARG * KY));
    ox = (AW - (LONG + LARG * SH) * ech) / 2; oy = (AH - LARG * KY * ech) / 2 + HAUT_SPRITE / 2;
  };
  // terrain (x largeur 0 = tribune d'en face, y longueur 0 = but adverse) → petite toile ; h = hauteur en mètres
  const PX = (x, y) => ox + ((LONG - y) + (LARG - x) * SH) * ech;
  const PY = (x, y, h = 0) => oy + (x * KY - h) * ech;
  // tracés au pixel près (pas d'anticrénelage) : segments de Bresenham
  function seg(x0, y0, x1, y1) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let e = dx + dy;
    for (let i = 0; i < 2000; i++) { ac.fillRect(x0, y0, 1, 1); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
  }
  const trait = pts => { for (let i = 1; i < pts.length; i++) seg(PX(...pts[i - 1]), PY(...pts[i - 1]), PX(...pts[i]), PY(...pts[i])); };
  const arc = (cx, cy, r, a0, a1) => { const l = []; for (let i = 0; i <= 24; i++) { const a = a0 + (a1 - a0) * i / 24; l.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } trait(l); };
  function quad(pts) { ac.beginPath(); pts.forEach(([x, y], i) => { const X = Math.round(PX(x, y)), Y = Math.round(PY(x, y)); i ? ac.lineTo(X, Y) : ac.moveTo(X, Y); }); ac.closePath(); ac.fill(); }
  function pelouse() {
    ac.fillStyle = '#1d2d1f'; ac.fillRect(0, 0, AW, AH);
    ac.fillStyle = '#2e5a2a'; quad([[-3, -4], [LARG + 3, -4], [LARG + 3, LONG + 4], [-3, LONG + 4]]);
    for (let i = 0; i < 14; i++) { ac.fillStyle = i % 2 ? '#3d7f38' : '#45893f'; quad([[0, i * 7.5], [LARG, i * 7.5], [LARG, (i + 1) * 7.5], [0, (i + 1) * 7.5]]); }
    ac.fillStyle = '#e6efdc';
    trait([[0, 0], [LARG, 0], [LARG, LONG], [0, LONG], [0, 0]]); trait([[0, 52.5], [LARG, 52.5]]);
    arc(34, 52.5, 9.15, 0, 2 * Math.PI);
    for (const y0 of [0, LONG]) {
      const s = y0 ? -1 : 1;
      trait([[13.84, y0], [13.84, y0 + 16.5 * s], [54.16, y0 + 16.5 * s], [54.16, y0]]);
      trait([[24.84, y0], [24.84, y0 + 5.5 * s], [43.16, y0 + 5.5 * s], [43.16, y0]]);
      arc(34, y0 + 11 * s, 9.15, s > 0 ? 0.65 : Math.PI + 0.65, s > 0 ? Math.PI - 0.65 : 2 * Math.PI - 0.65);
    }
  }
  // but et filet (gonflé après un but) : dessiné en deux fois, le fond avant les joueurs, les montants après ceux qui sont derrière
  function but(haut) {
    const y0 = haut ? 0 : LONG, s = haut ? -1 : 1, g = T.filet && (T.filet.haut === haut) ? T.filet.v : 0, prof = 2 + g, hb = 2.44;
    const P = (x, y, h) => [Math.round(PX(x, y)), Math.round(PY(x, y, h))];
    ac.fillStyle = 'rgba(235,240,230,.28)';
    ac.beginPath(); [[30.34, y0, 0], [30.34, y0 + prof * s, 0], [30.34, y0 + prof * s, hb], [37.66, y0 + prof * s, hb], [37.66, y0 + prof * s, 0], [37.66, y0, 0], [37.66, y0, hb], [30.34, y0, hb]]
      .forEach((q, i) => { const [X, Y] = P(...q); i ? ac.lineTo(X, Y) : ac.moveTo(X, Y); }); ac.closePath(); ac.fill();
    ac.fillStyle = 'rgba(235,240,230,.5)';
    for (const [a, b] of [[[30.34, y0 + prof * s, 0], [30.34, y0 + prof * s, hb]], [[37.66, y0 + prof * s, 0], [37.66, y0 + prof * s, hb]], [[30.34, y0 + prof * s, hb], [37.66, y0 + prof * s, hb]], [[30.34, y0, hb], [30.34, y0 + prof * s, hb]], [[37.66, y0, hb], [37.66, y0 + prof * s, hb]]]) seg(...P(...a), ...P(...b));
    ac.fillStyle = '#ffffff';
    for (const [a, b] of [[[30.34, y0, 0], [30.34, y0, hb]], [[37.66, y0, 0], [37.66, y0, hb]], [[30.34, y0, hb], [37.66, y0, hb]]]) seg(...P(...a), ...P(...b));
  }
  // un joueur : 7 × 12 pixels d'art (ombre, jambes qui alternent en course, short, maillot à manches, tête, cheveux).
  // Les maillots trop sombres sont éclaircis pour ressortir sur la pelouse ; le short et les manches prennent la 2e couleur du club.
  const PEAUX = ['#e9c09a', '#d6a27a', '#b07850', '#8a5a3a', '#f0cfae'], CHEVEUX = ['#3a2414', '#1d1410', '#6b4422', '#c9a25a', '#2a2a2a', '#8a3a1a'];
  const hache = id => { let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
  // couleur vive : on garde la teinte, on remonte la luminosité (et la saturation) des couleurs trop sombres
  const vif = hex => {
    const [r, g, b] = teinte(hex).map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l0 = (mx + mn) / 2, d = mx - mn;
    let hh = 0; if (d) hh = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    const s0 = d ? d / (1 - Math.abs(2 * l0 - 1)) : 0, l = Math.max(l0, 0.52), sat = s0 > 0.15 ? Math.max(s0, 0.55) : s0;
    return `hsl(${Math.round(hh * 60)},${Math.round(sat * 100)}%,${Math.round(l * 100)}%)`;
  };
  for (const c of coul) { c.maillot = vif(c.fond); c.gbv = vif(c.gb); c.short = c.bord; }
  function bonhomme(p, c, now) {
    const X = Math.round(PX(p.x, p.y)), Y = Math.round(PY(p.x, p.y)), gb = p.poste === 'GB', h = hache(p.id);
    const court = Math.hypot(p.vx || 0, p.vy || 0) > 1.2, pas = court && Math.floor(now / 110 + (h & 3)) % 2;
    const r = (x, y, w, hh) => ac.fillRect(X + x, Y + y, w, hh);
    ac.fillStyle = 'rgba(0,0,0,.32)'; r(-3, 0, 7, 1);
    if (T.actif === p) { ac.fillStyle = '#ffe680'; r(-4, 1, 9, 1); }
    // contour fin, sombre mais pas noir
    ac.fillStyle = 'rgba(15,25,15,.55)'; r(-2, -12, 5, 4); r(-3, -9, 7, 6); r(-2, -3, 5, 3);
    ac.fillStyle = '#1a1a1a'; r(-1, -2 - (pas ? 1 : 0), 1, 2 + (pas ? 1 : 0)); r(1, -2 - (court && !pas ? 1 : 0), 1, 2 + (court && !pas ? 1 : 0));   // jambes
    ac.fillStyle = gb ? '#222' : c.short; r(-1, -4, 3, 2);                                      // short
    ac.fillStyle = gb ? c.gbv : c.maillot; r(-2, -8, 5, 4);                                      // maillot
    ac.fillStyle = gb ? '#222' : c.short; r(-2, -8, 1, 2); r(2, -8, 1, 2);                        // manches
    ac.fillStyle = PEAUX[h % PEAUX.length]; r(-1, -11, 3, 3);
    ac.fillStyle = CHEVEUX[(h >> 3) % CHEVEUX.length]; r(-1, -11, 3, 1);
  }
  function balle() {
    const b = T.ballon, h = b.h * 6, X = Math.round(PX(b.x, b.y)), Y = Math.round(PY(b.x, b.y));
    ac.fillStyle = 'rgba(0,0,0,.4)'; ac.fillRect(X - 1, Y, 2, 1);
    ac.fillStyle = '#ffffff'; ac.fillRect(X - 1, Math.round(PY(b.x, b.y, h)) - 2, 2, 2);
  }
  // les joueurs, le ballon et les buts sont dessinés du fond (tribune d'en face) vers l'avant
  function scene(now) {
    const objets = [];
    for (const kk of [0, 1]) for (const p of T.joueurs[kk]) objets.push([p.x, () => bonhomme(p, coul[kk], now)]);
    objets.push([T.ballon.x + 0.01, balle]);
    for (const haut of [true, false]) objets.push([30.34, () => but(haut)]);
    objets.sort((a, b) => a[0] - b[0]).forEach(o => o[1]());
  }
  // numéro du porteur du ballon (texte net, au-dessus de la tête)
  function numero() {
    const p = T.actif; if (!p || !p.num) return;
    const X = Math.round(PX(p.x, p.y)) * PIX + PIX / 2, Y = (Math.round(PY(p.x, p.y)) - HAUT_SPRITE - 2) * PIX;
    ctx.font = 'bold 11px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(p.num, X, Y); ctx.fillStyle = '#ffe680'; ctx.fillText(p.num, X, Y);
  }
  function dessiner(now) {
    pelouse(); scene(now);
    const d = window.devicePixelRatio || 1;
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(art, 0, 0, AW * PIX, AH * PIX);
    numero(); bandeau();
  }
  function bandeau() {
    if (!T.texte) return;
    const { txt, coul: cc, t0 } = T.texte, a = Math.min(1, (performance.now() - t0) / 200);
    ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, H / 2); ctx.scale(0.7 + 0.3 * a, 0.7 + 0.3 * a);
    ctx.font = `bold ${Math.round(Math.min(56, H * 0.3))}px Georgia,serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 7; ctx.strokeStyle = cc; ctx.strokeText(txt, 0, 0); ctx.fillStyle = '#ffe680'; ctx.fillText(txt, 0, 0); ctx.restore();
  }

  // ------------------------------------------------------------------ mouvement
  let dernier = performance.now(), boucle = 0;
  function image(now) {
    const dt = Math.min(0.05, (now - dernier) / 1000) * T.vitesse; dernier = now;
    for (const kk of [0, 1]) for (const p of T.joueurs[kk]) {
      // marquage : un défenseur colle l'attaquant qu'il surveille, côté de son propre but
      const mq = !p.cible && p.marque ? { x: p.marque.x, y: p.marque.y + (kk === k ? 2.5 : -2.5) } : null;
      const c = p.cible || mq || repos(kk, p);
      // les joueurs suivent un peu le ballon (vers lui, sans y aller)
      const att = p.cible || mq ? 0 : (p.poste === 'GB' ? 0.1 : 0.24);
      const tx = c.x + (T.ballon.x - c.x) * att, ty = c.y + (T.ballon.y - c.y) * att * 0.6;
      const v = p.cible?.v || 1, f = 1 - Math.exp(-dt * 4.5 * v);
      const ax = p.x, ay = p.y; p.x += (tx - p.x) * f; p.y += (ty - p.y) * f;
      if (dt > 0) { p.vx = (p.x - ax) / dt; p.vy = (p.y - ay) / dt; }
    }
    if (W) dessiner(now);
    boucle = requestAnimationFrame(image);
  }
  T.demarrer = () => { T.redim(); T.placer(); for (const kk of [0, 1]) for (const p of T.joueurs[kk]) Object.assign(p, repos(kk, p)); cancelAnimationFrame(boucle); boucle = requestAnimationFrame(image); };
  T.arreter = () => cancelAnimationFrame(boucle);

  // ballon de a vers b (points terrain) en ms ; hauteur = ballon aérien
  T.passe = (b, ms, haut = 0) => new Promise(ok => {
    const a = { ...T.ballon }, t0 = performance.now(), D = ms / T.vitesse;
    const f = now => {
      const t = Math.min(1, (now - t0) / D), u = doux(t);
      const bx = typeof b === 'function' ? b() : b;
      T.ballon.x = lerp(a.x, bx.x, u); T.ballon.y = lerp(a.y, bx.y, u); T.ballon.h = haut * Math.sin(Math.PI * t);
      if (t < 1) requestAnimationFrame(f); else { T.ballon.h = 0; ok(); }
    };
    requestAnimationFrame(f);
  });
  const attendre = ms => new Promise(ok => setTimeout(ok, ms / T.vitesse));
  const pied = p => () => ({ x: p.x, y: p.y + (p.cote || 0) });
  // un joueur court vers un point (v : vitesse relative)
  T.court = (p, pt, v = 1) => { p.cible = { x: clamp(pt.x, 2, 66), y: clamp(pt.y, 1, 104), v }; };
  T.libere = () => { for (const kk of [0, 1]) for (const p of T.joueurs[kk]) { p.cible = null; p.marque = null; } T.actif = null; };
  // enchaîne des passes entre joueurs
  async function chaine(ps, ms = 420, haut = 0) {
    for (const p of ps) { T.actif = p; await T.passe(pied(p), ms, haut); }
  }

  // ------------------------------------------------------------------ animations d'attaque
  // pt(kk, x, y) : point exprimé pour l'équipe kk (y petit = près du but adverse)
  const pt = (kk, x, y) => kk === k ? { x, y } : { x: LARG - x, y: LONG - y };
  async function finir(kk, e, depuis) {
    const adv = 1 - kk, gb = T.pion(adv, 'GB'), but = pt(kk, 34, -1);
    if (e.rate) {
      // interception : le défenseur le plus proche du ballon sort et récupère
      const def = T.proche(adv, T.ballon);
      T.court(def, T.ballon, 2.2); await attendre(160);
      T.actif = def; await T.passe(pied(def), 260);
      T.bloc[kk].dy = 0; T.bloc[adv].dy = 0;
      await attendre(250); return;
    }
    if (!e.tir) return;
    if (e.ko) {
      // l'action va au bout : le buteur reçoit dans la surface, frappe, le gardien plonge du mauvais côté, filet !
      let tireur = depuis || T.pion(kk, 'ATT', 0);
      const bt = e.buteur && T.joueurs[kk].find(p => p.id === e.buteur);
      if (bt && bt !== tireur) { T.court(bt, pt(kk, 30 + Math.random() * 8, 11), 2.6); await attendre(200); T.actif = tireur; await chaine([bt], 330); tireur = bt; }
      const cote = Math.random() < 0.5 ? -1 : 1, cible = pt(kk, 34 + cote * 3, -1.6);
      T.court(gb, { x: gb.x - (cible.x - gb.x) * 1.2, y: gb.y }, 3.5);
      T.actif = null; await T.passe(cible, 300, 0.25);
      T.butMarque = { kk, tireur }; return;
    }
    // frappe cadrée : le gardien plonge et repousse (le but, lui, vient avec le KO)
    const tir = pt(kk, 34 + (Math.random() * 10 - 5), 3);
    T.court(gb, { x: tir.x, y: gb.y }, 3);
    T.actif = null; await T.passe(tir, 320, 0.3);
    T.actif = gb; await T.passe(pied(gb), 160);
    if (!e.ko) { await attendre(220); }
    T.dernierTir = { kk, depuis, but };
  }

  // chaque attaque : qui joue, où va le ballon. kk : l'équipe qui attaque
  const SCENES = {
    async uneDeux(kk, e) { const m = T.pion(kk, 'MIL', 1), m2 = T.pion(kk, 'MIL', 2), a = T.pion(kk, 'ATT', 0); T.bloc[kk].dy = 14; T.court(a, pt(kk, 30, 20)); await chaine([m, m2, m, m2], 300); T.court(m2, pt(kk, 38, 22), 1.5); await chaine([a, m2], 330); await finir(kk, e, m2); },
    async entreLignes(kk, e) { const d = T.pion(kk, 'DEF', 1), m = T.pion(kk, 'MIL', 1), a = T.pion(kk, 'ATT', 0); T.bloc[kk].dy = 12; await chaine([d, m], 380); T.court(a, pt(kk, 30, 14), 1.6); await attendre(200); await chaine([a], 480); await finir(kk, e, a); },
    async tourner(kk, e) { const ps = [T.pion(kk, 'DEF', 0), T.pion(kk, 'MIL', 0), T.pion(kk, 'MIL', 1), T.pion(kk, 'DEF', 2), T.pion(kk, 'MIL', 3), T.pion(kk, 'DEF', 3)]; T.bloc[kk].dy = 8; await chaine(ps, 330); await finir(kk, e); },
    async temporiser(kk, e) { T.bloc[kk].dy = -2; await chaine([T.pion(kk, 'MIL', 1), T.pion(kk, 'DEF', 1), T.pion(kk, 'GB'), T.pion(kk, 'DEF', 2)], 520); await finir(kk, e); },
    async relance(kk, e) { const g = T.pion(kk, 'GB'), d = T.pion(kk, 'DEF', 1), a = T.pion(kk, 'ATT', 0); T.bloc[kk].dy = 4; await chaine([g, d], 380); T.court(a, pt(kk, 30, 24)); await chaine([a], 650, 1); await finir(kk, e, a); },
    async cpa(kk, e) {
      const m = T.pion(kk, 'MIL', 0), d = T.pion(kk, 'DEF', 1), d2 = T.pion(kk, 'DEF', 2), a = T.pion(kk, 'ATT', 0);
      T.bloc[kk].dy = 22; T.court(d, pt(kk, 30, 9), 1.4); T.court(d2, pt(kk, 38, 10), 1.4); T.court(a, pt(kk, 34, 7), 1.4);
      T.court(m, pt(kk, 66, 1), 2); T.actif = m; await T.passe(pt(kk, 66, 1), 350); await attendre(300);
      await chaine([d], 650, 1); await finir(kk, e, d); },
    async compact(kk, e) { T.bloc[kk].dy = -6; T.bloc[kk].sx = 0.7; await attendre(800); T.bloc[kk].sx = 1; await finir(kk, e); },
    async casser(kk, e) { const m = T.pion(kk, 'MIL', 1), lui = T.proche(1 - kk, m); T.actif = lui; await T.passe(pied(lui), 250); T.court(m, lui, 2.5); await attendre(450); await finir(kk, e); },
    async deuxieme(kk, e) { const d = T.pion(kk, 'DEF', 1), a = T.pion(kk, 'ATT', 0), m = T.pion(kk, 'MIL', 1); T.bloc[kk].dy = 12; T.court(a, pt(kk, 34, 26)); T.court(m, pt(kk, 30, 32), 1.4); await chaine([d], 300); await chaine([a], 600, 1); await chaine([m], 280, 0.3); await finir(kk, e, m); },
    async balLong(kk, e) { const d = T.pion(kk, 'DEF', 2), a = T.pion(kk, 'ATT', 0); T.bloc[kk].dy = 8; await chaine([d], 320); T.court(a, pt(kk, 34, 12), 1.6); await chaine([a], 850, 1.4); await finir(kk, e, a); },
    async impact(kk, e) { const a = T.pion(kk, 'ATT', 0), lui = T.proche(1 - kk, a); T.actif = lui; await T.passe(pied(lui), 280); T.court(a, lui, 2.5); T.court(lui, { x: lui.x + 3, y: lui.y }, 0.8); await attendre(500); await finir(kk, e); },
    async jouerVite(kk, e) { T.bloc[kk].dy = 10; await chaine([T.pion(kk, 'DEF', 0), T.pion(kk, 'MIL', 0), T.pion(kk, 'ATT', 0), T.pion(kk, 'MIL', 1)], 220); await finir(kk, e); },
    async recup(kk, e) { const m = T.pion(kk, 'MIL', 1), lui = T.proche(1 - kk, m), a = T.pion(kk, 'ATT', 1); T.actif = lui; await T.passe(pied(lui), 250); T.court(m, lui, 2.5); await attendre(250); await chaine([m], 150); T.court(a, pt(kk, 40, 16), 1.6); await chaine([a], 420); await finir(kk, e, a); },
    async eclair(kk, e) {
      const d = T.pion(kk, 'DEF', 1), m = T.pion(kk, 'MIL', 2), a = T.pion(kk, 'ATT', 0);
      T.bloc[1 - kk].dy = 14; T.bloc[kk].dy = -4; await attendre(350); await chaine([d], 200); T.bloc[kk].dy = 10;
      T.court(m, pt(kk, 44, 40), 2.4); T.court(a, pt(kk, 30, 14), 2.6); await chaine([m], 300); await chaine([a], 420); await finir(kk, e, a); },
    async laisserVenir(kk, e) { T.bloc[kk].dy = -8; T.bloc[1 - kk].dy = 12; const lui = T.pion(1 - kk, 'MIL', 1); await chaine([T.pion(1 - kk, 'DEF', 1), lui], 450); await attendre(300); T.bloc[1 - kk].dy = 0; await finir(kk, e); },
    async repli(kk, e) { T.bloc[kk].dy = -10; T.bloc[kk].sx = 0.8; await attendre(800); T.bloc[kk].sx = 1; await finir(kk, e); },
    async pressing(kk, e) { const d = T.pion(1 - kk, 'DEF', 1), a = T.pion(kk, 'ATT', 0), a2 = T.pion(kk, 'ATT', 1); T.bloc[kk].dy = 20; T.actif = d; await T.passe(pied(d), 250); T.court(a, d, 2.6); T.court(a2, T.pion(1 - kk, 'DEF', 2), 2.4); await attendre(380); await chaine([a], 160); await finir(kk, e, a); },
    async contrePressing(kk, e) { const m = T.pion(kk, 'MIL', 1), lui = T.proche(1 - kk, m), a = T.pion(kk, 'ATT', 0); T.bloc[kk].dy = 16; T.actif = lui; await T.passe(pied(lui), 220); T.court(m, lui, 2.8); await attendre(260); await chaine([m], 140); T.court(a, pt(kk, 34, 15), 1.8); await chaine([a], 380); await finir(kk, e, a); },
    async harceler(kk, e) { T.bloc[kk].dy = 16; const ps = T.joueurs[1 - kk].filter(p => p.poste === 'DEF'); for (const p of ps.slice(0, 3)) { T.actif = p; await T.passe(pied(p), 260); T.court(T.proche(kk, p), p, 2.2); } await attendre(250); await finir(kk, e); },
    async onPousse(kk, e) {   // tout le monde monte, même les défenseurs : centre et tête
      const g = T.pion(kk, 'MIL', 0), d = T.pion(kk, 'DEF', 1), a = T.pion(kk, 'ATT', 0), m = T.pion(kk, 'MIL', 1);
      T.bloc[kk].dy = 28; T.bloc[kk].sx = 1.1; T.court(d, pt(kk, 30, 8), 1.8); T.court(a, pt(kk, 38, 7), 1.8); T.court(m, pt(kk, 34, 14), 1.6);
      await chaine([T.pion(kk, 'DEF', 2), m], 260); T.court(g, pt(kk, 62, 8), 2.2); await chaine([g], 420); await attendre(150);
      const c = Math.random() < 0.5 ? d : a; await chaine([c], 600, 1); T.bloc[kk].sx = 1; await finir(kk, e, c); },
    async intensite(kk, e) { T.bloc[kk].dy = 18; T.bloc[kk].sx = 1.08; await chaine([T.pion(kk, 'MIL', 0), T.pion(kk, 'MIL', 2)], 260); await attendre(350); T.bloc[kk].sx = 1; await finir(kk, e); },
  };

  // joue l'animation d'une attaque ; e = événement « attaque » (k, id, rate, degats) ; ko : le coup va finir au but
  T.attaque = async (e, ko = false, buteur = null) => {
    T.butMarque = null; T.koEnCours = ko;
    const kk = e.k, sc = SCENES[e.id];
    T.libere(); T.bloc[1 - kk].dy = 0;
    // le ballon part de chez nous : un défenseur central le reçoit
    // le ballon part de chez nous (un défenseur le reçoit), sauf pour les attaques qui commencent par le récupérer chez eux
    const chezEux = ['recup', 'pressing', 'contrePressing', 'casser', 'impact', 'harceler', 'laisserVenir'].includes(e.id);
    const dep = chezEux ? T.pion(1 - kk, 'DEF', 1) : T.pion(kk, 'DEF', 1); T.actif = dep; await T.passe(pied(dep), 220);
    soutien(kk, e);
    if (sc) await sc(kk, { ...e, ko, buteur }); else await attendre(400);
    if (T.butMarque) return;   // le but se fête : T.but prend la suite sans rien replacer
    T.libere(); T.bloc[kk].dy = 0; T.bloc[kk].sx = 1; T.bloc[1 - kk].dy = 0;
  };
  // tout le monde joue : les attaquants et deux milieux font des appels, les défenseurs adverses les marquent
  function soutien(kk, e) {
    const st = ['tourner', 'temporiser', 'compact', 'repli', 'laisserVenir'].includes(e.id);
    T.bloc[kk].dy = Math.max(T.bloc[kk].dy, st ? 4 : 10); T.bloc[1 - kk].dy = st ? 0 : -4;
    if (st) return;
    const atts = T.joueurs[kk].filter(p => p.poste === 'ATT'), mils = T.joueurs[kk].filter(p => p.poste === 'MIL');
    atts.forEach((p, i) => T.court(p, pt(kk, clamp(p.bx + (i % 2 ? 6 : -6), 8, 60), 16 + Math.random() * 8), 0.8));
    [mils[0], mils[mils.length - 1]].filter(Boolean).forEach(p => T.court(p, pt(kk, p.bx < 34 ? 10 : 58, 30 + Math.random() * 8), 0.9));
    const cibles = [...atts, ...mils];
    for (const d of T.joueurs[1 - kk].filter(p => p.poste === 'DEF')) {
      const q = cibles.reduce((b, c) => Math.hypot(c.x - d.x, c.y - d.y) < Math.hypot(b.x - d.x, b.y - d.y) ? c : b, cibles[0]);
      if (q) d.marque = q;
    }
  }
  // but : le ballon file au fond, le filet se gonfle, « BUT ! », les buteurs fêtent ça au poteau de corner
  T.but = async (kk, tireurId, club) => {
    const haut = kk === k, adv = 1 - kk;
    let tireur = T.joueurs[kk].find(p => p.id === tireurId) || T.pion(kk, 'ATT', 0);
    if (!T.butMarque) {
      // (au cas où l'action n'est pas allée au bout) : frappe directe
      T.libere(); T.court(tireur, pt(kk, 34, 11), 3); await attendre(250);
      T.ballon.x = tireur.x; T.ballon.y = tireur.y;
      await T.passe(pt(kk, 32 + Math.random() * 4, -1.5), 300, 0.4);
    } else tireur = T.butMarque.tireur;
    T.butMarque = null; T.koEnCours = false;
    T.filet = { haut, v: 0 }; const t0 = performance.now();
    T.texte = { txt: 'BUT !', coul: club.c1, t0 };
    // le buteur file au poteau de corner, les coéquipiers le rejoignent ; les autres rentrent tête basse
    const corner = pt(kk, tireur.x < 34 ? 3 : 65, 3);
    for (const p of T.joueurs[kk]) { p.marque = null; if (p.poste !== 'GB') T.court(p, { x: corner.x + (Math.random() * 8 - 4) * (p === tireur ? 0 : 1), y: corner.y + (haut ? 1 : -1) * (p === tireur ? 0 : 2 + Math.random() * 6) }, p === tireur ? 2.2 : 1.2); }
    for (const p of T.joueurs[adv]) { p.marque = null; p.cible = null; }
    T.bloc[adv].dy = 0;
    await new Promise(ok => { const f = now => { const t = (now - t0) / 500; T.filet.v = Math.sin(Math.min(1, t) * Math.PI) * 2; if (t < 1) requestAnimationFrame(f); else ok(); }; requestAnimationFrame(f); });
    T.filet = 0;
    // le gardien va chercher le ballon au fond des filets
    const gb = T.pion(adv, 'GB'); T.court(gb, { x: T.ballon.x, y: T.ballon.y + (haut ? 1.5 : -1.5) }, 1.2);
    await attendre(1200);
    T.texte = null;
    // tout le monde se replace pour l'engagement ; le gardien renvoie le ballon au rond central
    T.libere(); T.bloc[kk].dy = 0; T.bloc[kk].sx = 1;
    T.actif = null; await T.passe({ x: 34, y: 52.5 }, 700, 1);
  };
  T.coupEnvoi = () => { T.libere(); T.ballon = { x: 34, y: 52.5, h: 0 }; for (const kk of [0, 1]) T.bloc[kk] = { dy: 0, sx: 1 }; };
  return T;
}
