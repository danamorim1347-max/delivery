// App instalável: registra o service worker e mostra botão de instalar
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
let promptInstalar = null;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  promptInstalar = e;
  const btn = document.createElement('button');
  btn.textContent = '📲 Instalar app';
  btn.style.cssText = 'position:fixed;bottom:96px;right:16px;z-index:9999;background:#dc2626;color:#fff;border:none;padding:12px 18px;border-radius:999px;font-weight:700;font-size:14px;box-shadow:0 8px 24px rgba(0,0,0,.25);cursor:pointer';
  btn.onclick = async () => { btn.remove(); promptInstalar.prompt(); await promptInstalar.userChoice; promptInstalar = null; };
  document.body.appendChild(btn);
  setTimeout(() => btn.remove(), 30000);
});
