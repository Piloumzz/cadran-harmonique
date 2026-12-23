// Hors ligne. Le code vient du réseau d'abord (toujours à jour), les sons et polices du cache d'abord (ils ne changent pas).
// Si tu régénères samples/, change le numéro de SONS pour que les navigateurs les reprennent.
const APP = 'cadran-app-3', SONS = 'cadran-sons-1';
const BASE = ['./', 'css/app.css', 'icon.svg', 'manifest.webmanifest', 'fonts/inter-latin-wght-normal.woff2', 'fonts/sora-latin-wght-normal.woff2',
  ...['app', 'audio', 'bank', 'bank-data', 'coach', 'data', 'glass', 'judge', 'menu', 'motion', 'staff', 'technique', 'theory', 'voicing'].map(f => `js/${f}.js`)];

self.addEventListener('install', e => { e.waitUntil(caches.open(APP).then(c => c.addAll(BASE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  // caches est partagé par tous les sites du même domaine github.io : ne supprimer que les nôtres.
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('cadran-') && k !== APP && k !== SONS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Rangé sans ?v= : une seule copie de chaque fichier, la dernière.
const keep = async (name, req, res) => { if (res.ok && res.status === 200) await (await caches.open(name)).put(req.url.split('?')[0], res.clone()); return res; };
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || !req.url.startsWith(self.registration.scope)) return;
  if (/\.(mp3|woff2)$/.test(url.pathname)) e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => keep(SONS, req, r))));
  // no-cache : le navigateur redemande au serveur si sa copie est à jour, au lieu de la garder 10 minutes.
  else e.respondWith(fetch(req.mode === 'navigate' ? req.url : req, { cache: 'no-cache' }).then(r => keep(APP, req, r)).catch(async err => (await caches.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' && await caches.match('./')) || Promise.reject(err)));
});
