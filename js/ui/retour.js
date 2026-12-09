// Bouton B : retour. Ferme la fenêtre du dessus (fiche, effectif, tactique…) ou revient en arrière dans le téléphone.
// Quand une fenêtre s'ouvre par-dessus le jeu, le bouton B reste visible en bas à droite (la fenêtre lui laisse la place).
// Clavier : Échap fait la même chose.
import { $ } from '../ctx.js';

// l'élément à « toucher » pour revenir en arrière, ou null s'il n'y a rien à fermer
function cible() {
  if ($('ov2').classList.contains('on')) return $('panel2').querySelector('[data-x]');
  if ($('ov').classList.contains('on')) return $('panel').querySelector('#tBack') || $('panel').querySelector('[data-x]');
  return null;
}
export function retour() { const el = cible(); if (el) { el.click(); return true; } return false; }

function maj() {
  const el = cible(), b = $('bB');
  b.classList.toggle('inactif', !el);
  document.body.classList.toggle('retour-flottant', !!el);
}
export function initRetour() {
  const b = $('bB');
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('press'); retour(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => b.addEventListener(ev, () => b.classList.remove('press')));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') retour(); });
  const obs = new MutationObserver(maj);
  for (const id of ['ov', 'ov2', 'panel', 'panel2']) obs.observe($(id), { attributes: id.startsWith('ov'), attributeFilter: id.startsWith('ov') ? ['class'] : undefined, childList: !id.startsWith('ov') });
  maj();
}
