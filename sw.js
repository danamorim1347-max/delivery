const CACHE = 'multidelivery-v3';
const ARQUIVOS = ['./', 'index.html', 'admin.html', 'cliente.html', 'motoboy.html',
  'css/super-admin.css', 'css/admin.css', 'css/cliente.css',
  'js/firebase-config.js', 'js/super-admin.js', 'js/admin.js', 'js/cliente.js', 'js/motoboy.js', 'js/pwa.js',
  'icons/icon.svg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(fetch(e.request).then(r => { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); return r; }).catch(() => caches.match(e.request)));
});

self.addEventListener('message', e => {
  if (e.data && e.data.tipo === 'notificar') {
    self.registration.showNotification(e.data.titulo, { body: e.data.corpo, icon: 'icons/icon.svg', badge: 'icons/icon.svg', vibrate: [200, 100, 200] });
  }
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const destino = (e.notification.data && e.notification.data.url) || './'; e.waitUntil(clients.matchAll({ type: 'window' }).then(cs => { if (cs.length) { cs[0].navigate(destino); return cs[0].focus(); } return clients.openWindow(destino); }));
});


self.addEventListener('push', e => {
  let dados = { titulo: 'MultiDelivery', corpo: 'Você tem uma novidade!', url: './' };
  try { dados = { ...dados, ...e.data.json() }; } catch (err) {}
  e.waitUntil(self.registration.showNotification(dados.titulo, { body: dados.corpo, icon: 'icons/icon.svg', badge: 'icons/icon.svg', vibrate: [200, 100, 200], data: { url: dados.url } }));
});
