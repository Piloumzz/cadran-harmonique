// Hors ligne.
// Site publié : tools/build.mjs remplace BUILD par la liste des fichiers et leur empreinte. Une version s'installe en bloc et vérifiée, ou pas du tout,
// puis elle est servie telle quelle : jamais de mélange entre deux versions. La suivante attend l'accord de l'utilisateur.
// En développement (BUILD = null) : le réseau d'abord, donc toujours le dernier code.
const BUILD = null;
const APP = 'cadran-app-' + (BUILD ? BUILD.v : 'dev'), SONS = 'cadran-sons-1';   // samples/ régénérés : change ce numéro, ici et dans js/ui/offline.js
const BASE = ['./', 'css/app.css', 'icon.svg', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'fonts/inter-latin-wght-normal.woff2', 'fonts/sora-latin-wght-normal.woff2',
  ...['app', 'audio', 'bank', 'bank-data', 'coach', 'data', 'grid', 'judge', 'listen', 'mic', 'progress', 'save', 'share', 'srs', 'staff', 'store', 'technique', 'theory', 'voicing',
    'ui/backup', 'ui/controls', 'ui/ear', 'ui/input', 'ui/intro', 'ui/keyboard', 'ui/library', 'ui/mic', 'ui/modes', 'ui/offline', 'ui/panel', 'ui/player', 'ui/practice', 'ui/render', 'ui/results', 'ui/rhythm', 'ui/round', 'ui/session', 'ui/settings', 'ui/share', 'ui/solo', 'ui/state', 'ui/statsview', 'ui/tech', 'ui/wheel'].map(f => `js/${f}.js`)];

const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function installBuild() {
  try {
    const c = await caches.open(APP);
    await Promise.all(Object.entries(BUILD.files).map(async ([f, sum]) => {
      // « reload » : ni le cache du navigateur ni un serveur en retard ne doivent glisser un fichier d'une autre version.
      const r = await fetch(new Request(f, { cache: 'reload' })), b = await r.arrayBuffer();
      if (!r.ok || hex(await crypto.subtle.digest('SHA-256', b)) !== sum) throw new Error('fichier inattendu : ' + f);
      await c.put(f, new Response(b, { headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream' } }));
    }));
  } catch (e) { await caches.delete(APP); throw e; }   // le navigateur réessaiera ; la version en place continue de servir
}
self.addEventListener('install', e => { e.waitUntil(BUILD ? installBuild() : caches.open(APP).then(c => c.addAll(BASE)).then(() => self.skipWaiting())); });
self.addEventListener('message', e => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('activate', e => {
  // caches est partagé par tous les sites du même domaine github.io : ne supprimer que les nôtres.
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('cadran-') && k !== APP && k !== SONS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const keep = async (name, req, res) => { if (res.status === 200) await (await caches.open(name)).put(req, res.clone()); return res; };
const from = async (name, req) => (await caches.open(name)).match(req, { ignoreSearch: true });
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || !req.url.startsWith(self.registration.scope)) return;
  if (url.pathname.endsWith('.mp3')) e.respondWith(from(SONS, req).then(hit => hit || fetch(req).then(r => keep(SONS, req, r))));
  else if (BUILD) e.respondWith(from(APP, req.mode === 'navigate' ? './' : req).then(hit => hit || fetch(req)));
  else e.respondWith(fetch(req).then(r => keep(APP, req, r)).catch(async err => (await from(APP, req)) || (req.mode === 'navigate' && await from(APP, './')) || Promise.reject(err)));
});
