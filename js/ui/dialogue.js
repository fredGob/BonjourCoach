// Boîte de dialogue en bas de l'écran (comme dans Brumes) et panneaux par-dessus le jeu.
import { $, tap } from '../ctx.js';
import { sfx } from '../audio.js';

let dlgNext = null;
// parleur(nom) : le complexe met en lumière la personne qui parle (null = plus personne)
export const dlgHooks = { parleur: null };
export function dialogOpen() { return !!dlgNext; }
export function advance() { if (dlgNext) { const r = dlgNext; dlgNext = null; r(); sfx.menu(); return true; } return false; }
// lines : texte ou liste ; chaque élément peut être [qui, texte]
export function say(lines, who = '', narre = false) {
  if (!Array.isArray(lines)) lines = [lines];
  return new Promise(async res => {
    const d = $('dlg'); d.classList.add('on'); d.classList.toggle('narre', narre);
    for (const l of lines) {
      const [w, t] = Array.isArray(l) ? l : [who, l];
      $('dlgWho').textContent = w || ''; $('dlgTxt').innerHTML = t;
      try { dlgHooks.parleur?.(w || null); } catch (e) { console.error(e); }
      await new Promise(r => { setTimeout(() => { dlgNext = r; }, 120); });
    }
    d.classList.remove('on'); dlgNext = null;
    try { dlgHooks.parleur?.(null); } catch (e) { console.error(e); }
    res();
  });
}
export const narrate = lines => say(lines, '', true);
// pendant que l'IA réfléchit : la boîte de dialogue affiche « … » (non cliquable), puis la promesse se résout
export async function enAttente(who, promesse) {
  const d = $('dlg'); d.classList.add('on'); d.classList.remove('narre');
  $('dlgWho').textContent = who || ''; $('dlgTxt').innerHTML = '<span class="ecrit">…</span>';
  try { dlgHooks.parleur?.(who || null); } catch (e) { /* rien */ }
  try { return await promesse; } finally { if (!dlgNext) d.classList.remove('on'); }
}
$('dlg').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); advance(); });

let closed1 = null, closed2 = null;
export function openPanel(html, { top = false, close = true, keep = false, cls = '' } = {}) {
  const ov = $(top ? 'ov2' : 'ov'), p = $(top ? 'panel2' : 'panel'), y = p.scrollTop, was = ov.classList.contains('on');
  p.className = 'panel' + (cls ? ' ' + cls : '');   // cls : mise en page propre à un écran (ex. tq, tactique sans défilement)
  p.innerHTML = (close ? '<button class="xbtn" data-x aria-label="Fermer">✕</button>' : '') + html;
  ov.classList.add('on'); p.scrollTop = keep && was ? y : 0;
  const x = p.querySelector('[data-x]'); if (x) tap(x, () => { sfx.menu(); closePanel(top); });
  return p;
}
export function closePanel(top = false) {
  $(top ? 'ov2' : 'ov').classList.remove('on');
  const r = top ? closed2 : closed1; if (top) closed2 = null; else closed1 = null; if (r) r();
}
export function whenClosed(top = false) { return new Promise(r => { if (top) closed2 = r; else closed1 = r; }); }
export function closeAll() { closePanel(true); closePanel(false); }
export function bind(p, sel, fn) { p.querySelectorAll(sel).forEach(el => tap(el, () => fn(el))); }

// question à choix multiples ; options : texte ou { t, sub }
export function choice(question, options, { intro = '' } = {}) {
  return new Promise(res => {
    const p = openPanel(`<h3>${question}</h3>${intro}<div class="col">${options.map((o, i) => `<button class="btn" data-i="${i}" style="text-align:left">${typeof o === 'string' ? o : `${o.t}${o.sub ? `<br><small class="muted">${o.sub}</small>` : ''}`}</button>`).join('')}</div>`, { close: false, top: true });
    bind(p, '[data-i]', el => { sfx.menu(); closePanel(true); res(+el.dataset.i); });
  });
}
// saisie libre (demande de Fred, 14/12) : le coach écrit ce qu'il veut ; renvoie le texte, ou null s'il arrête là
export function saisie(question, { place = 'Écris ta réponse…', arreter = '' } = {}) {
  return new Promise(res => {
    const p = openPanel(`<h3>${question}</h3><form class="tsaisie" autocomplete="off"><input type="text" maxlength="240" enterkeyhint="send" placeholder="${place}"><button class="btn small" type="submit">Envoyer</button></form>${arreter ? `<button class="btn small" data-stop style="margin-top:8px">${arreter}</button>` : ''}`, { close: false, top: true });
    const inp = p.querySelector('input'), form = p.querySelector('form');
    setTimeout(() => inp.focus(), 50);
    form.addEventListener('submit', e => { e.preventDefault(); const t = inp.value.replace(/\s+/g, ' ').trim(); if (!t) return; sfx.menu(); closePanel(true); res(t.slice(0, 240)); });
    bind(p, '[data-stop]', () => { sfx.menu(); closePanel(true); res(null); });
  });
}
export function confirmBox(q, yes = 'Oui', no = 'Non') { return choice(q, [yes, no]).then(i => i === 0); }
