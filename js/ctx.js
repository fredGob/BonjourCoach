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
export function tap(el, fn) {
  const born = performance.now(); let last = 0;
  const go = e => {
    const now = performance.now();
    if (el.disabled || now - born < 60 || now - last < 400) return;
    last = now; try { if (e && e.cancelable) e.preventDefault(); } catch (_) { /* rien */ }
    setTimeout(() => { try { fn(e); } catch (err) { console.error(err); toast('Erreur : ' + err.message); } }, 0);
  };
  el.addEventListener('pointerup', go); el.addEventListener('touchend', go, { passive: false }); el.addEventListener('click', go);
}
