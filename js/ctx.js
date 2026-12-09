// État partagé entre les modules d'interface.
export const C = {
  G: null,          // partie en cours (sauvegardée)
  rng: null,        // hasard de l'interface
  reglages: { son: true, musique: false, vibration: true },
  busy: false,      // un dialogue ou un menu bloque le déplacement
};
export const $ = id => document.getElementById(id);
export const wait = ms => new Promise(r => setTimeout(r, ms));
export function toast(t, ms = 3500) { const el = $('toast'); el.innerHTML = t; el.classList.add('on'); clearTimeout(toast.tm); toast.tm = setTimeout(() => el.classList.remove('on'), ms); }
export function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

// Toucher fiable sur téléphone : pointerup, touchend ou click, le premier gagne (repris de Brumes).
// Un doigt qui glisse (défilement d'une liste) n'est pas un toucher : au-delà de 10 px de déplacement, on ignore.
export function tap(el, fn) {
  const born = performance.now(); let last = 0, start = null;
  const pos = e => { const p = e.changedTouches?.[0] || e.touches?.[0] || e; return p && p.clientX != null ? { x: p.clientX, y: p.clientY } : null; };
  const down = e => { start = pos(e); };
  el.addEventListener('pointerdown', down); el.addEventListener('touchstart', down, { passive: true });
  el.addEventListener('pointercancel', () => { start = { annule: true }; });
  const go = e => {
    const now = performance.now();
    if (el.disabled || now - born < 60 || now - last < 400) return;
    if (start && e.type !== 'click') {
      const p = pos(e);
      if (start.annule || (p && Math.hypot(p.x - start.x, p.y - start.y) > 10)) { start = null; return; }
    }
    last = now; try { if (e && e.cancelable) e.preventDefault(); } catch (_) { /* rien */ }
    setTimeout(() => { try { fn(e); } catch (err) { console.error(err); toast('Erreur : ' + err.message); } }, 0);
  };
  el.addEventListener('pointerup', go); el.addEventListener('touchend', go, { passive: false }); el.addEventListener('click', go);
}
