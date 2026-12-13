// Compras — interface. Dados só neste telemóvel (localStorage). Lógica em logica.js.
'use strict';
const VERSAO = '1.0.0';
const GUARDA = 'compras-v1', GUARDA_CHAVE = 'compras-chave-claude';
const L = window.Logica;
const BASE = window.RECEITAS.map(L.daBase);
const AUCHAN = 'https://www.auchan.pt/';
const AUCHAN_PESQUISA = 'https://www.auchan.pt/pt/pesquisa?q=';
const ICONE_TIPO = { carne: '🍗', peixe: '🐟', vegetariano: '🥦' };
const SUGESTOES_EXCLUIR = ['carne', 'peixe', 'pescada', 'porco', 'marisco', 'cogumelos', 'picante', 'lacticínios'];

function catalogoInicial() {
  const r = [];
  Object.entries(window.CATALOGO).forEach(([s, itens]) => itens.forEach(nome => r.push({ id: L.idNovo(), nome, seccao: s })));
  return r;
}
function dadosNovos() {
  return {
    versao: 1,
    cfg: { refeicoes: 7, adultos: 2, criancas: 1, bebes: 1, utensilios: ['fogao', 'forno', 'microondas'], excluir: [],
      modo: 'app', extra: '', modelo: 'claude-opus-5-5' },
    plano: [], escolha: {}, recentes: [], catalogo: catalogoInicial(), lista: [],
  };
}
function carregar() {
  try {
    const d = JSON.parse(localStorage.getItem(GUARDA));
    if (d && d.versao === 1) { const n = dadosNovos(); d.cfg = Object.assign(n.cfg, d.cfg); return Object.assign(n, d); }
  } catch (e) { /* dados estragados: começa de novo */ }
  return dadosNovos();
}
let D = carregar();
function guardar() { localStorage.setItem(GUARDA, JSON.stringify(D)); }

let separador = sessionStorage.getItem('compras-sep') || 'refeicoes';
const abertas = new Set();   // receitas abertas (índices do plano)
let editarSuper = false, filtroSuper = '';
const detalhes = {};      // estado aberto/fechado das caixas que a pessoa mudou (id → bool)
const aberto = (id, omissao) => (id in detalhes ? detalhes[id] : omissao) ? ' open' : '';

const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.style.display = 'block';
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.style.display = 'none'; }, 2600);
}
function espera(titulo, texto) {
  const e = $('#espera');
  if (titulo === false) { e.style.display = 'none'; return; }
  $('#esperaTitulo').textContent = titulo; $('#esperaTexto').textContent = texto || ''; e.style.display = 'flex';
}
async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); return true; } catch (e) {
    const t = document.createElement('textarea'); t.value = texto; document.body.appendChild(t); t.select();
    const ok = document.execCommand('copy'); t.remove(); return ok;
  }
}
const temChave = () => !!localStorage.getItem(GUARDA_CHAVE);

// ---------- Navegação ----------
function ir(sep) {
  separador = sep; sessionStorage.setItem('compras-sep', sep);
  render(); window.scrollTo(0, 0);
}
$('#nav').addEventListener('click', e => { const b = e.target.closest('button[data-sep]'); if (b) ir(b.dataset.sep); });

function render() {
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('ativa', b.dataset.sep === separador));
  const falta = D.lista.filter(x => !x.comprado).length;
  const bl = document.querySelector('#nav button[data-sep="lista"]');
  bl.innerHTML = '<b>🛒</b>Lista' + (falta ? '<span class="badge">' + falta + '</span>' : '');
  const f = { refeicoes: renderRefeicoes, ingredientes: renderIngredientes, super: renderSuper, lista: renderLista }[separador] || renderRefeicoes;
  $('#conteudo').innerHTML = f();
}

// ---------- Refeições ----------
function pessoasTexto(c) {
  const p = [c.adultos + (c.adultos === 1 ? ' adulto' : ' adultos')];
  if (c.criancas) p.push(c.criancas + (c.criancas === 1 ? ' criança' : ' crianças'));
  if (c.bebes) p.push(c.bebes + (c.bebes === 1 ? ' bebé' : ' bebés'));
  return p.join(', ');
}
function contador(campo, nome, min, max) {
  return '<div class="contador"><span>' + nome + '</span><div><button data-acao="menos" data-campo="' + campo + '" data-min="' + min + '">−</button><b>' +
    D.cfg[campo] + '</b><button data-acao="mais" data-campo="' + campo + '" data-max="' + max + '">+</button></div></div>';
}
function renderRefeicoes() {
  const c = D.cfg, temPlano = D.plano.length > 0;
  let h = '<details class="cartao" data-det="prefs"' + aberto('prefs', !temPlano) + '><summary>⚙️ Preferências · ' + c.refeicoes +
    ' refeições · ' + esc(pessoasTexto(c)) + '</summary>';
  h += '<div class="contadores">' + contador('refeicoes', 'Refeições', 1, 14) + contador('adultos', 'Adultos', 1, 8) +
    contador('criancas', 'Criança (3 anos)', 0, 4) + contador('bebes', 'Bebé', 0, 3) + '</div>';
  h += '<label>Utensílios que tens</label><div class="escolhas">' + L.UTENSILIOS.map(u =>
    '<button data-acao="utensilio" data-id="' + u.id + '" class="' + (c.utensilios.includes(u.id) ? 'on' : '') + '">' + esc(u.nome) + '</button>').join('') + '</div>';
  h += '<label>Não usar nas receitas</label><div class="escolhas">' + c.excluir.map((x, i) =>
    '<button class="excluido" data-acao="tirarExcluir" data-i="' + i + '">' + esc(x) + ' ✕</button>').join('') +
    SUGESTOES_EXCLUIR.filter(s => !c.excluir.some(x => L.normalizar(x) === L.normalizar(s))).map(s =>
      '<button data-acao="porExcluir" data-v="' + esc(s) + '">+ ' + esc(s) + '</button>').join('') + '</div>';
  h += '<div class="linha" style="margin-top:8px"><input id="novoExcluir" placeholder="Outro (ex.: atum, natas)"><button data-acao="addExcluir">Juntar</button></div>';
  h += '<label>Receitas</label><div class="segmento"><button data-acao="modo" data-v="app" class="' + (c.modo === 'app' ? 'on' : '') +
    '">📗 Da app (' + BASE.length + ')</button><button data-acao="modo" data-v="claude" class="' + (c.modo === 'claude' ? 'on' : '') + '">✨ Novas com o Claude</button></div>';
  if (c.modo === 'claude') {
    h += '<label for="extra">Pedido extra (opcional)</label><input id="extra" value="' + esc(c.extra) + '" placeholder="ex.: uma sopa, usar abóbora, nada de forno ao domingo">';
    if (!temChave()) h += '<p class="meta" style="margin-top:10px">Sem chave da API: copia o pedido, cola-o na app do Claude e depois cola aqui a resposta. ' +
      '(Ou põe a chave nas ⚙️ Definições.)</p><div class="acoes"><button data-acao="copiarPedido">📋 Copiar pedido</button>' +
      '<a class="botao" href="https://claude.ai/new" target="_blank" rel="noopener">Abrir o Claude</a><button data-acao="colar">📥 Colar resposta</button></div>';
  }
  h += '<p class="meta" style="margin-top:10px">Receitas económicas e simples, com notas para a criança e o bebé. Quantidades para ' +
    esc(pessoasTexto(c)) + '.</p></details>';

  const fixas = D.plano.filter(p => p.fixa).length;
  const rotulo = !temPlano ? '✨ Gerar ' + c.refeicoes + ' refeições' : fixas ? '✨ Gerar novas (fica' + (fixas > 1 ? 'm as ' + fixas : ' a') + ' fixa' + (fixas > 1 ? 's' : '') + ')' : '✨ Gerar outras refeições';
  const semGerar = c.modo === 'claude' && !temChave();
  if (!semGerar) h += '<button class="principal grande" data-acao="gerar">' + rotulo + '</button>';

  if (!temPlano) {
    h += '<div class="vazio">🍽️<br>Escolhe as preferências e carrega em <b>Gerar</b>.<br>Depois vê os ingredientes e põe na lista o que precisas.</div>';
    return h;
  }
  const f = L.fator(c);
  D.plano.forEach((p, i) => {
    const r = p.receita, aberta = abertas.has(i);
    const uts = (r.utensilios || []).map(x => x.split('|').map(u => (L.UTENSILIOS.find(t => t.id === u) || { nome: u }).nome).join(' ou ')).join(', ');
    h += '<div class="cartao refeicao' + (p.fixa ? ' fixa' : '') + '"><div class="topo"><span class="num">' + (i + 1) + '</span><div><div class="nome">' +
      esc(r.nome) + '</div><div class="meta">⏱ ' + r.tempo + ' min · ' + (ICONE_TIPO[r.tipo] || '') + ' ' + esc(r.tipo) + (uts ? ' · ' + esc(uts) : '') +
      (r.origem === 'claude' ? ' <span class="chip">✨ Claude</span>' : '') + '</div></div></div>';
    h += '<div class="acoes"><button class="pequeno" data-acao="abrir" data-i="' + i + '">' + (aberta ? '📕 Fechar' : '📖 Receita') + '</button>' +
      '<button class="pequeno" data-acao="fixar" data-i="' + i + '">' + (p.fixa ? '📌 Fixa' : '📍 Fixar') + '</button>' +
      (semGerar ? '' : '<button class="pequeno" data-acao="trocar" data-i="' + i + '">🔄 Trocar</button>') +
      '<button class="pequeno" data-acao="remover" data-i="' + i + '" aria-label="Tirar">✕</button></div>';
    if (aberta) {
      h += '<div class="receita"><h3>Ingredientes <span class="meta" style="display:inline">(' + esc(pessoasTexto(c)) + ')</span></h3><ul>' +
        r.ingredientes.map(ing => '<li>' + esc(L.ingredienteTexto(ing, f)) + '</li>').join('') + '</ul><h3>Preparação</h3><ol>' +
        r.passos.map(s => '<li>' + esc(s) + '</li>').join('') + '</ol>';
      if ((c.criancas || c.bebes) && r.nota) h += '<div class="nota">👶 ' + esc(r.nota) + '</div>';
      if (c.bebes) h += '<div class="nota">🍼 Bebé: separa a porção antes do sal e de molhos picantes ou salgados; esmaga ou tritura conforme a idade.</div>';
      h += '</div>';
    }
    h += '</div>';
  });
  h += '<div class="rodape"><button class="principal" data-acao="ir" data-v="ingredientes">Ver ingredientes →</button></div>';
  return h;
}

function evitarIds() { return D.recentes.concat(D.plano.map(p => p.receita.id)); }
function lembrar(receitas) {
  D.recentes = D.recentes.concat(receitas.map(r => r.origem === 'claude' ? r.nome : r.id)).slice(-40);
}
function novasReceitasLocal(n, excetoIds) {
  const g = L.gerarLocal(BASE, D.cfg, { n, fixas: excetoIds, evitar: D.recentes });
  if (g.receitas.length < n) toast(g.possiveis ? 'Só há ' + (g.receitas.length) + ' receitas com estas regras.' : 'Nenhuma receita da app serve: tira exclusões ou junta utensílios.');
  return g.receitas;
}
async function novasReceitas(n, excetoIds, excetoNomes) {
  if (D.cfg.modo === 'claude') {
    const nomes = excetoNomes.concat(D.recentes.filter(x => !BASE.some(b => b.id === x)), D.recentes.map(x => (BASE.find(b => b.id === x) || {}).nome).filter(Boolean));
    return await pedirClaude(n, Array.from(new Set(nomes)).slice(-30));
  }
  return novasReceitasLocal(n, excetoIds);
}
function aplicarNovas(novas) {
  const fixas = D.plano.filter(p => p.fixa);
  const resto = Math.max(0, D.cfg.refeicoes - fixas.length);
  D.plano = fixas.concat(novas.slice(0, resto).map(receita => ({ receita, fixa: false })));
  D.escolha = {}; abertas.clear(); delete detalhes.prefs; lembrar(novas); guardar(); render();
}
async function gerar() {
  const fixas = D.plano.filter(p => p.fixa);
  const n = D.cfg.refeicoes - fixas.length;
  if (n <= 0) { toast('Já tens ' + fixas.length + ' refeições fixas. Tira a marca a alguma ou aumenta o número.'); return; }
  try {
    const novas = await novasReceitas(n, fixas.map(p => p.receita.id).concat(D.plano.map(p => p.receita.id)), D.plano.map(p => p.receita.nome));
    if (novas.length) aplicarNovas(novas);
  } catch (e) { espera(false); alert(e.message); }
}
async function trocar(i) {
  try {
    const novas = await novasReceitas(1, D.plano.map(p => p.receita.id), D.plano.map(p => p.receita.nome));
    if (!novas.length) return;
    D.plano[i] = { receita: novas[0], fixa: false }; abertas.delete(i); lembrar(novas); guardar(); render();
  } catch (e) { espera(false); alert(e.message); }
}

// ---------- Claude ----------
function erroApi(status, texto) {
  let msg = '';
  try { msg = JSON.parse(texto).error.message; } catch (e) { msg = texto.slice(0, 200); }
  if (status === 401) return new Error('A chave da API não é válida. Vê-a nas ⚙️ Definições.');
  if (status === 429) return new Error('Demasiados pedidos ou sem saldo na conta da API. Tenta daqui a pouco. (' + msg + ')');
  if (status === 529 || status >= 500) return new Error('O Claude está sobrecarregado. Tenta outra vez daqui a um minuto.');
  return new Error('Erro da API (' + status + '): ' + msg);
}
async function pedirClaude(n, evitarNomes) {
  const modelo = D.cfg.modelo || 'claude-opus-5-5';
  const p = L.pedidoClaude(D.cfg, n, evitarNomes);
  const corpo = {
    model: modelo, max_tokens: 32000, stream: true, system: p.sistema,
    messages: [{ role: 'user', content: p.texto }],
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: L.ESQUEMA } },
  };
  const cab = { 'content-type': 'application/json', 'x-api-key': localStorage.getItem(GUARDA_CHAVE), 'anthropic-version': '2026-10-21',
    'anthropic-dangerous-direct-browser-access': 'true' };
  if (modelo !== 'claude-haiku-5-5') { corpo.fallbacks = 'default'; cab['anthropic-beta'] = 'server-side-fallback-2026-07-01'; }
  espera('A pedir ' + n + (n === 1 ? ' receita' : ' receitas') + ' ao Claude…', 'Pode demorar um ou dois minutos.');
  try {
    let r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: cab, body: JSON.stringify(corpo) });
    if (r.status === 400 && corpo.fallbacks) {
      const t = await r.text();
      if (!/fallback|beta/i.test(t)) throw erroApi(400, t);
      delete corpo.fallbacks; delete cab['anthropic-beta'];
      r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: cab, body: JSON.stringify(corpo) });
    }
    if (!r.ok) throw erroApi(r.status, await r.text());
    const leitor = r.body.getReader(), dec = new TextDecoder();
    let buf = '', texto = '', fim = null;
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let k;
      while ((k = buf.indexOf('\n\n')) >= 0) {
        const ev = buf.slice(0, k); buf = buf.slice(k + 2);
        const dados = ev.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join('');
        if (!dados) continue;
        let j; try { j = JSON.parse(dados); } catch (e) { continue; }
        if (j.type === 'message_start') texto = '';
        else if (j.type === 'content_block_delta' && j.delta && j.delta.type === 'text_delta') {
          texto += j.delta.text;
          const feitas = (texto.match(/"passos"/g) || []).length;
          $('#esperaTexto').textContent = 'A escrever… ' + Math.min(feitas, n) + ' de ' + n;
        } else if (j.type === 'message_delta' && j.delta && j.delta.stop_reason) fim = j.delta.stop_reason;
        else if (j.type === 'error') throw new Error('Erro do Claude: ' + (j.error && j.error.message));
      }
    }
    if (fim === 'refusal') throw new Error('O Claude recusou o pedido. Experimenta mudar o pedido extra.');
    if (fim === 'max_tokens') throw new Error('A resposta ficou cortada. Pede menos refeições de cada vez.');
    const receitas = L.converterClaude(L.extrairJson(texto), D.catalogo, BASE);
    espera(false);
    return receitas;
  } catch (e) {
    espera(false);
    if (e instanceof TypeError) throw new Error('Sem ligação ao Claude. Verifica a internet.');
    throw e;
  }
}

// ---------- Ingredientes ----------
function ingredientes() { return L.agregar(D.plano, D.cfg); }
function marcado(ing) { return ing.chave in D.escolha ? D.escolha[ing.chave] : !ing.basico; }
function renderIngredientes() {
  if (!D.plano.length) return '<div class="vazio">🥕<br>Ainda não há refeições.<br><br><button class="principal" data-acao="ir" data-v="refeicoes">Gerar refeições</button></div>';
  const ings = ingredientes();
  const n = ings.filter(marcado).length;
  let h = '<h2>Ingredientes para ' + D.plano.length + ' refeições</h2><p class="meta" style="margin:0 4px 10px">Para ' + esc(pessoasTexto(D.cfg)) +
    '. Escolhe o que queres pôr na lista (tira o que já tens em casa).</p>';
  h += '<div class="acoes" style="margin:0 0 10px"><button class="pequeno" data-acao="marcarTudo">Marcar tudo</button><button class="pequeno" data-acao="desmarcarTudo">Desmarcar tudo</button></div>';
  const linha = ing => {
    const ja = L.naLista(D.lista, ing.nome);
    return '<label class="item"><input type="checkbox" data-acao="escolher" data-k="' + esc(ing.chave) + '"' + (marcado(ing) ? ' checked' : '') + '><span class="txt">' +
      esc(ing.nome) + (ja ? ' <span class="chip">na lista</span>' : '') + '<small>' + esc(ing.refeicoes.join(' · ')) + '</small></span><span class="qtd">' + esc(ing.qtd || 'q.b.') + '</span></label>';
  };
  const normais = ings.filter(i => !i.basico), basicos = ings.filter(i => i.basico);
  const grupos = L.porSeccao(normais.map(i => Object.assign({}, i, { seccao: i.seccao })));
  h += '<div class="cartao grupo">' + grupos.map(g => '<h4>' + g.seccao.icone + ' ' + esc(g.seccao.nome) + '</h4>' +
    g.itens.map(it => linha(normais.find(x => x.chave === it.chave))).join('')).join('') + '</div>';
  if (basicos.length) h += '<h3>🧂 Básicos (normalmente já tens em casa)</h3><div class="cartao grupo">' + basicos.map(linha).join('') + '</div>';
  h += '<div class="rodape"><button class="principal" data-acao="porNaLista"' + (n ? '' : ' disabled') + '>🛒 Pôr ' + n + (n === 1 ? ' produto' : ' produtos') + ' na lista</button></div>';
  return h;
}
function porNaLista() {
  const escolhidos = ingredientes().filter(marcado);
  D.lista = L.juntarLista(D.lista, escolhidos.map(i => ({ nome: i.nome, seccao: i.seccao, qtd: i.qtd, origem: 'refeicoes' })));
  guardar();
  toast(escolhidos.length + ' produtos na lista. Agora escolhe o resto no supermercado.');
  ir('super');
}

// ---------- Supermercado ----------
function renderSuper() {
  let h = '<h2>Supermercado</h2><p class="meta" style="margin:0 4px 10px">Toca no que precisas para a casa: vai para a lista. Toca outra vez para tirar.</p>';
  h += '<div class="linha" style="margin-bottom:10px"><input id="filtroSuper" type="search" placeholder="🔎 Procurar" value="' + esc(filtroSuper) + '">' +
    '<button data-acao="editarSuper" class="' + (editarSuper ? 'principal' : '') + '">' + (editarSuper ? '✔ Feito' : '✏️ Editar') + '</button></div>';
  const fil = L.normalizar(filtroSuper);
  window.SECCOES.forEach(s => {
    const itens = D.catalogo.filter(x => x.seccao === s.id && (!fil || L.normalizar(x.nome).includes(fil)))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
    if (fil && !itens.length) return;
    const naL = itens.filter(x => L.naLista(D.lista, x.nome)).length;
    h += '<details class="cartao" data-det="s-' + s.id + '"' + aberto('s-' + s.id, true) + '><summary>' + s.icone + ' ' + esc(s.nome) + (naL ? ' <span class="chip">' + naL + ' na lista</span>' : '') + '</summary><div class="produtos">';
    h += itens.map(x => {
      const on = L.naLista(D.lista, x.nome);
      return editarSuper
        ? '<button data-acao="apagarProduto" data-id="' + x.id + '">' + esc(x.nome) + '<span class="apagar">✕</span></button>'
        : '<button data-acao="produto" data-id="' + x.id + '" class="' + (on ? 'on' : '') + '">' + (on ? '✓ ' : '') + esc(x.nome) + '</button>';
    }).join('') || '<span class="meta">Sem produtos.</span>';
    h += '</div>';
    if (editarSuper) h += '<div class="linha" style="margin-top:8px"><input data-novo="' + s.id + '" placeholder="Novo produto"><button data-acao="novoProduto" data-s="' + s.id + '">Juntar</button></div>';
    h += '</details>';
  });
  const falta = D.lista.filter(x => !x.comprado).length;
  h += '<div class="rodape"><button class="principal" data-acao="ir" data-v="lista">Ver lista (' + falta + ') →</button></div>';
  return h;
}

// ---------- Lista ----------
function renderLista() {
  const falta = D.lista.filter(x => !x.comprado).length, feitos = D.lista.length - falta;
  let h = '<h2>Lista de compras</h2>';
  h += '<div class="linha" style="margin-bottom:8px"><input id="novoItem" placeholder="Juntar produto (ex.: pilhas)"><button class="principal" data-acao="novoItem">+</button></div>';
  if (!D.lista.length) return h + '<div class="vazio">🛒<br>A lista está vazia.<br>Junta os ingredientes das refeições e o que precisas do supermercado.</div>';
  h += '<p class="meta" style="margin:4px 4px 8px">' + falta + (falta === 1 ? ' por comprar' : ' por comprar') + (feitos ? ' · ' + feitos + ' no carrinho' : '') + '</p>';
  h += '<div class="acoes" style="margin:0 0 10px"><button class="pequeno" data-acao="partilhar">📤 Partilhar</button><button class="pequeno" data-acao="copiarLista">📋 Copiar</button>' +
    '<a class="botao pequeno" href="' + AUCHAN + '" target="_blank" rel="noopener">🛍️ Auchan</a>' +
    (feitos ? '<button class="pequeno" data-acao="limparFeitos">🧹 Tirar ' + feitos + ' do carrinho</button>' : '') +
    '<button class="pequeno perigo" data-acao="esvaziar">🗑️ Esvaziar</button></div>';
  L.porSeccao(D.lista).forEach(g => {
    const itens = g.itens.filter(x => !x.comprado).concat(g.itens.filter(x => x.comprado));
    h += '<div class="cartao grupo"><h4>' + g.seccao.icone + ' ' + esc(g.seccao.nome) + '</h4>' + itens.map(x =>
      '<div class="item' + (x.comprado ? ' feito' : '') + '"><input type="checkbox" data-acao="comprado" data-id="' + x.id + '"' + (x.comprado ? ' checked' : '') +
      ' aria-label="Comprado"><span class="txt" data-acao="editarItem" data-id="' + x.id + '">' + esc(x.nome) +
      (x.origem === 'refeicoes' ? ' <span class="chip">🍽️</span>' : '') + '</span><span class="qtd" data-acao="editarItem" data-id="' + x.id + '">' + esc(x.qtd) + '</span>' +
      '<a href="' + AUCHAN_PESQUISA + encodeURIComponent(x.nome) + '" target="_blank" rel="noopener" aria-label="Procurar no Auchan">🔎</a>' +
      '<button class="x" data-acao="tirarItem" data-id="' + x.id + '" aria-label="Tirar">✕</button></div>').join('') + '</div>';
  });
  return h;
}

// ---------- Ações ----------
const acoes = {
  mais(b) { const c = b.dataset.campo; D.cfg[c] = Math.min(+b.dataset.max, D.cfg[c] + 1); guardar(); render(); },
  menos(b) { const c = b.dataset.campo; D.cfg[c] = Math.max(+b.dataset.min, D.cfg[c] - 1); guardar(); render(); },
  utensilio(b) {
    const u = b.dataset.id, s = new Set(D.cfg.utensilios);
    s.has(u) ? s.delete(u) : s.add(u); D.cfg.utensilios = L.UTENSILIOS.map(x => x.id).filter(x => s.has(x)); guardar(); render();
  },
  porExcluir(b) { D.cfg.excluir.push(b.dataset.v); guardar(); render(); },
  tirarExcluir(b) { D.cfg.excluir.splice(+b.dataset.i, 1); guardar(); render(); },
  addExcluir() {
    const v = $('#novoExcluir').value.trim();
    if (!v) return;
    v.split(',').map(x => x.trim()).filter(Boolean).forEach(x => { if (!D.cfg.excluir.some(y => L.normalizar(y) === L.normalizar(x))) D.cfg.excluir.push(x); });
    guardar(); render();
  },
  modo(b) { D.cfg.modo = b.dataset.v; guardar(); render(); },
  gerar() { gerar(); },
  async copiarPedido() {
    const n = Math.max(1, D.cfg.refeicoes - D.plano.filter(p => p.fixa).length);
    const ok = await copiar(L.pedidoParaCopiar(D.cfg, n, D.plano.map(p => p.receita.nome)));
    toast(ok ? 'Pedido copiado. Cola-o no Claude e depois copia a resposta.' : 'Não consegui copiar.');
  },
  colar() { $('#txtColar').value = ''; $('#dlgColar').showModal(); },
  abrir(b) { const i = +b.dataset.i; abertas.has(i) ? abertas.delete(i) : abertas.add(i); render(); },
  fixar(b) { const p = D.plano[+b.dataset.i]; p.fixa = !p.fixa; guardar(); render(); },
  trocar(b) { trocar(+b.dataset.i); },
  remover(b) {
    const i = +b.dataset.i; D.plano.splice(i, 1);
    const novas = new Set(); abertas.forEach(k => { if (k < i) novas.add(k); else if (k > i) novas.add(k - 1); });
    abertas.clear(); novas.forEach(k => abertas.add(k)); guardar(); render();
  },
  ir(b) { ir(b.dataset.v); },
  escolher(b) { D.escolha[b.dataset.k] = b.checked; guardar(); render(); },
  marcarTudo() { ingredientes().forEach(i => { D.escolha[i.chave] = true; }); guardar(); render(); },
  desmarcarTudo() { ingredientes().forEach(i => { D.escolha[i.chave] = false; }); guardar(); render(); },
  porNaLista() { porNaLista(); },
  editarSuper() { editarSuper = !editarSuper; render(); },
  produto(b) {
    const x = D.catalogo.find(p => p.id === b.dataset.id);
    if (!x) return;
    if (L.naLista(D.lista, x.nome)) D.lista = D.lista.filter(y => L.chave(y.nome) !== L.chave(x.nome));
    else D.lista = L.juntarLista(D.lista, [{ nome: x.nome, seccao: x.seccao, origem: 'casa' }]);
    guardar(); render();
  },
  apagarProduto(b) {
    const x = D.catalogo.find(p => p.id === b.dataset.id);
    if (x && confirm('Tirar "' + x.nome + '" do supermercado?')) { D.catalogo = D.catalogo.filter(p => p !== x); guardar(); render(); }
  },
  novoProduto(b) {
    const inp = document.querySelector('input[data-novo="' + b.dataset.s + '"]'), nome = inp.value.trim();
    if (!nome) return;
    if (D.catalogo.some(p => L.chave(p.nome) === L.chave(nome))) { toast('Já existe.'); return; }
    D.catalogo.push({ id: L.idNovo(), nome, seccao: b.dataset.s }); guardar(); render();
    const novo = document.querySelector('input[data-novo="' + b.dataset.s + '"]'); if (novo) novo.focus();
  },
  novoItem() {
    const inp = $('#novoItem'), nome = inp.value.trim();
    if (!nome) return;
    D.lista = L.juntarLista(D.lista, [{ nome, seccao: L.adivinharSeccao(nome, D.catalogo, BASE), origem: 'manual' }]);
    guardar(); render(); $('#novoItem').focus();
  },
  comprado(b) { const x = D.lista.find(y => y.id === b.dataset.id); if (x) { x.comprado = b.checked; guardar(); render(); } },
  tirarItem(b) { D.lista = D.lista.filter(y => y.id !== b.dataset.id); guardar(); render(); },
  editarItem(b) {
    const x = D.lista.find(y => y.id === b.dataset.id);
    if (!x) return;
    const q = prompt('Quantidade de "' + x.nome + '":', x.qtd || '');
    if (q === null) return;
    x.qtd = q.trim(); guardar(); render();
  },
  async partilhar() {
    const texto = L.textoLista(D.lista);
    if (navigator.share) { try { await navigator.share({ text: texto }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank');
  },
  async copiarLista() { toast(await copiar(L.textoLista(D.lista)) ? 'Lista copiada.' : 'Não consegui copiar.'); },
  limparFeitos() { D.lista = D.lista.filter(x => !x.comprado); guardar(); render(); },
  esvaziar() { if (confirm('Apagar a lista toda?')) { D.lista = []; guardar(); render(); } },
};

const conteudo = $('#conteudo');
conteudo.addEventListener('click', e => {
  const b = e.target.closest('[data-acao]');
  if (!b || b.tagName === 'INPUT') return;
  const f = acoes[b.dataset.acao];
  if (f) { e.preventDefault(); f(b); }
});
conteudo.addEventListener('change', e => {
  const b = e.target;
  if (b.tagName === 'INPUT' && b.type === 'checkbox' && acoes[b.dataset.acao]) acoes[b.dataset.acao](b);
  if (b.id === 'extra') { D.cfg.extra = b.value.trim(); guardar(); }
});
conteudo.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  const t = e.target;
  if (t.id === 'novoExcluir') acoes.addExcluir();
  else if (t.id === 'novoItem') acoes.novoItem();
  else if (t.dataset.novo) acoes.novoProduto({ dataset: { s: t.dataset.novo } });
  else return;
  e.preventDefault();
});
conteudo.addEventListener('input', e => {
  if (e.target.id !== 'filtroSuper') return;
  filtroSuper = e.target.value;
  const pos = e.target.selectionStart; render();
  const f = $('#filtroSuper'); f.focus(); f.setSelectionRange(pos, pos);
});
conteudo.addEventListener('toggle', e => { if (e.target.dataset && e.target.dataset.det) detalhes[e.target.dataset.det] = e.target.open; }, true);

// ---------- Diálogos ----------
$('#btColarCancelar').onclick = () => $('#dlgColar').close();
$('#btColarOk').onclick = () => {
  try {
    const novas = L.converterClaude(L.extrairJson($('#txtColar').value), D.catalogo, BASE);
    $('#dlgColar').close();
    aplicarNovas(novas);
    toast(novas.length + ' receitas novas.');
  } catch (e) { alert('Não consegui ler a resposta: ' + e.message); }
};
$('#btDef').onclick = () => {
  $('#chaveApi').value = localStorage.getItem(GUARDA_CHAVE) || '';
  $('#modelo').value = D.cfg.modelo || 'claude-opus-5-5';
  $('#versao').textContent = 'Compras ' + VERSAO + ' · ' + BASE.length + ' receitas na app · os dados ficam só neste telemóvel.';
  $('#dlgDef').showModal();
};
$('#btFecharDef').onclick = () => {
  const k = $('#chaveApi').value.trim();
  if (k) localStorage.setItem(GUARDA_CHAVE, k); else localStorage.removeItem(GUARDA_CHAVE);
  D.cfg.modelo = $('#modelo').value; guardar();
  $('#dlgDef').close(); render();
};
$('#btExportar').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(D, null, 1)], { type: 'application/json' }));
  a.download = 'compras-' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
$('#btImportar').onclick = () => $('#ficheiro').click();
$('#ficheiro').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!d || d.versao !== 1 || !Array.isArray(d.lista) || !Array.isArray(d.catalogo)) throw new Error('não é uma cópia da app Compras');
    if (!confirm('Substituir os dados atuais pela cópia?')) return;
    localStorage.setItem(GUARDA, JSON.stringify(d)); D = carregar(); abertas.clear(); $('#dlgDef').close(); render(); toast('Cópia restaurada.');
  } catch (err) { alert('Não consegui restaurar: ' + err.message); }
};
$('#btRepor').onclick = () => {
  let n = 0;
  catalogoInicial().forEach(p => { if (!D.catalogo.some(x => L.chave(x.nome) === L.chave(p.nome))) { D.catalogo.push(p); n++; } });
  guardar(); render(); toast(n ? n + ' produtos repostos.' : 'Já tens todos os produtos de origem.');
};
$('#btApagar').onclick = () => {
  if (!confirm('Apagar tudo (refeições, lista, produtos e chave)?')) return;
  localStorage.removeItem(GUARDA); localStorage.removeItem(GUARDA_CHAVE); D = dadosNovos(); abertas.clear(); $('#dlgDef').close(); render();
};

render();
