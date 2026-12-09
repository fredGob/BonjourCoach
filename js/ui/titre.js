// Décor pixel-art de l'écran titre : un stade de district à la tombée du jour (projecteurs, main courante, clocher du village).
// Dessiné par le code sur une petite toile (180 × 150) agrandie sans lissage.
const W = 180, H = 150, HORIZON = 92;

function bruit(i) { const s = Math.sin(i * 127.1) * 43758.5453; return s - Math.floor(s); }

export function dessineScene(cv, t = 0) {
  cv.width = W; cv.height = H;
  const x = cv.getContext('2d'), px = (c, i, j, w = 1, h = 1) => { x.fillStyle = c; x.fillRect(i, j, w, h); };
  // ciel par bandes (pas de dégradé lisse : effet pixel)
  const ciel = ['#141a2e', '#1a2036', '#22263e', '#2c2c46', '#3a3250', '#4c3a56', '#64445a', '#82505a', '#a45e58', '#c87452', '#e0904e'];
  const bande = Math.ceil(HORIZON / ciel.length);
  ciel.forEach((c, k) => px(c, 0, k * bande, W, bande));
  // étoiles qui scintillent
  for (let i = 0; i < 34; i++) {
    const sx = Math.floor(bruit(i) * W), sy = Math.floor(bruit(i + 50) * 40);
    if ((Math.floor(t / 600) + i) % 7 === 0) continue;
    px(i % 5 ? '#8a90b0' : '#e8e4d0', sx, sy);
  }
  // lune
  px('#e8e0c0', 26, 14, 6, 6); px('#e8e0c0', 25, 15, 8, 4); px('#141a2e', 29, 13, 5, 6); px('#1a2036', 28, 15, 6, 3);
  // collines et village au loin
  for (let i = 0; i < W; i++) { const h = 6 + Math.round(4 * Math.sin(i / 17) + 2 * Math.sin(i / 7)); px('#3a2e44', i, HORIZON - 8 - h, 1, h + 8); }
  const maisons = [[8, 10, 7], [17, 8, 9], [40, 12, 6], [52, 9, 8], [118, 10, 7], [130, 12, 9], [150, 8, 6], [160, 11, 8]];
  for (const [mx, mw, mh] of maisons) {
    px('#2a2234', mx, HORIZON - 6 - mh, mw, mh + 6);
    for (let k = 0; k < mw / 2; k++) px('#2a2234', mx + k, HORIZON - 7 - mh - k, mw - 2 * k, 1);
    if (mw > 8) px('#e8b860', mx + 3, HORIZON - 4 - mh + 3, 2, 2);
  }
  // clocher
  px('#2a2234', 138, HORIZON - 34, 8, 30); for (let k = 0; k < 5; k++) px('#2a2234', 138 + k, HORIZON - 34 - k * 2, 8 - 2 * k, 2);
  px('#1e1828', 141, HORIZON - 28, 2, 3); px('#d8b040', 142, HORIZON - 46, 1, 3);
  // arbres
  for (const [ax, ah] of [[2, 14], [30, 11], [66, 16], [80, 12], [110, 13], [124, 15], [172, 12]]) {
    px('#1c2a24', ax, HORIZON - ah, 8, ah - 2); px('#1c2a24', ax + 1, HORIZON - ah - 2, 6, 2); px('#16221c', ax + 3, HORIZON - 4, 2, 4);
  }
  // pelouse : bandes de tonte, plus larges vers le bas (perspective)
  let y = HORIZON, k = 0, hb = 3;
  while (y < H) { px(k % 2 ? '#2e6a3c' : '#2a6036', 0, y, W, hb); y += hb; hb += 2; k++; }
  // halo des projecteurs sur la pelouse
  x.globalAlpha = 0.12; px('#f8f0c0', 20, HORIZON, 140, 30); x.globalAlpha = 0.08; px('#f8f0c0', 0, HORIZON, W, 50); x.globalAlpha = 1;
  // lignes : ligne de but au fond, surface, but
  px('#dfe8d8', 10, HORIZON + 2, 160, 1);
  px('#dfe8d8', 52, HORIZON + 2, 1, 12); px('#dfe8d8', 128, HORIZON + 2, 1, 12); px('#dfe8d8', 52, HORIZON + 14, 77, 1);
  px('#dfe8d8', 74, HORIZON + 2, 1, 5); px('#dfe8d8', 106, HORIZON + 2, 1, 5); px('#dfe8d8', 74, HORIZON + 7, 33, 1);
  px('#c8d0c8', 86, HORIZON + 24, 9, 1); px('#c8d0c8', 85, HORIZON + 25, 1, 1); px('#c8d0c8', 95, HORIZON + 25, 1, 1);
  // but (filet quadrillé)
  px('#f0f0e8', 78, HORIZON - 9, 1, 11); px('#f0f0e8', 102, HORIZON - 9, 1, 11); px('#f0f0e8', 78, HORIZON - 10, 25, 1);
  x.globalAlpha = 0.35; for (let i = 80; i < 102; i += 2) px('#e8e8e0', i, HORIZON - 9, 1, 10); for (let j = HORIZON - 8; j < HORIZON + 1; j += 2) px('#e8e8e0', 79, j, 23, 1); x.globalAlpha = 1;
  // pylônes de projecteurs
  for (const [bx, cote] of [[20, 1], [158, -1]]) {
    px('#3a3a44', bx, 22, 2, HORIZON - 18); px('#2a2a32', bx + 1, 22, 1, HORIZON - 18);
    px('#4a4a54', bx - 5, 16, 12, 7);
    const on = Math.floor(t / 170) % 23 !== 0 || cote < 0;
    for (let i = 0; i < 4; i++) { px(on ? '#fff8d8' : '#b0a880', bx - 4 + i * 3, 17, 2, 2); px(on ? '#fff8d8' : '#b0a880', bx - 4 + i * 3, 20, 2, 2); }
    // faisceau
    x.globalAlpha = on ? 0.07 : 0.03; x.fillStyle = '#fff4c0';
    x.beginPath(); x.moveTo(bx - 5, 23); x.lineTo(bx + 7, 23); x.lineTo(90 + cote * 30, HORIZON + 30); x.lineTo(90 - cote * 50, HORIZON + 30); x.closePath(); x.fill();
    x.globalAlpha = 1;
  }
  // main courante blanche au premier plan
  const mc = H - 22;
  px('#d8dcd4', 0, mc, W, 2); px('#9aa49a', 0, mc + 2, W, 1);
  for (let i = 3; i < W; i += 14) px('#c8ccc4', i, mc, 2, 12);
  // panneau publicitaire de la boulangerie et du garage du coin
  px('#16221c', 0, H - 10, W, 10);
  px('#8a2a2a', 12, mc - 9, 34, 7); px('#f0e0c0', 14, mc - 7, 30, 1); px('#f0e0c0', 14, mc - 5, 18, 1);
  px('#2a4a7a', 128, mc - 9, 38, 7); px('#e8e8e8', 130, mc - 7, 34, 1); px('#d8b040', 130, mc - 5, 12, 1);
  // ballon devant le but
  px('#f8f8f0', 89, HORIZON + 30, 3, 3); px('#16141a', 90, HORIZON + 31, 1, 1);
}

// petite boucle douce (scintillement), arrêtée quand l'écran titre est caché
let anim = null;
export function animeScene(cv, visible) {
  cancelAnimationFrame(anim);
  let last = 0;
  const loop = t => { if (!visible()) return; if (t - last > 120) { dessineScene(cv, t); last = t; } anim = requestAnimationFrame(loop); };
  dessineScene(cv, 0); anim = requestAnimationFrame(loop);
}
