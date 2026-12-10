// Dessins faits par le code : personnages vus de dessus (repris de Brumes), écussons des clubs.
const L = '#18161c';

// look = { manteau, peau, cheveux, barbe?, insigne?, short?, num? }
export function drawPerson(c, px, py, s, dir, step, look) {
  c.save(); c.translate(px, py);
  c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(0, s * 0.42, s * 0.28, s * 0.09, 0, 0, 7); c.fill();
  const leg = step ? s * 0.06 : 0;
  c.fillStyle = look.jambes || '#2a2530';
  c.fillRect(-s * 0.13, s * 0.18 - (step === 1 ? leg : 0), s * 0.1, s * 0.24);
  c.fillRect(s * 0.03, s * 0.18 - (step === 2 ? leg : 0), s * 0.1, s * 0.24);
  if (look.longs && dir !== 'down') { c.fillStyle = look.cheveux; c.fillRect(-s * 0.17, -s * 0.24, s * 0.34, s * 0.26); }
  if (look.short) { c.fillStyle = look.short; c.fillRect(-s * 0.2, s * 0.16, s * 0.4, s * 0.12); }
  c.fillStyle = look.manteau; c.strokeStyle = L; c.lineWidth = s * 0.045;
  c.beginPath(); c.moveTo(-s * 0.2, -s * 0.06); c.lineTo(s * 0.2, -s * 0.06); c.lineTo(s * 0.24, s * 0.22); c.lineTo(-s * 0.24, s * 0.22); c.closePath(); c.fill(); c.stroke();
  if (look.bande) { c.fillStyle = look.bande; c.fillRect(-s * 0.05, -s * 0.05, s * 0.1, s * 0.26); }
  if (look.insigne && dir !== 'up') { c.fillStyle = look.insigne; c.beginPath(); c.arc(-s * 0.1, s * 0.04, s * 0.04, 0, 7); c.fill(); }
  if (look.num && dir === 'up') { c.fillStyle = look.bande || '#fff'; c.font = `bold ${s * 0.18}px sans-serif`; c.textAlign = 'center'; c.fillText(look.num, 0, s * 0.15); }
  const hx = dir === 'left' ? -s * 0.04 : dir === 'right' ? s * 0.04 : 0;
  c.fillStyle = dir === 'up' ? look.cheveux : look.peau; c.strokeStyle = L; c.lineWidth = s * 0.04;
  c.beginPath(); c.arc(hx, -s * 0.24, s * 0.19, 0, 7); c.fill(); c.stroke();
  if (dir !== 'up') {
    c.fillStyle = look.cheveux; c.beginPath(); c.arc(hx, -s * 0.29, s * 0.18, Math.PI * 1.02, Math.PI * 1.98); c.fill();
    c.fillStyle = L;
    const ex = dir === 'left' ? [-s * 0.1] : dir === 'right' ? [s * 0.1] : [-s * 0.065, s * 0.065];
    ex.forEach(e => { c.fillRect(hx + e - s * 0.018, -s * 0.24, s * 0.036, s * 0.05); });
    if (look.longs) { c.fillStyle = look.cheveux; c.fillRect(hx - s * 0.19, -s * 0.3, s * 0.07, s * 0.3); c.fillRect(hx + s * 0.12, -s * 0.3, s * 0.07, s * 0.3); }
    if (look.barbe) { c.fillStyle = look.cheveux; c.beginPath(); c.arc(hx, -s * 0.15, s * 0.1, 0, Math.PI); c.fill(); }
  }
  if (look.casquette) { c.fillStyle = look.casquette; c.beginPath(); c.arc(hx, -s * 0.3, s * 0.17, Math.PI, 0); c.fill(); if (dir === 'down') c.fillRect(hx - s * 0.17, -s * 0.31, s * 0.34, s * 0.06); }
  c.restore();
}

export const COACH = { manteau: '#2a3a4a', bande: '#d8b040', peau: '#e8c4a0', cheveux: '#3a2820', jambes: '#1e2630' };
const PEAUX = ['#f0d4b8', '#e8c4a0', '#c89070', '#8a5a3a', '#5a3a24'];
const CHEVEUX = ['#1a1414', '#3a2820', '#6a4a2a', '#a86a3a', '#c8b070', '#2a2020'];
export function lookJoueur(j, club, dir = 'down') {
  let h = 0; for (const ch of j.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { manteau: club.c1, bande: club.c2, short: club.c2 === '#ffffff' || club.c2 === '#f0f0f0' ? '#f0f0f0' : '#20242a', peau: PEAUX[h % 5], cheveux: CHEVEUX[(h >> 3) % 6], num: j.num, jambes: club.c1, barbe: (h >> 7) % 5 === 0 };
}

// écusson SVG
export function ecusson(club, size = 64) {
  const init = club.court.slice(0, 3);
  return `<svg class="ecu" width="${size}" height="${size * 1.12}" viewBox="0 0 64 72"><path d="M4 6 L32 2 L60 6 L58 40 Q54 60 32 70 Q10 60 6 40 Z" fill="${club.c1}" stroke="#111" stroke-width="3"/>
  <path d="M32 2 L60 6 L58 40 Q54 60 32 70 Z" fill="${club.c2}" opacity=".28"/><rect x="10" y="24" width="44" height="16" rx="3" fill="${club.c2}" opacity=".95"/>
  <text x="32" y="36.5" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="13" fill="${club.c1}">${init}</text>
  <circle cx="32" cy="52" r="6" fill="#fff" stroke="#111" stroke-width="1.5"/><path d="M32 47 l2.5 3 -1 3.5 h-3 l-1 -3.5z" fill="#111"/></svg>`;
}
export function dot(club) { return `<span class="dot" style="background:${club.c1};box-shadow:inset 0 0 0 3px ${club.c2}"></span>`; }
