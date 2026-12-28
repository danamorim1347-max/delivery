import { db } from "./firebase-config.js";
import { doc, getDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

const params = new URLSearchParams(window.location.search);
const estId = params.get('est');
const pedidoId = params.get('pedido');

function fmt(v) { return `R$ ${(v || 0).toFixed(2).replace('.', ',')}`; }

async function init() {
    if (!estId || !pedidoId) return;
    document.getElementById('sem-pedido').classList.add('hidden');
    const container = document.getElementById('detalhes-entrega');
    container.classList.remove('hidden');
    container.innerHTML = '<div class="bg-white rounded-3xl p-6 shadow-sm text-center text-gray-500">Carregando entrega...</div>';

    let loja = {};
    try {
        const snapLoja = await getDoc(doc(db, "estabelecimentos", estId));
        if (snapLoja.exists()) loja = snapLoja.data();
    } catch (e) {}

    onSnapshot(doc(db, `pedidos_${estId}`, pedidoId), (snap) => {
        if (!snap.exists()) {
            container.innerHTML = '<div class="bg-white rounded-3xl p-6 shadow-sm text-center text-gray-500">Pedido não encontrado.</div>';
            return;
        }
        const p = snap.data();
        const itens = (p.itens || []).map(i => `<div class="flex justify-between py-1 text-sm"><span>${i.quantidade || 1}x ${i.nome}</span><span class="font-semibold">${fmt((i.preco || 0) * (i.quantidade || 1))}</span></div>`).join('');
        const mapa = p.lat_cliente && p.lng_cliente
            ? `https://www.google.com/maps/dir/?api=1&destination=${p.lat_cliente},${p.lng_cliente}`
            : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(p.endereco || '')}`;
        const whatsCliente = (p.cliente_whatsapp || '').replace(/\D/g, '');
        const whatsLoja = (loja.whatsapp || '').replace(/\D/g, '');
        container.innerHTML = `
        <div class="bg-white rounded-3xl p-5 shadow-sm">
            <div class="flex justify-between items-center mb-3">
                <h2 class="font-bold text-gray-800">Pedido #${pedidoId.slice(-6)}</h2>
                <span class="text-xs px-3 py-1 rounded-full bg-red-100 text-red-700 font-bold">${p.status || 'Novo'}</span>
            </div>
            <div class="text-sm space-y-1">
                <div>👤 <b>${p.cliente_nome || 'Cliente'}</b></div>
                <div>📍 ${p.endereco || '-'} ${p.complemento ? '• ' + p.complemento : ''}</div>
                <div>💳 ${p.pagamento || '-'} ${p.troco ? '• Troco para ' + fmt(p.troco) : ''}</div>
            </div>
            <div class="border-t mt-3 pt-3">${itens}</div>
            <div class="border-t mt-2 pt-2 space-y-1 text-sm">
                <div class="flex justify-between"><span class="text-gray-500">Taxa de entrega</span><span>${fmt(p.taxa_entrega)}</span></div>
                <div class="flex justify-between text-lg font-extrabold"><span>Total a cobrar</span><span class="text-red-600">${fmt(p.total)}</span></div>
            </div>
        </div>
        <a href="${mapa}" target="_blank" class="block w-full bg-blue-600 text-white text-center py-4 rounded-2xl font-bold shadow-lg active:scale-95 transition">🧭 Abrir rota no mapa</a>
        ${whatsCliente ? `<a href="https://wa.me/55${whatsCliente}" target="_blank" class="block w-full bg-green-600 text-white text-center py-4 rounded-2xl font-bold shadow-lg active:scale-95 transition"><i class="fab fa-whatsapp"></i> Falar com o cliente</a>` : ''}
        ${whatsLoja ? `<a href="https://wa.me/55${whatsLoja}?text=${encodeURIComponent('✅ Entreguei o pedido #' + pedidoId.slice(-6))}" target="_blank" class="block w-full bg-gray-900 text-white text-center py-4 rounded-2xl font-bold shadow-lg active:scale-95 transition">✅ Avisar loja que entreguei</a>` : ''}`;
    }, () => {
        container.innerHTML = '<div class="bg-white rounded-3xl p-6 shadow-sm text-center text-gray-500">Erro ao carregar a entrega.</div>';
    });
}

init();
