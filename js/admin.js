import { db, auth, authPronto, urlDoSistema } from "./firebase-config.js";
import { aplicarIdentidadeLoja } from "./identidade-loja.js";
import { collection, addDoc, getDocs, doc, getDoc, setDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

function iconePadrao() {
  const icones = { pizzaria: '🍕', hamburgueria: '🍔', acai: '🥤', restaurante: '🍽️', churrascaria: '🥩', sorveteria: '🍦', padaria: '🥖', mercado: '🛒', farmacia: '💊', bebidas: '🍺', japonesa: '🍣', marmita: '🍱', doceria: '🧁', petshop: '🐶', floricultura: '🌸', outro: '📦' };
  const emoji = icones[estabelecimento?.tipo] || '🍽️';
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='400' height='400'><rect width='100%' height='100%' fill='%23fef2f2'/><text x='50%' y='55%' font-size='180' text-anchor='middle'>${emoji}</text></svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg).replace(/%2523/g, '%23');
}


// db/auth/storage vêm de js/firebase-config.js (configuração única)

// ==================== UPLOAD DE IMAGEM ====================
// A foto é comprimida no próprio aparelho (máx. 900px, JPEG) e
// salva no banco junto do produto/promoção, como data URL.
// Sem serviço externo, sem chave exposta e sem plano pago.
async function uploadImagem(file) {
    return await comprimirImagem(file);
}

function comprimirImagem(file, maxLado = 900) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = () => {
            URL.revokeObjectURL(url);
            const escala = Math.min(1, maxLado / Math.max(img.width, img.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(img.width * escala);
            canvas.height = Math.round(img.height * escala);
            canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
            let qualidade = 0.82;
            let dataUrl = canvas.toDataURL('image/jpeg', qualidade);
            while (dataUrl.length > 700000 && qualidade > 0.4) {
                qualidade -= 0.12;
                dataUrl = canvas.toDataURL('image/jpeg', qualidade);
            }
            if (dataUrl.length > 900000) reject(new Error('Imagem muito grande mesmo comprimida'));
            else resolve(dataUrl);
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Não foi possível ler a imagem')); };
        img.src = url;
    });
}

window.uploadImagemProduto = async function(input) {
    const file = input.files[0];
    if (!file) {
        mostrarToast("Selecione um arquivo!", 'error');
        return;
    }
    
    if (!file.type.startsWith('image/')) {
        mostrarToast("Por favor, selecione apenas imagens (JPG, PNG, GIF)!", 'error');
        input.value = '';
        return;
    }
    
    if (file.size > 5 * 1024 * 1024) {
        mostrarToast("Imagem muito grande! Máximo 5MB.", 'error');
        input.value = '';
        return;
    }
    
    const uploadArea = input.parentElement;
    const originalHTML = uploadArea.innerHTML;
    uploadArea.innerHTML = '<i class="fas fa-spinner fa-spin text-2xl text-gray-400 mb-2"></i><p class="text-xs text-gray-500">Enviando...</p>';
    uploadArea.classList.add('loading');
    
    try {
        const url = await uploadImagem(file);
        if (url) {
            document.getElementById('produto-imagem').value = url;
            const preview = document.getElementById('produto-imagem-preview');
            preview.querySelector('img').src = url;
            preview.classList.remove('hidden');
            mostrarToast("Imagem enviada com sucesso!", 'success');
        } else {
            mostrarToast("Erro ao enviar imagem! Tente novamente.", 'error');
            uploadArea.innerHTML = originalHTML;
        }
    } catch(e) { 
        console.error(e); 
        mostrarToast("Erro ao enviar imagem!", 'error');
        uploadArea.innerHTML = originalHTML;
    } finally {
        uploadArea.classList.remove('loading');
        input.value = '';
    }
};

window.uploadImagemPromocao = async function(input) {
    const file = input.files[0];
    if (!file) {
        mostrarToast("Selecione um arquivo!", 'error');
        return;
    }
    
    if (!file.type.startsWith('image/')) {
        mostrarToast("Por favor, selecione apenas imagens (JPG, PNG, GIF)!", 'error');
        input.value = '';
        return;
    }
    
    if (file.size > 5 * 1024 * 1024) {
        mostrarToast("Imagem muito grande! Máximo 5MB.", 'error');
        input.value = '';
        return;
    }
    
    const uploadArea = input.parentElement;
    const originalHTML = uploadArea.innerHTML;
    uploadArea.innerHTML = '<i class="fas fa-spinner fa-spin text-2xl text-gray-400 mb-2"></i><p class="text-xs text-gray-500">Enviando...</p>';
    uploadArea.classList.add('loading');
    
    try {
        const url = await uploadImagem(file);
        if (url) {
            document.getElementById('promocao-imagem').value = url;
            const preview = document.getElementById('promocao-imagem-preview');
            preview.querySelector('img').src = url;
            preview.classList.remove('hidden');
            mostrarToast("Imagem enviada com sucesso!", 'success');
        } else {
            mostrarToast("Erro ao enviar imagem! Tente novamente.", 'error');
            uploadArea.innerHTML = originalHTML;
        }
    } catch(e) { 
        console.error(e); 
        mostrarToast("Erro ao enviar imagem!", 'error');
        uploadArea.innerHTML = originalHTML;
    } finally {
        uploadArea.classList.remove('loading');
        input.value = '';
    }
};

function limparImagemPreview(tipo) {
    if (tipo === 'produto') {
        document.getElementById('produto-imagem').value = '';
        document.getElementById('produto-imagem-preview').classList.add('hidden');
    } else if (tipo === 'promocao') {
        document.getElementById('promocao-imagem').value = '';
        document.getElementById('promocao-imagem-preview').classList.add('hidden');
    }
}

let estabelecimentoId = null, estabelecimento = null, adminUser = null, produtos = [], categorias = [], pedidos = [], cupons = [], entregadores = [], promocoes = [], filtroPedidosAtual = 'todos', filtroCardapioAtual = 'todos', pedidosListener = null;
let configLocal = { montador_ativado: true, tamanhos_ativados: true, status_loja: 'aberta' };
let pendingStatus = null;
let pedidoSelecionadoParaEntrega = null;

const urlParams = new URLSearchParams(window.location.search);
const estIdUrl = urlParams.get('est');
const nomeEstabelecimento = urlParams.get('nome');

function mostrarToast(mensagem, tipo = 'success') { const toast = document.createElement('div'); toast.className = 'toast-notification'; toast.innerHTML = `<i class="fas ${tipo === 'success' ? 'fa-check-circle' : 'fa-exclamation-circle'}"></i> ${mensagem}`; document.body.appendChild(toast); setTimeout(() => toast.remove(), 3000); }

function atualizarStatusBadge(status) {
    const btns = { aberta: document.getElementById('btn-status-aberta'), pausada: document.getElementById('btn-status-pausada'), fechada: document.getElementById('btn-status-fechada') };
    Object.values(btns).forEach(btn => { if(btn) btn.classList.remove('btn-status-active'); });
    if(status === 'aberta' && btns.aberta) btns.aberta.classList.add('btn-status-active');
    else if(status === 'pausada' && btns.pausada) btns.pausada.classList.add('btn-status-active');
    else if(status === 'fechada' && btns.fechada) btns.fechada.classList.add('btn-status-active');
    const atual = document.getElementById('status-atual-admin');
    if (atual) {
        atual.className = status;
        atual.innerText = status === 'aberta' ? '🟢 LOJA ABERTA' : status === 'pausada' ? '🟡 LOJA PAUSADA' : '🔴 LOJA FECHADA';
    }
}

async function alterarStatusLoja(novoStatus) { if (novoStatus === 'fechada' && !confirm('Tem certeza que quer FECHAR a loja?\n\nOs clientes não vão conseguir fazer pedidos.')) return; if (novoStatus === 'aberta' && configLocal.status_loja !== 'aberta' && !confirm('Tem certeza que quer ABRIR a loja?\n\nOs clientes já vão poder fazer pedidos.')) return; if (novoStatus === 'pausada') { pendingStatus = novoStatus; document.getElementById('modal-pausa').classList.remove('hidden'); } else { await aplicarStatusLoja(novoStatus); } }
function fecharModalPausa() { document.getElementById('modal-pausa').classList.add('hidden'); pendingStatus = null; }
async function confirmarPausa() { document.getElementById('modal-pausa').classList.add('hidden'); if (pendingStatus) { await aplicarStatusLoja(pendingStatus); pendingStatus = null; } }
async function aplicarStatusLoja(novoStatus) { try { const configRef = doc(db, "configuracoes_estabelecimento", estabelecimentoId); await updateDoc(configRef, { status_loja: novoStatus, loja_aberta: novoStatus === 'aberta', pedidos_pausados: novoStatus === 'pausada', updated_at: new Date().getTime() }); configLocal.status_loja = novoStatus; atualizarStatusBadge(novoStatus); mostrarToast(`Loja ${novoStatus === 'aberta' ? 'Aberta' : (novoStatus === 'pausada' ? 'Pausada' : 'Fechada')}`, 'success'); } catch (error) { mostrarToast("Erro ao alterar status!", 'error'); } }

async function init() {
    console.log("Iniciando...");
    document.getElementById('initial-loading').style.display = 'none';
    if (!estIdUrl) { alert("Link inválido!"); window.location.href = window.location.pathname; return; }
    estabelecimentoId = estIdUrl;
    if (nomeEstabelecimento) document.getElementById('login-nome').innerHTML = decodeURIComponent(nomeEstabelecimento);
    document.getElementById('login-estabelecimento-id').value = estabelecimentoId;
    document.getElementById('register-estabelecimento-id').value = estabelecimentoId;
    
    const estRef = doc(db, "estabelecimentos", estabelecimentoId);
    const estSnap = await getDoc(estRef);
    if (estSnap.exists()) {
        estabelecimento = { id: estSnap.id, ...estSnap.data() };
        if (nomeEstabelecimento) document.getElementById('register-nome-estabelecimento').innerHTML = decodeURIComponent(nomeEstabelecimento);
        else document.getElementById('register-nome-estabelecimento').innerHTML = estabelecimento.nome;
        if (estabelecimento.status === 'bloqueado') { document.body.innerHTML = '<div class="flex items-center justify-center min-h-screen p-4"><div class="text-center"><div class="text-5xl mb-4">🔒</div><h1 class="text-xl font-bold">Estabelecimento Bloqueado</h1><p class="text-gray-500 mt-2">Contate o suporte.</p></div></div>'; return; }
        // Logo e nome da loja já na tela de login/cadastro
        try {
            const cfgSnap = await getDoc(doc(db, "configuracoes_estabelecimento", estabelecimentoId));
            const cfg = cfgSnap.exists() ? cfgSnap.data() : {};
            const logoLoja = cfg.logo_url || estabelecimento.logo_url;
            if (estabelecimento.importacao_ativada === true) document.getElementById('btn-importar-cardapio')?.classList.remove('hidden');
            const nomeLoja = cfg.nome_estabelecimento || estabelecimento.nome;
            if (nomeLoja) { document.getElementById('login-nome').innerText = nomeLoja; document.getElementById('register-nome-estabelecimento').innerText = nomeLoja; }
            if (logoLoja) {
                const ll = document.getElementById('login-logo');
                ll.src = logoLoja; ll.classList.remove('hidden');
                document.getElementById('login-emoji').classList.add('hidden');
                aplicarIdentidadeLoja(nomeLoja, logoLoja, window.location.href);
                const al = document.getElementById('admin-logo'); if (al) al.src = logoLoja;
                const an = document.getElementById('admin-nome'); if (an && nomeLoja) an.innerText = nomeLoja;
            }
        } catch(e) {}
        if (estabelecimento.admin_uid) { document.getElementById('view-register').classList.add('hidden'); }
        else { document.getElementById('view-register').classList.remove('hidden'); document.getElementById('view-login').classList.add('hidden'); }
    }
    
    await Promise.race([authPronto, new Promise(r => setTimeout(r, 2000))]);
    setTimeout(() => { const c = document.getElementById('carregando-admin'); if (c) { c.remove(); if (document.getElementById('view-admin').classList.contains('hidden') && document.getElementById('view-register').classList.contains('hidden')) document.getElementById('view-login').classList.remove('hidden'); } }, 6000);
    onAuthStateChanged(auth, async (user) => {
        if (user) {
            const estRef2 = doc(db, "estabelecimentos", estabelecimentoId);
            const estSnap2 = await getDoc(estRef2);
            const dadosEst = estSnap2.exists() ? estSnap2.data() : {};
            const vencida = dadosEst.data_vencimento && new Date(dadosEst.data_vencimento + 'T23:59:59') < new Date();
            if (estSnap2.exists() && (dadosEst.admin_uid === user.uid || dadosEst.admin_email === user.email || dadosEst.proprietario_email === user.email) && dadosEst.status === 'ativo' && !vencida) {
                adminUser = user;
                await carregarDadosAdmin();
                document.getElementById('view-register').classList.add('hidden');
                document.getElementById('view-login').classList.add('hidden');
                document.getElementById('view-admin').classList.remove('hidden');
            } else if (estSnap2.exists() && (dadosEst.status === 'bloqueado' || vencida)) { mostrarToast(vencida ? 'Plano vencido! Renove para continuar.' : 'Estabelecimento bloqueado!', 'error'); await signOut(auth); document.getElementById('view-login').classList.remove('hidden'); }
            else if (!dadosEst.admin_uid) { document.getElementById('view-login').classList.add('hidden'); document.getElementById('view-register').classList.remove('hidden'); }
            else document.getElementById('view-login').classList.remove('hidden');
        } else if (estabelecimento && !estabelecimento.admin_uid) {
            document.getElementById('view-login').classList.add('hidden');
            document.getElementById('view-register').classList.remove('hidden');
        } else {
            document.getElementById('view-login').classList.remove('hidden');
        }
        document.getElementById('carregando-admin')?.remove();
    });
}

async function finalizarCadastro() {
    const nome = document.getElementById('register-nome').value, email = document.getElementById('register-email').value, whatsapp = document.getElementById('register-whatsapp').value, senha = document.getElementById('register-senha').value, confirmar = document.getElementById('register-confirmar').value, errorDiv = document.getElementById('register-error');
    errorDiv.classList.add('hidden');
    if (!nome || !email || !senha) { errorDiv.textContent = "Preencha todos os campos!"; errorDiv.classList.remove('hidden'); return; }
    if (senha !== confirmar) { errorDiv.textContent = "As senhas não coincidem!"; errorDiv.classList.remove('hidden'); return; }
    if (senha.length < 6) { errorDiv.textContent = "Mínimo 6 caracteres!"; errorDiv.classList.remove('hidden'); return; }
    try {
        let user;
        try {
            const userCredential = await createUserWithEmailAndPassword(auth, email, senha);
            user = userCredential.user;
        } catch (e) {
            if (e.code !== 'auth/email-already-in-use') throw e;
            const login = await signInWithEmailAndPassword(auth, email, senha);
            user = login.user;
        }
        const estRef = doc(db, "estabelecimentos", estabelecimentoId);
        await updateDoc(estRef, { admin_uid: user.uid, admin_email: email, admin_nome: nome, admin_whatsapp: whatsapp, data_cadastro_admin: new Date().getTime(), status: 'ativo' });
        const configRef = doc(db, "configuracoes_estabelecimento", estabelecimentoId);
        await setDoc(configRef, { nome_estabelecimento: estabelecimento.nome, tipo_estabelecimento: estabelecimento.tipo, whatsapp: whatsapp, pedido_minimo: 35, taxa_base: 6, preco_km: 2.5, loja_aberta: true, status_loja: 'aberta', pedidos_pausados: false, montador_ativado: true, tamanhos_ativados: true, criado_em: new Date().getTime() }, { merge: true });
        const categoriasPorTipo = {
            pizzaria: ["Destaques", "Pizzas Salgadas", "Pizzas Doces", "Esfihas", "Combos", "Adicionais", "Bebidas", "Sobremesas"],
            hamburgueria: ["Destaques", "Hambúrgueres", "Combos", "Porções", "Adicionais", "Bebidas", "Sobremesas"],
            acai: ["Destaques", "Açaí", "Combos", "Adicionais", "Bebidas", "Sobremesas"],
            restaurante: ["Destaques", "Pratos Principais", "Combos", "Porções", "Adicionais", "Bebidas", "Sobremesas"],
            churrascaria: ["Destaques", "Carnes", "Espetinhos", "Porções", "Combos", "Adicionais", "Bebidas", "Sobremesas"],
            sorveteria: ["Destaques", "Sorvetes", "Picolés", "Adicionais", "Bebidas"],
            padaria: ["Destaques", "Pães", "Salgados", "Doces", "Adicionais", "Bebidas"],
            mercado: ["Destaques", "Mercearia", "Hortifruti", "Carnes", "Bebidas", "Limpeza", "Higiene"],
            farmacia: ["Destaques", "Medicamentos", "Vitaminas", "Higiene", "Beleza", "Infantil"],
            bebidas: ["Destaques", "Cervejas", "Destilados", "Vinhos", "Sem Álcool", "Gelo e Petiscos"],
            japonesa: ["Destaques", "Sushis", "Sashimis", "Temakis", "Combos", "Adicionais", "Bebidas", "Sobremesas"],
            marmita: ["Destaques", "Marmitas", "Combos", "Adicionais", "Bebidas", "Sobremesas"],
            doceria: ["Destaques", "Bolos", "Doces", "Salgados", "Adicionais", "Bebidas"],
            petshop: ["Destaques", "Rações", "Petiscos", "Higiene", "Brinquedos", "Medicamentos"],
            floricultura: ["Destaques", "Buquês", "Arranjos", "Plantas", "Cestas", "Adicionais"],
            outro: ["Destaques", "Principais", "Combos", "Adicionais", "Bebidas", "Sobremesas"]
        };
        const catsPadrao = (categoriasPorTipo[estabelecimento.tipo] || categoriasPorTipo.outro).map((nome, i) => ({ nome, ordem: i + 1 }));
        for (const cat of catsPadrao) await addDoc(collection(db, `categorias_${estabelecimentoId}`), { ...cat, estabelecimento_id: estabelecimentoId, created_at: new Date().getTime() });
        mostrarToast("Cadastro realizado!", 'success'); setTimeout(() => location.reload(), 1500);
    } catch (error) { errorDiv.textContent = error.message; errorDiv.classList.remove('hidden'); }
}

async function processarLogin() { const email = document.getElementById('login-email').value, senha = document.getElementById('login-senha').value, errorDiv = document.getElementById('login-error'); errorDiv.classList.add('hidden'); if (!email || !senha) { errorDiv.textContent = "Preencha email e senha!"; errorDiv.classList.remove('hidden'); return; } try { await signInWithEmailAndPassword(auth, email, senha); } catch (error) { errorDiv.textContent = "Email ou senha incorretos!"; errorDiv.classList.remove('hidden'); } }

async function carregarDadosAdmin() {
    const estRef = doc(db, "estabelecimentos", estabelecimentoId); const estSnap = await getDoc(estRef);
    if (estSnap.exists()) {
        estabelecimento = { id: estSnap.id, ...estSnap.data() };
        document.getElementById('admin-nome').innerText = estabelecimento.nome;
        document.getElementById('admin-tipo').innerText = estabelecimento.tipo || 'Estabelecimento';
        document.getElementById('admin-email').innerText = adminUser.email;
        const linkCliente = estabelecimento.slug ? `${window.location.origin}/${estabelecimento.slug}` : urlDoSistema(`cliente.html?est=${estabelecimentoId}&nome=${encodeURIComponent(estabelecimento.nome)}`);
        document.getElementById('cliente-link').innerHTML = linkCliente;
    }
    await carregarConfiguracoes(); await carregarCategorias(); await garantirCategoriasPadrao(); await carregarProdutos(); await carregarCupons(); await carregarEntregadores(); await carregarPromocoes(); await iniciarListenerPedidos(); switchTab('dashboard');
}

async function carregarEntregadores() { const elLink = document.getElementById('link-app-entregador'); if (elLink) elLink.innerText = urlDoSistema(`motoboy.html?est=${estabelecimentoId}`); try { const snap = await getDocs(collection(db, `entregadores_${estabelecimentoId}`)); entregadores = snap.docs.map(d => ({ id: d.id, ...d.data() })); renderEntregadores(); document.getElementById('dashboard-entregadores').innerText = entregadores.length; } catch(e) { console.error(e); } }

function renderEntregadores() {
    const container = document.getElementById('lista-entregadores');
    if (entregadores.length === 0) { container.innerHTML = '<div class="col-span-full text-center py-8 text-gray-500">Nenhum entregador cadastrado</div>'; return; }
    container.innerHTML = entregadores.map(e => `<div class="bg-white rounded-2xl p-4 shadow-sm"><div class="flex justify-between items-start"><div><div class="font-bold text-gray-800">${e.nome}</div><div class="text-sm text-gray-500">${e.veiculo} • ${e.whatsapp}</div><div class="text-xs ${e.ativo !== false ? 'text-green-600' : 'text-red-600'} mt-1">${e.ativo !== false ? '🟢 Ativo' : '🔴 Inativo'}</div></div><div class="flex gap-2"><button onclick="toggleEntregador('${e.id}')" class="px-3 py-1 rounded-lg text-sm ${e.ativo !== false ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'}"><i class="fas ${e.ativo !== false ? 'fa-pause' : 'fa-play'}"></i></button><button onclick="excluirEntregador('${e.id}')" class="px-3 py-1 bg-red-100 text-red-600 rounded-lg text-sm"><i class="fas fa-trash"></i></button></div></div></div>`).join('');
}

async function salvarEntregador() {
    const id = document.getElementById('entregador-id').value, nome = document.getElementById('entregador-nome').value, whatsapp = document.getElementById('entregador-whatsapp').value, veiculo = document.getElementById('entregador-veiculo').value, ativo = document.getElementById('entregador-ativo').checked;
    if (!nome || !whatsapp) { mostrarToast("Preencha nome e WhatsApp!", 'error'); return; }
    const dados = { nome, whatsapp, veiculo, ativo, updated_at: new Date().getTime() };
    try {
        if (!id) { dados.created_at = new Date().getTime(); await addDoc(collection(db, `entregadores_${estabelecimentoId}`), dados); mostrarToast("Entregador cadastrado!", 'success'); }
        else { await updateDoc(doc(db, `entregadores_${estabelecimentoId}`, id), dados); mostrarToast("Entregador atualizado!", 'success'); }
        fecharModalEntregador(); await carregarEntregadores();
    } catch(e) { mostrarToast("Erro ao salvar: " + e.message, 'error'); }
}

async function toggleEntregador(id) { const e = entregadores.find(e2 => e2.id === id); if (!e) return; await updateDoc(doc(db, `entregadores_${estabelecimentoId}`, id), { ativo: e.ativo === false ? true : false }); await carregarEntregadores(); }
async function excluirEntregador(id) { if (!confirm("Excluir entregador?")) return; await deleteDoc(doc(db, `entregadores_${estabelecimentoId}`, id)); await carregarEntregadores(); mostrarToast("Entregador excluído!", 'success'); }
function abrirModalEntregador() { document.getElementById('entregador-id').value = ''; document.getElementById('entregador-nome').value = ''; document.getElementById('entregador-whatsapp').value = ''; document.getElementById('entregador-veiculo').value = 'Moto'; document.getElementById('entregador-ativo').checked = true; document.getElementById('modal-entregador').classList.remove('hidden'); }
function fecharModalEntregador() { document.getElementById('modal-entregador').classList.add('hidden'); }

function mostrarSelecionarEntregador(pedidoId) {
    const ativos = entregadores.filter(e => e.ativo !== false);
    if (ativos.length === 0) {
        mostrarToast("Nenhum entregador ativo! Cadastre um entregador primeiro.", 'error');
        return;
    }
    pedidoSelecionadoParaEntrega = pedidoId;
    if (ativos.length === 1) {
        entregadorSelecionadoParaEntrega = ativos[0].id;
        document.getElementById('lista-entregadores-selecao').innerHTML = `<div class="text-center font-bold text-gray-800 mb-1">${ativos[0].nome}</div>`;
        document.getElementById('opcoes-envio-entregador').classList.remove('hidden');
        document.getElementById('modal-selecionar-entregador').classList.remove('hidden');
        return;
    }
    pedidoSelecionadoParaEntrega = pedidoId;
    const container = document.getElementById('lista-entregadores-selecao');
    container.innerHTML = ativos.map(e => `
        <button onclick="selecionarEntregador('${e.id}')" class="w-full p-3 bg-gray-50 rounded-xl text-left mb-2 hover:bg-gray-100 transition">
            <div class="font-bold">${e.nome}</div>
            <div class="text-sm text-gray-500">${e.veiculo} • ${e.whatsapp}</div>
        </button>
    `).join('');
    document.getElementById('modal-selecionar-entregador').classList.remove('hidden');
}

function fecharModalSelecionarEntregador() { document.getElementById('opcoes-envio-entregador').classList.add('hidden');
    document.getElementById('modal-selecionar-entregador').classList.add('hidden');
    pedidoSelecionadoParaEntrega = null;
}

let entregadorSelecionadoParaEntrega = null;
window.selecionarEntregador = function(entregadorId) {
    entregadorSelecionadoParaEntrega = entregadorId;
    const e = entregadores.find(x => x.id === entregadorId);
    document.getElementById('lista-entregadores-selecao').innerHTML = `<div class="text-center font-bold text-gray-800 mb-1">${e?.nome || ''}</div>`;
    document.getElementById('opcoes-envio-entregador').classList.remove('hidden');
};
window.enviarEntregaEscolhida = async function(canal) {
    const pedidoId = pedidoSelecionadoParaEntrega, entregadorId = entregadorSelecionadoParaEntrega;
    fecharModalSelecionarEntregador();
    if (canal === 'whatsapp') { enviarParaEntregador(pedidoId, entregadorId); return; }
    try { await updateDoc(doc(db, `pedidos_${estabelecimentoId}`, pedidoId), { entregador_id: entregadorId, enviado_app_em: Date.now(), status: 'Pronto' }); } catch(e) {}
    if (window.enviarPush) {
        getDocs(collection(db, `push_loja_${estabelecimentoId}`)).then(snap => {
            const subs = snap.docs.filter(d => d.data().tipo === 'motoboy').map(d => d.data().subscription).filter(Boolean);
            if (subs.length) enviarPush(subs, '🛵 Nova entrega pra você!', 'Toque para ver os detalhes', `motoboy.html?est=${estabelecimentoId}&pedido=${pedidoId}`);
        }).catch(() => {});
    }
    mostrarToast('Entrega enviada no app do entregador! 🛵', 'success');
};
window.copiarLinkEntregador = async function() {
    await navigator.clipboard.writeText(urlDoSistema(`motoboy.html?est=${estabelecimentoId}`));
    mostrarToast('Link do app do entregador copiado!', 'success');
};
window.compartilharLinkEntregador = async function() {
    const link = urlDoSistema(`motoboy.html?est=${estabelecimentoId}`);
    if (navigator.share) { try { await navigator.share({ title: 'App do Entregador', text: 'Instale o app do entregador 🛵', url: link }); } catch(e) {} }
    else window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent('Instale o app do entregador 🛵 ' + link)}`, '_blank');
};

async function enviarParaEntregador(pedidoId, entregadorId) {
    const pedido = pedidos.find(p => p.id === pedidoId);
    if (!pedido) return;
    const entregador = entregadores.find(e => e.id === entregadorId);
    if (!entregador) return;
    
    const linkMapa = pedido.lat_cliente && pedido.lng_cliente ? `https://www.google.com/maps?q=${pedido.lat_cliente},${pedido.lng_cliente}` : '';
    const trocoMsg = pedido.troco ? `\n*Troco para:* R$ ${pedido.troco}` : '';
    const subtotal = pedido.subtotal || (pedido.total||0) - (pedido.taxa_entrega || 0);
    const mensagem = `*🍕 NOVO PEDIDO PARA ENTREGA*\n\n*Cliente:* ${pedido.cliente_nome}\n*WhatsApp:* ${pedido.cliente_whatsapp}\n*Endereço:* ${pedido.endereco}\n*Complemento:* ${pedido.complemento || '-'}\n\n*ITENS:*\n${pedido.itens.map(i => `- ${i.quantidade || 1}x ${i.nome}`).join('\n')}\n\n*Subtotal:* R$ ${(subtotal || 0).toFixed(2)}\n*Taxa entrega:* R$ ${(pedido.taxa_entrega || 0).toFixed(2)}${pedido.desconto ? `\n*Desconto:* -R$ ${pedido.desconto.toFixed(2)}` : ''}\n*TOTAL:* R$ ${pedido.total.toFixed(2)}\n*Pagamento:* ${pedido.pagamento}${trocoMsg}\n\n${linkMapa ? `📍 *Localização do cliente:* ${linkMapa}` : ''}\n\n🚀 *Entregador:* ${entregador.nome} (${entregador.veiculo})\n\n🛵 *Abrir no app do motoboy:* ${urlDoSistema(`motoboy.html?est=${estabelecimentoId}&pedido=${pedidoId}`)}`;
    window.open(`https://api.whatsapp.com/send?phone=${entregador.whatsapp.replace(/\D/g, '')}&text=${encodeURIComponent(mensagem)}`, '_blank');
    mostrarToast(`Pedido enviado para o entregador ${entregador.nome}!`, 'success');
}

async function carregarPromocoes() { try { const snap = await getDocs(collection(db, `promocoes_${estabelecimentoId}`)); promocoes = snap.docs.map(d => ({ id: d.id, ...d.data() })); renderPromocoes(); } catch(e) { console.error(e); } }

function renderPromocoes() {
    const container = document.getElementById('lista-promocoes');
    if (promocoes.length === 0) { container.innerHTML = '<div class="col-span-full text-center py-8 text-gray-500">Nenhuma promoção ativa</div>'; return; }
    container.innerHTML = promocoes.map(p => `<div class="bg-white rounded-2xl overflow-hidden shadow-sm"><img src="${p.imagem_url || 'https://via.placeholder.com/400x200?text=Promoção'}" class="w-full h-32 object-cover"><div class="p-4"><div class="flex justify-between items-start"><div><h3 class="font-bold text-gray-800">${p.titulo}</h3><p class="text-sm text-gray-500">${p.descricao}</p></div><div class="text-right"><span class="text-2xl font-bold text-red-600">R$ ${Number(p.preco||0).toFixed(2)}</span><span class="text-sm line-through text-gray-400 ml-2">${Number(p.preco_original)>0 ? 'R$ '+Number(p.preco_original).toFixed(2) : ''}</span></div></div><div class="flex justify-between items-center mt-3"><span class="text-xs ${p.ativa !== false ? 'text-green-600' : 'text-red-600'}">${p.ativa !== false ? '✅ Ativa' : '❌ Inativa'}</span><div class="flex gap-2"><button onclick="editarPromocao('${p.id}')" class="text-blue-500"><i class="fas fa-edit"></i></button><button onclick="excluirPromocao('${p.id}')" class="text-red-500"><i class="fas fa-trash"></i></button></div></div>${p.link ? `<div class="mt-2 text-xs text-blue-500"><i class="fas fa-link"></i> <a href="${p.link}" target="_blank">${p.link.substring(0, 40)}...</a></div>` : ''}</div></div>`).join('');
}

async function salvarPromocao() {
    const id = document.getElementById('promocao-id').value, titulo = document.getElementById('promocao-titulo').value, descricao = document.getElementById('promocao-descricao').value, preco = parseFloat(document.getElementById('promocao-preco').value) || 0, precoOriginal = parseFloat(document.getElementById('promocao-preco-original').value) || 0, imagem = document.getElementById('promocao-imagem').value, ativa = document.getElementById('promocao-ativa').checked, link = document.getElementById('promocao-link').value;
    if (!titulo || !preco) { mostrarToast("Preencha título e preço!", 'error'); return; }
    const dados = { titulo, descricao, preco, preco_original: precoOriginal, imagem_url: imagem, ativa, link: link || null, updated_at: new Date().getTime() };
    try {
        if (!id) { dados.created_at = new Date().getTime(); await addDoc(collection(db, `promocoes_${estabelecimentoId}`), dados); mostrarToast("Promoção criada!", 'success'); }
        else { await updateDoc(doc(db, `promocoes_${estabelecimentoId}`, id), dados); mostrarToast("Promoção atualizada!", 'success'); }
        fecharModalPromocao(); await carregarPromocoes();
    } catch(e) { mostrarToast("Erro ao salvar: " + e.message, 'error'); }
}

async function editarPromocao(id) { const p = promocoes.find(p2 => p2.id === id); if(!p) return; document.getElementById('promocao-id').value = p.id; document.getElementById('promocao-titulo').value = p.titulo; document.getElementById('promocao-descricao').value = p.descricao || ''; document.getElementById('promocao-preco').value = p.preco; document.getElementById('promocao-preco-original').value = p.preco_original || 0; document.getElementById('promocao-imagem').value = p.imagem_url || ''; if(p.imagem_url){ document.getElementById('promocao-imagem-preview').querySelector('img').src = p.imagem_url; document.getElementById('promocao-imagem-preview').classList.remove('hidden'); } document.getElementById('promocao-link').value = p.link || ''; document.getElementById('promocao-ativa').checked = p.ativa !== false; document.getElementById('modal-promocao').classList.remove('hidden'); }
async function excluirPromocao(id) { if(!confirm("Excluir promoção?")) return; await deleteDoc(doc(db, `promocoes_${estabelecimentoId}`, id)); await carregarPromocoes(); mostrarToast("Promoção excluída!", 'success'); }
function abrirModalPromocao() { document.getElementById('promocao-id').value = ''; document.getElementById('promocao-titulo').value = ''; document.getElementById('promocao-descricao').value = ''; document.getElementById('promocao-preco').value = ''; document.getElementById('promocao-preco-original').value = ''; document.getElementById('promocao-imagem').value = ''; document.getElementById('promocao-imagem-preview').classList.add('hidden'); document.getElementById('promocao-link').value = ''; document.getElementById('promocao-ativa').checked = true; document.getElementById('modal-promocao').classList.remove('hidden'); }
function fecharModalPromocao() { document.getElementById('modal-promocao').classList.add('hidden'); }

async function carregarConfiguracoes() {
    try { const docRef = doc(db, "configuracoes_estabelecimento", estabelecimentoId); const snap = await getDoc(docRef); if (snap.exists()) { const c = snap.data(); document.getElementById('config-nome').value = c.nome_estabelecimento || estabelecimento?.nome; document.getElementById('config-tipo').value = c.tipo_estabelecimento || estabelecimento?.tipo; document.getElementById('config-whatsapp').value = c.whatsapp || ''; document.getElementById('config-logo').value = c.logo_url || ''; document.getElementById('config-logo-preview').src = c.logo_url || iconePadrao(); document.getElementById('config-endereco').value = c.endereco || ''; document.getElementById('config-minimo').value = c.pedido_minimo || 35; document.getElementById('config-taxa-base').value = c.taxa_base || 6; document.getElementById('config-preco-km').value = c.preco_km || 2.5; document.getElementById('config-tempo-entrega').value = c.tempo_entrega || '30-45 min'; document.getElementById('config-horario-abre').value = c.horario_abre || ''; document.getElementById('config-horario-fecha').value = c.horario_fecha || ''; document.getElementById('config-montador-ativado').checked = c.montador_ativado !== false; document.getElementById('config-tamanhos-ativados').checked = c.tamanhos_ativados !== false; configLocal.montador_ativado = c.montador_ativado !== false; configLocal.tamanhos_ativados = c.tamanhos_ativados !== false; configLocal.status_loja = c.status_loja || (c.loja_aberta !== false ? 'aberta' : 'fechada'); atualizarStatusBadge(configLocal.status_loja); document.getElementById('admin-logo').src = c.logo_url || iconePadrao(); aplicarIdentidadeLoja(c.nome_estabelecimento || estabelecimento?.nome, c.logo_url, window.location.href); if (c.logo_url) { const ll = document.getElementById('login-logo'); ll.src = c.logo_url; ll.classList.remove('hidden'); document.getElementById('login-emoji').classList.add('hidden'); document.getElementById('login-nome').innerText = c.nome_estabelecimento || 'Painel Admin'; } if (c.lat && c.lng) { document.getElementById('coords-info').innerHTML = `📍 Local: Lat ${c.lat}, Lng ${c.lng}`; document.getElementById('coords-info').classList.remove('hidden'); } } } catch (error) { console.error("Erro:", error); }
}

async function salvarConfiguracoes() {
    try { const config = { nome_estabelecimento: document.getElementById('config-nome').value, tipo_estabelecimento: estabelecimento?.tipo || document.getElementById('config-tipo').value, whatsapp: document.getElementById('config-whatsapp').value, logo_url: document.getElementById('config-logo').value, endereco: document.getElementById('config-endereco').value, pedido_minimo: parseFloat(document.getElementById('config-minimo').value) || 35, taxa_base: parseFloat(document.getElementById('config-taxa-base').value) || 6, preco_km: parseFloat(document.getElementById('config-preco-km').value) || 2.5, tempo_entrega: document.getElementById('config-tempo-entrega').value || '30-45 min', horario_abre: document.getElementById('config-horario-abre').value || null, horario_fecha: document.getElementById('config-horario-fecha').value || null, montador_ativado: document.getElementById('config-montador-ativado').checked, tamanhos_ativados: document.getElementById('config-tamanhos-ativados').checked, updated_at: new Date().getTime() }; await setDoc(doc(db, "configuracoes_estabelecimento", estabelecimentoId), config, { merge: true }); await updateDoc(doc(db, "estabelecimentos", estabelecimentoId), { nome: config.nome_estabelecimento, whatsapp: config.whatsapp, logo_url: config.logo_url }); document.getElementById('admin-nome').innerText = config.nome_estabelecimento; if (config.logo_url) document.getElementById('admin-logo').src = config.logo_url; mostrarToast("Configurações salvas!", 'success'); } catch (error) { mostrarToast("Erro ao salvar: " + error.message, 'error'); }
}

function obterLocalizacao() { if (!navigator.geolocation) { alert("Geolocalização não suportada"); return; } navigator.geolocation.getCurrentPosition(async (pos) => { await setDoc(doc(db, "configuracoes_estabelecimento", estabelecimentoId), { lat: pos.coords.latitude, lng: pos.coords.longitude }, { merge: true }); document.getElementById('coords-info').innerHTML = `📍 Local: ${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`; document.getElementById('coords-info').classList.remove('hidden'); mostrarToast("Localização salva!", 'success'); }, (error) => alert("Erro: " + error.message)); }

async function carregarCategorias() { try { const q = collection(db, `categorias_${estabelecimentoId}`); const snap = await getDocs(q); categorias = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.ordem || 999) - (b.ordem || 999)); renderCategorias(); popularSelectCategorias(); renderFiltrosCategorias(); } catch (error) { console.error("Erro:", error); } }
async function carregarProdutos() { try { const q = query(collection(db, `produtos_${estabelecimentoId}`)); const snap = await getDocs(q); produtos = snap.docs.map(d => ({ id: d.id, ...d.data() })); renderProdutos(); atualizarDashboard(); renderCarrosselDestaques(); } catch (error) { console.error("Erro:", error); } }

function renderProdutos() {
    let filtrados = produtos;
    if (filtroCardapioAtual === 'destaques') filtrados = produtos.filter(p => p.destaque === true);
    else if (filtroCardapioAtual !== 'todos') filtrados = produtos.filter(p => p.categoria_id === filtroCardapioAtual);
    const container = document.getElementById('lista-produtos');
    if (filtrados.length === 0) { container.innerHTML = '<div class="text-center py-10 text-gray-500">Nenhum produto</div>'; return; }
    container.innerHTML = filtrados.map(produto => { const cat = categorias.find(c => c.id === produto.categoria_id); return `<div class="bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition w-full ${produto.destaque ? 'produto-destaque' : ''}"><div class="flex flex-col sm:flex-row"><img src="${produto.imagem_url || iconePadrao()}" class="w-full sm:w-28 h-36 sm:h-28 object-cover" onerror="this.onerror=null;this.src=iconePadrao()"><div class="p-4 flex-1"><div class="flex justify-between items-start flex-wrap gap-2"><div><h3 class="font-bold text-gray-800">${produto.nome}</h3>${produto.destaque ? '<span class="badge-destaque ml-2">⭐ Destaque</span>' : ''}${produto.disponivel === false ? '<span class="ml-2 text-xs bg-gray-200 text-gray-600 px-2 py-0.5 rounded-full font-bold">Esgotado</span>' : ''}</div><span class="text-red-600 font-bold">R$ ${(produto.preco || 0).toFixed(2).replace('.',',')}</span></div><p class="text-sm text-gray-500 mt-1">${produto.descricao || ''}</p><div class="flex justify-between items-center mt-3 flex-wrap gap-2"><span class="text-xs bg-gray-100 px-2 py-1 rounded-full">${cat?.nome || 'Sem cat'}</span><div class="flex gap-2"><button onclick="toggleDestaque('${produto.id}', ${produto.destaque === true})" class="text-yellow-500 hover:text-yellow-700 p-2"><i class="fas fa-star"></i></button><button onclick="editarProduto('${produto.id}')" class="text-blue-500 hover:text-blue-700 p-2"><i class="fas fa-edit"></i></button><button onclick="excluirProduto('${produto.id}')" class="text-red-500 hover:text-red-700 p-2"><i class="fas fa-trash"></i></button></div></div></div></div></div>`; }).join('');
}

async function toggleDestaque(id, atual) { await updateDoc(doc(db, `produtos_${estabelecimentoId}`, id), { destaque: !atual }); await carregarProdutos(); mostrarToast(atual ? '⭐ Removido dos destaques' : '⭐ Adicionado aos destaques!', 'success'); }

function renderCarrosselDestaques() {
    const destaques = produtos.filter(p => p.destaque === true && p.disponivel !== false);
    const container = document.getElementById('carrossel-destaques');
    if (destaques.length === 0) { container.innerHTML = '<div class="text-center py-8 text-gray-400 w-full">Nenhum produto em destaque</div>'; return; }
    container.innerHTML = destaques.map(p => `<div class="carrossel-item bg-white rounded-xl shadow-sm p-3"><img src="${p.imagem_url || iconePadrao()}" class="w-full h-28 object-cover rounded-lg mb-2"><h4 class="font-bold text-sm">${p.nome}</h4><div class="flex justify-between items-center mt-2"><span class="text-red-600 font-bold text-sm">R$ ${(p.preco || 0).toFixed(2).replace('.',',')}</span><button onclick="abrirModalProdutoEditar('${p.id}')" class="text-xs bg-gray-100 px-2 py-1 rounded">Editar</button></div></div>`).join('');
}

function abrirModalProdutoEditar(id) { editarProduto(id); }
function abrirModalDestaques() { renderModalDestaques(); document.getElementById('modal-destaques').classList.remove('hidden'); }
function fecharModalDestaques() { document.getElementById('modal-destaques').classList.add('hidden'); }
function renderModalDestaques() { const container = document.getElementById('lista-destaques-modal'); container.innerHTML = produtos.filter(p => p.disponivel !== false).map(p => `<div class="flex justify-between items-center p-3 border-b"><div><span class="font-medium">${p.nome}</span><span class="text-xs text-gray-500 ml-2">R$ ${(p.preco || 0).toFixed(2)}</span></div><button onclick="toggleDestaque('${p.id}', ${p.destaque === true})" class="px-3 py-1 rounded-lg text-sm ${p.destaque ? 'bg-yellow-100 text-yellow-700' : 'bg-gray-100 text-gray-500'}"><i class="fas fa-star"></i> ${p.destaque ? 'Destaque' : 'Destacar'}</button></div>`).join(''); }

function renderCategorias() { const container = document.getElementById('lista-categorias'); if (categorias.length === 0) { container.innerHTML = '<div class="col-span-full text-center py-10 text-gray-500">Nenhuma categoria</div>'; return; } container.innerHTML = categorias.map(cat => `<div class="bg-white rounded-2xl p-4 shadow-sm"><div class="flex justify-between items-center"><div><div class="font-bold text-gray-800">${cat.nome}</div><div class="text-sm text-gray-500">Ordem: ${cat.ordem || '—'}</div></div><div class="flex gap-2"><button onclick="editarCategoria('${cat.id}')" class="bg-blue-50 text-blue-600 p-2 rounded-lg"><i class="fas fa-edit text-sm"></i></button><button onclick="excluirCategoria('${cat.id}')" class="bg-red-50 text-red-600 p-2 rounded-lg"><i class="fas fa-trash text-sm"></i></button></div></div></div>`).join(''); }
function renderFiltrosCategorias() { const container = document.getElementById('filtros-categorias'); if (!container) return; container.innerHTML = categorias.map(cat => `<button onclick="filtrarCardapio('${cat.id}')" id="cat-filtro-${cat.id}" class="px-3 py-1.5 rounded-full text-xs font-semibold bg-gray-200 text-gray-700 whitespace-nowrap">${cat.nome}</button>`).join(''); }
function popularSelectCategorias() { const select = document.getElementById('produto-categoria'); select.innerHTML = '<option value="">Selecione</option>'; categorias.forEach(cat => select.innerHTML += `<option value="${cat.id}">${cat.nome}</option>`); }

function atualizarDashboard() { const hoje = new Date(), hojeInicio = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()).getTime(); const pedidosHoje = pedidos.filter(p => p.created_at >= hojeInicio); const pendentes = pedidos.filter(p => p.status === 'Novo' || p.status === 'Preparando'); const faturamentoHoje = pedidosHoje.reduce((a, p) => a + (p.total || 0), 0); document.getElementById('dashboard-pedidos-hoje').innerText = pedidosHoje.length; document.getElementById('dashboard-faturamento').innerText = `R$ ${faturamentoHoje.toFixed(2).replace('.',',')}`; document.getElementById('dashboard-pendentes').innerText = pendentes.length; document.getElementById('dashboard-produtos').innerText = produtos.length; document.getElementById('dashboard-entregadores').innerText = entregadores.length; const ultimos = pedidos.slice(0, 5); const container = document.getElementById('ultimos-pedidos'); if (ultimos.length === 0) container.innerHTML = '<div class="text-center py-8 text-gray-500">Nenhum pedido</div>'; else container.innerHTML = ultimos.map(p => `<div class="flex justify-between items-center p-3 bg-gray-50 rounded-xl"><div><div class="font-semibold text-gray-800">${p.cliente_nome || 'Cliente'}</div><div class="text-xs text-gray-500">R$ ${(p.total || 0).toFixed(2)} - ${p.status}</div></div><button onclick="verDetalhesPedido('${p.id}')" class="text-blue-500 text-sm">Ver</button></div>`).join(''); }

let pedidosConhecidos = null;
function tocarAlertaPedido() {
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        [0, 0.35, 0.7].forEach(atraso => {
            const osc = ctx.createOscillator(); const ganho = ctx.createGain();
            osc.frequency.value = 880; osc.connect(ganho); ganho.connect(ctx.destination);
            ganho.gain.setValueAtTime(0.25, ctx.currentTime + atraso);
            ganho.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + atraso + 0.3);
            osc.start(ctx.currentTime + atraso); osc.stop(ctx.currentTime + atraso + 0.3);
        });
    } catch (e) {}
}
function avisarPedidoNovo(pedido) {
    tocarAlertaPedido();
    mostrarToast(`🔔 Pedido novo de ${pedido.cliente_nome || 'cliente'}: R$ ${(pedido.total || 0).toFixed(2).replace('.', ',')}`, 'success');
    if (window.notificarApp) notificarApp('🔔 Pedido novo!', `${pedido.cliente_nome || 'Cliente'} • R$ ${(pedido.total || 0).toFixed(2).replace('.', ',')}`);
    const tituloOriginal = document.title; let piscadas = 0;
    const intervalo = setInterval(() => { document.title = piscadas % 2 ? tituloOriginal : '🔔 PEDIDO NOVO!'; if (++piscadas > 9) { clearInterval(intervalo); document.title = tituloOriginal; } }, 700);
}
async function ativarAvisosPedidos() {
    tocarAlertaPedido();
    if (window.pedirPermissaoNotificacao) await pedirPermissaoNotificacao();
    if (window.assinarPush) {
        const sub = await assinarPush().catch(() => null);
        if (sub) await setDoc(doc(db, `push_loja_${estabelecimentoId}`, btoa(sub.endpoint).replace(/[^a-zA-Z0-9]/g, '').slice(-40)), { subscription: sub, updated_at: new Date().getTime() });
    }
    mostrarToast('🔔 Avisos de pedido novo ativados', 'success');
}
async function iniciarListenerPedidos() { if (pedidosListener) pedidosListener(); const q = collection(db, `pedidos_${estabelecimentoId}`); pedidosListener = onSnapshot(q, (snapshot) => { const novos = snapshot.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.created_at || 0) - (a.created_at || 0)); if (pedidosConhecidos) { novos.filter(p => p.status === 'Novo' && !pedidosConhecidos.has(p.id)).forEach(avisarPedidoNovo); } pedidosConhecidos = new Set(novos.map(p => p.id)); pedidos = novos; renderPedidos(); atualizarDashboard(); }); }

function renderPedidos() { 
    let filtrados = filtroPedidosAtual === 'todos' ? pedidos : pedidos.filter(p => p.status === filtroPedidosAtual); 
    const container = document.getElementById('lista-pedidos'); 
    if (filtrados.length === 0) { container.innerHTML = '<div class="bg-white rounded-2xl p-8 text-center text-gray-500">Nenhum pedido</div>'; return; } 
    container.innerHTML = filtrados.map(pedido => {
        let itensHtml = '';
        if (pedido.itens && Array.isArray(pedido.itens)) itensHtml = pedido.itens.map(item => `${item.quantidade || 1}x ${item.nome}`).join(' • ');
        else if (pedido.itens && typeof pedido.itens === 'object') itensHtml = Object.entries(pedido.itens).map(([nome, qtd]) => `${qtd}x ${nome}`).join(' • ');
        else itensHtml = 'Sem itens';
        return `<div class="bg-white rounded-2xl p-4 shadow-sm border-l-4 status-${pedido.status}"><div class="flex justify-between items-start mb-2"><div><div class="font-bold text-gray-800">${pedido.cliente_nome || 'Cliente'}</div><div class="text-xs text-gray-500">${new Date(pedido.created_at).toLocaleString('pt-BR')}</div><div class="text-xs text-gray-400">WhatsApp: ${pedido.cliente_whatsapp || '-'}</div></div><div class="text-right"><div class="font-bold text-lg text-gray-800">R$ ${(pedido.total || 0).toFixed(2).replace('.',',')}</div><span class="text-xs px-2 py-1 rounded-full bg-gray-100">${pedido.status || 'Novo'}</span></div></div><div class="text-sm text-gray-600 mb-2">${itensHtml}</div><div class="flex flex-wrap gap-2"><select onchange="atualizarStatusPedido('${pedido.id}', this.value)" class="text-xs border border-gray-200 rounded-lg px-2 py-1"><option value="Novo" ${pedido.status === 'Novo' ? 'selected' : ''}>📋 Novo</option><option value="Preparando" ${pedido.status === 'Preparando' ? 'selected' : ''}>🔪 Preparando</option><option value="Pronto" ${pedido.status === 'Pronto' ? 'selected' : ''}>✅ Pronto</option><option value="Entregue" ${pedido.status === 'Entregue' ? 'selected' : ''}>🚚 Entregue</option><option value="Cancelado" ${pedido.status === 'Cancelado' ? 'selected' : ''}>❌ Cancelado</option></select><button onclick="verDetalhesPedido('${pedido.id}')" class="bg-gray-100 text-gray-700 px-3 py-1 rounded-lg text-xs"><i class="fas fa-eye"></i></button>${pedido.cliente_whatsapp ? `<button onclick="enviarWhatsAppCliente('${pedido.id}')" class="bg-green-100 text-green-700 px-3 py-1 rounded-lg text-xs"><i class="fab fa-whatsapp"></i></button>` : ''}<button onclick="mostrarSelecionarEntregador('${pedido.id}')" class="bg-blue-100 text-blue-700 px-3 py-1 rounded-lg text-xs"><i class="fas fa-motorcycle"></i> Entregador</button><button onclick="imprimirPedido('${pedido.id}')" class="bg-gray-100 text-gray-700 px-3 py-1 rounded-lg text-xs"><i class="fas fa-print"></i></button></div></div>`;
    }).join(''); 
}

function imprimirPedido(id) {
    const pedido = pedidos.find(p => p.id === id);
    if (!pedido) return;
    let itensHtml = '';
    if (pedido.itens && Array.isArray(pedido.itens)) itensHtml = pedido.itens.map(item => `<tr><td class="border p-1">${item.quantidade || 1}x</td><td class="border p-1">${item.nome}</td><td class="border p-1 text-right">R$ ${((item.preco || 0) * (item.quantidade || 1)).toFixed(2)}</td>`).join('');
    const subtotal = pedido.subtotal || (pedido.total||0) - (pedido.taxa_entrega || 0);
    const printContent = `<div style="font-family: monospace; padding: 20px; max-width: 300px; margin: 0 auto;"><div style="text-align: center; border-bottom: 1px dashed #000; padding-bottom: 10px;"><h2>${estabelecimento?.nome || 'Estabelecimento'}</h2><p>Pedido #${pedido.id.slice(-6)}</p><p>${new Date(pedido.created_at).toLocaleString('pt-BR')}</p></div><div style="margin: 15px 0;"><p><strong>Cliente:</strong> ${pedido.cliente_nome}</p><p><strong>WhatsApp:</strong> ${pedido.cliente_whatsapp}</p><p><strong>Endereço:</strong> ${pedido.endereco}</p>${pedido.complemento ? `<p><strong>Complemento:</strong> ${pedido.complemento}</p>` : ''}<p><strong>Pagamento:</strong> ${pedido.pagamento}</p>${pedido.troco ? `<p><strong>Troco para:</strong> R$ ${pedido.troco}</p>` : ''}</div><table style="width: 100%; border-collapse: collapse; margin: 10px 0;">${itensHtml}<tr style="border-top: 1px solid #000;"><td colspan="2"><strong>Subtotal</strong></td><td class="text-right"><strong>R$ ${subtotal.toFixed(2)}</strong></td></td>${pedido.taxa_entrega ? `<tr><td colspan="2">Taxa entrega</td><td class="text-right">R$ ${pedido.taxa_entrega.toFixed(2)}</td>` : ''}${pedido.desconto ? `<tr><td colspan="2">Desconto</td><td class="text-right">-R$ ${pedido.desconto.toFixed(2)}</td>` : ''}<tr style="border-top: 1px solid #000;"><td colspan="2"><strong>TOTAL</strong></td><td class="text-right"><strong>R$ ${pedido.total.toFixed(2)}</strong></td></tr><div style="text-align: center; margin-top: 20px; font-size: 10px;">Obrigado pela preferência!</div></div>`;
    const printWindow = window.open('', '_blank');
    printWindow.document.write(printContent);
    printWindow.document.close();
    printWindow.print();
}

async function atualizarStatusPedido(id, status) {
    await updateDoc(doc(db, `pedidos_${estabelecimentoId}`, id), { status, updated_at: new Date().getTime() });
    mostrarToast(`Status atualizado para ${status}`, 'success');
    const pedido = pedidos.find(p => p.id === id);
    if (pedido?.push_cliente && window.enviarPush) {
        const textos = { 'Preparando': '🔪 Seu pedido está sendo preparado!', 'Pronto': '✅ Seu pedido está pronto!', 'Entregue': '🎉 Pedido entregue. Obrigado!', 'Cancelado': '❌ Seu pedido foi cancelado.' };
        if (textos[status]) enviarPush([pedido.push_cliente], textos[status], estabelecimento?.nome || 'XMenu', `cliente.html?est=${estabelecimentoId}&pedido=${id}`);
    }
}

async function verDetalhesPedido(id) { 
    const pedido = pedidos.find(p => p.id === id); 
    if (!pedido) return;
    let itensHtml = '';
    if (pedido.itens && Array.isArray(pedido.itens)) itensHtml = pedido.itens.map(item => `<div class="flex justify-between py-2 border-b"><span>${item.quantidade || 1}x ${item.nome}</span><span class="font-semibold">R$ ${((item.preco || 0) * (item.quantidade || 1)).toFixed(2)}</span></div>`).join('');
    const subtotal = pedido.subtotal || (pedido.total||0) - (pedido.taxa_entrega || 0);
    document.getElementById('detalhes-pedido-content').innerHTML = `<div class="space-y-4"><div class="grid grid-cols-2 gap-3"><div class="bg-gray-50 p-3 rounded-xl"><div class="text-xs text-gray-500">Cliente</div><div class="font-semibold">${pedido.cliente_nome || '-'}</div></div><div class="bg-gray-50 p-3 rounded-xl"><div class="text-xs text-gray-500">WhatsApp</div><div class="font-semibold">${pedido.cliente_whatsapp || '-'}</div></div><div class="bg-gray-50 p-3 rounded-xl col-span-2"><div class="text-xs text-gray-500">Endereço</div><div class="font-semibold">${pedido.endereco || '-'}</div></div><div class="bg-gray-50 p-3 rounded-xl"><div class="text-xs text-gray-500">Complemento</div><div class="font-semibold">${pedido.complemento || '-'}</div></div><div class="bg-gray-50 p-3 rounded-xl"><div class="text-xs text-gray-500">Pagamento</div><div class="font-semibold">${pedido.pagamento || '-'}</div></div><div class="bg-gray-50 p-3 rounded-xl"><div class="text-xs text-gray-500">Troco</div><div class="font-semibold">${pedido.troco || 'Não solicitado'}</div></div><div class="bg-gray-50 p-3 rounded-xl"><div class="text-xs text-gray-500">Modo</div><div class="font-semibold">${{delivery:'Delivery',retirada:'Retirada',local:'Comer no local'}[pedido.modo_consumo] || pedido.modo_consumo || 'Delivery'}</div></div></div><div class="border-t pt-4"><div class="font-semibold text-gray-800 mb-2">📋 Itens do Pedido</div>${itensHtml}<div class="flex justify-between py-2 border-t mt-2"><span>Subtotal</span><span>R$ ${subtotal.toFixed(2)}</span></div>${pedido.taxa_entrega ? `<div class="flex justify-between py-1"><span>Taxa entrega</span><span>R$ ${pedido.taxa_entrega.toFixed(2)}</span></div>` : ''}${pedido.desconto ? `<div class="flex justify-between py-1 text-green-600"><span>Desconto</span><span>-R$ ${pedido.desconto.toFixed(2)}</span></div>` : ''}<div class="flex justify-between py-2 font-bold text-lg"><span>TOTAL</span><span>R$ ${(pedido.total||0).toFixed(2)}</span></div></div></div>`;
    document.getElementById('modal-pedido').classList.remove('hidden'); 
}

function fecharModalPedido() { document.getElementById('modal-pedido').classList.add('hidden'); }
function enviarWhatsAppCliente(id) { const pedido = pedidos.find(p => p.id === id); if (!pedido || !pedido.cliente_whatsapp) return; const link = urlDoSistema(`cliente.html?est=${estabelecimentoId}&pedido=${id}`); window.open(`https://api.whatsapp.com/send?phone=55${pedido.cliente_whatsapp.replace(/\D/g, '')}&text=${encodeURIComponent(`🍕 *${estabelecimento?.nome}*\n\nPedido #${id.slice(-6)}: *${pedido.status}*\n\nAcompanhe: ${link}`)}`, '_blank'); }

function abrirModalProduto() { document.getElementById('modal-produto-title').innerText = 'Novo Produto'; document.getElementById('produto-id').value = ''; document.getElementById('produto-nome').value = ''; document.getElementById('produto-descricao').value = ''; document.getElementById('produto-preco').value = ''; document.getElementById('produto-preco-original').value = ''; document.getElementById('produto-imagem').value = ''; document.getElementById('produto-imagem-preview').classList.add('hidden'); document.getElementById('produto-disponivel').checked = true; document.getElementById('produto-destaque').checked = false; document.getElementById('produto-sugestao').checked = false; preencherTamanhosProduto(null); popularSelectCategorias(); document.getElementById('modal-produto').classList.remove('hidden'); }
function fecharModalProduto() { document.getElementById('modal-produto').classList.add('hidden'); }
async function salvarProduto() { const id = document.getElementById('produto-id').value, nome = document.getElementById('produto-nome').value, descricao = document.getElementById('produto-descricao').value, preco = parseFloat(document.getElementById('produto-preco').value) || 0, categoriaId = document.getElementById('produto-categoria').value, imagemUrl = document.getElementById('produto-imagem').value, disponivel = document.getElementById('produto-disponivel').checked, destaque = document.getElementById('produto-destaque').checked; if (!nome || !categoriaId) { mostrarToast("Preencha nome e categoria!", 'error'); return; } const dados = { nome, descricao, preco, preco_original: parseFloat(document.getElementById('produto-preco-original').value) || null, categoria_id: categoriaId, imagem_url: imagemUrl, disponivel, destaque, sugestao: document.getElementById('produto-sugestao').checked, tamanhos: lerTamanhosProduto(), updated_at: new Date().getTime() }; try { if (!id) { dados.created_at = new Date().getTime(); await addDoc(collection(db, `produtos_${estabelecimentoId}`), dados); mostrarToast("Produto criado!", 'success'); } else { await updateDoc(doc(db, `produtos_${estabelecimentoId}`, id), dados); mostrarToast("Produto atualizado!", 'success'); } fecharModalProduto(); await carregarProdutos(); } catch (error) { mostrarToast("Erro ao salvar: " + error.message, 'error'); } }
async function editarProduto(id) { const produto = produtos.find(p => p.id === id); if (!produto) return; document.getElementById('modal-produto-title').innerText = 'Editar Produto'; document.getElementById('produto-id').value = produto.id; document.getElementById('produto-nome').value = produto.nome || ''; document.getElementById('produto-descricao').value = produto.descricao || ''; document.getElementById('produto-preco').value = produto.preco || 0; document.getElementById('produto-preco-original').value = produto.preco_original || ''; document.getElementById('produto-imagem').value = produto.imagem_url || ''; if(produto.imagem_url){ document.getElementById('produto-imagem-preview').querySelector('img').src = produto.imagem_url; document.getElementById('produto-imagem-preview').classList.remove('hidden'); } document.getElementById('produto-disponivel').checked = produto.disponivel !== false; document.getElementById('produto-destaque').checked = produto.destaque === true; document.getElementById('produto-sugestao').checked = produto.sugestao === true; popularSelectCategorias(); document.getElementById('produto-categoria').value = produto.categoria_id || ''; preencherTamanhosProduto(produto.tamanhos); document.getElementById('modal-produto').classList.remove('hidden'); }
async function excluirProduto(id) { if (!confirm("Excluir?")) return; await deleteDoc(doc(db, `produtos_${estabelecimentoId}`, id)); await carregarProdutos(); mostrarToast("Produto excluído!", 'success'); }

function abrirModalCategoria() { document.getElementById('modal-categoria-title').innerText = 'Nova Categoria'; document.getElementById('categoria-id').value = ''; document.getElementById('categoria-nome').value = ''; document.getElementById('categoria-ordem').value = ''; document.getElementById('modal-categoria').classList.remove('hidden'); }
function fecharModalCategoria() { document.getElementById('modal-categoria').classList.add('hidden'); }
async function salvarCategoria() { const id = document.getElementById('categoria-id').value, nome = document.getElementById('categoria-nome').value, ordem = parseInt(document.getElementById('categoria-ordem').value) || 999; if (!nome) { mostrarToast("Digite o nome!", 'error'); return; } const dados = { nome, ordem, updated_at: new Date().getTime() }; try { if (!id) { dados.created_at = new Date().getTime(); await addDoc(collection(db, `categorias_${estabelecimentoId}`), dados); mostrarToast("Categoria criada!", 'success'); } else { await updateDoc(doc(db, `categorias_${estabelecimentoId}`, id), dados); mostrarToast("Categoria atualizada!", 'success'); } fecharModalCategoria(); await carregarCategorias(); await carregarProdutos(); } catch (error) { mostrarToast("Erro ao salvar: " + error.message, 'error'); } }
async function editarCategoria(id) { const cat = categorias.find(c => c.id === id); if (!cat) return; document.getElementById('modal-categoria-title').innerText = 'Editar Categoria'; document.getElementById('categoria-id').value = cat.id; document.getElementById('categoria-nome').value = cat.nome || ''; document.getElementById('categoria-ordem').value = cat.ordem || ''; document.getElementById('modal-categoria').classList.remove('hidden'); }
async function excluirCategoria(id) { const produtosNaCat = produtos.filter(p => p.categoria_id === id); if (produtosNaCat.length > 0 && !confirm(`Esta categoria tem ${produtosNaCat.length} produto(s). Excluir?`)) return; if (!confirm("Excluir categoria?")) return; await deleteDoc(doc(db, `categorias_${estabelecimentoId}`, id)); await carregarCategorias(); mostrarToast("Categoria excluída!", 'success'); }

async function carregarCupons() { try { const snap = await getDocs(collection(db, `cupons_${estabelecimentoId}`)); cupons = snap.docs.map(d => ({ id: d.id, ...d.data() })); renderCupons(); } catch(e) { console.error(e); } }
function renderCupons() { const container = document.getElementById('lista-cupons'); if (cupons.length === 0) { container.innerHTML = '<div class="text-center py-8 text-gray-500">Nenhum cupom</div>'; return; } container.innerHTML = cupons.map(c => `<div class="bg-white rounded-2xl p-4 shadow-sm flex justify-between items-center"><div><div class="font-bold text-lg uppercase">${c.codigo}</div><div class="text-sm">Desconto: R$ ${Number(c.valor||0).toFixed(2)} • Usos: ${c.usos || 0}/${c.max_usos || '∞'}</div><div class="text-xs ${c.validade && new Date(c.validade) > new Date() ? 'text-green-600' : 'text-red-600'}">Válido até: ${c.validade ? new Date(c.validade).toLocaleDateString('pt-BR') : 'Sem validade'}</div></div><div class="flex gap-2"><button onclick="toggleCupom('${c.id}')" class="px-3 py-1 rounded-lg text-sm ${c.ativo !== false ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}"><i class="fas ${c.ativo !== false ? 'fa-toggle-on' : 'fa-toggle-off'}"></i></button><button onclick="excluirCupom('${c.id}')" class="px-3 py-1 bg-red-100 text-red-600 rounded-lg text-sm"><i class="fas fa-trash"></i></button></div></div>`).join(''); }
async function salvarCupom() { const id = document.getElementById('cupom-id').value, codigo = document.getElementById('cupom-codigo').value.toUpperCase(), valor = parseFloat(document.getElementById('cupom-valor').value) || 0, validade = document.getElementById('cupom-validade').value, maxUsos = document.getElementById('cupom-max-usos').value ? parseInt(document.getElementById('cupom-max-usos').value) : null, ativo = document.getElementById('cupom-ativo').checked; if (!codigo || !valor) { mostrarToast("Preencha código e valor!", 'error'); return; } const dados = { codigo, valor, validade, max_usos: maxUsos, usos: 0, ativo, updated_at: new Date().getTime() }; try { if (!id) { dados.created_at = new Date().getTime(); await addDoc(collection(db, `cupons_${estabelecimentoId}`), dados); mostrarToast("Cupom criado!", 'success'); } else { await updateDoc(doc(db, `cupons_${estabelecimentoId}`, id), dados); mostrarToast("Cupom atualizado!", 'success'); } fecharModalCupom(); await carregarCupons(); } catch(e) { mostrarToast("Erro ao salvar: " + e.message, 'error'); } }
async function toggleCupom(id) { const cupom = cupons.find(c => c.id === id); if (!cupom) return; await updateDoc(doc(db, `cupons_${estabelecimentoId}`, id), { ativo: cupom.ativo === false ? true : false }); await carregarCupons(); }
async function excluirCupom(id) { if (!confirm("Excluir cupom?")) return; await deleteDoc(doc(db, `cupons_${estabelecimentoId}`, id)); await carregarCupons(); mostrarToast("Cupom excluído!", 'success'); }
function abrirModalCupom() { document.getElementById('cupom-id').value = ''; document.getElementById('cupom-codigo').value = ''; document.getElementById('cupom-valor').value = ''; document.getElementById('cupom-validade').value = ''; document.getElementById('cupom-max-usos').value = ''; document.getElementById('cupom-ativo').checked = true; document.getElementById('modal-cupom').classList.remove('hidden'); }
function fecharModalCupom() { document.getElementById('modal-cupom').classList.add('hidden'); }

function filtrarPedidos(filtro) { filtroPedidosAtual = filtro; ['todos','Novo','Preparando','Pronto','Entregue','Cancelado'].forEach(f => { const btn = document.getElementById(`filtro-${f}`); if(btn) btn.className = f === filtro ? "px-3 py-1.5 rounded-xl text-xs font-semibold bg-red-600 text-white whitespace-nowrap" : "px-3 py-1.5 rounded-xl text-xs font-semibold bg-gray-200 text-gray-700 whitespace-nowrap"; }); renderPedidos(); }
function filtrarCardapio(filtro) { filtroCardapioAtual = filtro; document.getElementById('cat-filtro-todos').className = filtro === 'todos' ? "px-3 py-1.5 rounded-full text-xs font-semibold bg-red-600 text-white whitespace-nowrap" : "px-3 py-1.5 rounded-full text-xs font-semibold bg-gray-200 text-gray-700 whitespace-nowrap"; document.getElementById('cat-filtro-destaques').className = filtro === 'destaques' ? "px-3 py-1.5 rounded-full text-xs font-semibold bg-red-600 text-white whitespace-nowrap" : "px-3 py-1.5 rounded-full text-xs font-semibold bg-gray-200 text-gray-700 whitespace-nowrap"; categorias.forEach(cat => { const btn = document.getElementById(`cat-filtro-${cat.id}`); if(btn) btn.className = filtro === cat.id ? "px-3 py-1.5 rounded-full text-xs font-semibold bg-red-600 text-white whitespace-nowrap" : "px-3 py-1.5 rounded-full text-xs font-semibold bg-gray-200 text-gray-700 whitespace-nowrap"; }); renderProdutos(); }

let periodoRelatorio = 1;
function renderRelatorio(dias) {
    if (dias) periodoRelatorio = dias;
    [1, 7, 30].forEach(d => { const btn = document.getElementById(`rel-${d}`); if (btn) btn.className = d === periodoRelatorio ? "px-3 py-1.5 rounded-xl text-xs font-semibold bg-red-600 text-white" : "px-3 py-1.5 rounded-xl text-xs font-semibold bg-gray-200 text-gray-700"; });
    const inicio = new Date(); inicio.setHours(0, 0, 0, 0); inicio.setDate(inicio.getDate() - (periodoRelatorio - 1));
    const doPeriodo = pedidos.filter(p => p.created_at >= inicio.getTime() && p.status !== 'Cancelado');
    const faturamento = doPeriodo.reduce((a, p) => a + (p.total || 0), 0);
    const ticket = doPeriodo.length ? faturamento / doPeriodo.length : 0;
    const fmt = v => `R$ ${v.toFixed(2).replace('.', ',')}`;
    document.getElementById('rel-faturamento').innerText = fmt(faturamento);
    document.getElementById('rel-pedidos').innerText = doPeriodo.length;
    document.getElementById('rel-ticket').innerText = fmt(ticket);
    const porProduto = {};
    doPeriodo.forEach(p => (p.itens || []).forEach(i => { porProduto[i.nome] = (porProduto[i.nome] || 0) + (i.quantidade || 1); }));
    const top = Object.entries(porProduto).sort((a, b) => b[1] - a[1]).slice(0, 10);
    document.getElementById('rel-top-produtos').innerHTML = top.length ? top.map(([nome, qtd], i) => `<div class="flex justify-between py-2 border-b border-gray-100 last:border-0"><span class="text-sm text-gray-700">${i + 1}. ${nome}</span><span class="text-sm font-semibold text-gray-800">${qtd}x</span></div>`).join('') : '<div class="text-center py-6 text-gray-500 text-sm">Nenhuma venda no período</div>';
    const porPagamento = {};
    doPeriodo.forEach(p => { const forma = p.pagamento || 'Não informado'; porPagamento[forma] = (porPagamento[forma] || 0) + (p.total || 0); });
    document.getElementById('rel-pagamentos').innerHTML = Object.keys(porPagamento).length ? Object.entries(porPagamento).sort((a, b) => b[1] - a[1]).map(([forma, valor]) => `<div class="flex justify-between py-2 border-b border-gray-100 last:border-0"><span class="text-sm text-gray-700">${forma}</span><span class="text-sm font-semibold text-gray-800">${fmt(valor)}</span></div>`).join('') : '<div class="text-center py-6 text-gray-500 text-sm">Nenhuma venda no período</div>';
    const porDia = {};
    doPeriodo.forEach(p => { const dia = new Date(p.created_at).toLocaleDateString('pt-BR'); porDia[dia] = (porDia[dia] || 0) + (p.total || 0); });
    document.getElementById('rel-por-dia').innerHTML = Object.keys(porDia).length ? Object.entries(porDia).map(([dia, valor]) => `<div class="flex justify-between py-2 border-b border-gray-100 last:border-0"><span class="text-sm text-gray-700">${dia}</span><span class="text-sm font-semibold text-gray-800">${fmt(valor)}</span></div>`).join('') : '<div class="text-center py-6 text-gray-500 text-sm">Nenhuma venda no período</div>';
}

function switchTab(tab) { ['dashboard','pedidos','relatorios','entregadores','promocoes','cardapio','categorias','cupons','config','cliente'].forEach(t => { const btn = document.getElementById(`tab-${t}`); const sec = document.getElementById(`sec-${t}`); if(btn) btn.className = t === tab ? "px-4 py-3 text-sm font-semibold tab-active whitespace-nowrap" : "px-4 py-3 text-sm font-semibold text-gray-500 hover:text-gray-700 whitespace-nowrap"; if(sec) sec.classList.toggle('hidden', t !== tab); }); if(tab === 'cupons') renderCupons(); if(tab === 'entregadores') renderEntregadores(); if(tab === 'promocoes') renderPromocoes(); if(tab === 'relatorios') renderRelatorio(); }
function copiarLinkCliente() { const link = document.getElementById('cliente-link').innerText; navigator.clipboard.writeText(link); mostrarToast("Link copiado!", 'success'); }
async function sairAdmin() { await signOut(auth); location.reload(); }

window.init = init; window.finalizarCadastro = finalizarCadastro; window.processarLogin = processarLogin; window.sairAdmin = sairAdmin; window.switchTab = switchTab; window.filtrarPedidos = filtrarPedidos; window.filtrarCardapio = filtrarCardapio; window.copiarLinkCliente = copiarLinkCliente;
window.abrirModalProduto = abrirModalProduto; window.fecharModalProduto = fecharModalProduto; window.salvarProduto = salvarProduto; window.editarProduto = editarProduto; window.excluirProduto = excluirProduto; window.toggleDestaque = toggleDestaque;
window.abrirModalCategoria = abrirModalCategoria; window.fecharModalCategoria = fecharModalCategoria; window.salvarCategoria = salvarCategoria; window.editarCategoria = editarCategoria; window.excluirCategoria = excluirCategoria;
window.atualizarStatusPedido = atualizarStatusPedido; window.verDetalhesPedido = verDetalhesPedido; window.fecharModalPedido = fecharModalPedido; window.enviarWhatsAppCliente = enviarWhatsAppCliente; window.imprimirPedido = imprimirPedido;
window.salvarConfiguracoes = salvarConfiguracoes; window.obterLocalizacao = obterLocalizacao;
window.alterarStatusLoja = alterarStatusLoja; window.fecharModalPausa = fecharModalPausa; window.confirmarPausa = confirmarPausa;
window.abrirModalCupom = abrirModalCupom; window.fecharModalCupom = fecharModalCupom; window.salvarCupom = salvarCupom; window.toggleCupom = toggleCupom; window.excluirCupom = excluirCupom;
window.abrirModalDestaques = abrirModalDestaques; window.fecharModalDestaques = fecharModalDestaques;
window.abrirModalProdutoEditar = abrirModalProdutoEditar;
window.abrirModalEntregador = abrirModalEntregador; window.fecharModalEntregador = fecharModalEntregador; window.salvarEntregador = salvarEntregador; window.toggleEntregador = toggleEntregador; window.excluirEntregador = excluirEntregador;
window.abrirModalPromocao = abrirModalPromocao; window.fecharModalPromocao = fecharModalPromocao; window.salvarPromocao = salvarPromocao; window.editarPromocao = editarPromocao; window.excluirPromocao = excluirPromocao;
window.mostrarSelecionarEntregador = mostrarSelecionarEntregador; window.fecharModalSelecionarEntregador = fecharModalSelecionarEntregador;
window.limparImagemPreview = limparImagemPreview;
window.uploadImagemProduto = window.uploadImagemProduto;
window.uploadImagemPromocao = window.uploadImagemPromocao;

init();

window.iconePadrao = iconePadrao;
window.renderRelatorio = renderRelatorio;
window.ativarAvisosPedidos = ativarAvisosPedidos;


// Loja já criada recebe as categorias padrão que ainda não tem (ex.: Adicionais, Bebidas)
async function garantirCategoriasPadrao() {
    try {
        const categoriasPorTipo = {
            pizzaria: ["Destaques", "Pizzas Salgadas", "Pizzas Doces", "Esfihas", "Combos", "Adicionais", "Bebidas", "Sobremesas"],
            hamburgueria: ["Destaques", "Hambúrgueres", "Combos", "Porções", "Adicionais", "Bebidas", "Sobremesas"],
            acai: ["Destaques", "Açaí", "Combos", "Adicionais", "Bebidas", "Sobremesas"],
            restaurante: ["Destaques", "Pratos Principais", "Combos", "Porções", "Adicionais", "Bebidas", "Sobremesas"],
            churrascaria: ["Destaques", "Carnes", "Espetinhos", "Porções", "Combos", "Adicionais", "Bebidas", "Sobremesas"],
            sorveteria: ["Destaques", "Sorvetes", "Picolés", "Adicionais", "Bebidas"],
            padaria: ["Destaques", "Pães", "Salgados", "Doces", "Adicionais", "Bebidas"],
            mercado: ["Destaques", "Mercearia", "Hortifruti", "Carnes", "Bebidas", "Limpeza", "Higiene"],
            farmacia: ["Destaques", "Medicamentos", "Vitaminas", "Higiene", "Beleza", "Infantil"],
            bebidas: ["Destaques", "Cervejas", "Destilados", "Vinhos", "Sem Álcool", "Gelo e Petiscos"],
            japonesa: ["Destaques", "Sushis", "Sashimis", "Temakis", "Combos", "Adicionais", "Bebidas", "Sobremesas"],
            marmita: ["Destaques", "Marmitas", "Combos", "Adicionais", "Bebidas", "Sobremesas"],
            doceria: ["Destaques", "Bolos", "Doces", "Salgados", "Adicionais", "Bebidas"],
            petshop: ["Destaques", "Rações", "Petiscos", "Higiene", "Brinquedos", "Medicamentos"],
            floricultura: ["Destaques", "Buquês", "Arranjos", "Plantas", "Cestas", "Adicionais"],
            outro: ["Destaques", "Principais", "Combos", "Adicionais", "Bebidas", "Sobremesas"]
        };
        const padrao = categoriasPorTipo[estabelecimento?.tipo] || categoriasPorTipo.outro;
        const existentes = categorias.map(c => c.nome.toLowerCase());
        let ordem = categorias.length + 1;
        let criou = false;
        for (const nome of padrao) {
            if (!existentes.includes(nome.toLowerCase())) {
                await addDoc(collection(db, `categorias_${estabelecimentoId}`), { nome, ordem: ordem++, estabelecimento_id: estabelecimentoId, created_at: new Date().getTime() });
                criou = true;
            }
        }
        if (criou) await carregarCategorias();
    } catch (e) { console.error('Categorias padrão:', e); }
}


window.uploadLogoLoja = async function(input) {
    const file = input.files?.[0];
    if (!file) return;
    try {
        const dataUrl = await uploadImagem(file);
        document.getElementById('config-logo').value = dataUrl;
        document.getElementById('config-logo-preview').src = dataUrl;
        mostrarToast('Foto pronta! Toque em Salvar para confirmar.', 'success');
    } catch (e) { mostrarToast('Erro na foto: ' + e.message, 'error'); }
};
function toggleTamanhosProduto() { document.getElementById('tamanhos-campos').classList.toggle('hidden', !document.getElementById('produto-tamanhos-ativo').checked); }
window.toggleTamanhosProduto = toggleTamanhosProduto;
function lerTamanhosProduto() {
    if (!document.getElementById('produto-tamanhos-ativo').checked) return [];
    const tamanhos = [];
    for (let i = 0; i < 3; i++) {
        const nome = document.getElementById(`tam-nome-${i}`).value.trim();
        const preco = parseFloat(document.getElementById(`tam-preco-${i}`).value);
        if (nome && preco > 0) tamanhos.push({ nome, preco, disponivel: true });
    }
    return tamanhos;
}
function preencherTamanhosProduto(tamanhos) {
    document.getElementById('produto-tamanhos-ativo').checked = !!(tamanhos && tamanhos.length);
    toggleTamanhosProduto();
    const padrao = ['Pequeno', 'Médio', 'Grande'];
    for (let i = 0; i < 3; i++) {
        document.getElementById(`tam-nome-${i}`).value = tamanhos?.[i]?.nome || padrao[i];
        document.getElementById(`tam-preco-${i}`).value = tamanhos?.[i]?.preco || '';
    }
}

// Importar cardápio (arquivo JSON com categorias e produtos) — serviço de montagem
async function importarCardapio(event) {
  const arquivo = event.target.files[0]; if (!arquivo) return;
  try {
    const dados = JSON.parse(await arquivo.text());
    if (!confirm(`Importar ${(dados.produtos||[]).length} produtos para esta loja?`)) return;
    const overlay = document.createElement('div');
    overlay.id = 'importando-overlay';
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(17,24,39,.85);z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;gap:16px';
    overlay.innerHTML = '<div style="width:56px;height:56px;border:6px solid rgba(255,255,255,.2);border-top-color:#FF6A00;border-radius:50%;animation:spin 0.8s linear infinite"></div><div style="font-weight:800;font-size:18px">Importando cardápio...</div><div id="importando-progresso" style="font-size:14px;opacity:.8">Preparando categorias</div><style>@keyframes spin{to{transform:rotate(360deg)}}</style>';
    document.body.appendChild(overlay);
    const progresso = (txt) => { const el = document.getElementById('importando-progresso'); if (el) el.textContent = txt; };
    const mapaCat = {};
    for (const nome of (dados.categorias || [])) {
      let cat = categorias.find(c => c.nome.toLowerCase() === nome.toLowerCase());
      if (!cat) { const ref = await addDoc(collection(db, `categorias_${estabelecimento.id}`), { nome, ordem: categorias.length + 1, ativo: true }); cat = { id: ref.id, nome }; categorias.push(cat); }
      mapaCat[nome] = cat.id;
    }
    let ok = 0;
    for (const prod of (dados.produtos || [])) {
      progresso(`Importando ${ok + 1} de ${(dados.produtos || []).length}: ${prod.nome}`);
      if (prod.categoria && !mapaCat[prod.categoria]) {
        const refCat = await addDoc(collection(db, `categorias_${estabelecimento.id}`), { nome: prod.categoria, ordem: categorias.length + 1, ativo: true });
        categorias.push({ id: refCat.id, nome: prod.categoria }); mapaCat[prod.categoria] = refCat.id;
      }
      if (/promo/i.test(prod.categoria || '')) {
        const dadosPromo = { titulo: prod.nome, descricao: prod.descricao || '', preco: prod.preco || 0, preco_original: prod.preco_original || 0, imagem_url: prod.imagem_url || '', ativa: true, created_at: Date.now() };
        const promoExistente = promocoes.find(pr => (pr.titulo || '').toLowerCase() === prod.nome.toLowerCase());
        if (promoExistente) await updateDoc(doc(db, `promocoes_${estabelecimento.id}`, promoExistente.id), dadosPromo);
        else { const refPromo = await addDoc(collection(db, `promocoes_${estabelecimento.id}`), dadosPromo); promocoes.push({ id: refPromo.id, ...dadosPromo }); }
      }
      const existente = produtos.find(pr => pr.nome.toLowerCase() === prod.nome.toLowerCase());
      const dadosProd = {
        nome: prod.nome, descricao: prod.descricao || '', preco: prod.preco || 0,
        preco_original: prod.preco_original || null, imagem_url: prod.imagem_url || '',
        categoria_id: mapaCat[prod.categoria] || '', disponivel: true,
        destaque: !!prod.destaque, sugestao: !!prod.sugestao,
        tamanhos: prod.tamanhos || [], created_at: new Date().toISOString()
      };
      if (existente) await updateDoc(doc(db, `produtos_${estabelecimento.id}`, existente.id), dadosProd);
      else { const refProd = await addDoc(collection(db, `produtos_${estabelecimento.id}`), dadosProd); produtos.push({ id: refProd.id, ...dadosProd }); }
      ok++;
    }
    progresso('Limpando categorias vazias...');
    await carregarCategorias();
    const snapProd = await getDocs(collection(db, `produtos_${estabelecimento.id}`));
    const todosProd = snapProd.docs.map(d => d.data());
    for (const cat of [...categorias]) {
      if (!todosProd.some(pr => pr.categoria_id === cat.id)) {
        try { await deleteDoc(doc(db, `categorias_${estabelecimento.id}`, cat.id)); } catch(e) {}
      }
    }
    await carregarCategorias(); await carregarProdutos(); await carregarPromocoes();
    document.getElementById('importando-overlay')?.remove();
    mostrarToast(`✅ ${ok} produtos importados!`, 'success');
  } catch (e) { document.getElementById('importando-overlay')?.remove(); mostrarToast('Erro ao importar: ' + e.message, 'error'); }
  event.target.value = '';
}
window.importarCardapio = importarCardapio;
