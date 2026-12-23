// Fonctionnement hors ligne. Réseau d'abord (toujours la dernière version en ligne), cache si hors ligne.
const VERSION = 'bonjour-coach-0.29.2';
const FICHIERS = [
  './', './index.html', './manifest.webmanifest', './css/style.css',
  './js/main.js', './js/ctx.js', './js/data.js', './js/save.js', './js/audio.js',
  './js/engine/rng.js', './js/engine/tactique.js', './js/engine/combat.js', './js/ui/terrain-match.js', './js/ui/vestiaire.js', './js/ia/mitemps.js', './js/engine/qualites.js', './js/engine/saison.js', './js/engine/semaine.js',
  './js/ui/art.js', './js/ui/dialogue.js', './js/ui/world.js', './js/ui/menus.js', './js/ui/match-ui.js', './js/ui/telephone.js', './js/ui/fiche.js', './js/ui/retour.js', './js/ui/reglages-ia.js', './js/ui/coach.js', './js/ui/titre.js', './js/engine/coach.js', './js/config.js', './js/ia/ia.js', './js/ia/parole.js', './js/ia/banque.js', './js/data/repliques.js', './js/data/quiz.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png',
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
