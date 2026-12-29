import { db } from "./firebase-config.js";
import { aplicarIdentidadeLoja } from "./identidade-loja.js";
import { doc, getDoc, collection, onSnapshot, updateDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

const params = new URLSearchParams(window.location.search);
const estId = params.get('est');
const pedidoId = params.get('pedido');
let loja = {};
let pedidos = [];
let abaAtual = 'disponiveis';

function fmt(v) { return `R$ ${Number(v || 0).toFixed(2).replace('.', ',')}`; }
function minhasEntregas() { try { return JSON.parse(localStorage.getItem(`md_minhas_${estId}`) || '[]'); } catch(e) { return []; } }
function salvarMinhas(ids) { localStorage.setItem(`md_minhas_${estId}`, JSON.stringify(ids)); }
function entreguesHoje() { try { return JSON.parse(localStorage.getItem(`md_entregues_${estId}`) || '[]'); } catch(e) { return []; } }

window.aceitarEntrega = function(id) {
    const ids = minhasEntregas();
    if (!ids.includes(id)) { ids.push(id); salvarMinhas(ids); }
    abaAtual = 'minhas'; render();
};
window.iniciarEntrega = async function(id) {
    try { await updateDoc(doc(db, `pedidos_${estId}`, id), { status: 'Em trânsito', saiu_em: Date.now() }); } catch(e) {}
    render();
};
window.marcarEntregue = async function(id) {
    try { await updateDoc(doc(db, `pedidos_${estId}`, id), { status: 'Entregue', entregue_em: Date.now() }); } catch(e) {}
    const p = pedidos.find(x => x.id === id);
    const lista = entreguesHoje();
    if (!lista.some(e => e.id === id)) lista.push({ id, taxa: p?.taxa_entrega || 0, quando: Date.now() });
    localStorage.setItem(`md_entregues_${estId}`, JSON.stringify(lista));
    salvarMinhas(minhasEntregas().filter(x => x !== id));
    if (window.notificarApp) window.notificarApp('✅ Entrega concluída', `Você ganhou ${fmt(p?.taxa_entrega)} nessa entrega`);
    render();
};
window.trocarAbaMotoboy = function(aba) { abaAtual = aba; render(); };

function cardEntrega(p, minha) {
    const mapa = p.lat_cliente && p.lng_cliente
        ? `https://www.google.com/maps/dir/?api=1&destination=${p.lat_cliente},${p.lng_cliente}`
        : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(p.endereco || '')}`;
    const whatsCliente = (p.cliente_whatsapp || '').replace(/\D/g, '');
    const itens = (p.itens || []).map(i => `${i.quantidade || 1}x ${i.nome}`).join(', ');
    return `<div class="bg-white rounded-3xl p-5 shadow-sm space-y-3">
        <div class="flex justify-between items-center">
            <span class="font-extrabold text-gray-800">#${p.id.slice(-6)}</span>
            <span class="text-xs px-3 py-1 rounded-full bg-red-100 text-red-700 font-bold">${p.status || 'Novo'}</span>
        </div>
        <div class="text-sm space-y-1">
            <div>👤 <b>${p.cliente_nome || 'Cliente'}</b></div>
            <div>📍 ${p.endereco || '-'} ${p.complemento ? '• ' + p.complemento : ''}</div>
            <div class="text-gray-500 text-xs">${itens}</div>
            <div>💳 ${p.pagamento || '-'} ${p.troco ? '• Troco para ' + fmt(p.troco) : ''}</div>
        </div>
        <div class="flex justify-between border-t pt-3 text-sm">
            <span class="text-gray-500">Você ganha</span><b class="text-green-600">${fmt(p.taxa_entrega)}</b>
        </div>
        <div class="flex justify-between text-base font-extrabold">
            <span>Cobrar do cliente</span><span class="text-red-600">${fmt(p.total)}</span>
        </div>
        ${minha ? `<div class="grid grid-cols-2 gap-2">
            <a href="${mapa}" target="_blank" class="bg-blue-600 text-white text-center py-3 rounded-2xl font-bold active:scale-95 transition">🧭 Rota</a>
            ${whatsCliente ? `<a href="https://wa.me/${whatsCliente.startsWith('55') && whatsCliente.length > 11 ? whatsCliente : '55' + whatsCliente}" target="_blank" class="bg-green-600 text-white text-center py-3 rounded-2xl font-bold active:scale-95 transition">💬 Cliente</a>` : ''}
            <a href="tel:${whatsCliente}" class="bg-gray-100 text-gray-800 text-center py-3 rounded-2xl font-bold active:scale-95 transition">📞 Ligar</a>
            ${p.status === 'Em trânsito' ? `<button onclick="marcarEntregue('${p.id}')" class="bg-gray-900 text-white py-3 rounded-2xl font-bold active:scale-95 transition">✅ Entreguei</button>` : `<button onclick="iniciarEntrega('${p.id}')" class="bg-orange-500 text-white py-3 rounded-2xl font-bold active:scale-95 transition">🚀 Iniciar entrega</button>`}
        </div>` : `<button onclick="aceitarEntrega('${p.id}')" class="w-full bg-red-600 text-white py-4 rounded-2xl font-extrabold shadow-lg active:scale-95 transition">🛵 Aceitar entrega</button>`}
    </div>`;
}

function render() {
    const container = document.getElementById('detalhes-entrega');
    const minhas = minhasEntregas();
    const hoje = new Date().toDateString();
    const ganhos = entreguesHoje().filter(e => new Date(e.quando).toDateString() === hoje);
    const totalGanhos = ganhos.reduce((s, e) => s + (e.taxa || 0), 0);
    const disponiveis = pedidos.filter(p => ['Pronto', 'Preparando', 'Novo'].includes(p.status) && (p.modo_consumo || 'delivery') === 'delivery' && !minhas.includes(p.id));
    const minhasPedidos = pedidos.filter(p => minhas.includes(p.id) && p.status !== 'Entregue');
    const lista = abaAtual === 'minhas' ? minhasPedidos : disponiveis;
    container.innerHTML = `
    <div class="bg-gray-900 text-white rounded-3xl p-5 shadow-lg">
        <div class="text-xs text-gray-400">Ganhos de hoje • ${ganhos.length} entrega(s)</div>
        <div class="text-3xl font-extrabold text-green-400">${fmt(totalGanhos)}</div>
        <div class="text-xs text-gray-400 mt-1">${loja.nome || 'Loja'} • ${disponiveis.length} disponível(is) • ${minhasPedidos.length} com você</div>
    </div>
    <div class="grid grid-cols-2 gap-2">
        <button onclick="trocarAbaMotoboy('disponiveis')" class="py-3 rounded-2xl font-bold ${abaAtual === 'disponiveis' ? 'bg-red-600 text-white' : 'bg-white text-gray-600'}">📦 Disponíveis (${disponiveis.length})</button>
        <button onclick="trocarAbaMotoboy('minhas')" class="py-3 rounded-2xl font-bold ${abaAtual === 'minhas' ? 'bg-red-600 text-white' : 'bg-white text-gray-600'}">🛵 Minhas (${minhasPedidos.length})</button>
    </div>
    ${lista.length ? lista.map(p => cardEntrega(p, abaAtual === 'minhas')).join('') : `<div class="bg-white rounded-3xl p-8 shadow-sm text-center"><div class="text-5xl mb-3">😴</div><p class="text-gray-500 text-sm">${abaAtual === 'minhas' ? 'Nenhuma entrega com você agora.' : 'Nenhuma entrega disponível no momento. Fica de olho, aviso quando chegar!'}</p></div>`}`;
}

async function init() {
    if (!estId) return;
    document.getElementById('sem-pedido').classList.add('hidden');
    const container = document.getElementById('detalhes-entrega');
    container.classList.remove('hidden');
    container.innerHTML = '<div class="bg-white rounded-3xl p-6 shadow-sm text-center text-gray-500">Carregando entregas...</div>';
    try {
        const snapLoja = await getDoc(doc(db, "estabelecimentos", estId));
        if (snapLoja.exists()) { loja = snapLoja.data(); aplicarIdentidadeLoja((loja.nome || 'Loja') + ' Entregas', loja.logo_url, window.location.href); }
    } catch (e) {}
    if (pedidoId) aceitarEntrega(pedidoId);
    // Notificações push do motoboy (app fechado)
    if (window.pedirPermissaoNotificacao) pedirPermissaoNotificacao();
    if (window.assinarPush) {
        assinarPush().then(async (sub) => {
            if (!sub) return;
            const idDoc = btoa(sub.endpoint).replace(/[^a-zA-Z0-9]/g, '').slice(-40);
            await setDoc(doc(db, `push_loja_${estId}`, 'motoboy_' + idDoc), { subscription: sub, tipo: 'motoboy', atualizado_em: Date.now() });
        }).catch(() => {});
    }
    let primeira = true;
    onSnapshot(collection(db, `pedidos_${estId}`), (snap) => {
        const novos = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.created_at || b.criado_em || 0) - (a.created_at || a.criado_em || 0));
        if (!primeira) {
            const idsAntigos = new Set(pedidos.map(p => p.id));
            const chegou = novos.find(p => !idsAntigos.has(p.id) && ['Novo', 'Preparando', 'Pronto'].includes(p.status));
            if (chegou && window.notificarApp) window.notificarApp('🛵 Nova entrega disponível!', `${chegou.cliente_nome || 'Cliente'} • você ganha ${fmt(chegou.taxa_entrega)}`);
        }
        primeira = false;
        pedidos = novos;
        render();
    }, () => {
        container.innerHTML = '<div class="bg-white rounded-3xl p-6 shadow-sm text-center text-gray-500">Erro ao carregar as entregas.</div>';
    });
}

init();
