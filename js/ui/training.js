// Mini-jeux d'entraînement (30 secondes). Ils remplacent les combats de Brumes : le score donne 0 à 3 étoiles.
//  - Toro : toucher un coéquipier libre avant que les chasubles ferment la ligne de passe.
//  - Chasse au ballon : toucher le terrain pour envoyer le presseur le plus proche et récupérer le ballon.
import { $, wait } from '../ctx.js';
import { foot, sfx } from '../audio.js';

const DUREE = 30;
// Difficulté progressive : les chasubles démarrent au ralenti et atteignent leur pleine vitesse vers 22 s.
export const RAMPE = { debut: 0.45, plein: 22 };
const rampe = ecoule => RAMPE.debut + (1 - RAMPE.debut) * Math.min(1, ecoule / RAMPE.plein);
const cv = $('jcv'), ctx = cv.getContext('2d');
let W = 0, H = 0, DPR = 1;
function taille() { const r = $('jeu').getBoundingClientRect(); W = r.width; H = r.height; DPR = window.devicePixelRatio || 1; cv.width = W * DPR; cv.height = H * DPR; ctx.setTransform(DPR, 0, 0, DPR, 0, 0); }
const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function distSeg(p, a, b) { const vx = b.x - a.x, vy = b.y - a.y, l = vx * vx + vy * vy || 1; let t = ((p.x - a.x) * vx + (p.y - a.y) * vy) / l; t = Math.max(0, Math.min(1, t)); return Math.hypot(p.x - (a.x + t * vx), p.y - (a.y + t * vy)); }
function vers(o, cible, v, dt) { const dx = cible.x - o.x, dy = cible.y - o.y, d = Math.hypot(dx, dy); if (d < 1) return; const k = Math.min(1, v * dt / d); o.x += dx * k; o.y += dy * k; }

function pelouse() {
  for (let i = 0; i < 12; i++) { ctx.fillStyle = i % 2 ? '#3f7a3a' : '#468442'; ctx.fillRect(0, i * H / 12, W, H / 12 + 1); }
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; ctx.setLineDash([8, 8]);
  ctx.beginPath(); ctx.arc(W / 2, H / 2, Math.min(W, H) * 0.42, 0, 7); ctx.stroke(); ctx.setLineDash([]);
}
function bonhomme(p, coul, bord, r, txt = '') {
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(p.x, p.y + r * 0.9, r * 0.9, r * 0.35, 0, 0, 7); ctx.fill();
  ctx.fillStyle = coul; ctx.strokeStyle = bord; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill(); ctx.stroke();
  if (txt) { ctx.fillStyle = bord; ctx.font = `bold ${r * 0.9}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText(txt, p.x, p.y + r * 0.32); }
}
function ballon(b, r) { ctx.fillStyle = '#fff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, 7); ctx.fill(); ctx.stroke(); }

function hud(score, reste, unite) { $('jhud').innerHTML = `<span>${unite} : <b>${score}</b></span><span>⏱ <b>${Math.ceil(reste)}</b> s</span>`; }
function etoiles(score, seuils) { return seuils.filter(s => score >= s).length; }

async function intro(titre, consigne) {
  $('jhud').innerHTML = ''; $('jbas').textContent = '';
  pelouse();
  ctx.fillStyle = 'rgba(10,20,12,.72)'; ctx.fillRect(0, H * 0.3, W, H * 0.34);
  ctx.fillStyle = '#d8b040'; ctx.textAlign = 'center'; ctx.font = '26px Georgia,serif'; ctx.fillText(titre, W / 2, H * 0.38);
  ctx.fillStyle = '#ece6da'; ctx.font = '16px Georgia,serif';
  const mots = consigne.split(' '); let l = '', y = H * 0.44;
  for (const m of mots) { if (ctx.measureText(l + m).width > W * 0.84) { ctx.fillText(l, W / 2, y); l = ''; y += 22; } l += m + ' '; }
  ctx.fillText(l, W / 2, y);
  ctx.fillStyle = '#d8b040'; ctx.fillText('Touche l\'écran pour commencer', W / 2, H * 0.6);
  await new Promise(r => cv.addEventListener('pointerdown', r, { once: true }));
  for (const n of ['3', '2', '1']) { pelouse(); ctx.fillStyle = '#fff'; ctx.font = '72px Georgia,serif'; ctx.textAlign = 'center'; ctx.fillText(n, W / 2, H / 2 + 24); sfx.menu(); await wait(500); }
  foot.sifflet();
}
async function fin(score, unite, seuils) {
  const n = etoiles(score, seuils);
  foot.sifflet(2);
  ctx.fillStyle = 'rgba(10,20,12,.8)'; ctx.fillRect(0, H * 0.28, W, H * 0.4);
  ctx.textAlign = 'center'; ctx.fillStyle = '#ece6da'; ctx.font = '22px Georgia,serif'; ctx.fillText(`${score} ${unite.toLowerCase()}`, W / 2, H * 0.37);
  ctx.font = '54px serif';
  for (let i = 0; i < 3; i++) { await wait(350); ctx.fillStyle = i < n ? '#d8b040' : 'rgba(255,255,255,.2)'; ctx.fillText('★', W / 2 + (i - 1) * 60, H * 0.5); if (i < n) foot.etoile(); }
  ctx.fillStyle = '#a9b0a6'; ctx.font = '15px Georgia,serif'; ctx.fillText(`Paliers : ${seuils.join(' / ')}`, W / 2, H * 0.57);
  ctx.fillStyle = '#d8b040'; ctx.fillText('Touche pour continuer', W / 2, H * 0.63);
  await wait(400);
  await new Promise(r => cv.addEventListener('pointerdown', r, { once: true }));
  return n;
}

// ------------------------------------------------------------------ Toro
async function toro(club, { rapide = false } = {}) {
  const R = Math.min(W, H * 0.8) * 0.4, cx = W / 2, cy = H / 2, r = Math.max(14, R * 0.12);
  const N = 6, atk = [], def = [];
  for (let i = 0; i < N; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / N; atk.push({ a, x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R }); }
  const vD0 = R * (rapide ? 1.1 : 1.0), vB = R * (rapide ? 3.3 : 2.6);
  // après une perte de balle, les chasubles se replacent au centre et attendent un peu (pause)
  const reset = p => { def.length = 0; def.push({ x: cx, y: cy - R * 0.15 }, { x: cx - R * 0.15, y: cy + R * 0.15 }, { x: cx + R * 0.15, y: cy + R * 0.15 }); controle = 0; pause = p; attente = null; };
  let controle = 0, pause = 0, attente = null, tenant = 0, vol = null, score = 0, temps = DUREE, cibleD2 = 1, chg = 0, flashP = 0, combo = 0;
  let vD = vD0 * RAMPE.debut, CONTROLE = 0.1;
  reset(1.5);
  window.__toro = () => ({ atk, def, tenant, vol, controle, pause, r });
  $('jbas').textContent = rapide ? 'Version rapide : les passes vont vite, les chasubles aussi.' : 'Touche un coéquipier pour lui passer le ballon. Évite les lignes fermées (en rouge).';
  const bloquee = j => def.some(d => distSeg(d, atk[tenant], atk[j]) < r * 1.5);
  const passer = best => { vol = { de: tenant, vers: best, t: 0, d: d2(atk[tenant], atk[best]) }; foot.passe(); };
  const onTap = e => {
    if (vol) return;
    const b = cv.getBoundingClientRect(), p = { x: e.clientX - b.left, y: e.clientY - b.top };
    let best = -1, bd = r * 3;
    atk.forEach((a, i) => { const d = d2(a, p); if (i !== tenant && d < bd) { bd = d; best = i; } });
    if (best < 0) return;
    // touché pendant le contrôle : la passe part dès que le ballon est contrôlé
    if (controle > 0) attente = best; else passer(best);
  };
  cv.addEventListener('pointerdown', onTap);
  let last = performance.now();
  await new Promise(res => {
    const step = now => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; temps -= dt;
      const k = rampe(DUREE - temps); vD = vD0 * k; CONTROLE = 0.1 + 0.2 * (k - RAMPE.debut) / (1 - RAMPE.debut);
      // les joueurs bougent un peu sur le cercle
      atk.forEach((a, i) => { const aa = a.a + Math.sin(now / 900 + i) * 0.07; a.x = cx + Math.cos(aa) * R; a.y = cy + Math.sin(aa) * R; });
      const porteur = vol ? null : atk[tenant];
      // chasuble 1 : presse le porteur (ou la cible de la passe) ; chasuble 2 : coupe une ligne
      controle = Math.max(0, controle - dt);
      if (!vol && controle <= 0 && attente != null) { const j = attente; attente = null; if (j !== tenant) passer(j); }
      pause = Math.max(0, pause - dt); const vDp = pause > 0 ? 0 : vD;
      // chasuble 1 presse le porteur (ou court vers le receveur) ; 2 et 3 ferment les passes courtes de chaque côté
      const tgt1 = vol ? atk[vol.vers] : atk[tenant];
      vers(def[0], tgt1, vDp * (vol ? 0.8 : 1), dt);
      const a = vol ? atk[vol.vers] : atk[tenant];
      const iT = vol ? vol.vers : tenant;
      chg -= dt; if (chg <= 0) { chg = 0.9; cibleD2 = Math.random() < 0.5 ? 2 : 1; }
      [[1, (iT + 1) % N], [2, (iT + N - 1) % N]].forEach(([k, j], n) => { const b = atk[n === 0 && cibleD2 === 2 ? (iT + 2) % N : j]; vers(def[k], { x: a.x + (b.x - a.x) * 0.42, y: a.y + (b.y - a.y) * 0.42 }, vDp * 0.85, dt); });
      let perdu = false;
      if (vol) {
        vol.t += vB * dt / vol.d;
        const A = atk[vol.de], B = atk[vol.vers], pos = { x: A.x + (B.x - A.x) * Math.min(1, vol.t), y: A.y + (B.y - A.y) * Math.min(1, vol.t) };
        vol.pos = pos;
        if (def.some(d => d2(d, pos) < r * (1.05 + 0.3 * k))) perdu = true;
        else if (vol.t >= 1) { tenant = vol.vers; vol = null; score++; combo++; controle = CONTROLE; }
      } else if (pause <= 0 && def.some(d => d2(d, porteur) < r * 1.3)) perdu = true;
      if (perdu) { foot.rate(); vol = null; tenant = Math.floor(Math.random() * N); reset(1.0); flashP = 0.4; combo = 0; }
      // rendu
      pelouse();
      if (!vol) atk.forEach((at, i) => { if (i === tenant) return; ctx.strokeStyle = bloquee(i) ? 'rgba(230,90,70,.55)' : 'rgba(255,255,255,.35)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(atk[tenant].x, atk[tenant].y); ctx.lineTo(at.x, at.y); ctx.stroke(); });
      atk.forEach((at, i) => bonhomme(at, club.c1, club.c2, r, String(i + 1)));
      if (controle > 0 && !vol) { ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(atk[tenant].x, atk[tenant].y, r * 1.4, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * (1 - controle / CONTROLE)); ctx.stroke(); }
      def.forEach(d => bonhomme(d, '#f08a2a', '#3a1a0a', r));
      const bp = vol ? vol.pos : { x: atk[tenant].x, y: atk[tenant].y + r * 0.9 };
      ballon(bp, r * 0.45);
      if (flashP > 0) { flashP -= dt; ctx.fillStyle = `rgba(200,60,40,${flashP})`; ctx.fillRect(0, 0, W, H); }
      if (pause > 0) { ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '17px Georgia,serif'; ctx.textAlign = 'center'; ctx.fillText(score === 0 && temps > DUREE - 2 ? 'À toi de jouer !' : 'On rejoue !', cx, cy + 6); }
      else if (combo >= 5) { ctx.fillStyle = '#d8b040'; ctx.font = '18px Georgia,serif'; ctx.textAlign = 'center'; ctx.fillText(`Série de ${combo} !`, cx, cy + 6); }
      hud(score, Math.max(0, temps), 'Passes');
      if (temps <= 0) { cv.removeEventListener('pointerdown', onTap); res(); return; }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  return fin(score, 'Passes', rapide ? [8, 15, 22] : [7, 13, 19]);
}

// ------------------------------------------------------------------ Chasse au ballon
async function chasse(club, { bas = false } = {}) {
  const r = Math.max(14, Math.min(W, H) * 0.045), cx = W / 2, cy = H / 2;
  const opp = [], moi = [];
  const reset = () => {
    const ex = W * 0.3, ey = H * 0.17;
    opp.length = 0; [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b], i) => opp.push({ bx: cx + a * ex, by: cy + b * ey * (bas ? 0.8 : 1) - (bas ? H * 0.08 : 0), x: 0, y: 0, i }));
    opp.forEach(o => { o.x = o.bx; o.y = o.by; });
    moi.length = 0; [[-0.25, 0.33], [0.25, 0.33], [0, 0.22]].forEach(([a, b]) => moi.push({ x: cx + a * W, y: cy + b * H * (bas ? 0.75 : 1), cible: null }));
  };
  reset();
  let tenant = 0, vol = null, attente = 2.0, score = 0, temps = DUREE, flashV = 0, k = RAMPE.debut;
  window.__chasse = () => ({ opp, moi, tenant, vol, r });
  const vP = Math.min(W, H) * (bas ? 0.72 : 0.7), vB0 = Math.min(W, H) * 1.25;
  $('jbas').textContent = bas ? 'Bloc bas : coupe les lignes de passe vers l\'avant, puis jaillis sur le porteur.' : 'Touche le terrain : le presseur le plus proche y court. Coupe les lignes et touche le porteur.';
  const onTap = e => {
    const b = cv.getBoundingClientRect(), p = { x: e.clientX - b.left, y: e.clientY - b.top };
    let best = moi[0]; for (const m of moi) if (d2(m, p) < d2(best, p)) best = m;
    best.cible = p; sfx.step();
  };
  cv.addEventListener('pointerdown', onTap);
  let last = performance.now();
  await new Promise(res => {
    const step = now => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; temps -= dt;
      k = rampe(DUREE - temps); const vB = vB0 * (0.5 + 0.5 * k);
      opp.forEach((o, i) => { if (!(o === opp[tenant] && !vol)) { o.x = o.bx + Math.sin(now / 700 + i * 2) * r * 1.2; o.y = o.by + Math.cos(now / 800 + i) * r; } });
      for (const m of moi) if (m.cible) { vers(m, m.cible, vP, dt); if (d2(m, m.cible) < 2) m.cible = null; }
      let recup = false;
      if (vol) {
        vol.t += vB * dt / vol.d;
        const A = opp[vol.de], B = opp[vol.vers]; vol.pos = { x: A.x + (B.x - A.x) * Math.min(1, vol.t), y: A.y + (B.y - A.y) * Math.min(1, vol.t) };
        if (moi.some(m => d2(m, vol.pos) < r * 1.7)) recup = true;
        else if (vol.t >= 1) { tenant = vol.vers; vol = null; attente = (0.5 + Math.random() * 0.5) / k; }
      } else {
        const P = opp[tenant];
        if (moi.some(m => d2(m, P) < r * 1.5)) recup = true;
        attente -= dt;
        if (moi.some(m => d2(m, P) < r * 3.2)) attente = Math.min(attente, 0.25 / k); // pressé : il veut s'en débarrasser (plus lentement en début de séance)
        if (attente <= 0) {
          // le porteur choisit la ligne la plus ouverte ; si tout est fermé, il hésite
          const opts = opp.map((o, i) => ({ i, libre: i === tenant ? -1 : Math.min(...moi.map(m => distSeg(m, P, o))) })).filter(o => o.i !== tenant).sort((a, b) => b.libre - a.libre);
          if (opts[0].libre > r * 1.5 || Math.random() < 0.15) { vol = { de: tenant, vers: opts[0].i, t: 0, d: d2(P, opp[opts[0].i]), pos: { x: P.x, y: P.y } }; foot.passe(); }
          else attente = 0.35 / k;
        }
      }
      if (recup) { score++; foot.but(); flashV = 0.4; vol = null; tenant = Math.floor(Math.random() * 4); attente = 1.3 / k; reset(); }
      pelouse();
      if (!vol) opp.forEach((o, i) => { if (i === tenant) return; const f = Math.min(...moi.map(m => distSeg(m, opp[tenant], o))) < r * 1.4; ctx.strokeStyle = f ? 'rgba(120,230,120,.5)' : 'rgba(255,255,255,.28)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(opp[tenant].x, opp[tenant].y); ctx.lineTo(o.x, o.y); ctx.stroke(); });
      opp.forEach(o => bonhomme(o, '#f08a2a', '#3a1a0a', r));
      moi.forEach(m => { if (m.cible) { ctx.strokeStyle = 'rgba(216,176,64,.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(m.cible.x, m.cible.y, r * 0.6, 0, 7); ctx.stroke(); } bonhomme(m, club.c1, club.c2, r); });
      ballon(vol ? vol.pos : { x: opp[tenant].x, y: opp[tenant].y + r * 0.9 }, r * 0.45);
      if (flashV > 0) { flashV -= dt; ctx.fillStyle = `rgba(120,220,120,${flashV})`; ctx.fillRect(0, 0, W, H); }
      hud(score, Math.max(0, temps), 'Ballons récupérés');
      if (temps <= 0) { cv.removeEventListener('pointerdown', onTap); res(); return; }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  return fin(score, 'Ballons récupérés', bas ? [2, 5, 8] : [2, 4, 7]);
}

// lance le mini-jeu correspondant au thème ; renvoie 0..3 étoiles
export async function jouerMiniJeu(theme, T, club) {
  $('jeu').classList.add('on'); taille();
  try {
    if (T.jeu === 'chasse') { await intro(T.style === 'bloc' ? 'Bloc et jaillissement' : 'Chasse au ballon', 'Touche le terrain pour envoyer le presseur le plus proche. Coupe les lignes de passe (elles passent en vert) et touche le porteur pour récupérer le ballon.'); return await chasse(club, { bas: T.style === 'bloc' }); }
    await intro(T.rapide ? 'Toro rapide' : 'Toro', 'Les chasubles orange veulent le ballon. Touche un coéquipier pour lui passer avant qu\'ils ne ferment la ligne. Une ligne rouge est coupée.');
    return await toro(club, { rapide: !!T.rapide });
  } finally { $('jeu').classList.remove('on'); }
}
