// Sauvegarde : IndexedDB, 3 emplacements, versions et migrations (même principe que Brumes).
import { coachParDefaut } from './engine/coach.js';
export const SAVE_VERSION = 4;
const DB = 'bonjour-coach', STORE = 'parties', LS = 'bonjour-coach-partie-';
const MIGRATIONS = {
  2: g => { g.tel = g.tel ?? { fils: {}, groupe: -1 }; return g; }, // téléphone (v0.2)
  3: g => { g.moi.banc = g.moi.banc ?? []; return g; }, // feuille de match (v0.3), complétée automatiquement
  4: g => { g.coach = g.coach ?? coachParDefaut(); return g; }, // profil d'entraîneur (v0.14) : l'ancien coach en survêtement, modifiable depuis l'écran titre
};
export function migrate(g) {
  let v = g.v || 1;
  while (v < SAVE_VERSION) { v++; if (MIGRATIONS[v]) g = MIGRATIONS[v](g); g.v = v; }
  return g;
}
let dbp = null;
function db() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    if (!('indexedDB' in self)) return rej(new Error('IndexedDB indisponible'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'slot' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(STORE, mode), s = t.objectStore(STORE), out = fn(s);
    t.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
    t.onerror = () => rej(t.error);
  });
}
export async function askPersistence() {
  try { if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch (e) { /* rien */ }
}
export async function saveSlot(g) {
  const data = JSON.parse(JSON.stringify(g)); data.v = SAVE_VERSION; data.maj = Date.now();
  try { await tx('readwrite', s => s.put(data)); }
  catch (e) { try { localStorage.setItem(LS + g.slot, JSON.stringify(data)); } catch (e2) { /* plein */ } }
}
export async function loadSlot(n) {
  let g = null;
  try { g = await tx('readonly', s => s.get(n)); } catch (e) { /* repli */ }
  if (!g) { try { g = JSON.parse(localStorage.getItem(LS + n)); } catch (e) { g = null; } }
  return g ? migrate(g) : null;
}
export async function deleteSlot(n) {
  try { await tx('readwrite', s => s.delete(n)); } catch (e) { /* rien */ }
  try { localStorage.removeItem(LS + n); } catch (e) { /* rien */ }
}
export async function listSlots() { return Promise.all([1, 2, 3].map(loadSlot)); }
