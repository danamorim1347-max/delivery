import { db } from "./firebase-config.js";
import { aplicarIdentidadeLoja } from "./identidade-loja.js";
import { collection, addDoc, getDocs, doc, getDoc, setDoc, updateDoc, onSnapshot, query, orderBy } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

function iconePadrao() {
  const icones = { pizzaria: '🍕', hamburgueria: '🍔', acai: '🥤', restaurante: '🍽️', churrascaria: '🥩', sorveteria: '🍦', padaria: '🥖', mercado: '🛒', farmacia: '💊', bebidas: '🍺', japonesa: '🍣', marmita: '🍱', doceria: '🧁', petshop: '🐶', floricultura: '🌸', outro: '📦' };
  const emoji = icones[estabelecimento?.tipo] || '🍽️';
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='400' height='400'><rect width='100%' height='100%' fill='%23fef2f2'/><text x='50%' y='55%' font-size='180' text-anchor='middle'>${emoji}</text></svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg).replace(/%2523/g, '%23');
}


// db vem de js/firebase-config.js (configuração única)

const urlParams = new URLSearchParams(window.location.search);
let estabelecimentoId = urlParams.get('est');
// Link curto: x-menu.netlify.app/pizzadoze (ou ?slug=pizzadoze)
const SLUGS_RESERVADOS = ['index','index.html','cliente','cliente.html','admin','admin.html','motoboy','motoboy.html','venda','venda.html','js','css','icons','netlify','api','sw.js','manifest-cliente.json','manifest-admin.json','manifest-motoboy.json','manifest-super.json'];
function slugDaUrl() {
  const q = (urlParams.get('slug') || '').toLowerCase();
  if (q) return q;
  const partes = window.location.pathname.split('/').filter(Boolean);
  const ultima = decodeURIComponent(partes[partes.length - 1] || '').toLowerCase();
  if (!ultima || ultima.includes('.') || SLUGS_RESERVADOS.includes(ultima)) return '';
  return ultima;
}
const slugLoja = estabelecimentoId ? '' : slugDaUrl();
if (slugLoja === 'venda') window.location.replace('venda.html');
const nomeEstabelecimento = urlParams.get('nome');
const pedidoId = urlParams.get('pedido');

let estabelecimento = null, config = {}, produtos = [], categorias = [], cupons = [], promocoes = [], carrinho = [], categoriaAtual = 'todos';
let termoBusca = '';
let modoConsumo = 'delivery', latCliente = null, lngCliente = null, freteCalculado = 0, descontoCupom = 0, cupomAplicado = null;
let currentPedidoId = null, pedidoListener = null;
let localizacaoObtida = false;

let produtoBaseSendoAdicionado = null;
let adicionaisSelecionados = [];
let bebidasSelecionadas = [];

// DADOS DE DEMONSTRAÇÃO (caso o Firebase falhe)
const dadosDemonstracao = {
  categorias: [
    { id: "cat1", nome: "Hambúrgueres", ordem: 1 },
    { id: "cat2", nome: "Bebidas", ordem: 2 },
    { id: "cat3", nome: "Adicionais", ordem: 3 },
    { id: "cat4", nome: "Sobremesas", ordem: 4 }
  ],
  produtos: [
    { id: "prod1", nome: "X-Burguer", descricao: "Pão, carne, queijo, alface, tomate", preco: 25.90, categoria_id: "cat1", disponivel: true, destaque: true, imagem_url: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=200" },
    { id: "prod2", nome: "X-Bacon", descricao: "Pão, carne, queijo, bacon, alface", preco: 32.90, categoria_id: "cat1", disponivel: true, destaque: true, imagem_url: "https://images.unsplash.com/photo-1553979459-d2229ba7433b?w=200" },
    { id: "prod3", nome: "X-Tudo", descricao: "Pão, carne, queijo, bacon, ovo, presunto", preco: 39.90, categoria_id: "cat1", disponivel: true, destaque: false, imagem_url: "https://images.unsplash.com/photo-1550547660-d9450f859349?w=200" },
    { id: "beb1", nome: "Coca-Cola 2L", descricao: "", preco: 12.90, categoria_id: "cat2", disponivel: true, destaque: false, imagem_url: "https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=200" },
    { id: "beb2", nome: "Guaraná 2L", descricao: "", preco: 10.90, categoria_id: "cat2", disponivel: true, destaque: false, imagem_url: "https://images.unsplash.com/photo-1603561596112-1d5b2c7b2a5d?w=200" },
    { id: "beb3", nome: "Suco de Laranja", descricao: "Natural 500ml", preco: 8.90, categoria_id: "cat2", disponivel: true, destaque: false, imagem_url: "" },
    { id: "adic1", nome: "Bacon Extra", descricao: "", preco: 5.00, categoria_id: "cat3", disponivel: true, destaque: false, imagem_url: "" },
    { id: "adic2", nome: "Cheddar Extra", descricao: "", preco: 4.00, categoria_id: "cat3", disponivel: true, destaque: false, imagem_url: "" },
    { id: "adic3", nome: "Ovo", descricao: "", preco: 2.00, categoria_id: "cat3", disponivel: true, destaque: false, imagem_url: "" },
    { id: "adic4", nome: "Batata Frita", descricao: "Porção média", preco: 12.90, categoria_id: "cat4", disponivel: true, destaque: false, imagem_url: "https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=200" },
    { id: "adic5", nome: "Sorvete", descricao: "Copinho", preco: 6.90, categoria_id: "cat4", disponivel: true, destaque: false, imagem_url: "" }
  ],
  promocoes: [
    { id: "promo1", titulo: "COMBO FAMÍLIA", descricao: "2 X-Burguer + 2 Refris", preco: 59.90, preco_original: 89.90, ativa: true, imagem_url: "" }
  ]
};

function toggleTroco() {
    const pagamento = document.getElementById('checkout-pagamento').value;
    const trocoGroup = document.getElementById('troco-group');
    if (pagamento === 'Dinheiro') {
        trocoGroup.classList.remove('hidden');
    } else {
        trocoGroup.classList.add('hidden');
        document.getElementById('checkout-troco').value = '';
    }
    calcularTotalCheckout();
}

function mostrarToast(mensagem, tipo = 'success') { 
  const toast = document.createElement('div'); 
  toast.className = 'toast-notification'; 
  toast.innerHTML = `<i class="fas ${tipo === 'success' ? 'fa-check-circle' : 'fa-exclamation-circle'}"></i> ${mensagem}`; 
  document.body.appendChild(toast); 
  setTimeout(() => toast.remove(), 3000); 
}

async function init() {
    console.log("Iniciando cliente...");
    
    // Esconder loading após 1 segundo (timeout para garantir)
    setTimeout(() => {
        document.getElementById('initial-loading').style.display = 'none';
    }, 1500);
    
    if (!estabelecimentoId && slugLoja) {
        try {
            const snapSlug = await getDoc(doc(db, "slugs", slugLoja));
            if (snapSlug.exists() && snapSlug.data().estabelecimento_id) estabelecimentoId = snapSlug.data().estabelecimento_id;
        } catch(e) { console.error('slug', e); }
        if (!estabelecimentoId) { document.getElementById('view-bloqueado').classList.remove('hidden'); return; }
    }
    if (!estabelecimentoId) {
        // Modo demonstração
        console.log("Modo demonstração - sem ID");
        usarDadosDemonstracao();
        document.getElementById('view-cliente').classList.remove('hidden');
        return;
    }
    
    try {
        await carregarEstabelecimento();
        await carregarConfiguracoes();
        await carregarCupons();
        await carregarPromocoes();
        
        if (pedidoId) {
            iniciarAcompanhamento(pedidoId);
        } else {
            if (!estabelecimento) { document.getElementById('view-bloqueado').classList.remove('hidden'); return; }
            const vencida = estabelecimento?.data_vencimento && new Date(estabelecimento.data_vencimento + 'T23:59:59') < new Date();
            if (estabelecimento && (estabelecimento.status === 'bloqueado' || vencida)) {
                document.getElementById('view-bloqueado').classList.remove('hidden');
                return;
            }
            
            let statusLoja = config.status_loja || (config.loja_aberta !== false ? 'aberta' : 'fechada');
            // Horário automático: fora do horário, fechada
            if (statusLoja === 'aberta' && config.horario_abre && config.horario_fecha) {
                const agora = new Date();
                const atual = agora.getHours() * 60 + agora.getMinutes();
                const [ha, ma] = config.horario_abre.split(':').map(Number);
                const [hf, mf] = config.horario_fecha.split(':').map(Number);
                const abre = ha * 60 + ma, fecha = hf * 60 + mf;
                const dentro = fecha > abre ? (atual >= abre && atual < fecha) : (atual >= abre || atual < fecha);
                if (!dentro) statusLoja = 'fechada';
            }
            window.statusLojaAtual = statusLoja;
            document.getElementById('view-cliente').classList.remove('hidden');
            const statusBadge = document.getElementById('cliente-status-badge');
            const horarioTxt = config.horario_abre && config.horario_fecha ? ` • ${config.horario_abre} às ${config.horario_fecha}` : '';
            if (statusLoja === 'aberta') {
                statusBadge.className = 'status-badge status-aberta';
                statusBadge.innerHTML = '🟢 Aberta agora' + horarioTxt;
            } else if (statusLoja === 'pausada') {
                statusBadge.className = 'status-badge status-pausada';
                statusBadge.innerHTML = '🟡 Pausada — voltamos já';
            } else {
                statusBadge.className = 'status-badge status-fechada';
                statusBadge.innerHTML = '🔴 Fechada' + (config.horario_abre ? ` • abre às ${config.horario_abre}` : '');
            }
            if (statusLoja !== 'aberta') {
                const banner = document.createElement('div');
                banner.className = 'mx-4 mt-3 p-4 rounded-2xl text-center font-bold text-sm ' + (statusLoja === 'pausada' ? 'bg-yellow-100 text-yellow-800' : 'bg-red-100 text-red-700');
                banner.innerText = statusLoja === 'pausada' ? '⏸️ Loja em pausa no momento. Você pode ver o cardápio, mas os pedidos estão pausados.' : '🔴 Loja fechada no momento' + (config.horario_abre ? `. Abrimos às ${config.horario_abre}.` : '.') + ' Você pode ver o cardápio.';
                document.getElementById('view-cliente').prepend(banner);
            }
            
            await carregarCategorias();
            await carregarProdutos();
            carregarCarrinhoSalvo();
            atualizarCarrinhoUI();
            mostrarBannerRepetir();
            
            if (config.montador_ativado !== false && ['pizzaria','hamburgueria','acai','churrascaria','restaurante','marmita','japonesa','sorveteria','doceria','padaria','mercado','farmacia','bebidas','petshop','floricultura','outro'].includes(estabelecimento?.tipo)) {
                document.getElementById('btn-montar-container').classList.remove('hidden');
            }
        }
    } catch (error) {
        console.error("Erro ao carregar dados do Firebase:", error);
        document.getElementById('view-cliente').classList.remove('hidden');
        document.getElementById('produtos-lista').innerHTML = '<div class="text-center py-10 text-gray-500 px-4">Não foi possível carregar o cardápio. Tente novamente em instantes.</div>';
    }
}

function usarDadosDemonstracao() {
    console.log("Usando dados de demonstração");
    categorias = dadosDemonstracao.categorias;
    produtos = dadosDemonstracao.produtos;
    promocoes = dadosDemonstracao.promocoes;
    config = {
        nome_estabelecimento: "Loja Demo",
        endereco: "Rua Demo, 123",
        pedido_minimo: 35,
        loja_aberta: true,
        status_loja: 'aberta',
        montador_ativado: true,
        tamanhos_ativados: false
    };
    estabelecimento = { nome: "Loja Demo", tipo: "hamburgueria" };
    document.getElementById('cliente-nome').innerHTML = nomeEstabelecimento ? decodeURIComponent(nomeEstabelecimento) : "Loja Demo";
    document.getElementById('cliente-tipo').innerText = "Hamburgueria";
    document.getElementById('cliente-endereco').innerText = "Rua Demo, 123";
    
    renderCategorias();
    renderProdutos();
    renderCarrosselDestaques();
    renderPromocoes();
    
    const statusBadge = document.getElementById('cliente-status-badge');
    statusBadge.className = 'status-badge status-aberta';
    statusBadge.innerHTML = '🟢 Aberta';
}

async function carregarPromocoes() {
    try { 
        const snap = await getDocs(collection(db, `promocoes_${estabelecimentoId}`)); 
        promocoes = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(p => p.ativa !== false);
        renderPromocoes();
    } catch(e) { console.error(e); promocoes = []; }
}

function renderPromocoes() {
    const container = document.getElementById('carrossel-promocoes');
    const containerPai = document.getElementById('promocoes-container');
    const ativas = promocoes.filter(p => p.ativa !== false);
    if (ativas.length === 0) {
        containerPai.classList.add('hidden');
        return;
    }
    containerPai.classList.remove('hidden');
    container.style.animationDuration = Math.max(10, ativas.length * 6) + 's';
    const listaInfinita = [...ativas, ...ativas];
    container.innerHTML = listaInfinita.map(p => `
        <div class="carrossel-item bg-gradient-to-r from-red-500 to-red-600 text-white rounded-xl overflow-hidden shadow-lg" onclick="abrirPromocao('${p.id}')">
            <img src="${p.imagem_url || 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=400'}" class="w-full h-28 object-cover" onerror="this.onerror=null;this.src=iconePadrao()">
            <div class="p-3">
                <h4 class="font-bold text-sm">${p.titulo}</h4>
                <p class="text-xs opacity-90">${p.descricao || ''}</p>
                <div class="flex justify-between items-center mt-2">
                    <span class="text-lg font-bold">R$ ${Number(p.preco||0).toFixed(2).replace('.',',')}</span>
                    <span class="text-xs line-through opacity-70">${Number(p.preco_original)>0 ? 'R$ '+Number(p.preco_original).toFixed(2).replace('.',',') : ''}</span>
                </div>
                <span class="badge-promocao mt-1 inline-block">🔥 Promoção</span>
            </div>
        </div>
    `).join('');
}

function adicionarPromocaoAoCarrinho(promocaoId) {
    const promocao = promocoes.find(p => p.id === promocaoId);
    if (!promocao) return;
    if ((config.loja_aberta === false) || (estabelecimento?.status === 'bloqueado')) { 
        mostrarToast("Loja fechada no momento!", 'error'); 
        return; 
    }
    adicionarItemCarrinho({
        id: `promo-${Date.now()}`,
        nome: `🔥 ${promocao.titulo}`,
        preco: promocao.preco,
        quantidade: 1,
        tipo: 'promocao',
        imagem: promocao.imagem_url,
        descricao: promocao.descricao
    });
    salvarCarrinho();
    atualizarCarrinhoUI();
    mostrarToast(`Promoção adicionada! R$ ${promocao.preco.toFixed(2).replace('.',',')}`, 'success');
}

async function carregarCupons() {
    try { const snap = await getDocs(collection(db, `cupons_${estabelecimentoId}`)); cupons = snap.docs.map(d => ({ id: d.id, ...d.data() })); } catch(e) { console.error(e); cupons = []; }
}

async function aplicarCupom() {
    const codigo = document.getElementById('checkout-cupom').value.trim().toUpperCase();
    if (!codigo) { mostrarToast("Digite um código de cupom!", 'error'); return; }
    const cupom = cupons.find(c => c.codigo === codigo && c.ativo !== false);
    if (!cupom) { mostrarToast("Cupom inválido ou expirado!", 'error'); return; }
    if (cupom.validade && new Date(cupom.validade) < new Date()) { mostrarToast("Cupom expirado!", 'error'); return; }
    if (cupom.max_usos && cupom.usos >= cupom.max_usos) { mostrarToast("Cupom já atingiu o limite de usos!", 'error'); return; }
    descontoCupom = cupom.valor;
    cupomAplicado = cupom;
    document.getElementById('desconto-row').classList.remove('hidden');
    document.getElementById('desconto-valor').innerHTML = `- R$ ${descontoCupom.toFixed(2).replace('.',',')}`;
    document.getElementById('cupom-desconto-info').classList.remove('hidden');
    document.getElementById('cupom-desconto-info').innerHTML = `✅ Cupom ${codigo} aplicado: -R$ ${descontoCupom.toFixed(2)}`;
    document.getElementById('checkout-cupom').value = '';
    document.getElementById('checkout-cupom').placeholder = `Cupom ${codigo} aplicado!`;
    calcularTotalCheckout();
    mostrarToast(`Cupom ${codigo} aplicado! Desconto de R$ ${descontoCupom.toFixed(2)}`, 'success');
}

async function carregarEstabelecimento() {
  try { 
      const docRef = doc(db, "estabelecimentos", estabelecimentoId); 
      const snap = await getDoc(docRef); 
      if (snap.exists()) { 
          estabelecimento = { id: snap.id, ...snap.data() }; 
          document.getElementById('cliente-nome').innerHTML = nomeEstabelecimento ? decodeURIComponent(nomeEstabelecimento) : (estabelecimento.nome || 'Estabelecimento'); 
          document.getElementById('cliente-tipo').innerText = estabelecimento.tipo || 'Delivery'; 
          document.getElementById('cliente-logo').src = estabelecimento.logo_url || iconePadrao(); 
      } 
  } catch (error) { console.error("Erro ao carregar estabelecimento:", error); throw error; }
}

async function carregarConfiguracoes() {
  try { 
      const docRef = doc(db, "configuracoes_estabelecimento", estabelecimentoId); 
      const snap = await getDoc(docRef); 
      if (snap.exists()) { 
          config = snap.data();
          if (config.logo_url) document.getElementById('cliente-logo').src = config.logo_url;
          aplicarIdentidadeLoja(config.nome_estabelecimento || estabelecimento?.nome, config.logo_url || estabelecimento?.logo_url, window.location.href); 
          document.getElementById('cliente-endereco').innerText = config.endereco || 'Endereço não informado'; 
          document.getElementById('pedido-minimo').innerText = config.pedido_minimo || 35;
      } 
  } catch (error) { console.error("Erro ao carregar configurações:", error); throw error; }
}

async function carregarCategorias() { 
  try { 
      const q = collection(db, `categorias_${estabelecimentoId}`); 
      const snap = await getDocs(q); 
      categorias = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.ordem || 999) - (b.ordem || 999)); 
      renderCategorias(); 
  } catch (error) { 
      console.error("Erro ao carregar categorias:", error); 
      categorias = [];
      renderCategorias();
  } 
}

async function carregarProdutos() { 
  try { 
      const q = query(collection(db, `produtos_${estabelecimentoId}`)); 
      const snap = await getDocs(q); 
      produtos = snap.docs.map(d => ({ id: d.id, ...d.data() })); 
      renderCategorias();
      renderProdutos(); 
      renderCarrosselDestaques();
  } catch (error) { 
      console.error("Erro ao carregar produtos:", error); 
      produtos = dadosDemonstracao.produtos;
      renderProdutos(); 
      renderCarrosselDestaques();
  } 
}


let carrosselTimer = null;
function animarCarrossel(container) {
    if (carrosselTimer) clearInterval(carrosselTimer);
    if (!container || container.children.length < 2) return;
    let pausado = false;
    container.addEventListener('touchstart', () => pausado = true, { passive: true });
    container.addEventListener('touchend', () => setTimeout(() => pausado = false, 3000), { passive: true });
    container.addEventListener('mouseenter', () => pausado = true);
    container.addEventListener('mouseleave', () => pausado = false);
    carrosselTimer = setInterval(() => {
        if (pausado || document.hidden) return;
        const item = container.children[0];
        const passo = item.offsetWidth + 12;
        const fim = container.scrollLeft + container.clientWidth >= container.scrollWidth - 10;
        container.scrollTo({ left: fim ? 0 : container.scrollLeft + passo, behavior: 'smooth' });
    }, 3000);
}

function renderCarrosselDestaques() {
    const destaques = produtos.filter(p => p.destaque === true && p.disponivel !== false);
    const container = document.getElementById('carrossel-destaques');
    const carrosselContainer = document.getElementById('carrossel-container');
    if (destaques.length === 0) {
        carrosselContainer.classList.add('hidden');
        return;
    }
    carrosselContainer.classList.remove('hidden');
    container.innerHTML = destaques.map(p => `<div class="carrossel-item bg-white rounded-xl shadow-sm overflow-hidden" onclick="abrirModalSugestoesComProduto('${p.id}')"><img src="${p.imagem_url || iconePadrao()}" class="w-full h-28 object-cover"><div class="p-2"><h4 class="font-bold text-sm">${p.nome}</h4><div class="flex justify-between items-center mt-1"><span class="text-red-600 font-bold text-sm">R$ ${(p.preco || 0).toFixed(2).replace('.',',')}</span><span class="badge-destaque">⭐ Destaque</span></div></div></div>`).join('');
    animarCarrossel(container);
}

function renderCategorias() {
  const container = document.getElementById('categorias-lista');
  let html = favoritos().length ? `<button onclick="filtrarCategoria('favoritos')" id="cat-favoritos" class="px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap ${categoriaAtual === 'favoritos' ? 'cat-active bg-red-600 text-white' : 'bg-gray-200 text-gray-700'}">❤️ Favoritos</button>` : '';
  html += `<button onclick="filtrarCategoria('todos')"  id="cat-todos" class="px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap ${categoriaAtual === 'todos' ? 'cat-active bg-red-600 text-white' : 'bg-gray-200 text-gray-700'}">Todos</button>`;
  const emojiCat = (nome) => /pizza/i.test(nome) ? '🍕' : /hamb|burger|lanche/i.test(nome) ? '🍔' : /bebida|suco|refri/i.test(nome) ? '🥤' : /doce|sobremesa|sorvete|açaí|acai/i.test(nome) ? '🍦' : /promo|combo/i.test(nome) ? '🔥' : /marmita|prato|restaurante/i.test(nome) ? '🍱' : /churrasco|carne|espeto/i.test(nome) ? '🥩' : /japon|sushi/i.test(nome) ? '🍣' : /mercado/i.test(nome) ? '🛒' : /farm/i.test(nome) ? '💊' : '🍽️';
  categorias.filter(c => !/adiciona|extra|complemento|turbine/i.test(c.nome) && produtos.some(pr => pr.categoria_id === c.id)).forEach(cat => html += `<button onclick="filtrarCategoria('${cat.id}')" id="cat-${cat.id}" class="flex flex-col items-center gap-1 shrink-0"><span class="w-14 h-14 rounded-full flex items-center justify-center text-2xl ${categoriaAtual === cat.id ? 'bg-red-600 ring-4 ring-red-200' : 'bg-orange-50'}">${emojiCat(cat.nome)}</span><span class="text-[11px] font-semibold ${categoriaAtual === cat.id ? 'text-red-600' : 'text-gray-600'}">${cat.nome}</span></button>`);
  container.innerHTML = html;
}

function filtrarCategoria(categoriaId) {
  categoriaAtual = categoriaId;
  renderCategorias();
  renderProdutos();
}

function buscarProduto(termo) {
  termoBusca = termo.trim().toLowerCase();
  renderProdutos();
}

function cardProduto(produto) {
  const esgotado = produto.disponivel === false;
  const temTamanhos = config.tamanhos_ativados === true && (produto.tamanhos && produto.tamanhos.length > 0);
  const precoDisplay = temTamanhos ? 'A partir de' : `R$ ${(produto.preco || 0).toFixed(2).replace('.', ',')}`;
  const ehBebida = /bebida/i.test(categorias.find(c => c.id === produto.categoria_id)?.nome || '');
  const clique = esgotado ? '' : ehBebida ? '' : `onclick="abrirModalSugestoesComProduto('${produto.id}')"`;
  return `<div class="bg-white rounded-3xl p-4 shadow-sm flex gap-4 product-card mx-4 ${esgotado ? 'opacity-60' : 'active:scale-[0.98] transition cursor-pointer'}" ${clique}>
      <div class="flex-1 min-w-0">
          <h3 class="font-bold text-gray-800 leading-tight">${produto.nome}</h3>
          <p class="text-xs text-gray-500 mt-1 line-clamp-2">${produto.descricao || ''}</p>
          <div class="flex items-center justify-between mt-3">
              <span>${produto.preco_original && produto.preco_original > produto.preco ? `<span class="text-xs line-through text-gray-400 mr-1">R$ ${produto.preco_original.toFixed(2).replace('.', ',')}</span>` : ''}<span class="font-extrabold text-red-600">${precoDisplay}</span></span>
              ${esgotado ? '<span class="bg-gray-200 text-gray-500 text-xs font-bold px-3 py-1.5 rounded-full">Esgotado</span>' : ehBebida ? `<button onclick="event.stopPropagation();adicionarSugestaoCarrinho('${produto.id}');animarParaCarrinho(this)" class="bg-red-600 text-white text-xs font-bold px-4 py-1.5 rounded-full shadow">+ Adicionar</button>` : ''}
          </div>
      </div>
      <div class="relative shrink-0">
          <img src="${produto.imagem_url || iconePadrao()}" class="w-24 h-24 rounded-2xl object-cover ${esgotado ? 'grayscale' : ''}" onerror="this.onerror=null;this.src=iconePadrao()">
          <button onclick="toggleFavorito(event, '${produto.id}')" class="absolute top-1.5 right-1.5 w-7 h-7 bg-white/90 rounded-full shadow flex items-center justify-center text-sm">${favoritos().includes(produto.id) ? '❤️' : '🤍'}</button>
      </div>
  </div>`;
}

function ehCategoriaAdicionais(cat) { return /adiciona|extra|complemento|turbine/i.test(cat?.nome || ''); }
function renderProdutos() {
  const idsAdicionais = categorias.filter(ehCategoriaAdicionais).map(c => c.id);
  produtos = produtos; // mantém lista completa para a tela do produto
  let filtrados = categoriaAtual === 'todos' ? produtos.filter(p => !idsAdicionais.includes(p.categoria_id)) : categoriaAtual === 'favoritos' ? produtos.filter(p => favoritos().includes(p.id) && !idsAdicionais.includes(p.categoria_id)) : produtos.filter(p => p.categoria_id === categoriaAtual);
  if (termoBusca) filtrados = filtrados.filter(p => (p.nome + ' ' + (p.descricao || '')).toLowerCase().includes(termoBusca));
  const container = document.getElementById('produtos-lista');
  if (filtrados.length === 0) { container.innerHTML = '<div class="text-center py-10 text-gray-500 px-4">Nenhum produto encontrado</div>'; return; }
  if (categoriaAtual !== 'todos' || termoBusca) { container.innerHTML = filtrados.length ? filtrados.map(cardProduto).join('') : '<div class="text-center py-10 text-gray-500 px-4">Nenhum produto encontrado</div>'; return; }
  let html = '';
  const ordenadas = [...categorias].sort((a, b) => (a.ordem || 999) - (b.ordem || 999));
  ordenadas.forEach(cat => {
    const daCategoria = filtrados.filter(p => p.categoria_id === cat.id);
    if (!daCategoria.length) return;
    html += `<h3 class="px-4 pt-4 pb-1 text-base font-extrabold text-gray-800">${cat.nome}</h3>` + daCategoria.map(cardProduto).join('');
  });
  const semCategoria = filtrados.filter(p => !categorias.some(c => c.id === p.categoria_id));
  if (semCategoria.length) html += `<h3 class="px-4 pt-4 pb-1 text-base font-extrabold text-gray-800">Outros</h3>` + semCategoria.map(cardProduto).join('');
  container.innerHTML = html;
}

function abrirModalSugestoesComProduto(produtoId) {
    const produto = produtos.find(p => p.id === produtoId);
    if (!produto) return;
    abrirModalSugestoes(produto);
}

function abrirSelecaoTamanhos(produtoId) {
  const produto = produtos.find(p => p.id === produtoId);
  if (!produto) return;
  
  const tamanhos = config.tamanhos_ativados === true ? (produto.tamanhos || []).filter(t => t.preco > 0) : [];
  if (!tamanhos.length) { abrirModalSugestoes(produto); return; }
  
  const container = document.getElementById('tamanhos-conteudo');
  container.innerHTML = `
      <div class="space-y-3">
          <p class="text-sm text-gray-600 mb-4">Escolha o tamanho para <strong>${produto.nome}</strong></p>
          ${tamanhos.map(t => `
              <button onclick="selecionarTamanhoESugestoes('${produto.id}', '${t.nome}', ${t.preco})" class="w-full p-4 bg-gray-50 rounded-xl flex justify-between items-center hover:bg-gray-100 transition ${t.disponivel === false ? 'opacity-50 cursor-not-allowed' : ''}" ${t.disponivel === false ? 'disabled' : ''}>
                  <span class="font-semibold">${t.nome}</span>
                  <span class="font-bold text-red-600">R$ ${t.preco.toFixed(2).replace('.',',')}</span>
              </button>
          `).join('')}
      </div>
  `;
  
  document.getElementById('modal-tamanhos').classList.remove('hidden');
  document.getElementById('modal-tamanhos').classList.add('flex');
}

function selecionarTamanhoESugestoes(produtoId, tamanhoNome, preco) {
    const produtoOriginal = produtos.find(p => p.id === produtoId);
    if (!produtoOriginal) return;
    
    const produto = {
        ...produtoOriginal,
        nome: `${produtoOriginal.nome} (${tamanhoNome})`,
        preco: preco
    };
    
    fecharModalTamanhos();
    abrirModalSugestoes(produto);
}

function fecharModalTamanhos() {
  document.getElementById('modal-tamanhos').classList.add('hidden');
  document.getElementById('modal-tamanhos').classList.remove('flex');
}

// ==================== FUNÇÕES DE SUGESTÕES ====================

let quantidadeProduto = 1;
let tamanhoSelecionado = null;
window.selecionarTamanhoProduto = function(nome, preco, el) { tamanhoSelecionado = { nome, preco }; document.querySelectorAll('.tamanho-opcao').forEach(o => o.classList.remove('border-red-500', 'bg-red-50')); el.classList.add('border-red-500', 'bg-red-50'); document.getElementById('produto-preco').innerText = `R$ ${preco.toFixed(2).replace('.', ',')}`; atualizarPrecoSugestoes(); };
window.mudarQuantidadeProduto = function(delta) {
    quantidadeProduto = Math.max(1, quantidadeProduto + delta);
    document.getElementById('produto-quantidade').innerText = quantidadeProduto;
    atualizarPrecoSugestoes();
};

function abrirModalSugestoes(produto) {
    produtoBaseSendoAdicionado = produto;
    adicionaisSelecionados = [];
    bebidasSelecionadas = [];
    quantidadeProduto = 1;
    document.getElementById('produto-quantidade').innerText = '1';
    document.getElementById('produto-observacao').value = '';
    document.getElementById('produto-foto').src = produto.imagem_url || iconePadrao();
    document.getElementById('produto-descricao').innerText = produto.descricao || '';
    document.getElementById('produto-preco').innerText = `R$ ${(produto.preco || 0).toFixed(2).replace('.', ',')}`;
    
    document.getElementById('sugestao-titulo-produto').innerText = produto.nome;
    const tamanhosProduto = config.tamanhos_ativados !== true ? [] : (produto.tamanhos || []).filter(x => x.preco > 0);
    tamanhoSelecionado = tamanhosProduto[0] || null;
    if (tamanhosProduto.length) {
        document.getElementById('produto-preco').innerText = `R$ ${tamanhosProduto[0].preco.toFixed(2).replace('.', ',')}`;
        document.getElementById('lista-tamanhos').innerHTML = tamanhosProduto.map((x, i) => `<button onclick="selecionarTamanhoProduto('${x.nome}', ${x.preco}, this)" class="tamanho-opcao w-full p-4 rounded-2xl border-2 ${i === 0 ? 'border-red-500 bg-red-50' : 'border-gray-100 bg-gray-50'} flex justify-between items-center transition active:scale-[0.98]"><span class="font-semibold text-gray-800">${x.nome}</span><span class="font-extrabold text-red-600">R$ ${x.preco.toFixed(2).replace('.', ',')}</span></button>`).join('');
        document.getElementById('secao-tamanhos').classList.remove('hidden');
    } else {
        document.getElementById('secao-tamanhos').classList.add('hidden');
    }
    
    const catsAdicionais = categorias.filter(c => /adiciona|extra|complemento|turbine/i.test(c.nome)).map(c => c.id);
    const listaAdicionais = produtos.filter(p =>
        p.disponivel !== false &&
        catsAdicionais.includes(p.categoria_id) &&
        p.id !== produto.id
    );
    
    const containerAdicionais = document.getElementById('lista-sugestoes-adicionais');
    if(listaAdicionais.length > 0) {
        containerAdicionais.innerHTML = listaAdicionais.map(ad => `
            <label class="flex justify-between items-center py-3 cursor-pointer">
                <div>
                    <div class="text-sm font-medium text-gray-800">${ad.nome}</div>
                    <div class="text-xs text-gray-500">+ R$ ${ad.preco.toFixed(2).replace('.',',')}</div>
                </div>
                <input type="checkbox" class="w-6 h-6 accent-red-600" onchange="toggleSugestaoAdicional('${ad.id}', ${ad.preco})">
            </label>
        `).join('');
        document.getElementById('secao-adicionais').classList.remove('hidden');
    } else {
        document.getElementById('secao-adicionais').classList.add('hidden');
    }
    
    const catBebidas = categorias.find(c => c.nome.toLowerCase().includes('bebida'));
    const listaBebidas = produtos.filter(p => 
        p.disponivel !== false && 
        p.categoria_id === catBebidas?.id
    );
    
    const containerBebidas = document.getElementById('lista-sugestoes-bebidas');
    if(listaBebidas.length > 0) {
        containerBebidas.innerHTML = listaBebidas.map(be => `
            <div onclick="toggleSugestaoBebida(this, '${be.id}', ${be.preco})" class="flex-shrink-0 w-28 p-2 bg-gray-50 rounded-xl border-2 border-transparent cursor-pointer transition text-center">
                <img src="${be.imagem_url || iconePadrao()}" class="w-12 h-12 mx-auto rounded-lg object-cover mb-1">
                <div class="text-[10px] font-bold truncate">${be.nome}</div>
                <div class="text-[10px] text-blue-600 font-bold">R$ ${be.preco.toFixed(2).replace('.',',')}</div>
            </div>
        `).join('');
        document.getElementById('secao-bebidas').classList.remove('hidden');
    } else {
        document.getElementById('secao-bebidas').classList.add('hidden');
    }
    

    atualizarPrecoSugestoes();
    document.getElementById('modal-sugestoes').classList.remove('hidden');
    document.getElementById('modal-sugestoes').classList.add('flex');
}

window.toggleSugestaoAdicional = function(id, preco) {
    const index = adicionaisSelecionados.findIndex(a => a.id === id);
    if(index > -1) {
        adicionaisSelecionados.splice(index, 1);
    } else {
        const ad = produtos.find(p => p.id === id);
        if(ad) adicionaisSelecionados.push({ id: ad.id, nome: ad.nome, preco: ad.preco });
    }
    atualizarPrecoSugestoes();
}

window.toggleSugestaoBebida = function(el, id, preco) {
    const index = bebidasSelecionadas.findIndex(b => b.id === id);
    if(index > -1) {
        bebidasSelecionadas.splice(index, 1);
        el.classList.remove('border-blue-500', 'bg-blue-50');
        el.classList.add('border-transparent');
    } else {
        const be = produtos.find(p => p.id === id);
        if(be) bebidasSelecionadas.push({ id: be.id, nome: be.nome, preco: be.preco, imagem: be.imagem_url });
        el.classList.remove('border-transparent');
        el.classList.add('border-blue-500', 'bg-blue-50');
    }
    atualizarPrecoSugestoes();
}

function atualizarPrecoSugestoes() {
    let total = tamanhoSelecionado ? tamanhoSelecionado.preco : produtoBaseSendoAdicionado.preco;
    adicionaisSelecionados.forEach(a => total += a.preco);
    total *= quantidadeProduto;
    bebidasSelecionadas.forEach(b => total += b.preco);
    
    document.getElementById('sugestao-valor-total').innerText = `R$ ${total.toFixed(2).replace('.',',')}`;
}

function confirmarAdicaoComSugestoes() {
    let nomeFinal = produtoBaseSendoAdicionado.nome + (tamanhoSelecionado ? ` (${tamanhoSelecionado.nome})` : '');
    let precoFinal = tamanhoSelecionado ? tamanhoSelecionado.preco : produtoBaseSendoAdicionado.preco;
    
    if(adicionaisSelecionados.length > 0) {
        const nomesAdicionais = adicionaisSelecionados.map(a => a.nome).join(', ');
        nomeFinal += ` (+ ${nomesAdicionais})`;
        adicionaisSelecionados.forEach(a => precoFinal += a.preco);
    }
    
    const observacao = document.getElementById('produto-observacao')?.value.trim();
    if (observacao) nomeFinal += ` (Obs: ${observacao})`;
    adicionarItemCarrinho({
        id: `${produtoBaseSendoAdicionado.id}-${Date.now()}`,
        nome: nomeFinal,
        preco: precoFinal,
        quantidade: quantidadeProduto,
        tipo: 'produto',
        imagem: produtoBaseSendoAdicionado.imagem_url
    });
    
    bebidasSelecionadas.forEach(be => {
        adicionarItemCarrinho({
            id: `${be.id}-${Date.now()}`,
            nome: be.nome,
            preco: be.preco,
            quantidade: 1,
            tipo: 'produto',
            imagem: be.imagem
        });
    });
    
    salvarCarrinho();
    atualizarCarrinhoUI();
    fecharModalSugestoes();
    mostrarToast("Item adicionado ao carrinho!", 'success');
}

function fecharModalSugestoes() {
    document.getElementById('modal-sugestoes').classList.add('hidden');
    document.getElementById('modal-sugestoes').classList.remove('flex');
    produtoBaseSendoAdicionado = null;
    adicionaisSelecionados = [];
    bebidasSelecionadas = [];
}

// ==================== FUNÇÕES DO CARRINHO ====================

function adicionarAoCarrinho(produtoId) {
    const produto = produtos.find(p => p.id === produtoId); 
    if (!produto) return;
    abrirModalSugestoes(produto);
}

function removerDoCarrinho(index) { carrinho.splice(index, 1); salvarCarrinho(); atualizarCarrinhoUI(); if (carrinho.length === 0) fecharCarrinho(); }
function atualizarQuantidade(index, delta) { const item = carrinho[index]; if (item) { item.quantidade += delta; if (item.quantidade <= 0) carrinho.splice(index, 1); salvarCarrinho(); atualizarCarrinhoUI(); if (carrinho.length === 0) fecharCarrinho(); } }
function salvarCarrinho() { localStorage.setItem(`carrinho_${estabelecimentoId}`, JSON.stringify(carrinho)); }
function carregarCarrinhoSalvo() { const saved = localStorage.getItem(`carrinho_${estabelecimentoId}`); if (saved) try { carrinho = JSON.parse(saved); } catch(e) { carrinho = []; } }

function atualizarCarrinhoUI() { 
  const total = carrinho.reduce((s, i) => s + (i.preco * i.quantidade), 0); 
  const count = carrinho.reduce((s, i) => s + i.quantidade, 0); 
  document.getElementById('cart-total').innerText = `R$ ${total.toFixed(2).replace('.',',')}`; 
  document.getElementById('cart-count').innerText = count; 
  document.getElementById('cart-fixed').classList.toggle('hidden', carrinho.length === 0); 
  if (document.getElementById('modal-carrinho').classList.contains('flex')) renderCarrinhoModal(); 
}


function adicionarItemCarrinho(item) {
    const chave = i => [i.nome, i.preco, i.observacao || '', JSON.stringify(i.adicionais || [])].join('|');
    const existente = carrinho.find(i => chave(i) === chave(item));
    if (existente) existente.quantidade += item.quantidade || 1;
    else carrinho.push(item);
}
function adicionarSugestaoCarrinho(produtoId) {
    const produto = produtos.find(p => p.id === produtoId);
    if (!produto) return;
    adicionarItemCarrinho({ id: `${produto.id}-${Date.now()}`, nome: produto.nome, preco: produto.preco || 0, quantidade: 1, tipo: 'produto', imagem: produto.imagem_url });
    salvarCarrinho();
    atualizarCarrinhoUI();
    mostrarToast(`${produto.nome} adicionado!`, 'success');
}

function renderSugestoesCarrinho() {
    const secao = document.getElementById('sugestoes-carrinho');
    const container = document.getElementById('lista-sugestoes-carrinho');
    if (!secao || !container || carrinho.length === 0) { if (secao) secao.classList.add('hidden'); return; }
    const nomesNoCarrinho = carrinho.map(i => i.nome);
    const catsSugeridas = categorias.filter(c => /adiciona|extra|bebida|sobremesa|doce/i.test(c.nome)).map(c => c.id);
    let sugestoes = produtos.filter(p => p.disponivel !== false && p.sugestao === true && !nomesNoCarrinho.some(n => n.startsWith(p.nome)));
    sugestoes = sugestoes.slice(0, 10);
    if (!sugestoes.length) { secao.classList.add('hidden'); return; }
    secao.classList.remove('hidden');
    container.innerHTML = sugestoes.map(p => `
        <div class="shrink-0 w-32 bg-gradient-to-b from-red-50 to-gray-50 border border-red-100 rounded-2xl p-3 text-center sugestao-animada">
            <img src="${p.imagem_url || iconePadrao()}" class="w-full h-20 rounded-xl object-cover mb-2" onerror="this.onerror=null;this.src=iconePadrao()">
            <div class="text-xs font-bold text-gray-800 leading-tight h-8 overflow-hidden">${p.nome}</div>
            <div class="text-sm font-extrabold text-red-600 my-1">R$ ${(p.preco || 0).toFixed(2).replace('.', ',')}</div>
            <button onclick="adicionarSugestaoCarrinho('${p.id}')" class="w-full bg-red-600 text-white text-xs font-bold py-2 rounded-full active:scale-95 transition">+ Adicionar</button>
        </div>`).join('');
}

function renderCarrinhoModal() { 
  const container = document.getElementById('carrinho-itens'), vazioDiv = document.getElementById('carrinho-vazio'), resumoDiv = document.getElementById('carrinho-resumo'); 
  if (carrinho.length === 0) { vazioDiv.classList.remove('hidden'); resumoDiv.classList.add('hidden'); return; } 
  vazioDiv.classList.add('hidden'); resumoDiv.classList.remove('hidden'); 
  let total = 0, html = ''; 
  carrinho.forEach((item, index) => { 
      const subtotal = item.preco * item.quantidade; 
      total += subtotal; 
      html += `<div class="bg-gray-50 rounded-2xl p-3 flex gap-3"><img src="${item.imagem || iconePadrao()}" class="w-16 h-16 rounded-xl object-cover"><div class="flex-1"><div class="flex justify-between"><h4 class="font-semibold text-gray-800">${item.nome}</h4><span class="font-bold text-red-600">R$ ${subtotal.toFixed(2).replace('.',',')}</span></div><div class="flex items-center justify-between mt-2"><div class="flex items-center gap-3"><button onclick="atualizarQuantidade(${index}, -1)" class="w-8 h-8 rounded-full bg-gray-200 text-gray-600 font-bold">-</button><span class="font-semibold">${item.quantidade}</span><button onclick="atualizarQuantidade(${index}, 1)" class="w-8 h-8 rounded-full bg-gray-200 text-gray-600 font-bold">+</button></div><button onclick="removerDoCarrinho(${index})" class="text-red-500 text-sm"><i class="fas fa-trash"></i> Remover</button></div></div></div>`; 
  }); 
  container.innerHTML = html;
  document.getElementById('carrinho-total').innerText = `R$ ${total.toFixed(2).replace('.',',')}`;
  renderSugestoesCarrinho();
}

function abrirCarrinho() { renderCarrinhoModal(); document.getElementById('modal-carrinho').classList.remove('hidden'); document.getElementById('modal-carrinho').classList.add('flex'); }
function fecharCarrinho() { document.getElementById('modal-carrinho').classList.add('hidden'); document.getElementById('modal-carrinho').classList.remove('flex'); }

function finalizarPedido() { 
  if (window.statusLojaAtual && window.statusLojaAtual !== 'aberta') { mostrarToast(window.statusLojaAtual === 'pausada' ? 'Loja em pausa, pedidos pausados por enquanto' : 'Loja fechada no momento', 'error'); return; }
  if (carrinho.length === 0) { mostrarToast("Carrinho vazio!", 'error'); return; } 
  
  const total = carrinho.reduce((s, i) => s + (i.preco * i.quantidade), 0); 
  const pedidoMinimo = Number(config.pedido_minimo) || 35;
  if (total < pedidoMinimo) { mostrarToast(`Pedido mínimo: R$ ${pedidoMinimo.toFixed(2).replace('.',',')}`, 'error'); return; } 
  
  fecharCarrinho(); 
  try { const salvo = JSON.parse(localStorage.getItem('md_cliente') || 'null'); if (salvo) { if (!document.getElementById('checkout-nome').value) document.getElementById('checkout-nome').value = salvo.nome || ''; if (!document.getElementById('checkout-whatsapp').value) document.getElementById('checkout-whatsapp').value = salvo.whatsapp || ''; if (salvo.endereco && !document.getElementById('checkout-endereco').value) document.getElementById('checkout-endereco').value = salvo.endereco; if (salvo.numero) document.getElementById('checkout-numero').value = salvo.numero; if (salvo.complemento) document.getElementById('checkout-complemento').value = salvo.complemento; if (salvo.pagamento) document.getElementById('checkout-pagamento').value = salvo.pagamento; } } catch(e) {}
    document.getElementById('modal-checkout').classList.remove('hidden'); 
  document.getElementById('modal-checkout').classList.add('flex'); 
  const savedData = localStorage.getItem(`cliente_${estabelecimentoId}`); 
  if (savedData) try { const data = JSON.parse(savedData); document.getElementById('checkout-nome').value = data.nome || ''; document.getElementById('checkout-whatsapp').value = data.whatsapp || ''; document.getElementById('checkout-endereco').value = data.endereco || ''; } catch(e) {} 
  descontoCupom = 0; cupomAplicado = null;
  renderCheckoutItens();
  calcularTotalCheckout();
  localizacaoObtida = false;
  setTimeout(() => { if (!localizacaoObtida) obterLocalizacao(); }, 400);
  document.getElementById('localizacao-status').classList.add('hidden');
  document.getElementById('desconto-row').classList.add('hidden');
  document.getElementById('cupom-desconto-info').classList.add('hidden');
  document.getElementById('checkout-cupom').value = '';
  document.getElementById('checkout-cupom').placeholder = 'Código de cupom';
  toggleTroco();
}

function renderCheckoutItens() { const container = document.getElementById('checkout-itens'); let html = ''; carrinho.forEach(item => { const subtotal = item.preco * item.quantidade; html += `<div class="flex justify-between text-sm"><span>${item.quantidade}x ${item.nome}</span><span class="font-semibold">R$ ${subtotal.toFixed(2).replace('.',',')}</span></div>`; }); container.innerHTML = html; }

function setModoConsumo(modo) { 
  modoConsumo = modo; 
  ['delivery','retirada','local'].forEach(m => { const btn = document.getElementById(`modo-${m}`); if (btn) btn.className = m === modo ? "py-3 rounded-xl text-sm font-semibold bg-red-600 text-white" : "py-3 rounded-xl text-sm font-semibold bg-gray-100 text-gray-600"; }); 
  const enderecoGroup = document.getElementById('endereco-group'); 
  if (modo === 'delivery') {
      enderecoGroup.classList.remove('hidden');
      localizacaoObtida = false;
  setTimeout(() => { if (!localizacaoObtida) obterLocalizacao(); }, 400);
      document.getElementById('localizacao-status').classList.remove('hidden');
      document.getElementById('btn-localizacao').classList.add('btn-localizacao-obrigatoria');
  } else { 
      enderecoGroup.classList.add('hidden'); 
      freteCalculado = 0; 
      localizacaoObtida = true;
      calcularTotalCheckout(); 
  } 
}

function obterLocalizacao() {
  const btn = document.getElementById('btn-localizacao');
  if (!navigator.geolocation) { mostrarToast("Seu aparelho não suporta localização", 'error'); return; }
  const originalText = btn.innerHTML;
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Localizando...';
  btn.disabled = true;
  navigator.geolocation.getCurrentPosition((pos) => {
      latCliente = pos.coords.latitude;
      lngCliente = pos.coords.longitude;
      if (config.lat && config.lng) {
          const R = 6371;
          const dLat = (latCliente - config.lat) * Math.PI / 180;
          const dLon = (lngCliente - config.lng) * Math.PI / 180;
          const a = Math.sin(dLat/2) * Math.sin(dLat/2) + Math.cos(config.lat * Math.PI/180) * Math.cos(latCliente * Math.PI/180) * Math.sin(dLon/2) * Math.sin(dLon/2);
          const distancia = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
          freteCalculado = (config.taxa_base || 6) + (distancia * (config.preco_km || 2.5));
          document.getElementById('distancia-text').innerText = `${distancia.toFixed(1)} km`;
      } else {
          // Loja ainda não definiu a localização dela: usa a taxa base
          freteCalculado = config.taxa_base || 6;
          document.getElementById('distancia-text').innerText = 'taxa base';
      }
      document.getElementById('frete-info').classList.remove('hidden');
      document.getElementById('frete-valor').innerHTML = `R$ ${freteCalculado.toFixed(2).replace('.', ',')}`;
      localizacaoObtida = true;
      document.getElementById('localizacao-status').classList.add('hidden');
      btn.classList.remove('btn-localizacao-obrigatoria', 'bg-blue-600');
      btn.classList.add('bg-green-600');
      btn.innerHTML = '✅ Localização obtida';
      fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${latCliente}&lon=${lngCliente}`)
        .then(r => r.json())
        .then(d => {
            const a = d.address || {};
            // O mapa gratuito não conhece todas as ruas da região e chutava rua errada.
            // Não preenche a rua: o cliente digita a dele. GPS exato vai pro motoboy.
            const campoEndereco = document.getElementById('checkout-endereco');
            campoEndereco.placeholder = 'Digite sua rua e bairro';
            mostrarToast('Localização obtida! Digite sua rua e o número da casa', 'success');
            if (!campoEndereco.value) campoEndereco.focus(); else document.getElementById('checkout-numero').focus();
        }).catch(() => {});
      btn.disabled = false;
      calcularTotalCheckout();
  }, (error) => {
      const msgs = { 1: 'Permissão de localização negada. Ative a localização do navegador e tente de novo.', 2: 'Não consegui te localizar. Verifique o GPS.', 3: 'Demorou demais para localizar. Tente de novo.' };
      mostrarToast(msgs[error.code] || 'Erro ao obter localização', 'error');
      btn.innerHTML = originalText;
      btn.disabled = false;
  }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
}

function calcularTotalCheckout() { 
  let subtotal = carrinho.reduce((s, i) => s + (i.preco * i.quantidade), 0); 
  let total = subtotal + (modoConsumo === 'delivery' ? freteCalculado : 0) - descontoCupom;
  if (total < 0) total = 0;
  document.getElementById('checkout-total').innerHTML = `R$ ${total.toFixed(2).replace('.',',')}`; 
}

async function enviarPedido() {
    const btn = document.getElementById('btn-finalizar');
    const nome = document.getElementById('checkout-nome').value.trim(); 
    let whatsapp = document.getElementById('checkout-whatsapp').value;
    whatsapp = whatsapp.replace(/\D/g, '');
    
    if (whatsapp.startsWith('55') && whatsapp.length > 11) {
        whatsapp = whatsapp.substring(2);
    }
    
    const numeroCasa = document.getElementById('checkout-numero').value.trim();
    const endereco = modoConsumo === 'delivery' ? document.getElementById('checkout-endereco').value.trim() + (numeroCasa ? ', nº ' + numeroCasa : '') : modoConsumo; 
    const complemento = document.getElementById('checkout-complemento').value; 
    const pagamento = document.getElementById('checkout-pagamento').value; 
    const troco = document.getElementById('checkout-troco').value;

    if (!nome || whatsapp.length < 10) { 
        mostrarToast("Preencha nome e WhatsApp corretamente!", 'error'); 
        return; 
    }
    
    if (modoConsumo === 'delivery' && !document.getElementById('checkout-endereco').value.trim()) {
        mostrarToast("Digite sua rua e bairro para entrega!", 'error');
        return; 
    }
    
    if (modoConsumo === 'delivery' && !localizacaoObtida) {
        mostrarToast("⚠️ É obrigatório clicar em 'USAR MINHA LOCALIZAÇÃO' para calcular o frete!", 'error');
        document.getElementById('btn-localizacao').classList.add('btn-localizacao-obrigatoria');
        document.getElementById('btn-localizacao').scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
    }

    try {
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Enviando...';
        }

        const subtotal = carrinho.reduce((s, i) => s + (i.preco * i.quantidade), 0); 
        const total = subtotal + (modoConsumo === 'delivery' ? freteCalculado : 0) - descontoCupom;

        const pedidoDados = {
            cliente_nome: nome,
            cliente_whatsapp: whatsapp,
            endereco: endereco,
            complemento: complemento,
            itens: carrinho.map(i => ({ nome: i.nome, quantidade: i.quantidade, preco: i.preco })),
            subtotal: subtotal,
            taxa_entrega: modoConsumo === 'delivery' ? freteCalculado : 0,
            desconto: descontoCupom,
            total: total,
            pagamento: pagamento,
            troco: troco || null,
            modo_consumo: modoConsumo,
            cupom: cupomAplicado ? cupomAplicado.codigo : null,
            status: 'Novo',
            created_at: new Date().getTime(),
            lat_cliente: latCliente || null,
            lng_cliente: lngCliente || null,
            push_cliente: window.assinarPush ? await assinarPush().catch(() => null) : null
        };

        console.log("Salvando pedido:", pedidoDados);
        
        const docRef = await addDoc(collection(db, `pedidos_${estabelecimentoId}`), pedidoDados);
        console.log("Pedido salvo com ID:", docRef.id);
        try {
            localStorage.setItem('md_cliente', JSON.stringify({ nome, whatsapp, endereco: document.getElementById('checkout-endereco').value.trim(), numero: numeroCasa, complemento, pagamento }));
            localStorage.setItem('md_ultimo_pedido_' + estabelecimentoId, JSON.stringify({ itens: carrinho.map(i => ({ nome: i.nome, preco: i.preco, quantidade: i.quantidade, imagem: i.imagem })) }));
        } catch(e) {}
        if (window.enviarPush) {
            getDocs(collection(db, `push_loja_${estabelecimentoId}`)).then(snap => {
                const subs = snap.docs.map(d => d.data().subscription).filter(Boolean);
                if (subs.length) enviarPush(subs, '🔔 Pedido novo!', `${nome} • R$ ${total.toFixed(2).replace('.', ',')}`, `admin.html?est=${estabelecimentoId}`);
            }).catch(() => {});
        }

        if (cupomAplicado) {
            await updateDoc(doc(db, `cupons_${estabelecimentoId}`, cupomAplicado.id), { 
                usos: (cupomAplicado.usos || 0) + 1 
            });
        }

        let msg = `*🍕 NOVO PEDIDO - ${estabelecimento?.nome || 'Estabelecimento'}*\n\n`;
        msg += `*Cliente:* ${nome}\n`;
        msg += `*WhatsApp:* ${whatsapp}\n`;
        msg += `*Modo:* ${modoConsumo.toUpperCase()}\n`;
        if (modoConsumo === 'delivery') msg += `*Endereço:* ${endereco}\n`;
        if (complemento) msg += `*Complemento:* ${complemento}\n`;
        msg += `\n*ITENS DO PEDIDO:*\n`;
        carrinho.forEach(i => msg += `- ${i.quantidade}x ${i.nome} - R$ ${(i.preco * i.quantidade).toFixed(2)}\n`);
        msg += `\n*Subtotal:* R$ ${subtotal.toFixed(2)}\n`;
        if (modoConsumo === 'delivery') msg += `*Taxa entrega:* R$ ${freteCalculado.toFixed(2)}\n`;
        if (descontoCupom > 0) msg += `*Desconto:* -R$ ${descontoCupom.toFixed(2)}\n`;
        msg += `*TOTAL:* R$ ${total.toFixed(2)}\n`;
        msg += `*Pagamento:* ${pagamento}`;
        if (troco) msg += ` (Troco para R$ ${troco})`;
        
        const linkAcompanhamento = `${window.location.origin}${window.location.pathname}?est=${estabelecimentoId}&pedido=${docRef.id}`;
        msg += `\n\n🔗 *Acompanhe seu pedido:* ${linkAcompanhamento}`;

        const telLoja = config.whatsapp || estabelecimento?.whatsapp || "5599999999999";
        const numeroLimpo = telLoja.replace(/\D/g, '');
        window._msgPedidoWhats = `https://api.whatsapp.com/send?phone=${numeroLimpo}&text=${encodeURIComponent(msg)}`;
        const modalEscolha = document.getElementById('modal-escolha-envio');
        if (modalEscolha) { modalEscolha.classList.remove('hidden'); modalEscolha.classList.add('flex'); }

        localStorage.setItem(`cliente_${estabelecimentoId}`, JSON.stringify({ nome, whatsapp, endereco }));

        carrinho = [];
        salvarCarrinho();
        atualizarCarrinhoUI();
        fecharCheckout();
        
        mostrarToast("Pedido enviado com sucesso!", 'success');
        
        iniciarAcompanhamento(docRef.id);

    } catch (error) {
        console.error("Erro ao enviar pedido:", error);
        mostrarToast("Erro ao processar pedido. Tente novamente!", 'error');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = 'Confirmar Pedido';
        }
    }
}

function fecharCheckout() { document.getElementById('modal-checkout').classList.add('hidden'); document.getElementById('modal-checkout').classList.remove('flex'); }

async function iniciarAcompanhamento(pedidoId) {
    console.log("Iniciando acompanhamento do pedido:", pedidoId);
    currentPedidoId = pedidoId; 
    
    document.getElementById('view-cliente').classList.add('hidden'); 
    document.getElementById('modal-acompanhamento').classList.remove('hidden'); 
    document.getElementById('modal-acompanhamento').classList.add('flex'); 
    document.getElementById('acompanhamento-id').innerHTML = `Pedido #${pedidoId.slice(-6)}`;
    
    if (pedidoListener) pedidoListener(); 
    
    const pedidoRef = doc(db, `pedidos_${estabelecimentoId}`, pedidoId); 
    pedidoListener = onSnapshot(pedidoRef, (snap) => { 
        if (snap.exists()) {
            atualizarStatusAcompanhamento(snap.data());
        }
    }, (error) => {
        console.error("Erro no listener:", error);
    });
}

function atualizarStatusAcompanhamento(pedido) { 
    console.log("Atualizando status:", pedido.status);
    const status = pedido.status || 'Novo'; 
    ['novo','preparando','pronto','entregue'].forEach(step => { const el = document.getElementById(`step-${step}`); if (el) el.classList.remove('active','completed'); }); 
    const statusMap = { 'Novo': ['novo'], 'Preparando': ['novo','preparando'], 'Pronto': ['novo','preparando','pronto'], 'Entregue': ['novo','preparando','pronto','entregue'] }; 
    const statusList = statusMap[status] || ['novo']; 
    statusList.forEach((step, index) => { const el = document.getElementById(`step-${step}`); if (el) index === statusList.length-1 ? el.classList.add('active') : el.classList.add('completed'); }); 
    const statusTextos = { 'Novo': { emoji: '📋', texto: 'Pedido Recebido!', mensagem: 'Aguardando confirmação do estabelecimento.' }, 'Preparando': { emoji: '🔪', texto: 'Em Preparação', mensagem: 'Seu pedido está sendo preparado com cuidado.' }, 'Pronto': { emoji: '✅', texto: 'Pedido Pronto!', mensagem: 'Seu pedido está pronto e sairá para entrega em breve.' }, 'Em trânsito': { emoji: '🛵', texto: 'Saiu para entrega!', mensagem: 'O entregador está a caminho da sua casa.' }, 'Entregue': { emoji: '🎉', texto: 'Pedido Entregue!', mensagem: 'Seu pedido foi entregue. Obrigado pela preferência!' }, 'Cancelado': { emoji: '❌', texto: 'Pedido Cancelado', mensagem: 'Seu pedido foi cancelado.' } }; 
    const info = statusTextos[status] || statusTextos['Novo']; 
    if (window._ultimoStatusPedido && window._ultimoStatusPedido !== status && window.notificarApp) notificarApp(info.emoji + ' ' + info.texto, info.mensagem);
    window._ultimoStatusPedido = status;
    document.getElementById('status-emoji').innerHTML = info.emoji; 
    document.getElementById('status-texto').innerHTML = info.texto; 
    document.getElementById('status-mensagem').innerHTML = info.mensagem; 
}

function avisarLojaWhatsApp() {
    const numero = (config.whatsapp || estabelecimento?.whatsapp || '').replace(/\D/g, '');
    if (!numero) { mostrarToast('Loja sem WhatsApp cadastrado', 'error'); return; }
    const texto = encodeURIComponent(`Olá! Acabei de fazer o pedido #${(currentPedidoId || '').slice(-6)} pelo cardápio online. Podem confirmar, por favor?`);
    window.open(`https://wa.me/${numero.startsWith('55') && numero.length > 11 ? numero : '55' + numero}?text=${texto}`, '_blank');
}

function fecharAcompanhamento() { 
    if (pedidoListener) pedidoListener(); 
    pedidoListener = null; 
    document.getElementById('modal-acompanhamento').classList.add('hidden'); 
    document.getElementById('modal-acompanhamento').classList.remove('flex'); 
    document.getElementById('view-cliente').classList.remove('hidden'); 
    currentPedidoId = null; 
}

function verDetalhesPedidoAcompanhamento() { 
    mostrarToast("Detalhes do pedido foram enviados para o WhatsApp do estabelecimento", 'success'); 
}

// Montador de Pedidos
function abrirMontador() { 
  const tipo = estabelecimento?.tipo; 
  if (tipo === 'pizzaria') abrirMontadorPizza();
  else if (tipo === 'hamburgueria') abrirMontadorHamburguer();
  else if (tipo === 'churrascaria') abrirMontadorChurrasco();
  else abrirMontadorGenerico(tipo);
}

function abrirMontadorPizza() {
  const idsFora = categorias.filter(c => /adiciona|extra|bebida|sobremesa|doce|promo|combo/i.test(c.nome)).map(c => c.id);
  const sabores = produtos.filter(p => p.disponivel !== false && !idsFora.includes(p.categoria_id));
  const adicionais = produtos.filter(p => p.disponivel !== false && categorias.some(c => /adiciona|extra/i.test(c.nome) && c.id === p.categoria_id));
  document.getElementById('montador-conteudo').innerHTML = `<div class="space-y-5">
    <h3 class="font-bold text-lg">Monte sua Pizza 🍕</h3>
    ${config.tamanhos_ativados === true && sabores.some(s => (s.tamanhos || []).some(x => x.preco > 0)) ? `<div><label class="text-sm font-semibold">Tamanho</label>
      <select id="montador-tamanho" class="w-full mt-1 p-3 border rounded-xl">` : '<select id="montador-tamanho" class="hidden">'}
        ${(() => { const precos = sabores.flatMap(s => (s.tamanhos || []).filter(x => x.preco > 0)); const nomes = [...new Set(precos.map(x => x.nome))]; if (!nomes.length) return `<option value="Único" data-preco="${Math.min(...sabores.map(s => s.preco || 0)) || 0}">Tamanho único</option>`; return nomes.map((nome, i) => { const menor = Math.min(...precos.filter(x => x.nome === nome).map(x => x.preco)); return `<option value="${nome}" data-preco="${menor}" ${i === 1 ? 'selected' : ''}>${nome} - a partir de R$ ${menor.toFixed(2).replace('.', ',')}</option>`; }).join(''); })()}
      </select>${sabores.some(s => (s.tamanhos || []).some(x => x.preco > 0)) ? '</div>' : ''}
    <div><label class="text-sm font-semibold">Sabores (escolha 1 ou 2 para meio a meio)</label>
      <div class="mt-2 divide-y divide-gray-100">${sabores.length ? sabores.map(s => `<label class="flex justify-between items-center py-2.5 cursor-pointer"><span class="text-sm">${s.nome}</span><input type="checkbox" class="montador-sabor w-5 h-5 accent-red-600" value="${s.nome}"></label>`).join('') : '<p class="text-sm text-gray-400 py-2">Nenhum sabor cadastrado ainda.</p>'}</div></div>
    <select id="montador-borda" class="hidden"><option value="sem" data-preco="0">Sem borda</option></select>
    ${adicionais.length ? `<div><label class="text-sm font-semibold">Adicionais</label><div class="mt-2 divide-y divide-gray-100">${adicionais.map(a => `<label class="flex justify-between items-center py-2.5 cursor-pointer"><span class="text-sm">${a.nome} <span class="text-gray-400">+ R$ ${a.preco.toFixed(2).replace('.', ',')}</span></span><input type="checkbox" class="montador-adicional w-5 h-5 accent-red-600" value="${a.nome}" data-preco="${a.preco}"></label>`).join('')}</div></div>` : ''}
    <div class="bg-gray-100 p-4 rounded-xl"><div class="flex justify-between font-bold"><span>Valor:</span><span id="montador-preco" class="text-red-600">R$ 39,90</span></div></div>
  </div>`;
  const tamanhoSelect = document.getElementById('montador-tamanho'), bordaSelect = document.getElementById('montador-borda');
  const atualizarPreco = () => {
      const marcados = [...document.querySelectorAll('.montador-sabor:checked')];
      if (marcados.length > 2) { marcados[marcados.length - 1].checked = false; mostrarToastCliente('Máximo 2 sabores (meio a meio)'); }
      let total = parseFloat(tamanhoSelect.options[tamanhoSelect.selectedIndex]?.getAttribute('data-preco') || 0);
      total += parseFloat(bordaSelect.options[bordaSelect.selectedIndex]?.getAttribute('data-preco') || 0);
      const ads = [...document.querySelectorAll('.montador-adicional:checked')];
      ads.forEach(cb => total += parseFloat(cb.getAttribute('data-preco') || 0));
      document.getElementById('montador-preco').innerHTML = `R$ ${total.toFixed(2).replace('.', ',')}`;
      window.montagemAtual = { total, tamanho: tamanhoSelect.value, sabor: [...document.querySelectorAll('.montador-sabor:checked')].map(cb => cb.value).join(' / ') || 'Sem sabor', borda: bordaSelect.value, adicionais: ads.map(cb => cb.value) };
  };
  tamanhoSelect.addEventListener('change', atualizarPreco);
  bordaSelect.addEventListener('change', atualizarPreco);
  document.querySelectorAll('.montador-sabor, .montador-adicional').forEach(cb => cb.addEventListener('change', atualizarPreco));
  atualizarPreco();
  document.getElementById('modal-montador').classList.remove('hidden');
  document.getElementById('modal-montador').classList.add('flex');
}

function abrirMontadorHamburguer() { 
  document.getElementById('montador-conteudo').innerHTML = `<div class="space-y-4"><h3 class="font-bold">Monte seu Hambúrguer</h3><div><label class="text-sm">Pão</label><select id="montador-pao" class="w-full mt-1 p-3 border rounded-xl"><option value="Australiano">Australiano</option><option value="Brioche">Brioche</option><option value="Integral">Integral</option></select></div><div><label class="text-sm">Ponto da carne</label><select id="montador-ponto" class="w-full mt-1 p-3 border rounded-xl"><option>Mal passada</option><option selected>Ao ponto</option><option>Bem passada</option></select></div><div><label class="text-sm">Carne</label><select id="montador-carne" class="w-full mt-1 p-3 border rounded-xl"><option value="Angus" data-preco="0">Angus 180g</option><option value="Costela" data-preco="3">Costela + R$ 3</option><option value="Picanha" data-preco="5">Picanha + R$ 5</option></select></div><div><label class="text-sm">Adicionais</label><div class="space-y-1"><label class="flex items-center gap-2"><input type="checkbox" value="Bacon" data-preco="4"> Bacon + R$ 4</label><label class="flex items-center gap-2"><input type="checkbox" value="Cheddar" data-preco="3"> Cheddar + R$ 3</label><label class="flex items-center gap-2"><input type="checkbox" value="Ovo" data-preco="2"> Ovo + R$ 2</label><label class="flex items-center gap-2"><input type="checkbox" value="Onion Rings" data-preco="3"> Onion Rings + R$ 3</label></div></div><div class="bg-gray-100 p-4 rounded-xl"><div class="flex justify-between font-bold"><span>Valor:</span><span id="montador-preco" class="text-red-600">R$ 29,90</span></div></div></div>`; 
  const carneSelect = document.getElementById('montador-carne'); 
  const adicionais = document.querySelectorAll('#montador-conteudo input[type="checkbox"]'); 
  const atualizarPreco = () => { 
      let total = 29.90; 
      total += parseFloat(carneSelect.options[carneSelect.selectedIndex]?.getAttribute('data-preco') || 0); 
      adicionais.forEach(cb => { if (cb.checked) total += parseFloat(cb.getAttribute('data-preco') || 0); }); 
      document.getElementById('montador-preco').innerHTML = `R$ ${total.toFixed(2).replace('.',',')}`; 
      window.montagemAtual = { total, pao: document.getElementById('montador-pao').value, carne: carneSelect.value + ' (' + document.getElementById('montador-ponto').value + ')', adicionais: Array.from(adicionais).filter(cb => cb.checked).map(cb => cb.value) }; 
  }; 
  carneSelect.addEventListener('change', atualizarPreco); 
  adicionais.forEach(cb => cb.addEventListener('change', atualizarPreco)); 
  document.getElementById('montador-pao').addEventListener('change', atualizarPreco); document.getElementById('montador-ponto').addEventListener('change', atualizarPreco);
  atualizarPreco(); 
  document.getElementById('modal-montador').classList.remove('hidden'); 
  document.getElementById('modal-montador').classList.add('flex'); 
}

function adicionarMontagem() { 
  const preco = window.montagemAtual?.total || 29.90; 
  let nome = '';
  if (estabelecimento?.tipo === 'pizzaria') {
      nome = `🍕 Pizza Personalizada (${window.montagemAtual?.tamanho} - ${window.montagemAtual?.sabor})`;
      if (window.montagemAtual?.borda && window.montagemAtual.borda !== 'sem') nome += ` + Borda ${window.montagemAtual.borda}`;
  } else if (estabelecimento?.tipo === 'hamburgueria') {
      nome = `🍔 Hambúrguer Personalizado (${window.montagemAtual?.carne})`;
      if (window.montagemAtual?.adicionais?.length) nome += ` + ${window.montagemAtual.adicionais.join(', ')}`;
  } else {
      nome = `✨ ${window.montagemAtual?.sabor || 'Montagem personalizada'}`;
      if (window.montagemAtual?.adicionais?.length) nome += ` (+ ${window.montagemAtual.adicionais.join(', ')})`;
  }
  if (estabelecimento?.tipo === 'pizzaria' && window.montagemAtual?.adicionais?.length) nome += ` (+ ${window.montagemAtual.adicionais.join(', ')})`;
  adicionarItemCarrinho({ id: `montagem-${Date.now()}`, nome, preco, quantidade: 1, tipo: 'montagem', imagem: null }); 
  salvarCarrinho(); 
  atualizarCarrinhoUI(); 
  fecharMontador(); 
  mostrarToast(`Item adicionado! R$ ${preco.toFixed(2).replace('.',',')}`, 'success'); 
}

function fecharMontador() { document.getElementById('modal-montador').classList.add('hidden'); document.getElementById('modal-montador').classList.remove('flex'); }

// Exportar funções
window.filtrarCategoria = filtrarCategoria; 
window.adicionarAoCarrinho = adicionarAoCarrinho; 
window.removerDoCarrinho = removerDoCarrinho; 
window.atualizarQuantidade = atualizarQuantidade; 
window.abrirCarrinho = abrirCarrinho; 
window.fecharCarrinho = fecharCarrinho; 
window.finalizarPedido = finalizarPedido; 
window.fecharCheckout = fecharCheckout; 
window.setModoConsumo = setModoConsumo; 
window.obterLocalizacao = obterLocalizacao; 
window.aplicarCupom = aplicarCupom; 
window.enviarPedido = enviarPedido; 
window.fecharAcompanhamento = fecharAcompanhamento; 
window.verDetalhesPedidoAcompanhamento = verDetalhesPedidoAcompanhamento; 
window.abrirMontador = abrirMontador; 
window.fecharMontador = fecharMontador; 
window.adicionarMontagem = adicionarMontagem;
window.toggleTroco = toggleTroco;
window.adicionarPromocaoAoCarrinho = adicionarPromocaoAoCarrinho;

window.toggleSugestaoAdicional = toggleSugestaoAdicional;
window.toggleSugestaoBebida = toggleSugestaoBebida;
window.fecharModalSugestoes = fecharModalSugestoes;
window.fecharModalTamanhos = fecharModalTamanhos;
window.iconePadrao = iconePadrao;
window.buscarProduto = buscarProduto;
window.adicionarSugestaoCarrinho = adicionarSugestaoCarrinho;
window.avisarLojaWhatsApp = avisarLojaWhatsApp;
window.confirmarAdicaoComSugestoes = confirmarAdicaoComSugestoes;
window.abrirModalSugestoesComProduto = abrirModalSugestoesComProduto;
window.selecionarTamanhoESugestoes = selecionarTamanhoESugestoes;

// Iniciar após 500ms para garantir que tudo carregou
setTimeout(init, 500);


// ===== Favoritos, repetir pedido e dados do cliente =====
function favoritos() { try { return JSON.parse(localStorage.getItem('md_favoritos_' + estabelecimentoId) || '[]'); } catch(e) { return []; } }
window.toggleFavorito = function(event, produtoId) {
    event.stopPropagation();
    let favs = favoritos();
    favs = favs.includes(produtoId) ? favs.filter(f => f !== produtoId) : [...favs, produtoId];
    localStorage.setItem('md_favoritos_' + estabelecimentoId, JSON.stringify(favs));
    renderCategorias(); renderProdutos();
};
window.compartilharLoja = async function() {
    const dados = { title: estabelecimento?.nome || 'Cardápio', text: `Peça pelo cardápio online da ${estabelecimento?.nome || 'loja'}!`, url: location.href };
    if (navigator.share) { try { await navigator.share(dados); } catch(e) {} }
    else { await navigator.clipboard.writeText(location.href); mostrarToastCliente('Link copiado!'); }
};
function mostrarToastCliente(msg) {
    const el = document.createElement('div');
    el.className = 'fixed bottom-24 left-1/2 -translate-x-1/2 bg-gray-900 text-white text-sm font-semibold px-5 py-3 rounded-full shadow-2xl z-[1200]';
    el.innerText = msg; document.body.appendChild(el); setTimeout(() => el.remove(), 2500);
}
window.repetirUltimoPedido = function() {
    try {
        const ultimo = JSON.parse(localStorage.getItem('md_ultimo_pedido_' + estabelecimentoId) || 'null');
        if (!ultimo?.itens?.length) return;
        carrinho = ultimo.itens.map((i, idx) => ({ id: 'rep-' + Date.now() + '-' + idx, nome: i.nome, preco: i.preco, quantidade: i.quantidade || 1, tipo: 'produto', imagem: i.imagem || null }));
        atualizarCarrinhoUI(); abrirCarrinho();
        mostrarToastCliente('Pedido repetido! Confira e finalize 🛒');
    } catch(e) {}
};
function mostrarBannerRepetir() {
    try {
        const ultimo = JSON.parse(localStorage.getItem('md_ultimo_pedido_' + estabelecimentoId) || 'null');
        if (!ultimo?.itens?.length) return;
        const banner = document.createElement('div');
        banner.className = 'mx-4 mt-3 bg-gray-900 text-white rounded-3xl p-4 flex items-center justify-between shadow-lg';
        banner.innerHTML = `<div><div class="font-bold text-sm">🔁 Pedir de novo?</div><div class="text-xs text-gray-300">${ultimo.itens.map(i => i.nome).join(', ').slice(0, 60)}</div></div><button onclick="repetirUltimoPedido()" class="bg-red-600 text-white text-sm font-bold px-4 py-2 rounded-full shrink-0 ml-3">Repetir</button>`;
        const lista = document.getElementById('produtos-lista');
        lista.parentNode.insertBefore(banner, lista);
    } catch(e) {}
}


window.enviarPedidoWhatsEscolha = function() {
    document.getElementById('modal-escolha-envio').classList.add('hidden');
    if (window._msgPedidoWhats) window.open(window._msgPedidoWhats, '_blank');
};
window.soSistemaEscolha = function() {
    document.getElementById('modal-escolha-envio').classList.add('hidden');
    mostrarToast('Pedido enviado pelo sistema! ✅', 'success');
};


function abrirMontadorGenerico(tipo) {
  const cfgTipos = {
    acai: { titulo:'Monte seu Açaí 🥤', base:'Tamanho do açaí', extra:'Acompanhamentos', dica:'Quantidade do lado de cada acompanhamento.' },
    restaurante: { titulo:'Monte seu Prato 🍽️', base:'Escolha o prato', extra:'Acompanhamentos' },
    marmita: { titulo:'Monte sua Marmita 🍱', base:'Tamanho / marmita', extra:'Acompanhamentos' },
    japonesa: { titulo:'Monte seu Combo 🍣', base:'Escolha o combo', extra:'Peças extras' },
    sorveteria: { titulo:'Monte seu Sorvete 🍦', base:'Escolha o sorvete', extra:'Coberturas e adicionais', misto:'Sabores mistos no mesmo pote' },
    doceria: { titulo:'Monte seu Doce 🧁', base:'Escolha o doce', extra:'Adicionais' },
    padaria: { titulo:'Monte seu Lanche 🥖', base:'Escolha o pão / lanche', extra:'Recheios e adicionais' },
    mercado: { titulo:'Monte sua Lista 🛒', base:'Escolha o item', extra:'Itens extras' },
    farmacia: { titulo:'Monte seu Pedido 💊', base:'Escolha o item', extra:'Itens extras' },
    bebidas: { titulo:'Monte seu Pedido 🍺', base:'Escolha a bebida', extra:'Extras' },
    petshop: { titulo:'Monte seu Pedido 🐶', base:'Escolha o item', extra:'Itens extras' },
    floricultura: { titulo:'Monte seu Buquê 🌸', base:'Escolha as flores', extra:'Complementos' },
    outro: { titulo:'Monte seu Pedido ✨', base:'Escolha o item', extra:'Adicionais' }
  };
  const cfgT = cfgTipos[tipo] || cfgTipos.outro;
  const idsFora = categorias.filter(c => /adiciona|extra|acompanhamento|cobertura|recheio|bebida|sobremesa|promo|combo/i.test(c.nome)).map(c => c.id);
  const bases = produtos.filter(p => p.disponivel !== false && !idsFora.includes(p.categoria_id));
  const adicionais = produtos.filter(p => p.disponivel !== false && categorias.some(c => /adiciona|extra|acompanhamento|cobertura|recheio/i.test(c.nome) && c.id === p.categoria_id));
  const qtd = {};
  document.getElementById('montador-conteudo').innerHTML = `<div class="space-y-5">
    <h3 class="font-bold text-lg">${cfgT.titulo}</h3>
    <div><label class="text-sm font-semibold">${cfgT.base}</label>
      <div class="mt-2 divide-y divide-gray-100">${bases.length ? bases.map((b,i)=>`<label class="flex justify-between items-center py-2.5 cursor-pointer"><span class="text-sm">${b.nome} <span class="text-gray-400">R$ ${(b.preco||0).toFixed(2).replace('.',',')}</span></span><input type="radio" name="montador-base" class="montador-base w-5 h-5 accent-red-600" value="${b.nome}" data-preco="${b.preco||0}" ${i===0?'checked':''}></label>`).join('') : '<p class="text-sm text-gray-400 py-2">Nenhum produto cadastrado ainda.</p>'}</div></div>
    ${adicionais.length ? `<div><label class="text-sm font-semibold">${cfgT.extra}</label><p class="text-xs text-gray-400">${cfgT.dica||'Quantidade do lado de cada item — pode repetir o mesmo.'}</p><div class="mt-2 divide-y divide-gray-100">${adicionais.map(a=>`<div class="flex justify-between items-center py-2.5"><label class="flex items-center gap-2 cursor-pointer flex-1"><input type="checkbox" class="montador-adicional w-5 h-5 accent-red-600" value="${a.nome}" data-preco="${a.preco||0}"><span class="text-sm">${a.nome} <span class="text-gray-400">+ R$ ${(a.preco||0).toFixed(2).replace('.',',')}</span></span></label><div class="flex items-center gap-2"><button type="button" class="mont-menos w-8 h-8 rounded-full bg-gray-100 font-bold" data-nome="${a.nome}">−</button><span class="mont-qtd font-extrabold w-5 text-center" data-nome="${a.nome}">1</span><button type="button" class="mont-mais w-8 h-8 rounded-full bg-red-600 text-white font-bold" data-nome="${a.nome}">+</button></div></div>`).join('')}</div></div>` : ''}
    <div class="bg-gray-100 p-4 rounded-xl"><div class="flex justify-between font-bold"><span>Valor:</span><span id="montador-preco" class="text-red-600">R$ 0,00</span></div></div>
  </div>`;
  const atualizar = () => {
    const base = document.querySelector('.montador-base:checked');
    let total = parseFloat(base?.dataset.preco || 0);
    const ads = [...document.querySelectorAll('.montador-adicional:checked')];
    ads.forEach(cb => total += parseFloat(cb.dataset.preco || 0) * (qtd[cb.value] || 1));
    document.getElementById('montador-preco').innerHTML = `R$ ${total.toFixed(2).replace('.', ',')}`;
    window.montagemAtual = { total, sabor: base?.value || '', adicionais: ads.map(cb => `${qtd[cb.value]||1}x ${cb.value}`) };
  };
  document.querySelectorAll('.mont-mais').forEach(b => b.onclick = () => { const n=b.dataset.nome; qtd[n]=Math.min(50,(qtd[n]||1)+1); document.querySelector(`.mont-qtd[data-nome="${n}"]`).innerText=qtd[n]; const cb=document.querySelector(`.montador-adicional[value="${n}"]`); if(cb)cb.checked=true; atualizar(); });
  document.querySelectorAll('.mont-menos').forEach(b => b.onclick = () => { const n=b.dataset.nome; qtd[n]=Math.max(1,(qtd[n]||1)-1); document.querySelector(`.mont-qtd[data-nome="${n}"]`).innerText=qtd[n]; atualizar(); });
  document.querySelectorAll('.montador-base, .montador-adicional').forEach(el => el.addEventListener('change', atualizar));
  atualizar();
  document.getElementById('modal-montador').classList.remove('hidden');
  document.getElementById('modal-montador').classList.add('flex');
}

// Animação: produto voando pro carrinho
function animarParaCarrinho(origemEl) {
  const carrinho = document.getElementById('btn-carrinho') || document.querySelector('[onclick*="abrirCarrinho"]');
  if (!origemEl || !carrinho) return;
  const o = origemEl.getBoundingClientRect(), c = carrinho.getBoundingClientRect();
  const bola = document.createElement('div');
  bola.textContent = '🛒';
  bola.style.cssText = `position:fixed;left:${o.left + o.width/2 - 18}px;top:${o.top + o.height/2 - 18}px;width:36px;height:36px;border-radius:50%;background:#dc2626;color:#fff;display:flex;align-items:center;justify-content:center;font-size:18px;z-index:9999;pointer-events:none;transition:all .7s cubic-bezier(.5,-0.1,.3,1)`;
  document.body.appendChild(bola);
  requestAnimationFrame(() => {
    bola.style.left = (c.left + c.width/2 - 12) + 'px';
    bola.style.top = (c.top + c.height/2 - 12) + 'px';
    bola.style.width = '24px'; bola.style.height = '24px'; bola.style.fontSize = '12px'; bola.style.opacity = '.6';
  });
  setTimeout(() => { bola.remove(); carrinho.animate([{transform:'scale(1)'},{transform:'scale(1.15)'},{transform:'scale(1)'}],{duration:300}); }, 720);
}
window.animarParaCarrinho = animarParaCarrinho;
document.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (btn && /adicionar/i.test(btn.textContent || '')) animarParaCarrinho(btn);
});

// Abrir promoção: detalhes + sugestões (bebidas com botão Adicionar) antes do carrinho
let promocaoAtual = null;
function abrirPromocao(id) {
  promocaoAtual = promocoes.find(p => p.id === id);
  if (!promocaoAtual) return;
  const idsBebidas = categorias.filter(c => /bebida/i.test(c.nome)).map(c => c.id);
  const bebidas = produtos.filter(pr => idsBebidas.includes(pr.categoria_id) && pr.disponivel !== false);
  let modal = document.getElementById('modal-promocao-detalhe');
  if (!modal) { modal = document.createElement('div'); modal.id = 'modal-promocao-detalhe'; document.body.appendChild(modal); }
  modal.className = 'fixed inset-0 bg-black/80 z-[1000] flex items-end justify-center';
  modal.innerHTML = `<div class="bg-white w-full max-w-md rounded-t-3xl max-h-[90vh] overflow-y-auto" style="animation:promo-entrada .35s ease both">
    <div class="relative"><img src="${promocaoAtual.imagem_url || iconePadrao()}" class="w-full h-52 object-cover" onerror="this.onerror=null;this.src=iconePadrao()">
    <button onclick="document.getElementById('modal-promocao-detalhe').remove()" class="absolute top-3 right-3 bg-white w-9 h-9 rounded-full font-bold shadow">✕</button>
    <span class="badge-promocao absolute bottom-3 left-3">🔥 Promoção</span></div>
    <div class="p-5">
      <h3 class="font-extrabold text-xl">${promocaoAtual.titulo}</h3>
      <p class="text-sm text-gray-500 mt-1">${promocaoAtual.descricao || ''}</p>
      <div class="flex items-center gap-2 mt-3"><span class="text-2xl font-black text-red-600">R$ ${(promocaoAtual.preco||0).toFixed(2).replace('.',',')}</span>${promocaoAtual.preco_original ? `<span class="line-through text-gray-400">R$ ${promocaoAtual.preco_original.toFixed(2).replace('.',',')}</span>` : ''}</div>
      ${bebidas.length ? `<h4 class="font-bold mt-6 mb-2">🥤 Que tal uma bebida?</h4><div class="space-y-2">${bebidas.map(b => `<div class="flex items-center gap-3 bg-gray-50 rounded-2xl p-3"><img src="${b.imagem_url || iconePadrao()}" class="w-12 h-12 rounded-xl object-cover" onerror="this.onerror=null;this.src=iconePadrao()"><div class="flex-1"><div class="text-sm font-bold">${b.nome}</div><div class="text-sm text-red-600 font-bold">R$ ${(b.preco||0).toFixed(2).replace('.',',')}</div></div><button onclick="adicionarSugestaoCarrinho('${b.id}');animarParaCarrinho(this)" class="bg-red-600 text-white px-4 py-2 rounded-xl text-sm font-bold">+ Adicionar</button></div>`).join('')}</div>` : ''}
      <button onclick="adicionarPromocaoAoCarrinho('${promocaoAtual.id}');animarParaCarrinho(this);document.getElementById('modal-promocao-detalhe').remove()" class="w-full bg-red-600 text-white py-4 rounded-2xl font-extrabold mt-6">Adicionar promoção ao carrinho</button>
    </div></div>`;
}
window.abrirPromocao = abrirPromocao;

// Carrossel promoções: arrastar pra frente/trás com o dedo
(function(){
  let inicioX=0, arrastando=false, offset=0, base=0;
  document.addEventListener('touchstart', e=>{
    const c=document.getElementById('carrossel-promocoes');
    if(!c || !c.contains(e.target)) return;
    arrastando=true; inicioX=e.touches[0].clientX;
    const m=new DOMMatrixReadOnly(getComputedStyle(c).transform);
    base=m.m41; c.style.animation='none'; c.style.transform=`translateX(${base}px)`;
  },{passive:true});
  document.addEventListener('touchmove', e=>{
    if(!arrastando) return;
    const c=document.getElementById('carrossel-promocoes'); if(!c) return;
    offset=e.touches[0].clientX-inicioX;
    let x=base+offset; const metade=c.scrollWidth/2;
    while(x>0) x-=metade; while(x<-metade) x+=metade;
    c.style.transform=`translateX(${x}px)`;
  },{passive:true});
  document.addEventListener('touchend', ()=>{
    if(!arrastando) return; arrastando=false;
    const c=document.getElementById('carrossel-promocoes'); if(!c) return;
    if(Math.abs(offset)<8){ c.style.animation=''; c.style.transform=''; return; }
    setTimeout(()=>{ c.style.animation=''; c.style.transform=''; }, 2500);
    offset=0;
  });
})();

// Montador churrascaria: prato, arroz, espetinho (um tipo ou variado), acompanhamentos
function abrirMontadorChurrasco() {
  const porCat = re => produtos.filter(p => p.disponivel !== false && categorias.some(c => re.test(c.nome) && c.id === p.categoria_id));
  const pratos = produtos.filter(p => p.disponivel !== false && !categorias.some(c => /adiciona|extra|bebida|sobremesa|doce|promo|combo|arroz|espetinho|acompanhamento/i.test(c.nome) && c.id === p.categoria_id));
  const arrozes = porCat(/arroz/i);
  const espetinhos = porCat(/espetinho/i);
  const acompanhamentos = porCat(/acompanhamento|adiciona|extra/i);
  const opcoesArroz = arrozes.length ? arrozes : [{nome:'Arroz branco',preco:0},{nome:'Arroz à grega',preco:0},{nome:'Baião de dois',preco:0},{nome:'Sem arroz',preco:0}];
  const opcoesEspeto = espetinhos.length ? espetinhos : [{nome:'Carne',preco:0},{nome:'Frango',preco:0},{nome:'Linguiça',preco:0},{nome:'Coração',preco:0},{nome:'Queijo coalho',preco:0}];
  document.getElementById('montador-conteudo').innerHTML = `<div class="space-y-5">
    <h3 class="font-bold text-lg">Monte seu Prato 🥩</h3>
    <div class="flex gap-2">
      <button type="button" id="modo-prato" class="flex-1 py-3 rounded-xl font-semibold bg-red-600 text-white">🍽️ Montar prato</button>
      <button type="button" id="modo-espeto" class="flex-1 py-3 rounded-xl font-semibold bg-gray-100 text-gray-600">🍢 Só espetinho</button>
    </div>
    <div id="secao-prato"><label class="text-sm font-semibold">Escolha o prato</label>
      <div class="mt-2 divide-y divide-gray-100">${pratos.length ? pratos.map((b,i)=>`<label class="flex justify-between items-center py-2.5 cursor-pointer"><span class="text-sm">${b.nome} <span class="text-gray-400">R$ ${(b.preco||0).toFixed(2).replace('.',',')}</span></span><input type="radio" name="churrasco-prato" class="churrasco-prato w-5 h-5 accent-red-600" value="${b.nome}" data-preco="${b.preco||0}" ${i===0?'checked':''}></label>`).join('') : '<p class="text-sm text-gray-400 py-2">Nenhum prato cadastrado ainda.</p>'}</div></div>
    <div id="secao-arroz"><label class="text-sm font-semibold">Tipo de arroz</label>
      <div class="mt-2 divide-y divide-gray-100">${opcoesArroz.map((a,i)=>`<label class="flex justify-between items-center py-2.5 cursor-pointer"><span class="text-sm">${a.nome}${a.preco?` <span class="text-gray-400">+ R$ ${a.preco.toFixed(2).replace('.',',')}</span>`:''}</span><input type="radio" name="churrasco-arroz" class="churrasco-arroz w-5 h-5 accent-red-600" value="${a.nome}" data-preco="${a.preco||0}" ${i===0?'checked':''}></label>`).join('')}</div></div>
    <div id="secao-vai-espeto"><label class="text-sm font-semibold">Vai espetinho?</label>
      <div class="flex gap-2 mt-2">
        <button type="button" id="espeto-nao" class="flex-1 py-3 rounded-xl font-semibold bg-red-600 text-white">Não</button>
        <button type="button" id="espeto-sim" class="flex-1 py-3 rounded-xl font-semibold bg-gray-100 text-gray-600">Sim 🍢</button>
      </div></div>
    <div id="secao-espetinho" class="hidden">
      <label class="text-sm font-semibold">Espetinho: um tipo só ou variado (coisas diferentes no mesmo espeto)?</label>
      <div class="flex gap-2 mt-2">
        <button type="button" id="espeto-um" class="flex-1 py-3 rounded-xl font-semibold bg-red-600 text-white">Um espeto, um tipo só</button>
        <button type="button" id="espeto-variado" class="flex-1 py-3 rounded-xl font-semibold bg-gray-100 text-gray-600">Variado (misto)</button>
      </div>
      <div id="qtd-espetos-total" class="flex items-center justify-between mt-3 bg-gray-50 rounded-xl p-3"><span class="text-sm font-semibold">Quantos espetos?</span><div class="flex items-center gap-3"><button type="button" id="qtd-total-menos" class="w-9 h-9 rounded-full bg-white shadow font-bold text-lg">−</button><span id="qtd-total" class="font-extrabold text-lg w-6 text-center">1</span><button type="button" id="qtd-total-mais" class="w-9 h-9 rounded-full bg-red-600 text-white shadow font-bold text-lg">+</button></div></div>
      <p id="espeto-instrucao" class="text-xs text-gray-500 mt-2">Selecione os espetos completos conforme a quantidade.</p>
      <div class="mt-2 divide-y divide-gray-100">${opcoesEspeto.map(e=>`<div class="flex justify-between items-center py-2.5"><label class="flex items-center gap-2 cursor-pointer flex-1"><input type="checkbox" class="churrasco-espeto w-5 h-5 accent-red-600" value="${e.nome}" data-preco="${e.preco||0}"><span class="text-sm">${e.nome}${e.preco?` <span class="text-gray-400">+ R$ ${e.preco.toFixed(2).replace('.',',')}</span>`:''}</span></label><div class="flex items-center gap-2"><button type="button" class="espeto-menos w-8 h-8 rounded-full bg-gray-100 font-bold" data-nome="${e.nome}">−</button><span class="espeto-qtd-item font-extrabold w-5 text-center" data-nome="${e.nome}">1</span><button type="button" class="espeto-mais w-8 h-8 rounded-full bg-red-600 text-white font-bold" data-nome="${e.nome}">+</button></div></div>`).join('')}</div>
    </div>
    ${acompanhamentos.length ? `<div><label class="text-sm font-semibold">Acompanhamentos</label><div class="mt-2 divide-y divide-gray-100">${acompanhamentos.map(a=>`<label class="flex justify-between items-center py-2.5 cursor-pointer"><span class="text-sm">${a.nome} <span class="text-gray-400">+ R$ ${a.preco.toFixed(2).replace('.',',')}</span></span><input type="checkbox" class="montador-adicional w-5 h-5 accent-red-600" value="${a.nome}" data-preco="${a.preco}"></label>`).join('')}</div></div>` : ''}
    <div class="bg-gray-100 p-4 rounded-xl"><div class="flex justify-between font-bold"><span>Valor:</span><span id="montador-preco" class="text-red-600">R$ 0,00</span></div></div>
  </div>`;
  let querEspeto=false, variado=false, soEspeto=false, qtdTotalEspetos=1; const qtdPorEspeto={};
  const modoPrato=()=>{soEspeto=false;querEspeto=false;marcar('modo-prato',true);marcar('modo-espeto',false);document.getElementById('secao-prato').classList.remove('hidden');document.getElementById('secao-arroz').classList.remove('hidden');document.getElementById('secao-vai-espeto').classList.remove('hidden');document.getElementById('secao-espetinho').classList.add('hidden');marcar('espeto-nao',true);marcar('espeto-sim',false);atualizar();};
  const modoEspeto=()=>{soEspeto=true;querEspeto=true;marcar('modo-espeto',true);marcar('modo-prato',false);document.getElementById('secao-prato').classList.add('hidden');document.getElementById('secao-arroz').classList.add('hidden');document.getElementById('secao-vai-espeto').classList.add('hidden');document.getElementById('secao-espetinho').classList.remove('hidden');atualizar();};
  const marcar=(id,on)=>{const b=document.getElementById(id); b.className='flex-1 py-3 rounded-xl font-semibold '+(on?'bg-red-600 text-white':'bg-gray-100 text-gray-600');};
  const atualizar=()=>{
    const prato=document.querySelector('.churrasco-prato:checked');
    const arroz=document.querySelector('.churrasco-arroz:checked');
    let total=soEspeto?0:parseFloat(prato?.dataset.preco||0)+parseFloat(arroz?.dataset.preco||0);
    const espetos=querEspeto?[...document.querySelectorAll('.churrasco-espeto:checked')]:[];
    if(variado && espetos.length){ const qtdMisto=qtdTotalEspetos; total+=espetos.reduce((s,cb)=>s+parseFloat(cb.dataset.preco||0)/espetos.length,0)*qtdMisto; }
    else espetos.forEach(cb=>total+=parseFloat(cb.dataset.preco||0)*(qtdPorEspeto[cb.value]||1));
    const ads=[...document.querySelectorAll('.montador-adicional:checked')];
    ads.forEach(cb=>total+=parseFloat(cb.dataset.preco||0));
    document.getElementById('montador-preco').innerHTML=`R$ ${total.toFixed(2).replace('.',',')}`;
    const nome=soEspeto?`${variado?`${qtdTotalEspetos} Espetinho Variado (${espetos.map(e=>'Metade '+e.value).join(', ')||'a escolher'})`:`Espetinho de ${espetos.map(e=>`${qtdPorEspeto[e.value]||1}x ${e.value}`).join(' + ')||'a escolher'}`}`:`${prato?.value||'Prato'} • ${arroz?.value||''}${querEspeto&&espetos.length?` • ${variado?`${qtdTotalEspetos} Espetinho Variado (${espetos.map(e=>'Metade '+e.value).join(', ')})`:`espetinho de ${espetos.map(e=>`${qtdPorEspeto[e.value]||1}x ${e.value}`).join(' + ')}`}`:''}`;
    window.montagemAtual={total, tamanho:'', sabor:nome, borda:'', adicionais:ads.map(cb=>cb.value)};
  };
  document.querySelectorAll('.espeto-mais').forEach(b=>b.onclick=()=>{const n=b.dataset.nome;qtdPorEspeto[n]=Math.min(50,(qtdPorEspeto[n]||1)+1);document.querySelector(`.espeto-qtd-item[data-nome="${n}"]`).innerText=qtdPorEspeto[n];const cb=document.querySelector(`.churrasco-espeto[value="${n}"]`);if(cb)cb.checked=true;atualizar();});
  document.querySelectorAll('.espeto-menos').forEach(b=>b.onclick=()=>{const n=b.dataset.nome;qtdPorEspeto[n]=Math.max(1,(qtdPorEspeto[n]||1)-1);document.querySelector(`.espeto-qtd-item[data-nome="${n}"]`).innerText=qtdPorEspeto[n];atualizar();});  document.getElementById('qtd-total-mais').onclick=()=>{qtdTotalEspetos=Math.min(50,qtdTotalEspetos+1);document.getElementById('qtd-total').innerText=qtdTotalEspetos;atualizar();};
  document.getElementById('qtd-total-menos').onclick=()=>{qtdTotalEspetos=Math.max(1,qtdTotalEspetos-1);document.getElementById('qtd-total').innerText=qtdTotalEspetos;const m=[...document.querySelectorAll('.churrasco-espeto:checked')];if(!variado)m.slice(qtdTotalEspetos).forEach(cb=>cb.checked=false);atualizar();};
  document.getElementById('modo-prato').onclick=modoPrato;
  document.getElementById('modo-espeto').onclick=modoEspeto;
  document.getElementById('espeto-sim').onclick=()=>{querEspeto=true;marcar('espeto-sim',true);marcar('espeto-nao',false);document.getElementById('secao-espetinho').classList.remove('hidden');atualizar();};
  document.getElementById('espeto-nao').onclick=()=>{querEspeto=false;marcar('espeto-nao',true);marcar('espeto-sim',false);document.getElementById('secao-espetinho').classList.add('hidden');atualizar();};
  document.getElementById('espeto-um').onclick=()=>{variado=false;marcar('espeto-um',true);marcar('espeto-variado',false);const m=[...document.querySelectorAll('.churrasco-espeto:checked')];m.slice(1).forEach(cb=>cb.checked=false);atualizar();};
  document.getElementById('espeto-variado').onclick=()=>{variado=true;marcar('espeto-variado',true);marcar('espeto-um',false);atualizar();};
  document.querySelectorAll('.churrasco-prato,.churrasco-arroz,.montador-adicional').forEach(el=>el.addEventListener('change',atualizar));
  document.querySelectorAll('.churrasco-espeto').forEach(cb=>cb.addEventListener('change',()=>{ if(!variado){const m=[...document.querySelectorAll('.churrasco-espeto:checked')];if(m.length>qtdTotalEspetos){cb.checked=false;mostrarToastCliente(`Você escolheu ${qtdTotalEspetos} espeto(s)`);}} atualizar(); }));
  atualizar();
  document.getElementById('modal-montador').classList.remove('hidden');
  document.getElementById('modal-montador').classList.add('flex');
}
