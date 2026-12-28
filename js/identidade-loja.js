// Identidade própria de cada estabelecimento: logo vira ícone do app,
// nome da loja vira nome do app instalado e título da página.
export function aplicarIdentidadeLoja(nome, logo, startUrl) {
    if (!nome && !logo) return;
    if (nome) document.title = nome;
    if (logo) {
        let favicon = document.querySelector('link[rel="icon"]');
        if (!favicon) { favicon = document.createElement('link'); favicon.rel = 'icon'; document.head.appendChild(favicon); }
        favicon.href = logo;
        let apple = document.querySelector('link[rel="apple-touch-icon"]');
        if (!apple) { apple = document.createElement('link'); apple.rel = 'apple-touch-icon'; document.head.appendChild(apple); }
        apple.href = logo;
    }
    const manifest = {
        name: nome || 'MultiDelivery',
        short_name: (nome || 'MultiDelivery').slice(0, 12),
        start_url: startUrl || window.location.href,
        scope: './',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#dc2626',
        icons: logo ? [
            { src: logo, sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: logo, sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
        ] : [{ src: 'icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }]
    };
    const blob = new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' });
    let link = document.querySelector('link[rel="manifest"]');
    if (!link) { link = document.createElement('link'); link.rel = 'manifest'; document.head.appendChild(link); }
    link.href = URL.createObjectURL(blob);
}
