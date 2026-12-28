const CACHE = 'multidelivery-v1';
const ARQUIVOS = ['./', 'index.html', 'admin.html', 'cliente.html', 'motoboy.html',
  'css/super-admin.css', 'css/admin.css', 'css/cliente.css',
  'js/firebase-config.js', 'js/super-admin.js', 'js/admin.js', 'js/cliente.js', 'js/motoboy.js', 'js/pwa.js',
  'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(fetch(e.request).then(r => { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); return r; }).catch(() => caches.match(e.request)));
});
