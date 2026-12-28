// App instalável: registra o service worker e mostra botão de instalar
if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('sw.js');
      reg.update();
      reg.addEventListener('updatefound', () => {
        const novo = reg.installing;
        novo?.addEventListener('statechange', () => {
          if (novo.state === 'activated' && navigator.serviceWorker.controller) location.reload();
        });
      });
    } catch (e) {}
  });
}
let promptInstalar = null;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  promptInstalar = e;
  const btn = document.createElement('button');
  btn.textContent = '📲 Instalar app';
  btn.style.cssText = 'position:fixed;bottom:150px;right:16px;z-index:9999;background:#dc2626;color:#fff;border:none;padding:9px 14px;border-radius:999px;font-weight:700;font-size:12px;box-shadow:0 8px 24px rgba(0,0,0,.25);cursor:pointer';
  btn.onclick = async () => { btn.remove(); promptInstalar.prompt(); await promptInstalar.userChoice; promptInstalar = null; };
  document.body.appendChild(btn);
  setTimeout(() => btn.remove(), 30000);
});

window.notificarApp = function (titulo, corpo) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  if (navigator.serviceWorker && navigator.serviceWorker.controller) {
    navigator.serviceWorker.controller.postMessage({ tipo: 'notificar', titulo, corpo });
  } else {
    new Notification(titulo, { body: corpo, icon: 'icons/icon.svg' });
  }
};
window.pedirPermissaoNotificacao = async function () {
  if ('Notification' in window && Notification.permission === 'default') return Notification.requestPermission();
  return ('Notification' in window) ? Notification.permission : 'denied';
};


// ===== Push com app fechado (Web Push + função no Netlify) =====
window.VAPID_PUBLIC_KEY = 'BIt8eIRnL5bPt8ALV4t4ow97r47VGZUxTe2LMkPD1lLSLSm80znpznfblV86z4w0rh3qKcSHHUQXE6JfwsZv2Mg';
window.PUSH_ENDPOINT = 'https://multidelivery-push.netlify.app/.netlify/functions/send-push';
function urlBase64ParaUint8(base64) {
  const padding = '='.repeat((4 - base64.length % 4) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
}
window.assinarPush = async function () {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return null;
  const permissao = await pedirPermissaoNotificacao();
  if (permissao !== 'granted') return null;
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ParaUint8(window.VAPID_PUBLIC_KEY) });
  return sub.toJSON();
};
window.enviarPush = async function (subscriptions, titulo, corpo, url) {
  try {
    await fetch(window.PUSH_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscriptions, titulo, corpo, url }) });
  } catch (e) {}
};
