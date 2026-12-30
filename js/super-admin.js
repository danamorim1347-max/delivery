import { db, auth, urlDoSistema } from "./firebase-config.js";
import { collection, addDoc, getDocs, doc, getDoc, setDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

// db/auth vêm de js/firebase-config.js (configuração única)

let estabelecimentos = [], planos = [], filtroAtual = 'todos', estabelecimentosListener = null;

async function init() {
  document.getElementById('initial-loading').style.display = 'none';

  onAuthStateChanged(auth, async (user) => { try {
    if (user) {
      if (await verificarSuperAdmin(user.email)) {
        document.getElementById('view-login').classList.add('hidden');
        document.getElementById('view-super-admin').classList.remove('hidden');
        document.getElementById('admin-email').innerText = user.email;
        await carregarPlanos();
        carregarEstabelecimentos();
      } else { await signOut(auth); mostrarLogin("Acesso negado!"); }
    } else {
      document.getElementById('view-login').classList.remove('hidden');
      document.getElementById('view-super-admin').classList.add('hidden');
    } } catch(e) { console.error(e); document.getElementById('view-login').classList.remove('hidden'); }
  });
}

async function verificarSuperAdmin(email) {
  try { const snap = await getDoc(doc(db, "super_admin", "config")); if (snap.exists()) return (snap.data().admins || []).includes(email); return false; } catch { return false; }
}


async function processarLogin() { try { await signInWithEmailAndPassword(auth, document.getElementById('login-email').value, document.getElementById('login-pass').value); } catch(e) { document.getElementById('login-error').innerText = "Email ou senha incorretos!"; document.getElementById('login-error').classList.remove('hidden'); } }

function mostrarLogin(msg) { const d = document.getElementById('login-error'); d.innerText = msg; d.classList.remove('hidden'); setTimeout(() => d.classList.add('hidden'), 3000); }
async function sairAdmin() { await signOut(auth); location.reload(); }

async function carregarPlanos() {
  const snap = await getDocs(query(collection(db, "planos"), orderBy("preco", "asc")));
  planos = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  if (planos.length === 0) {
    for (const p of [{ nome: "Grátis", preco: 0, dias: 30 }, { nome: "Básico", preco: 49.90, dias: 30 }, { nome: "Premium", preco: 99.90, dias: 30 }]) await addDoc(collection(db, "planos"), p);
    const snap2 = await getDocs(query(collection(db, "planos"), orderBy("preco", "asc")));
    planos = snap2.docs.map(d => ({ id: d.id, ...d.data() }));
  }
  renderPlanos();
  popularSelectPlanos();
}

async function carregarEstabelecimentos() {
  if (estabelecimentosListener) estabelecimentosListener();
  estabelecimentosListener = onSnapshot(query(collection(db, "estabelecimentos"), orderBy("created_at", "desc")), (snap) => { estabelecimentos = snap.docs.map(d => ({ id: d.id, ...d.data() })); renderEstabelecimentos(); atualizarDashboard(); });
}

function renderPlanos() { document.getElementById('lista-planos').innerHTML = planos.map(p => `<div class="bg-white rounded-2xl p-6 shadow-sm"><div class="text-center"><div class="text-3xl mb-2">${p.preco === 0 ? '🎁' : '💎'}</div><h3 class="font-bold text-xl">${p.nome}</h3><div class="text-2xl font-bold text-red-600">${p.preco === 0 ? 'Grátis' : `R$ ${p.preco.toFixed(2)}`}</div><div class="text-xs text-gray-500">${p.dias} dias</div><div class="text-sm text-gray-600 mt-2">${p.descricao || ''}</div><div class="flex justify-center gap-2 mt-4"><button onclick="editarPlano('${p.id}')" class="px-3 py-1 bg-gray-100 rounded-lg text-sm"><i class="fas fa-edit"></i></button>${p.preco > 0 ? `<button onclick="excluirPlano('${p.id}')" class="px-3 py-1 bg-red-50 text-red-600 rounded-lg text-sm"><i class="fas fa-trash"></i></button>` : ''}</div></div></div>`).join(''); }

function popularSelectPlanos() { const s = document.getElementById('est-plano'); if(s){ s.innerHTML = ''; planos.forEach(p => s.innerHTML += `<option value="${p.id}">${p.nome} - R$ ${p.preco.toFixed(2)} / ${p.dias} dias</option>`); } }

function gerarSlug(nome) { return (nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
const SLUGS_RESERVADOS = ['index','cliente','admin','motoboy','venda','js','css','icons','netlify','api'];
function linkCurto(slug) { return slug ? `${window.location.origin}/${slug}` : ''; }
function gerarLinks(est) { return { admin: urlDoSistema(`admin.html?est=${est.id}&nome=${encodeURIComponent(est.nome)}`), cliente: est.slug ? linkCurto(est.slug) : urlDoSistema(`cliente.html?est=${est.id}&nome=${encodeURIComponent(est.nome)}`) }; }

function renderEstabelecimentos() {
  let filtrados = estabelecimentos;
  if (filtroAtual === 'ativo') filtrados = estabelecimentos.filter(e => e.status === 'ativo');
  else if (filtroAtual === 'bloqueado') filtrados = estabelecimentos.filter(e => e.status === 'bloqueado');
  else if (filtroAtual === 'trial') filtrados = estabelecimentos.filter(e => e.status === 'trial');
  if (filtrados.length === 0) { document.getElementById('lista-estabelecimentos').innerHTML = '<div class="col-span-full text-center py-10 text-gray-500">Nenhum</div>'; return; }
  document.getElementById('lista-estabelecimentos').innerHTML = filtrados.map(est => { const { admin, cliente } = gerarLinks(est); return `<div class="bg-white rounded-2xl shadow-sm overflow-hidden border-l-4 ${est.status === 'ativo' ? 'status-active' : (est.status === 'bloqueado' ? 'status-blocked' : 'status-trial')}"><div class="p-5"><div class="flex justify-between"><div><h3 class="font-bold text-lg">${est.nome}</h3><p class="text-xs text-gray-500">${est.tipo} • ${formatarData(est.created_at)}</p></div><span class="text-xs px-2 py-1 rounded-full ${est.status === 'ativo' ? 'bg-green-100 text-green-700' : (est.status === 'bloqueado' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700')}">${est.status === 'ativo' ? '✅ Ativo' : (est.status === 'bloqueado' ? '🔒 Bloqueado' : '📅 Teste')}</span></div><div class="mt-3 space-y-2"><div class="flex justify-between text-sm"><span class="text-gray-500">WhatsApp:</span><span>${est.whatsapp || '-'}</span></div><div class="flex justify-between text-sm"><span class="text-gray-500">Endereço:</span><span class="text-sm">${est.endereco || '-'}</span></div></div><div class="bg-gray-50 rounded-xl p-3 mt-3"><div class="text-xs font-semibold mb-1">🔗 Links:</div><div class="space-y-1"><button onclick="copiarLink('${admin}', 'Admin')" class="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded w-full text-left">👑 Admin: ${admin.substring(0, 50)}...</button><button onclick="copiarLink('${cliente}', 'Cliente')" class="text-xs bg-green-100 text-green-700 px-2 py-1 rounded w-full text-left">👨‍💼 Cliente: ${cliente.substring(0, 50)}...</button></div></div><div class="flex gap-2 mt-3"><button onclick="verDetalhes('${est.id}')" class="px-2 py-1 bg-gray-100 rounded text-xs">Detalhes</button><button onclick="editarEstabelecimento('${est.id}')" class="px-2 py-1 bg-blue-50 text-blue-600 rounded text-xs">Editar</button><button onclick="confirmarBloqueio('${est.id}', '${est.status}')" class="px-2 py-1 ${est.status === 'ativo' ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-600'} rounded text-xs">${est.status === 'ativo' ? 'Bloquear' : 'Desbloquear'}</button><button onclick="excluirEstabelecimento('${est.id}')" class="px-2 py-1 bg-red-50 text-red-600 rounded text-xs">Excluir</button></div></div></div>`; }).join('');
}

function copiarLink(link, nome) { navigator.clipboard.writeText(link); mostrarToast(`${nome} copiado!`, 'success'); }
function mostrarToast(m, t) { const toast = document.createElement('div'); toast.className = 'toast-notification'; toast.innerHTML = `<i class="fas ${t === 'success' ? 'fa-check-circle' : 'fa-exclamation-circle'}"></i> ${m}`; document.body.appendChild(toast); setTimeout(() => toast.remove(), 3000); }

function formatarData(ts) { if(!ts) return '-'; try { return new Date(ts).toLocaleDateString('pt-BR'); } catch { return '-'; } }
function filtrarEstabelecimentos(f) { filtroAtual = f; ['todos','ativo','bloqueado','trial'].forEach(f2 => { const btn = document.getElementById(`filtro-${f2}`); if(btn) btn.className = f2 === f ? "px-4 py-2 rounded-xl text-sm font-semibold bg-red-600 text-white" : "px-4 py-2 rounded-xl text-sm font-semibold bg-gray-200 text-gray-700"; }); renderEstabelecimentos(); }
function switchTab(t) { ['dashboard','estabelecimentos','planos','config'].forEach(t2 => { document.getElementById(`tab-${t2}`).className = t2 === t ? "px-5 py-3 text-sm font-semibold tab-active transition" : "px-5 py-3 text-sm font-semibold text-gray-500 hover:text-gray-700 transition"; document.getElementById(`sec-${t2}`).classList.toggle('hidden', t2 !== t); }); if(t === 'planos') renderPlanos(); }
function abrirModalEstabelecimento() { document.getElementById('edit-id').value = ''; document.getElementById('est-nome').value = ''; document.getElementById('est-slug').value = ''; document.getElementById('est-tipo').value = 'pizzaria'; document.getElementById('est-whatsapp').value = ''; document.getElementById('est-endereco').value = ''; document.getElementById('est-logo').value = ''; const d = new Date(); d.setDate(d.getDate() + 30); document.getElementById('est-vencimento').value = d.toISOString().split('T')[0]; document.getElementById('est-status').value = 'ativo'; popularSelectPlanos(); document.getElementById('modal-estabelecimento').classList.remove('hidden'); }
function fecharModalEstabelecimento() { document.getElementById('modal-estabelecimento').classList.add('hidden'); }
async function editarEstabelecimento(id) { const est = estabelecimentos.find(e => e.id === id); if(!est) return; document.getElementById('edit-id').value = est.id; document.getElementById('est-nome').value = est.nome || ''; document.getElementById('est-slug').value = est.slug || gerarSlug(est.nome); document.getElementById('est-tipo').value = est.tipo || 'pizzaria'; document.getElementById('est-whatsapp').value = est.whatsapp || ''; document.getElementById('est-endereco').value = est.endereco || ''; document.getElementById('est-logo').value = est.logo_url || ''; if(est.data_vencimento) document.getElementById('est-vencimento').value = est.data_vencimento.split('T')[0]; document.getElementById('est-status').value = est.status || 'ativo'; document.getElementById('est-importacao').checked = est.importacao_ativada === true; popularSelectPlanos(); if(est.plano_id){ const s = document.getElementById('est-plano'); for(let i=0;i<s.options.length;i++) if(s.options[i].value === est.plano_id) s.selectedIndex = i; } document.getElementById('modal-estabelecimento').classList.remove('hidden'); }
async function salvarEstabelecimento() {
  try {
    const id = document.getElementById('edit-id').value, nome = document.getElementById('est-nome').value, tipo = document.getElementById('est-tipo').value, whatsapp = document.getElementById('est-whatsapp').value, endereco = document.getElementById('est-endereco').value, logo = document.getElementById('est-logo').value, planoId = document.getElementById('est-plano').value, dataVenc = document.getElementById('est-vencimento').value, status = document.getElementById('est-status').value;
    if(!nome) { mostrarToast("Preencha o nome!", 'error'); return; }
    const slug = gerarSlug(document.getElementById('est-slug').value || nome);
    if(!slug || SLUGS_RESERVADOS.includes(slug)) { mostrarToast("Link curto inválido, escolha outro!", 'error'); return; }
    if(estabelecimentos.some(e => e.slug === slug && e.id !== id)) { mostrarToast(`O link /${slug} já é de outra loja!`, 'error'); return; }
    try { const s = await getDoc(doc(db, "slugs", slug)); if(s.exists() && s.data().estabelecimento_id !== id) { mostrarToast(`O link /${slug} já é de outra loja!`, 'error'); return; } } catch(e) { /* regra ainda não publicada: segue pela lista de lojas */ }
    const slugAntigo = id ? (estabelecimentos.find(e => e.id === id)?.slug || '') : '';
    const dados = { nome, slug, tipo, whatsapp, endereco, logo_url: logo, plano_id: planoId, data_vencimento: dataVenc, status, importacao_ativada: document.getElementById('est-importacao').checked, updated_at: new Date().getTime() };
    if(!id) {
      dados.created_at = new Date().getTime(); dados.status = 'trial';
      const docRef = await addDoc(collection(db, "estabelecimentos"), dados);
      await setDoc(doc(db, "configuracoes_estabelecimento", docRef.id), { nome_estabelecimento: nome, tipo_estabelecimento: tipo, whatsapp, endereco, pedido_minimo: 35, taxa_base: 6, preco_km: 2.5, loja_aberta: true, status_loja: 'aberta', montador_ativado: true, tamanhos_ativados: true, criado_em: new Date().getTime() });
      await registrarSlug(slug, docRef.id, nome);
      const link = urlDoSistema(`admin.html?est=${docRef.id}&nome=${encodeURIComponent(nome)}`);
      document.getElementById('link-proprietario').innerHTML = link;
      document.getElementById('modal-link').classList.remove('hidden');
      mostrarToast("Estabelecimento criado!", 'success');
    } else { await updateDoc(doc(db, "estabelecimentos", id), dados); await registrarSlug(slug, id, nome, slugAntigo); mostrarToast("Atualizado! Link: " + linkCurto(slug), 'success'); }
    fecharModalEstabelecimento();
  } catch(e) { mostrarToast("Erro: " + e.message, 'error'); }
}
async function registrarSlug(slug, estId, nome, slugAntigo) {
  try {
    await setDoc(doc(db, "slugs", slug), { estabelecimento_id: estId, nome, updated_at: new Date().getTime() });
    if(slugAntigo && slugAntigo !== slug) await deleteDoc(doc(db, "slugs", slugAntigo)).catch(() => {});
  } catch(e) { mostrarToast("Loja salva, mas o link curto precisa da regra do Firebase publicada. Salve de novo depois.", 'error'); }
}
function fecharModalLink() { document.getElementById('modal-link').classList.add('hidden'); }
function copiarLinkProprietario() { const link = document.getElementById('link-proprietario').innerText; navigator.clipboard.writeText(link); mostrarToast("Link copiado!", 'success'); fecharModalLink(); }
function fecharModalNotificacao() { document.getElementById('modal-notificacao').classList.add('hidden'); }
function confirmarBloqueio(id, status) { const novo = status === 'ativo' ? 'bloqueado' : 'ativo'; document.getElementById('notificacao-titulo').innerText = novo === 'bloqueado' ? '🔒 Bloquear?' : '🔓 Desbloquear?'; document.getElementById('notificacao-mensagem').innerHTML = novo === 'bloqueado' ? '<p>O proprietário não poderá acessar e os clientes verão a loja como indisponível.</p>' : '<p>O proprietário poderá acessar e os clientes verão a loja normalmente.</p>'; const btn = document.getElementById('notificacao-btn-confirmar'); const newBtn = btn.cloneNode(true); btn.parentNode.replaceChild(newBtn, btn); newBtn.onclick = () => { document.getElementById('modal-notificacao').classList.add('hidden'); toggleStatus(id, status); }; document.getElementById('modal-notificacao').classList.remove('hidden'); }
async function toggleStatus(id, statusAtual) { const novo = statusAtual === 'ativo' ? 'bloqueado' : 'ativo'; await updateDoc(doc(db, "estabelecimentos", id), { status: novo, updated_at: new Date().getTime() }); await updateDoc(doc(db, "configuracoes_estabelecimento", id), { loja_aberta: novo === 'ativo', bloqueado: novo === 'bloqueado' }); mostrarToast(`Estabelecimento ${novo === 'ativo' ? 'desbloqueado' : 'bloqueado'}!`, 'success'); }
function atualizarDashboard() { const total = estabelecimentos.length, ativos = estabelecimentos.filter(e => e.status === 'ativo').length, bloqueados = estabelecimentos.filter(e => e.status === 'bloqueado').length, trial = estabelecimentos.filter(e => e.status === 'trial').length; document.getElementById('total-estabelecimentos').innerText = total; document.getElementById('total-ativos').innerText = ativos; document.getElementById('total-bloqueados').innerText = bloqueados; document.getElementById('total-trial').innerText = trial; const ultimos = estabelecimentos.slice(0,5); document.getElementById('ultimos-estabelecimentos').innerHTML = ultimos.length ? ultimos.map(e => `<div class="flex justify-between items-center p-3 bg-gray-50 rounded-xl"><div><div class="font-semibold">${e.nome}</div><div class="text-xs text-gray-500">${formatarData(e.created_at)}</div></div><button onclick="switchTab('estabelecimentos'); editarEstabelecimento('${e.id}')" class="text-blue-500 text-xs">Ver</button></div>`).join('') : '<div class="text-center py-5 text-gray-500">Nenhum</div>'; }
async function excluirEstabelecimento(id) {
    if (!confirm("Excluir permanentemente a loja e todo o cardápio dela?")) return;
    try {
        for (const prefixo of ['produtos', 'categorias', 'pedidos', 'cupons', 'promocoes', 'entregadores', 'adicionais']) {
            const snap = await getDocs(collection(db, `${prefixo}_${id}`));
            for (const d of snap.docs) await deleteDoc(d.ref);
        }
        const estExcluido = estabelecimentos.find(e => e.id === id);
        if(estExcluido?.slug) await deleteDoc(doc(db, "slugs", estExcluido.slug)).catch(() => {});
        await deleteDoc(doc(db, "configuracoes_estabelecimento", id)).catch(() => {});
        await deleteDoc(doc(db, "estabelecimentos", id));
        mostrarToast("Loja e cardápio excluídos!", 'success');
    } catch (e) { mostrarToast("Erro ao excluir: " + e.message, 'error'); }
}
async function verDetalhes(id) { const est = estabelecimentos.find(e => e.id === id); if(!est) return; const { admin, cliente } = gerarLinks(est); document.getElementById('detalhes-nome').innerText = est.nome; document.getElementById('detalhes-content').innerHTML = `<div class="space-y-4"><div class="grid grid-cols-2 gap-3"><div class="bg-gray-50 p-3 rounded-xl"><div class="text-xs text-gray-500">ID</div><div class="text-sm">${est.id}</div></div><div class="bg-gray-50 p-3 rounded-xl"><div class="text-xs text-gray-500">Tipo</div><div class="text-sm">${est.tipo}</div></div><div class="bg-gray-50 p-3 rounded-xl"><div class="text-xs text-gray-500">WhatsApp</div><div class="text-sm">${est.whatsapp || '-'}</div></div><div class="bg-gray-50 p-3 rounded-xl"><div class="text-xs text-gray-500">Vencimento</div><div class="text-sm">${formatarData(est.data_vencimento)}</div></div><div class="bg-gray-50 p-3 rounded-xl col-span-2"><div class="text-xs text-gray-500">Endereço</div><div class="text-sm">${est.endereco || '-'}</div></div></div><div class="border-t pt-4"><div class="font-semibold mb-2">🔗 Links:</div><div class="space-y-2"><div class="bg-blue-50 p-2 rounded"><code class="text-xs break-all">${admin}</code><button onclick="copiarLink('${admin}', 'Admin')" class="mt-1 text-xs bg-blue-600 text-white px-2 py-1 rounded">Copiar</button></div><div class="bg-green-50 p-2 rounded"><code class="text-xs break-all">${cliente}</code><button onclick="copiarLink('${cliente}', 'Cliente')" class="mt-1 text-xs bg-green-600 text-white px-2 py-1 rounded">Copiar</button></div></div></div></div>`; document.getElementById('modal-detalhes').classList.remove('hidden'); }
function fecharModalDetalhes() { document.getElementById('modal-detalhes').classList.add('hidden'); }
function abrirModalPlano() { document.getElementById('plano-edit-id').value = ''; document.getElementById('plano-nome').value = ''; document.getElementById('plano-preco').value = ''; document.getElementById('plano-dias').value = '30'; document.getElementById('plano-descricao').value = ''; document.getElementById('modal-plano').classList.remove('hidden'); }
function fecharModalPlano() { document.getElementById('modal-plano').classList.add('hidden'); }
function editarPlano(id) { const p = planos.find(p2 => p2.id === id); if(!p) return; document.getElementById('plano-edit-id').value = p.id; document.getElementById('plano-nome').value = p.nome; document.getElementById('plano-preco').value = p.preco; document.getElementById('plano-dias').value = p.dias; document.getElementById('plano-descricao').value = p.descricao || ''; document.getElementById('modal-plano').classList.remove('hidden'); }
async function salvarPlano() { const id = document.getElementById('plano-edit-id').value, nome = document.getElementById('plano-nome').value, preco = parseFloat(document.getElementById('plano-preco').value) || 0, dias = parseInt(document.getElementById('plano-dias').value) || 30, descricao = document.getElementById('plano-descricao').value; if(!nome){ mostrarToast("Digite o nome!", 'error'); return; } const dados = { nome, preco, dias, descricao, ativo: true, updated_at: new Date().getTime() }; if(!id){ dados.created_at = new Date().getTime(); await addDoc(collection(db, "planos"), dados); mostrarToast("Plano criado!", 'success'); } else { await updateDoc(doc(db, "planos", id), dados); mostrarToast("Atualizado!", 'success'); } fecharModalPlano(); await carregarPlanos(); }
async function excluirPlano(id) { if(confirm("Excluir?")){ await deleteDoc(doc(db, "planos", id)); await carregarPlanos(); mostrarToast("Excluído!", 'success'); } }
async function salvarConfiguracoesGerais() { await setDoc(doc(db, "configuracoes", "sistema"), { logo_url: document.getElementById('config-logo-url').value, updated_at: new Date().getTime() }, { merge: true }); mostrarToast("Salvo!", 'success'); }

window.init = init; window.processarLogin = processarLogin; window.sairAdmin = sairAdmin; window.switchTab = switchTab; window.filtrarEstabelecimentos = filtrarEstabelecimentos; window.abrirModalEstabelecimento = abrirModalEstabelecimento; window.fecharModalEstabelecimento = fecharModalEstabelecimento; window.salvarEstabelecimento = salvarEstabelecimento; window.editarEstabelecimento = editarEstabelecimento; window.excluirEstabelecimento = excluirEstabelecimento; window.verDetalhes = verDetalhes; window.fecharModalDetalhes = fecharModalDetalhes; window.copiarLink = copiarLink; window.fecharModalLink = fecharModalLink; window.copiarLinkProprietario = copiarLinkProprietario; window.fecharModalNotificacao = fecharModalNotificacao; window.confirmarBloqueio = confirmarBloqueio; window.abrirModalPlano = abrirModalPlano; window.fecharModalPlano = fecharModalPlano; window.salvarPlano = salvarPlano; window.editarPlano = editarPlano; window.excluirPlano = excluirPlano; window.salvarConfiguracoesGerais = salvarConfiguracoesGerais;
init();
