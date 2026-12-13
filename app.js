// Compras — interface. Dados só neste telemóvel (localStorage). Lógica em logica.js.
'use strict';
const VERSAO = '1.2.0';
const GUARDA = 'compras-v1', GUARDA_CHAVE = 'compras-chave-claude', GUARDA_GH = 'compras-github';
const L = window.Logica;
const BASE = window.RECEITAS.map(L.daBase);
const AUCHAN = 'https://www.auchan.pt/';
const AUCHAN_PESQUISA = 'https://www.auchan.pt/pt/pesquisa?q=';
const ICONE_TIPO = { carne: '🍗', peixe: '🐟', vegetariano: '🥦' };
const SUGESTOES_EXCLUIR = ['carne', 'peixe', 'pescada', 'porco', 'marisco', 'cogumelos', 'picante', 'lacticínios'];

// Funcionalidades que se podem desligar nas definições (desligada = escondida e sem efeito; os dados ficam guardados).
const FUNCOES = [
  { id: 'favoritas', nome: '⭐ Favoritas e "não voltar a sugerir"', desc: 'As favoritas saem mais vezes; as marcadas com 👎 nunca mais aparecem.' },
  { id: 'despensa', nome: '🏠 "Tenho sempre em casa"', desc: 'O que há sempre em casa fica desmarcado nos ingredientes.' },
  { id: 'embalagens', nome: '📦 Quantidades em embalagens', desc: 'Ex.: "1 pacote de 1 l" em vez de "340 ml".' },
  { id: 'dias', nome: '📅 Plano por dias', desc: 'Dias com data, almoço e jantar, quem come em cada refeição e sobras para outra (ex.: marmita).' },
  { id: 'bebeIdade', nome: '🍼 Bebé com idade em meses', desc: 'Porção e notas certas para a idade do bebé.' },
  { id: 'minhas', nome: '📒 As nossas receitas', desc: 'Receitas da família, que entram nas sugestões.' },
  { id: 'modoCompras', nome: '🛍️ Modo compras', desc: 'Ecrã sempre ligado, letra grande e secções pela ordem do supermercado.' },
  { id: 'habituais', nome: '🔁 Compras habituais', desc: 'Os mais comprados primeiro e "o mesmo da última vez".' },
  { id: 'partilhada', nome: '🔄 Lista partilhada', desc: 'A mesma lista em vários telemóveis (repositório privado do GitHub).' },
  { id: 'precos', nome: '💶 Preço estimado', desc: 'Preço de cada produto (escrito por ti) e total da lista.' },
];

function catalogoInicial() {
  const r = [];
  Object.entries(window.CATALOGO).forEach(([s, itens]) => itens.forEach(nome => r.push({ id: L.idNovo(), nome, seccao: s })));
  return r;
}
function dadosNovos() {
  return {
    versao: 1,
    cfg: { refeicoes: 7, adultos: 2, criancas: 1, bebes: 1, utensilios: ['fogao', 'forno', 'microondas'], excluir: [],
      modo: 'app', extra: '', modelo: 'claude-opus-5-5', funcoes: {}, inicio: L.hojeIso(), nDias: 7, horas: ['jantar'],
      bebeMeses: 9, ordem: [] },
    plano: [], semana: {}, escolha: {}, recentes: [], catalogo: catalogoInicial(), lista: [],
    favoritas: [], bloqueadas: [], despensa: [], minhas: [], historico: {}, ultimaCompra: [], precos: {},
  };
}
function carregar() {
  try {
    const d = JSON.parse(localStorage.getItem(GUARDA));
    if (d && d.versao === 1) {
      const n = dadosNovos(); d.cfg = Object.assign(n.cfg, d.cfg);
      const r = Object.assign(n, d);
      // recentes antigos eram só ids ou nomes
      r.recentes = r.recentes.map(x => typeof x === 'string' ? { id: x, nome: (BASE.find(b => b.id === x) || { nome: x }).nome } : x);
      r.lista = L.limparApagados(r.lista, 14);
      return r;
    }
  } catch (e) { /* dados estragados: começa de novo */ }
  return dadosNovos();
}
let D = carregar();
function guardar() { localStorage.setItem(GUARDA, JSON.stringify(D)); }
const on = id => !D.cfg.funcoes || D.cfg.funcoes[id] !== false;

let separador = sessionStorage.getItem('compras-sep') || 'refeicoes';
const abertas = new Set();   // ids das receitas abertas no plano
let editarSuper = false, filtroSuper = '', modoCompras = false, wakeLock = null, receitaEditada = null;
const detalhes = {};         // estado aberto/fechado das caixas que a pessoa mudou (id → bool)
const aberto = (id, omissao) => (id in detalhes ? detalhes[id] : omissao) ? ' open' : '';

const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.style.display = 'block';
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.style.display = 'none'; }, 2800);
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

// Configuração com as funcionalidades desligadas sem efeito.
function cfgEfetiva() { return Object.assign({}, D.cfg, { bebeMeses: on('bebeIdade') ? D.cfg.bebeMeses : null }); }
const ordemSeccoes = () => on('modoCompras') ? D.cfg.ordem : null;
// Plano por dias: vagas (dia + almoço/jantar) com as suas pessoas; cada refeição do plano tem a `vaga` onde está.
const porDias = () => on('dias');
const vagasPlano = () => L.organizar(cfgEfetiva(), D.semana);
const chavesCozinhar = vs => (vs || vagasPlano()).filter(v => v.modo === 'cozinhar').map(v => v.chave);
function arrumar(vs) { if (porDias()) D.plano = L.encaixar(D.plano, chavesCozinhar(vs)); }
const capacidade = () => porDias() ? chavesCozinhar().length : D.cfg.refeicoes;
const usadas = plano => porDias() ? L.encaixar(plano, chavesCozinhar()).filter(p => p.vaga).length : plano.length;
// Refeições para juntar os ingredientes: com o plano por dias, cada uma com as pessoas da sua vaga (e as sobras).
function paraAgregar() {
  if (!porDias()) return D.plano.map(p => ({ receita: p.receita }));
  const vs = vagasPlano(), m = new Map(vs.map(v => [v.chave, v]));
  return L.encaixar(D.plano, chavesCozinhar(vs)).filter(p => p.vaga).map(p => ({ receita: p.receita, fator: L.fatorPorcoes(m.get(p.vaga).porcoes) }));
}

// ---------- Navegação ----------
function ir(sep) {
  separador = sep; sessionStorage.setItem('compras-sep', sep); modoCompras = false; largarEcra();
  render(); window.scrollTo(0, 0);
}
$('#nav').addEventListener('click', e => { const b = e.target.closest('button[data-sep]'); if (b) ir(b.dataset.sep); });

function render() {
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('ativa', b.dataset.sep === separador));
  const falta = L.visiveis(D.lista).filter(x => !x.comprado).length;
  const bl = document.querySelector('#nav button[data-sep="lista"]');
  bl.innerHTML = '<b>🛒</b>Lista' + (falta ? '<span class="badge">' + falta + '</span>' : '');
  document.body.classList.toggle('compras', modoCompras);
  const f = modoCompras ? renderModoCompras : { refeicoes: renderRefeicoes, ingredientes: renderIngredientes, super: renderSuper, lista: renderLista }[separador] || renderRefeicoes;
  $('#conteudo').innerHTML = f();
}
// Volta a desenhar sem estragar o que a pessoa está a escrever.
function renderSeLivre() { const a = document.activeElement; if (!a || !/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || !$('#conteudo').contains(a)) render(); }

// ---------- Refeições ----------
function pessoasTexto(c, semIdade) {
  const p = [];
  if (c.adultos) p.push(c.adultos + (c.adultos === 1 ? ' adulto' : ' adultos'));
  if (c.criancas) p.push(c.criancas + (c.criancas === 1 ? ' criança' : ' crianças'));
  if (c.bebes) p.push(c.bebes + (c.bebes === 1 ? ' bebé' : ' bebés') + (on('bebeIdade') && !semIdade ? ' (' + D.cfg.bebeMeses + ' m)' : ''));
  return p.join(', ') || 'ninguém';
}
function contador(campo, nome, min, max) {
  return '<div class="contador"><span>' + nome + '</span><div><button data-acao="menos" data-campo="' + campo + '" data-min="' + min + '">−</button><b>' +
    D.cfg[campo] + '</b><button data-acao="mais" data-campo="' + campo + '" data-max="' + max + '">+</button></div></div>';
}
function nomesUtensilios(r) {
  return (r.utensilios || []).map(x => x.split('|').map(u => (L.UTENSILIOS.find(t => t.id === u) || { nome: u }).nome).join(' ou ')).join(', ');
}
const eFavorita = r => D.favoritas.some(f => L.identidade(f) === L.identidade(r));

function renderRefeicoes() {
  const c = D.cfg, temPlano = D.plano.length > 0, cap = capacidade(), dias = porDias();
  const datas = dias ? L.diasPlano(c.inicio, c.nDias) : [];
  let h = '<details class="cartao" data-det="prefs"' + aberto('prefs', !temPlano) + '><summary>⚙️ Preferências · ' +
    (dias && datas.length ? L.dataCurta(datas[0]) + ' a ' + L.dataCurta(datas[datas.length - 1]) + ' · ' : '') + cap + ' refeições' +
    (dias ? '' : ' · ' + esc(pessoasTexto(c))) + '</summary>';
  if (dias) {
    h += '<label for="inicio">Primeiro dia</label><div class="linha"><input type="date" id="inicio" value="' + esc(c.inicio) + '">' +
      '<button data-acao="inicioHoje">Hoje</button></div>';
    h += '<div class="contadores">' + contador('nDias', 'Dias', 1, 14) + '</div>';
    h += '<label>Cozinhar, por omissão, ao</label><div class="escolhas">' + L.HORAS.map(x =>
      '<button data-acao="hora" data-id="' + x.id + '" class="' + (c.horas.includes(x.id) ? 'on' : '') + '">' + x.nome + '</button>').join('') + '</div>';
    h += '<label>A família (quem come, por omissão)</label>';
  }
  h += '<div class="contadores">' + (dias ? '' : contador('refeicoes', 'Refeições', 1, 14)) + contador('adultos', 'Adultos', 1, 8) +
    contador('criancas', 'Criança (3 anos)', 0, 4) + contador('bebes', 'Bebé', 0, 3) +
    (on('bebeIdade') && c.bebes ? contador('bebeMeses', 'Idade do bebé (meses)', 0, 36) : '') + '</div>';
  if (on('bebeIdade') && c.bebes && c.bebeMeses < 6) h += '<p class="meta">Até aos 6 meses o bebé só bebe leite: não conta nas porções.</p>';
  if (dias) h += '<p class="meta" style="margin-top:8px">Em cada refeição podes mudar quem come e pôr sobras para outra (toca no ✏️).</p>';
  h += '<label>Utensílios que tens</label><div class="escolhas">' + L.UTENSILIOS.map(u =>
    '<button data-acao="utensilio" data-id="' + u.id + '" class="' + (c.utensilios.includes(u.id) ? 'on' : '') + '">' + esc(u.nome) + '</button>').join('') + '</div>';
  h += '<label>Não usar nas receitas</label><div class="escolhas">' + c.excluir.map((x, i) =>
    '<button class="excluido" data-acao="tirarExcluir" data-i="' + i + '">' + esc(x) + ' ✕</button>').join('') +
    SUGESTOES_EXCLUIR.filter(s => !c.excluir.some(x => L.normalizar(x) === L.normalizar(s))).map(s =>
      '<button data-acao="porExcluir" data-v="' + esc(s) + '">+ ' + esc(s) + '</button>').join('') + '</div>';
  h += '<div class="linha" style="margin-top:8px"><input id="novoExcluir" placeholder="Outro (ex.: atum, natas)"><button data-acao="addExcluir">Juntar</button></div>';
  h += '<label>Receitas</label><div class="segmento"><button data-acao="modo" data-v="app" class="' + (c.modo === 'app' ? 'on' : '') +
    '">📗 Da app (' + poolLocal().length + ')</button><button data-acao="modo" data-v="claude" class="' + (c.modo === 'claude' ? 'on' : '') + '">✨ Novas com o Claude</button></div>';
  if (c.modo === 'claude') {
    h += '<label for="extra">Pedido extra (opcional)</label><input id="extra" value="' + esc(c.extra) + '" placeholder="ex.: uma sopa, usar abóbora, nada de forno ao domingo">';
    if (!temChave()) h += '<p class="meta" style="margin-top:10px">Sem chave da API: copia o pedido, cola-o na app do Claude e depois cola aqui a resposta. ' +
      '(Ou põe a chave nas ⚙️ Definições.)</p><div class="acoes"><button data-acao="copiarPedido">📋 Copiar pedido</button>' +
      '<a class="botao" href="https://claude.ai/new" target="_blank" rel="noopener">Abrir o Claude</a><button data-acao="colar">📥 Colar resposta</button></div>';
  }
  h += '<p class="meta" style="margin-top:10px">Receitas económicas e simples, com notas para a criança e o bebé. Quantidades para ' +
    (dias ? 'quem come em cada refeição (com as sobras)' : esc(pessoasTexto(c))) + '.</p></details>';

  const fixas = D.plano.filter(p => p.fixa).length;
  const rotulo = !temPlano ? '✨ Gerar ' + cap + ' refeições' : fixas ? '✨ Gerar novas (fica' + (fixas > 1 ? 'm as ' + fixas : ' a') + ' fixa' + (fixas > 1 ? 's' : '') + ')' : '✨ Gerar outras refeições';
  const semGerar = c.modo === 'claude' && !temChave();
  if (!semGerar && cap > 0) h += '<button class="principal grande" data-acao="gerar">' + rotulo + '</button>';
  if (dias && !cap) h += '<p class="aviso">Não há refeições a cozinhar: toca no ✏️ de uma refeição e escolhe "Cozinhar".</p>';

  if (dias) h += renderDias(semGerar);
  else if (!temPlano) {
    h += '<div class="vazio">🍽️<br>Escolhe as preferências e carrega em <b>Gerar</b>.<br>Depois vê os ingredientes e põe na lista o que precisas.</div>';
    return h + renderGuardadas();
  } else D.plano.forEach((p, i) => { h += cartaoReceita(i, { pessoas: c, fator: L.fator(cfgEfetiva()), semGerar, num: true }); });
  const faltam = cap - usadas(D.plano);
  if (faltam > 0 && temPlano && !semGerar) h += '<button class="grande" data-acao="completar">＋ Gerar as que faltam (' + faltam + ')</button>';
  if (!dias && faltam < 0) h += '<p class="aviso">O plano tem mais refeições (' + D.plano.length + ') do que as ' + cap + ' escolhidas.</p>';
  if (temPlano) h += '<div class="rodape"><button class="principal" data-acao="ir" data-v="ingredientes">Ver ingredientes →</button></div>';
  return h + renderGuardadas();
}

// Uma receita do plano. `o.pessoas`: quem come (com as sobras); `o.fator`: fator das quantidades; `o.sobras`: texto das sobras.
function cartaoReceita(i, o) {
  const p = D.plano[i], r = p.receita, aberta = abertas.has(r.id), uts = nomesUtensilios(r), c = o.pessoas;
  let h = '<div class="' + (o.num ? 'cartao ' : '') + 'refeicao' + (p.fixa ? ' fixa' : '') + '"><div class="topo">' + (o.num ? '<span class="num">' + (i + 1) + '</span>' : '') +
    '<div><div class="nome">' + (on('favoritas') && eFavorita(r) ? '⭐ ' : '') + esc(r.nome) + '</div><div class="meta">' +
    '⏱ ' + r.tempo + ' min · ' + (ICONE_TIPO[r.tipo] || '') + ' ' + esc(r.tipo) + (uts ? ' · ' + esc(uts) : '') +
    (r.origem === 'claude' ? ' <span class="chip">✨ Claude</span>' : r.origem === 'minha' ? ' <span class="chip">📒 nossa</span>' : '') + '</div></div></div>';
  h += '<div class="acoes"><button class="pequeno" data-acao="abrir" data-i="' + i + '">' + (aberta ? '📕 Fechar' : '📖 Receita') + '</button>' +
    '<button class="pequeno" data-acao="fixar" data-i="' + i + '">' + (p.fixa ? '📌 Fixa' : '📍 Fixar') + '</button>' +
    (o.semGerar ? '' : '<button class="pequeno" data-acao="trocar" data-i="' + i + '">🔄 Trocar</button>') +
    (on('favoritas') ? '<button class="pequeno ic" data-acao="favorita" data-i="' + i + '" title="Favorita">' + (eFavorita(r) ? '⭐' : '☆') + '</button>' +
      '<button class="pequeno ic" data-acao="bloquear" data-i="' + i + '" title="Não voltar a sugerir">👎</button>' : '') +
    '<button class="pequeno ic" data-acao="remover" data-i="' + i + '" title="Tirar">✕</button></div>';
  if (aberta) {
    h += '<div class="receita"><h3>Ingredientes <span class="meta" style="display:inline">(' + esc(pessoasTexto(c, true)) + (o.sobras ? ', com ' + esc(o.sobras) : '') + ')</span></h3><ul>' +
      r.ingredientes.map(ing => '<li>' + esc(L.ingredienteTexto(ing, o.fator)) + '</li>').join('') + '</ul><h3>Preparação</h3><ol>' +
      r.passos.map(s => '<li>' + esc(s) + '</li>').join('') + '</ol>';
    if ((c.criancas || c.bebes) && r.nota) h += '<div class="nota">👶 ' + esc(r.nota) + '</div>';
    if (c.bebes) h += '<div class="nota">🍼 ' + esc(L.notaBebe(cfgEfetiva().bebeMeses)) + '</div>';
    if (o.sobras) h += '<div class="nota">🍲 Guarda ' + esc(o.sobras) + ' antes de servir.</div>';
    h += '</div>';
  }
  return h + '</div>';
}

// Plano por dias: um cartão por dia, com o almoço e o jantar.
function renderDias(semGerar) {
  const vs = vagasPlano(); arrumar(vs);
  const m = new Map(vs.map(v => [v.chave, v])), porVaga = new Map();
  D.plano.forEach((p, i) => { if (p.vaga) porVaga.set(p.vaga, i); });
  const hoje = L.hojeIso(), amanha = L.diasPlano(hoje, 2)[1], receitaDe = k => porVaga.has(k) ? D.plano[porVaga.get(k)].receita.nome : '';
  const sobrasTexto = v => v.sobrasPara.length ? 'sobras para ' + v.sobrasPara.map(k => m.get(k).nome + ' (' + pessoasTexto(m.get(k), true) + ')').join(' e ') : '';
  let h = '';
  L.diasPlano(D.cfg.inicio, D.cfg.nDias).forEach(data => {
    h += '<div class="cartao dia"><div class="dia-tit">' + L.DIAS_LONGOS[L.diaSemana(data)] + ', ' + L.dataCurta(data) +
      (data === hoje ? ' <span class="chip">hoje</span>' : data === amanha ? ' <span class="chip">amanhã</span>' : '') + '</div>';
    vs.filter(v => v.data === data).forEach(v => {
      const hora = L.HORAS.find(x => x.id === v.hora).nome;
      let resumo;
      if (v.modo === 'nada') resumo = '<span class="meta">Não planeado</span>';
      else if (v.modo === 'sobras') resumo = v.deValido ? '🍲 Sobras de ' + esc(m.get(v.de).nome) + (receitaDe(v.de) ? ': <b>' + esc(receitaDe(v.de)) + '</b>' : '') +
        '<small>' + esc(pessoasTexto(v, true)) + '</small>' : '<span class="erro">⚠️ Sobras de quê? Toca para escolher.</span>';
      else resumo = esc(pessoasTexto(v, true)) + (v.sobrasPara.length ? '<small>＋ ' + esc(sobrasTexto(v)) + '</small>' : '');
      h += '<div class="vaga ' + v.modo + '"><button class="vaga-topo" data-acao="vaga" data-k="' + esc(v.chave) + '"><b>' + hora + '</b><span class="txt">' + resumo +
        '</span><span class="editar">✏️</span></button>';
      if (v.modo === 'cozinhar') {
        if (porVaga.has(v.chave)) h += cartaoReceita(porVaga.get(v.chave), { pessoas: v.total, fator: L.fatorPorcoes(v.porcoes), semGerar, sobras: sobrasTexto(v) });
        else h += '<div class="sem-receita"><span class="meta">Ainda sem receita</span>' + (semGerar ? '' : '<button class="pequeno" data-acao="gerarVaga" data-k="' + esc(v.chave) + '">✨ Gerar</button>') + '</div>';
      }
      h += '</div>';
    });
    h += '</div>';
  });
  const soltas = D.plano.map((p, i) => i).filter(i => !D.plano[i].vaga);
  if (soltas.length) h += '<div class="cartao"><h3>Sem dia</h3><p class="meta">Não há refeição a cozinhar livre para estas receitas: não entram nos ingredientes. ' +
    'Muda uma refeição para "Cozinhar" ou tira-as.</p>' + soltas.map(i => cartaoReceita(i, { pessoas: D.cfg, fator: L.fator(cfgEfetiva()), semGerar })).join('') + '</div>';
  return h;
}

// Favoritas, bloqueadas e receitas da família (no fim do separador das refeições).
function renderGuardadas() {
  let h = '';
  const linhaReceita = (r, extra) => '<div class="item"><span class="txt">' + esc(r.nome) + '<small>⏱ ' + r.tempo + ' min · ' + esc(r.tipo) + '</small></span>' +
    '<button class="pequeno" data-acao="porNoPlano" data-id="' + esc(r.id) + '">＋ Plano</button>' + extra + '</div>';
  if (on('favoritas') && (D.favoritas.length || D.bloqueadas.length)) {
    h += '<details class="cartao" data-det="favoritas"' + aberto('favoritas', false) + '><summary>⭐ Favoritas (' + D.favoritas.length + ')</summary>';
    h += D.favoritas.map(r => linhaReceita(r, '<button class="x" data-acao="tirarFavorita" data-id="' + esc(L.identidade(r)) + '" aria-label="Tirar das favoritas">✕</button>')).join('') ||
      '<p class="meta">Marca refeições com ☆ para as guardar aqui.</p>';
    if (D.bloqueadas.length) h += '<h3>👎 Não sugerir</h3>' + D.bloqueadas.map(b => '<div class="item"><span class="txt">' + esc(b.nome) +
      '</span><button class="pequeno" data-acao="desbloquear" data-id="' + esc(b.id) + '">Voltar a sugerir</button></div>').join('');
    h += '</details>';
  }
  if (on('minhas')) {
    h += '<details class="cartao" data-det="minhas"' + aberto('minhas', false) + '><summary>📒 As nossas receitas (' + D.minhas.length + ')</summary>';
    h += D.minhas.map(r => linhaReceita(r, '<button class="x" data-acao="editarMinha" data-id="' + esc(r.id) + '" aria-label="Editar">✏️</button>')).join('') ||
      '<p class="meta">Junta as receitas da família: entram nas sugestões como as outras.</p>';
    h += '<button data-acao="novaMinha" style="margin-top:8px">＋ Nova receita</button></details>';
  }
  return h;
}

// Receitas para gerar sem o Claude: as da app, as nossas e as favoritas vindas do Claude.
function poolLocal() {
  const r = BASE.slice(), vistas = new Set(r.map(L.identidade));
  const juntar = x => { const k = L.identidade(x); if (!vistas.has(k)) { vistas.add(k); r.push(x); } };
  if (on('minhas')) D.minhas.forEach(juntar);
  if (on('favoritas')) D.favoritas.forEach(juntar);
  return r;
}
function lembrar(receitas) { D.recentes = D.recentes.concat(receitas.map(r => ({ id: r.id, nome: r.nome }))).slice(-40); }
function opcGostos() {
  const o = on('favoritas') ? { gostamos: D.favoritas.map(r => r.nome).slice(-15), nunca: D.bloqueadas.map(b => b.nome).slice(-30) } : {};
  if (porDias()) o.sobras = vagasPlano().some(v => v.modo === 'sobras' && v.deValido);
  return o;
}
async function novasReceitas(n, excetoIds) {
  const nomesPlano = D.plano.map(p => p.receita.nome);
  if (D.cfg.modo === 'claude') {
    const nomes = Array.from(new Set(nomesPlano.concat(D.recentes.map(x => x.nome)))).slice(-30);
    return await pedirClaude(n, nomes);
  }
  const g = L.gerarLocal(poolLocal(), cfgEfetiva(), { n, fixas: excetoIds, evitar: D.recentes.map(x => x.id),
    favoritas: on('favoritas') ? D.favoritas.map(L.identidade) : [], bloqueadas: on('favoritas') ? D.bloqueadas.map(b => b.id) : [] });
  if (g.receitas.length < n) toast(g.possiveis ? 'Só há ' + g.receitas.length + ' receitas com estas regras.' : 'Nenhuma receita da app serve: tira exclusões ou junta utensílios.');
  return g.receitas;
}
// Substitui as refeições não fixas pelas novas, mantendo as fixas no seu lugar (com o plano por dias, na sua vaga).
function aplicarNovas(novas) {
  let plano = [];
  if (porDias()) {
    const ch = chavesCozinhar(), fixas = L.encaixar(D.plano.filter(p => p.fixa), ch), ocupadas = new Set(fixas.map(p => p.vaga));
    plano = fixas;
    ch.forEach(k => { if (!ocupadas.has(k) && novas.length) plano.push({ receita: novas.shift(), fixa: false, vaga: k }); });
    plano = L.encaixar(plano, ch);
  } else {
    const cap = capacidade();
    D.plano.forEach(p => { if (p.fixa) plano.push(p); else if (novas.length && plano.length < cap) plano.push({ receita: novas.shift(), fixa: false }); });
    while (novas.length && plano.length < cap) plano.push({ receita: novas.shift(), fixa: false });
  }
  lembrar(plano.filter(p => !p.fixa).map(p => p.receita));
  D.plano = plano; D.escolha = {}; abertas.clear(); delete detalhes.prefs; guardar(); render();
}
async function gerar() {
  const fixas = D.plano.filter(p => p.fixa);
  const n = capacidade() - usadas(fixas);
  if (n <= 0) { toast('As refeições fixas já ocupam tudo. Tira a marca a alguma ou junta refeições.'); return; }
  try {
    const novas = await novasReceitas(n, D.plano.map(p => p.receita.id));
    if (novas.length) aplicarNovas(novas);
  } catch (e) { espera(false); alert(e.message); }
}
// Gera receitas para as refeições sem receita (ou só para a vaga `k`).
async function completar(k) {
  const n = k ? 1 : capacidade() - usadas(D.plano);
  if (n <= 0) return;
  try {
    const novas = await novasReceitas(n, D.plano.map(p => p.receita.id));
    if (!novas.length) return;
    D.plano = D.plano.concat(novas.map(receita => ({ receita, fixa: false, vaga: k || '' }))); arrumar(); lembrar(novas); guardar(); render();
  } catch (e) { espera(false); alert(e.message); }
}
async function trocar(i) {
  try {
    const novas = await novasReceitas(1, D.plano.map(p => p.receita.id));
    if (!novas.length) return;
    D.plano[i] = { receita: novas[0], fixa: false, vaga: D.plano[i].vaga || '' }; lembrar(novas); guardar(); render();
  } catch (e) { espera(false); alert(e.message); }
}
function porNoPlano(id) {
  const r = D.favoritas.concat(D.minhas).find(x => x.id === id);
  if (!r) return;
  if (D.plano.some(p => L.identidade(p.receita) === L.identidade(r))) { toast('Já está no plano.'); return; }
  arrumar();
  if (usadas(D.plano) >= capacidade()) {
    const i = D.plano.map(p => !p.fixa && (!porDias() || !!p.vaga)).lastIndexOf(true);
    if (i < 0) { toast('O plano está cheio de refeições fixas.'); return; }
    D.plano[i] = { receita: r, fixa: true, vaga: D.plano[i].vaga || '' };
  } else { D.plano.push({ receita: r, fixa: true }); arrumar(); }
  guardar(); toast('"' + r.nome + '" está no plano (fixa).'); render();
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
  const p = L.pedidoClaude(cfgEfetiva(), n, evitarNomes, opcGostos());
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
function ingredientes() {
  return L.agregar(paraAgregar(), cfgEfetiva(), { embalagens: on('embalagens'), despensa: on('despensa') ? D.despensa : [] });
}
function marcado(ing) { return ing.chave in D.escolha ? D.escolha[ing.chave] : !ing.basico && !ing.casa; }
function renderIngredientes() {
  if (!D.plano.length) return '<div class="vazio">🥕<br>Ainda não há refeições.<br><br><button class="principal" data-acao="ir" data-v="refeicoes">Gerar refeições</button></div>' + renderDespensa();
  const ings = ingredientes(), escolhidos = ings.filter(marcado), n = escolhidos.length, nr = paraAgregar().length;
  let h = '<h2>Ingredientes para ' + nr + (nr === 1 ? ' refeição' : ' refeições') + '</h2><p class="meta" style="margin:0 4px 10px">Para ' +
    (porDias() ? 'quem come em cada refeição, com as sobras' : esc(pessoasTexto(D.cfg))) +
    '. Escolhe o que queres pôr na lista (tira o que já tens em casa).</p>';
  h += '<div class="acoes" style="margin:0 0 10px"><button class="pequeno" data-acao="marcarTudo">Marcar tudo</button><button class="pequeno" data-acao="desmarcarTudo">Desmarcar tudo</button></div>';
  if (on('precos')) {
    const p = L.estimarPreco(escolhidos, D.precos);
    if (p.com) h += '<p class="meta" style="margin:0 4px 10px">💶 ≈ ' + L.euros(p.cent) + (p.sem ? ' (' + p.sem + ' sem preço)' : '') + '</p>';
  }
  const linha = ing => {
    const ja = L.naLista(D.lista, ing.nome);
    return '<label class="item"><input type="checkbox" data-acao="escolher" data-k="' + esc(ing.chave) + '"' + (marcado(ing) ? ' checked' : '') + '><span class="txt">' +
      esc(ing.nome) + (ja ? ' <span class="chip">na lista</span>' : '') + '<small>' + esc(ing.refeicoes.join(' · ')) + '</small></span><span class="qtd">' +
      esc(ing.qtd || 'q.b.') + (ing.precisa ? '<small>precisas de ' + esc(ing.precisa) + '</small>' : '') + '</span>' +
      (on('despensa') ? '<button class="x" data-acao="despensa" data-nome="' + esc(ing.nome) + '" title="' + (ing.casa ? 'Já não tenho sempre' : 'Tenho sempre em casa') +
        '">' + (ing.casa ? '🏠' : '<span class="apagado">🏠</span>') + '</button>' : '') + '</label>';
  };
  const normais = ings.filter(i => !i.basico && !i.casa), casa = ings.filter(i => i.casa), basicos = ings.filter(i => i.basico && !i.casa);
  h += '<div class="cartao grupo">' + L.porSeccao(normais, ordemSeccoes()).map(g => '<h4>' + g.seccao.icone + ' ' + esc(g.seccao.nome) + '</h4>' +
    g.itens.map(it => linha(normais.find(x => x.chave === it.chave))).join('')).join('') + '</div>';
  if (casa.length) h += '<h3>🏠 Tens sempre em casa</h3><div class="cartao grupo">' + casa.map(linha).join('') + '</div>';
  if (basicos.length) h += '<h3>🧂 Básicos (normalmente já tens em casa)</h3><div class="cartao grupo">' + basicos.map(linha).join('') + '</div>';
  h += renderDespensa();
  h += '<div class="rodape"><button class="principal" data-acao="porNaLista"' + (n ? '' : ' disabled') + '>🛒 Pôr ' + n + (n === 1 ? ' produto' : ' produtos') + ' na lista</button></div>';
  return h;
}
function renderDespensa() {
  if (!on('despensa')) return '';
  return '<details class="cartao" data-det="despensa"' + aberto('despensa', false) + '><summary>🏠 Tenho sempre em casa (' + D.despensa.length + ')</summary>' +
    '<p class="meta">Estes ingredientes ficam desmarcados (podes marcá-los numa semana em que faltem). Toca em 🏠 num ingrediente para o juntar.</p>' +
    '<div class="escolhas">' + D.despensa.map((x, i) => '<button data-acao="tirarDespensa" data-i="' + i + '">' + esc(x) + ' ✕</button>').join('') + '</div>' +
    '<div class="linha" style="margin-top:8px"><input id="novaDespensa" placeholder="Ex.: arroz, massa, azeite"><button data-acao="addDespensa">Juntar</button></div></details>';
}
function porNaLista() {
  const escolhidos = ingredientes().filter(marcado);
  mudarLista(l => L.juntarLista(l, escolhidos.map(i => ({ nome: i.nome, seccao: i.seccao, qtd: i.qtd, origem: 'refeicoes' }))), true);
  toast(escolhidos.length + ' produtos na lista. Agora escolhe o resto no supermercado.');
  ir('super');
}

// ---------- Supermercado ----------
function renderSuper() {
  let h = '<h2>Supermercado</h2><p class="meta" style="margin:0 4px 10px">Toca no que precisas para a casa: vai para a lista. Toca outra vez para tirar.</p>';
  h += '<div class="linha" style="margin-bottom:10px"><input id="filtroSuper" type="search" placeholder="🔎 Procurar" value="' + esc(filtroSuper) + '">' +
    '<button data-acao="editarSuper" class="' + (editarSuper ? 'principal' : '') + '">' + (editarSuper ? '✔ Feito' : '✏️ Editar') + '</button></div>';
  const fil = L.normalizar(filtroSuper);
  const botao = (nome, attrs) => {
    const on2 = L.naLista(D.lista, nome);
    return '<button ' + attrs + ' class="' + (on2 ? 'on' : '') + '">' + (on2 ? '✓ ' : '') + esc(nome) + '</button>';
  };
  if (on('habituais') && !fil && !editarSuper) {
    const top = L.maisComprados(D.historico, 12), ult = D.ultimaCompra.filter(x => !L.naLista(D.lista, x.nome));
    if (top.length || D.ultimaCompra.length) {
      h += '<div class="cartao"><b>🔁 Habituais</b>';
      if (D.ultimaCompra.length) h += '<div class="acoes"><button class="principal pequeno" data-acao="mesmoUltima"' + (ult.length ? '' : ' disabled') + '>O mesmo da última vez (' + ult.length + ')</button></div>';
      if (top.length) h += '<div class="produtos">' + top.map(x => botao(x.nome, 'data-acao="produtoNome" data-nome="' + esc(x.nome) + '" data-s="' + esc(x.seccao) + '"')).join('') + '</div>';
      h += '</div>';
    }
  }
  const vezes = x => on('habituais') ? ((D.historico[L.chave(x.nome)] || {}).vezes || 0) : 0;
  const ordem = ordemSeccoes();
  const seccoes = window.SECCOES.slice().sort((a, b) => {
    const pa = ordem ? ordem.indexOf(a.id) : -1, pb = ordem ? ordem.indexOf(b.id) : -1;
    return (pa < 0 ? 100 : pa) - (pb < 0 ? 100 : pb);
  });
  seccoes.forEach(s => {
    const itens = D.catalogo.filter(x => x.seccao === s.id && (!fil || L.normalizar(x.nome).includes(fil)))
      .sort((a, b) => (vezes(b) - vezes(a)) || a.nome.localeCompare(b.nome, 'pt'));
    if (fil && !itens.length) return;
    const naL = itens.filter(x => L.naLista(D.lista, x.nome)).length;
    h += '<details class="cartao" data-det="s-' + s.id + '"' + aberto('s-' + s.id, true) + '><summary>' + s.icone + ' ' + esc(s.nome) + (naL ? ' <span class="chip">' + naL + ' na lista</span>' : '') + '</summary><div class="produtos">';
    h += itens.map(x => editarSuper
      ? '<button data-acao="apagarProduto" data-id="' + x.id + '">' + esc(x.nome) + '<span class="apagar">✕</span></button>'
      : botao(x.nome, 'data-acao="produto" data-id="' + x.id + '"')).join('') || '<span class="meta">Sem produtos.</span>';
    h += '</div>';
    if (editarSuper) h += '<div class="linha" style="margin-top:8px"><input data-novo="' + s.id + '" placeholder="Novo produto"><button data-acao="novoProduto" data-s="' + s.id + '">Juntar</button></div>';
    h += '</details>';
  });
  const falta = L.visiveis(D.lista).filter(x => !x.comprado).length;
  h += '<div class="rodape"><button class="principal" data-acao="ir" data-v="lista">Ver lista (' + falta + ') →</button></div>';
  return h;
}

// ---------- Lista ----------
function precoItem(x) {
  if (!on('precos')) return '';
  const p = D.precos[L.chave(x.nome)];
  return '<button class="x preco" data-acao="preco" data-id="' + x.id + '">' + (p ? L.euros(p * L.vezesQtd(x.qtd)) : '€?') + '</button>';
}
function renderLista() {
  const vis = L.visiveis(D.lista), falta = vis.filter(x => !x.comprado).length, feitos = vis.length - falta;
  let h = '<h2>Lista de compras</h2>';
  if (syncAtivo()) h += '<p class="meta" style="margin:0 4px 8px">🔄 Partilhada · ' + esc(syncEstado()) + ' <button class="pequeno" data-acao="sincronizar">Atualizar</button></p>';
  h += '<div class="linha" style="margin-bottom:8px"><input id="novoItem" placeholder="Juntar produto (ex.: pilhas)"><button class="principal" data-acao="novoItem">+</button></div>';
  if (!vis.length) return h + '<div class="vazio">🛒<br>A lista está vazia.<br>Junta os ingredientes das refeições e o que precisas do supermercado.</div>';
  h += '<p class="meta" style="margin:4px 4px 8px">' + falta + ' por comprar' + (feitos ? ' · ' + feitos + ' no carrinho' : '');
  if (on('precos')) { const p = L.estimarPreco(vis, D.precos); h += ' · 💶 ≈ ' + L.euros(p.cent) + (p.sem ? ' (' + p.sem + ' sem preço)' : ''); }
  h += '</p>';
  if (on('modoCompras')) h += '<button class="principal grande" data-acao="modoCompras">🛍️ Modo compras</button>';
  h += '<div class="acoes" style="margin:0 0 10px"><button class="pequeno" data-acao="partilhar">📤 Partilhar</button><button class="pequeno" data-acao="copiarLista">📋 Copiar</button>' +
    '<a class="botao pequeno" href="' + AUCHAN + '" target="_blank" rel="noopener">🛍️ Auchan</a>' +
    (on('modoCompras') ? '<button class="pequeno" data-acao="ordemSeccoes">↕️ Ordem das secções</button>' : '') +
    (feitos ? '<button class="pequeno" data-acao="limparFeitos">🧹 Tirar ' + feitos + ' do carrinho</button>' : '') +
    '<button class="pequeno perigo" data-acao="esvaziar">🗑️ Esvaziar</button></div>';
  L.porSeccao(vis, ordemSeccoes()).forEach(g => {
    const itens = g.itens.filter(x => !x.comprado).concat(g.itens.filter(x => x.comprado));
    h += '<div class="cartao grupo"><h4>' + g.seccao.icone + ' ' + esc(g.seccao.nome) + '</h4>' + itens.map(x =>
      '<div class="item' + (x.comprado ? ' feito' : '') + '"><input type="checkbox" data-acao="comprado" data-id="' + x.id + '"' + (x.comprado ? ' checked' : '') +
      ' aria-label="Comprado"><span class="txt" data-acao="editarItem" data-id="' + x.id + '">' + esc(x.nome) +
      (x.origem === 'refeicoes' ? ' <span class="chip">🍽️</span>' : '') + '</span><span class="qtd" data-acao="editarItem" data-id="' + x.id + '">' + esc(x.qtd) + '</span>' +
      precoItem(x) + '<a href="' + AUCHAN_PESQUISA + encodeURIComponent(x.nome) + '" target="_blank" rel="noopener" aria-label="Procurar no Auchan">🔎</a>' +
      '<button class="x" data-acao="tirarItem" data-id="' + x.id + '" aria-label="Tirar">✕</button></div>').join('') + '</div>';
  });
  return h;
}
function renderModoCompras() {
  const vis = L.visiveis(D.lista), falta = vis.filter(x => !x.comprado).length;
  let h = '<div class="modo-topo"><b>🛍️ Faltam ' + falta + '</b><button data-acao="sairCompras">Sair</button></div>';
  if (!falta) h += '<div class="vazio" style="font-size:22px">🎉 Já está tudo no carrinho!</div>';
  L.porSeccao(vis, ordemSeccoes()).forEach(g => {
    const itens = g.itens.filter(x => !x.comprado).concat(g.itens.filter(x => x.comprado));
    h += '<div class="cartao grupo"><h4>' + g.seccao.icone + ' ' + esc(g.seccao.nome) + '</h4>' + itens.map(x =>
      '<div class="item' + (x.comprado ? ' feito' : '') + '" data-acao="alternar" data-id="' + x.id + '"><span class="caixa">' + (x.comprado ? '✔' : '') + '</span><span class="txt">' +
      esc(x.nome) + '</span><span class="qtd">' + esc(x.qtd) + '</span></div>').join('') + '</div>';
  });
  return h;
}
async function prenderEcra() {
  try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { wakeLock = null; }
}
function largarEcra() { if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; } }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { if (modoCompras) prenderEcra(); if (syncAtivo()) sincronizar(); }
});

// Todas as mudanças à lista passam por aqui (para a lista partilhada saber).
function mudarLista(fn, semRender) {
  D.lista = fn(D.lista); guardar(); agendarSync();
  if (!semRender) render();
}
function marcarComprado(id, valor) {
  const x = D.lista.find(y => y.id === id);
  if (!x) return;
  const mud = { comprado: valor };
  if (valor && on('habituais') && !x.contado) { D.historico = L.registarCompra(D.historico, x); mud.contado = true; }
  mudarLista(l => L.mudarItem(l, id, mud));
}

// ---------- Lista partilhada (GitHub) ----------
function gh() { try { return JSON.parse(localStorage.getItem(GUARDA_GH)) || {}; } catch (e) { return {}; } }
const syncAtivo = () => on('partilhada') && !!gh().repo && !!gh().token;
let sync = { sha: null, etag: null, remota: null, em: 0, erro: '', ocupado: false, outraVez: false, timer: null };
function syncEstado() {
  if (sync.erro) return '⚠️ ' + sync.erro;
  if (!sync.em) return 'a ligar…';
  const s = Math.round((Date.now() - sync.em) / 1000);
  return 'atualizada ' + (s < 60 ? 'agora' : 'há ' + Math.round(s / 60) + ' min');
}
function b64(texto) {
  const bytes = new TextEncoder().encode(texto); let bin = '';
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
  return btoa(bin);
}
function deB64(b) { return new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, '')), c => c.charCodeAt(0))); }
function ghUrl(g) { return 'https://api.github.com/repos/' + g.repo.trim() + '/contents/' + encodeURIComponent((g.ficheiro || 'lista-compras.json').trim()); }
async function ghPedido(metodo, corpo, cabExtra) {
  const g = gh();
  return fetch(ghUrl(g), { method: metodo, cache: 'no-store', body: corpo ? JSON.stringify(corpo) : undefined,
    headers: Object.assign({ Authorization: 'Bearer ' + g.token.trim(), Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, cabExtra || {}) });
}
function erroGh(r) {
  if (r.status === 401) return 'token inválido';
  if (r.status === 403) return 'sem acesso (token ou limite)';
  if (r.status === 404) return 'repositório não encontrado';
  return 'erro ' + r.status;
}
// Lê a lista partilhada (se mudou) e junta-a à deste telemóvel.
async function puxar() {
  const r = await ghPedido('GET', null, sync.etag ? { 'If-None-Match': sync.etag } : null);
  if (r.status === 304) return;
  if (r.status === 404) {
    const rep = await fetch('https://api.github.com/repos/' + gh().repo.trim(), { cache: 'no-store', headers: { Authorization: 'Bearer ' + gh().token.trim() } });
    if (!rep.ok) throw new Error(erroGh(rep));
    sync.sha = null; sync.remota = []; sync.etag = null; return;   // ficheiro ainda não existe
  }
  if (!r.ok) throw new Error(erroGh(r));
  const j = await r.json();
  sync.sha = j.sha; sync.etag = r.headers.get('ETag');
  const dados = JSON.parse(deB64(j.content || ''));
  sync.remota = Array.isArray(dados.lista) ? dados.lista : [];
}
async function sincronizar() {
  if (!syncAtivo()) return;
  if (sync.ocupado) { sync.outraVez = true; return; }
  sync.ocupado = true;
  const antes = JSON.stringify(D.lista);
  try {
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      await puxar();
      D.lista = L.limparApagados(L.fundirListas(D.lista, sync.remota || []), 14);
      if (JSON.stringify(D.lista) === JSON.stringify(sync.remota)) break;
      const r = await ghPedido('PUT', { message: 'Lista de compras', content: b64(JSON.stringify({ versao: 1, lista: D.lista }, null, 1)),
        sha: sync.sha || undefined });
      if (r.ok) { const j = await r.json(); sync.sha = j.content.sha; sync.etag = null; sync.remota = D.lista.slice(); break; }
      if (r.status !== 409 && r.status !== 422) throw new Error(erroGh(r));
      sync.etag = null;   // alguém escreveu entretanto: ler outra vez e juntar
    }
    sync.em = Date.now(); sync.erro = '';
  } catch (e) {
    sync.erro = e instanceof TypeError ? 'sem rede' : e.message;
  } finally {
    sync.ocupado = false;
    guardar();
    if (JSON.stringify(D.lista) !== antes || separador === 'lista') renderSeLivre();
    if (sync.outraVez) { sync.outraVez = false; sincronizar(); }
  }
}
function agendarSync() {
  if (!syncAtivo()) return;
  clearTimeout(sync.timer); sync.timer = setTimeout(sincronizar, 1500);
}
setInterval(() => { if (syncAtivo() && document.visibilityState === 'visible') sincronizar(); }, 20000);

// ---------- Ações ----------
const acoes = {
  mais(b) { const c = b.dataset.campo; D.cfg[c] = Math.min(+b.dataset.max, D.cfg[c] + 1); arrumar(); guardar(); render(); },
  menos(b) { const c = b.dataset.campo; D.cfg[c] = Math.max(+b.dataset.min, D.cfg[c] - 1); arrumar(); guardar(); render(); },
  utensilio(b) {
    const u = b.dataset.id, s = new Set(D.cfg.utensilios);
    s.has(u) ? s.delete(u) : s.add(u); D.cfg.utensilios = L.UTENSILIOS.map(x => x.id).filter(x => s.has(x)); guardar(); render();
  },
  hora(b) {
    const s = new Set(D.cfg.horas); s.has(b.dataset.id) ? s.delete(b.dataset.id) : s.add(b.dataset.id);
    D.cfg.horas = L.HORAS.map(x => x.id).filter(x => s.has(x)); arrumar(); guardar(); render();
  },
  inicioHoje() { D.cfg.inicio = L.hojeIso(); arrumar(); guardar(); render(); },
  vaga(b) { abrirVaga(b.dataset.k); },
  gerarVaga(b) { completar(b.dataset.k); },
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
  completar() { completar(); },
  async copiarPedido() {
    const n = Math.max(1, capacidade() - usadas(D.plano.filter(p => p.fixa)));
    const ok = await copiar(L.pedidoParaCopiar(cfgEfetiva(), n, D.plano.map(p => p.receita.nome), opcGostos()));
    toast(ok ? 'Pedido copiado. Cola-o no Claude e depois copia a resposta.' : 'Não consegui copiar.');
  },
  colar() { $('#txtColar').value = ''; $('#dlgColar').showModal(); },
  abrir(b) { const id = D.plano[+b.dataset.i].receita.id; abertas.has(id) ? abertas.delete(id) : abertas.add(id); render(); },
  fixar(b) { const p = D.plano[+b.dataset.i]; p.fixa = !p.fixa; guardar(); render(); },
  trocar(b) { trocar(+b.dataset.i); },
  remover(b) { D.plano.splice(+b.dataset.i, 1); guardar(); render(); },
  favorita(b) {
    const r = D.plano[+b.dataset.i].receita, k = L.identidade(r);
    if (eFavorita(r)) D.favoritas = D.favoritas.filter(f => L.identidade(f) !== k);
    else { D.favoritas.push(r); D.bloqueadas = D.bloqueadas.filter(x => x.id !== k); toast('⭐ Guardada nas favoritas.'); }
    guardar(); render();
  },
  bloquear(b) {
    const i = +b.dataset.i, r = D.plano[i].receita, k = L.identidade(r);
    if (!confirm('Não voltar a sugerir "' + r.nome + '"?')) return;
    D.bloqueadas.push({ id: k, nome: r.nome }); D.favoritas = D.favoritas.filter(f => L.identidade(f) !== k);
    D.plano.splice(i, 1); guardar(); render(); toast('Não volta a aparecer. Podes desfazer em ⭐ Favoritas.');
  },
  tirarFavorita(b) { D.favoritas = D.favoritas.filter(f => L.identidade(f) !== b.dataset.id); guardar(); render(); },
  desbloquear(b) { D.bloqueadas = D.bloqueadas.filter(x => x.id !== b.dataset.id); guardar(); render(); },
  porNoPlano(b) { porNoPlano(b.dataset.id); },
  novaMinha() { abrirReceita(null); },
  editarMinha(b) { abrirReceita(D.minhas.find(r => r.id === b.dataset.id)); },
  ir(b) { ir(b.dataset.v); },
  escolher(b) { D.escolha[b.dataset.k] = b.checked; guardar(); render(); },
  marcarTudo() { ingredientes().forEach(i => { D.escolha[i.chave] = true; }); guardar(); render(); },
  desmarcarTudo() { ingredientes().forEach(i => { D.escolha[i.chave] = false; }); guardar(); render(); },
  porNaLista() { porNaLista(); },
  despensa(b) {
    const k = L.chave(b.dataset.nome), i = D.despensa.findIndex(x => L.chave(x) === k);
    if (i >= 0) D.despensa.splice(i, 1); else D.despensa.push(b.dataset.nome);
    delete D.escolha[k]; guardar(); render();
  },
  tirarDespensa(b) { const x = D.despensa.splice(+b.dataset.i, 1)[0]; if (x) delete D.escolha[L.chave(x)]; guardar(); render(); },
  addDespensa() {
    const v = $('#novaDespensa').value.trim();
    if (!v) return;
    v.split(',').map(x => x.trim()).filter(Boolean).forEach(x => { if (!D.despensa.some(y => L.chave(y) === L.chave(x))) D.despensa.push(x); });
    guardar(); render();
  },
  editarSuper() { editarSuper = !editarSuper; render(); },
  produto(b) {
    const x = D.catalogo.find(p => p.id === b.dataset.id);
    if (x) alternarProduto(x.nome, x.seccao);
  },
  produtoNome(b) { alternarProduto(b.dataset.nome, b.dataset.s); },
  mesmoUltima() {
    const itens = D.ultimaCompra.filter(x => !L.naLista(D.lista, x.nome));
    mudarLista(l => L.juntarLista(l, itens.map(x => ({ nome: x.nome, seccao: x.seccao, qtd: x.qtd, origem: x.origem || 'casa' }))));
    toast(itens.length + ' produtos na lista.');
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
    const nome = $('#novoItem').value.trim();
    if (!nome) return;
    mudarLista(l => L.juntarLista(l, [{ nome, seccao: L.adivinharSeccao(nome, D.catalogo, BASE), origem: 'manual' }]));
    $('#novoItem').focus();
  },
  comprado(b) { marcarComprado(b.dataset.id, b.checked); },
  alternar(b) { const x = D.lista.find(y => y.id === b.dataset.id); if (x) marcarComprado(x.id, !x.comprado); },
  tirarItem(b) { mudarLista(l => L.tirarItens(l, x => x.id === b.dataset.id)); },
  editarItem(b) {
    const x = D.lista.find(y => y.id === b.dataset.id);
    if (!x) return;
    const q = prompt('Quantidade de "' + x.nome + '":', x.qtd || '');
    if (q !== null) mudarLista(l => L.mudarItem(l, x.id, { qtd: q.trim() }));
  },
  preco(b) {
    const x = D.lista.find(y => y.id === b.dataset.id);
    if (!x) return;
    const k = L.chave(x.nome), atual = D.precos[k];
    const t = prompt('Preço de 1 ' + (x.qtd && L.vezesQtd(x.qtd) > 1 ? x.qtd.replace(/^\d+\s*/, '').replace(/s\b/, '') + ' ' : 'unidade/embalagem ') +
      'de "' + x.nome + '" (€). Vazio apaga.', atual ? (atual / 100).toFixed(2).replace('.', ',') : '');
    if (t === null) return;
    const v = L.lerEuros(t);
    if (!t.trim()) delete D.precos[k]; else if (v === null) { toast('Preço inválido.'); return; } else D.precos[k] = v;
    guardar(); render();
  },
  async partilhar() {
    const texto = L.textoLista(D.lista, ordemSeccoes());
    if (navigator.share) { try { await navigator.share({ text: texto }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank');
  },
  async copiarLista() { toast(await copiar(L.textoLista(D.lista, ordemSeccoes())) ? 'Lista copiada.' : 'Não consegui copiar.'); },
  limparFeitos() {
    const feitos = L.visiveis(D.lista).filter(x => x.comprado);
    const habituais = feitos.filter(x => x.origem !== 'refeicoes');
    if (habituais.length) D.ultimaCompra = habituais.map(x => ({ nome: x.nome, seccao: x.seccao, qtd: x.qtd, origem: x.origem }));
    mudarLista(l => L.tirarItens(l, x => x.comprado));
  },
  esvaziar() { if (confirm('Apagar a lista toda?')) mudarLista(l => L.tirarItens(l, () => true)); },
  modoCompras() { modoCompras = true; prenderEcra(); render(); window.scrollTo(0, 0); },
  sairCompras() { modoCompras = false; largarEcra(); render(); },
  ordemSeccoes() { abrirOrdem(); },
  sincronizar() { sincronizar().then(() => toast(sync.erro ? 'Não deu: ' + sync.erro : 'Lista atualizada.')); },
};
function alternarProduto(nome, seccao) {
  if (L.naLista(D.lista, nome)) mudarLista(l => L.tirarItens(l, y => L.chave(y.nome) === L.chave(nome)));
  else mudarLista(l => L.juntarLista(l, [{ nome, seccao, origem: 'casa' }]));
}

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
  if (b.id === 'inicio' && /^\d{4}-\d{2}-\d{2}$/.test(b.value)) { D.cfg.inicio = b.value; arrumar(); guardar(); render(); }
});
conteudo.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  const t = e.target;
  if (t.id === 'novoExcluir') acoes.addExcluir();
  else if (t.id === 'novoItem') acoes.novoItem();
  else if (t.id === 'novaDespensa') acoes.addDespensa();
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

// ---------- As nossas receitas (formulário) ----------
function abrirReceita(r) {
  receitaEditada = r;
  $('#recTitulo').textContent = r ? 'Editar receita' : 'Nova receita';
  $('#recNome').value = r ? r.nome : '';
  $('#recTempo').value = r ? r.tempo : 30;
  $('#recTipo').value = r ? r.tipo : 'carne';
  $('#recPorcoes').value = 4;
  $('#recUtensilios').innerHTML = L.UTENSILIOS.map(u => '<button type="button" data-u="' + u.id + '" class="' +
    ((r ? r.utensilios : ['fogao']).some(x => x.split('|').includes(u.id)) ? 'on' : '') + '">' + esc(u.nome) + '</button>').join('');
  $('#recIngredientes').value = r ? r.ingredientes.map(i => i.u === 'q.b.' ? i.nome + ' q.b.' : (Math.round(i.q * 100) / 100) + ' ' + i.u + ' ' + i.nome).join('\n') : '';
  $('#recPassos').value = r ? r.passos.join('\n') : '';
  $('#recNota').value = r ? r.nota : '';
  $('#btRecApagar').style.display = r ? '' : 'none';
  $('#dlgReceita').showModal();
}
$('#recUtensilios').addEventListener('click', e => { const b = e.target.closest('button[data-u]'); if (b) b.classList.toggle('on'); });
$('#btRecCancelar').onclick = () => $('#dlgReceita').close();
$('#btRecApagar').onclick = () => {
  if (!receitaEditada || !confirm('Apagar "' + receitaEditada.nome + '"?')) return;
  D.minhas = D.minhas.filter(r => r.id !== receitaEditada.id); guardar(); $('#dlgReceita').close(); render();
};
$('#btRecGuardar').onclick = () => {
  const nome = $('#recNome').value.trim(), porcoes = Math.max(1, +$('#recPorcoes').value || 4);
  const ings = $('#recIngredientes').value.split('\n').map(L.lerIngrediente).filter(Boolean)
    .map(i => ({ nome: i.nome, q: i.u === 'q.b.' ? 0 : i.q * 4 / porcoes, u: i.u, s: L.adivinharSeccao(i.nome, D.catalogo, BASE) }));
  const passos = $('#recPassos').value.split('\n').map(s => s.replace(/^\s*\d+[.)-]\s*/, '').trim()).filter(Boolean);
  if (!nome || !ings.length || !passos.length) { alert('Escreve o nome, pelo menos um ingrediente e um passo.'); return; }
  const r = { id: receitaEditada ? receitaEditada.id : 'm-' + L.idNovo(), nome, tempo: Math.max(5, +$('#recTempo').value || 30), tipo: $('#recTipo').value,
    utensilios: Array.from(document.querySelectorAll('#recUtensilios button.on')).map(b => b.dataset.u), origem: 'minha',
    ingredientes: ings, passos, nota: $('#recNota').value.trim() };
  if (receitaEditada) D.minhas = D.minhas.map(x => x.id === r.id ? r : x); else D.minhas.push(r);
  D.plano.forEach(p => { if (p.receita.id === r.id) p.receita = r; });
  guardar(); $('#dlgReceita').close(); render(); toast('Receita guardada (' + ings.length + ' ingredientes).');
};

// ---------- Uma refeição do plano por dias (quem come, cozinhar ou sobras) ----------
let vagaEd = null;
function abrirVaga(k) {
  const v = vagasPlano().find(x => x.chave === k);
  if (!v) return;
  vagaEd = { chave: k, nome: v.nome, modo: v.modo, adultos: v.adultos, criancas: v.criancas, bebes: v.bebes, de: v.de, trocar: '' };
  $('#vagaTitulo').textContent = v.nome;
  desenharVaga(); $('#dlgVaga').showModal();
}
function desenharVaga() {
  const e = vagaEd, vs = vagasPlano(), i = vs.findIndex(x => x.chave === e.chave);
  const receitaDe = k => { const p = D.plano.find(x => x.vaga === k); return p ? p.receita.nome : ''; };
  const cont = (campo, nome, max) => '<div class="contador"><span>' + nome + '</span><div><button data-vc="' + campo + '" data-d="-1">−</button><b>' + e[campo] +
    '</b><button data-vc="' + campo + '" data-d="1" data-max="' + max + '">+</button></div></div>';
  let h = '<div class="segmento">' + [['nada', 'Nada'], ['cozinhar', '🍳 Cozinhar'], ['sobras', '🍲 Sobras']].map(m =>
    '<button data-vm="' + m[0] + '" class="' + (e.modo === m[0] ? 'on' : '') + '">' + m[1] + '</button>').join('') + '</div>';
  if (e.modo === 'nada') h += '<p class="meta" style="margin-top:10px">Ninguém come em casa ou não é preciso planear (ex.: comem fora).</p>';
  else {
    h += '<label>Quem come</label><div class="contadores">' + cont('adultos', 'Adultos', 8) + cont('criancas', 'Criança (3 anos)', 4) + cont('bebes', 'Bebé', 3) + '</div>';
    if (e.modo === 'sobras') {
      const antes = vs.slice(0, i).filter(x => x.modo === 'cozinhar');
      if (!antes.length) h += '<p class="aviso" style="margin-top:10px">Não há nenhuma refeição a cozinhar antes desta.</p>';
      else {
        if (!antes.some(x => x.chave === e.de)) e.de = antes[antes.length - 1].chave;
        h += '<label for="vagaDe">Sobras de</label><select id="vagaDe">' + antes.map(x => '<option value="' + esc(x.chave) + '"' + (x.chave === e.de ? ' selected' : '') + '>' +
          esc(x.nome + (receitaDe(x.chave) ? ' — ' + receitaDe(x.chave) : '')) + '</option>').join('') + '</select>' +
          '<p class="meta" style="margin-top:8px">Essa refeição passa a ser cozinhada também para estas pessoas.</p>';
      }
    }
    const aqui = receitaDe(e.chave), outras = vs.filter(x => x.modo === 'cozinhar' && x.chave !== e.chave);
    if (e.modo === 'cozinhar' && aqui && outras.length) h += '<label for="vagaTrocar">Trocar "' + esc(aqui) + '" com</label><select id="vagaTrocar"><option value="">—</option>' +
      outras.map(x => '<option value="' + esc(x.chave) + '"' + (x.chave === e.trocar ? ' selected' : '') + '>' + esc(x.nome + (receitaDe(x.chave) ? ' — ' + receitaDe(x.chave) : ' (sem receita)')) +
        '</option>').join('') + '</select>';
  }
  $('#vagaCorpo').innerHTML = h;
}
$('#vagaCorpo').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.vm) { vagaEd.modo = b.dataset.vm; if (vagaEd.modo === 'sobras' && (D.semana[vagaEd.chave] || {}).modo !== 'sobras') Object.assign(vagaEd, { adultos: 1, criancas: 0, bebes: 0 }); }
  else if (b.dataset.vc) { const c = b.dataset.vc; vagaEd[c] = Math.max(0, Math.min(+(b.dataset.max || 99), vagaEd[c] + +b.dataset.d)); }
  else return;
  desenharVaga();
});
$('#vagaCorpo').addEventListener('change', e => {
  if (e.target.id === 'vagaDe') vagaEd.de = e.target.value;
  if (e.target.id === 'vagaTrocar') vagaEd.trocar = e.target.value;
});
$('#btVagaCancelar').onclick = () => $('#dlgVaga').close();
$('#btVagaRepor').onclick = () => { delete D.semana[vagaEd.chave]; arrumar(); guardar(); $('#dlgVaga').close(); render(); };
$('#btVagaGuardar').onclick = () => {
  const e = vagaEd;
  if (e.modo !== 'nada' && e.adultos + e.criancas + e.bebes === 0) { alert('Diz quem come nesta refeição (ou escolhe "Nada").'); return; }
  D.semana[e.chave] = { modo: e.modo, adultos: e.adultos, criancas: e.criancas, bebes: e.bebes, de: e.modo === 'sobras' ? e.de : '' };
  if (e.trocar) {
    const a = D.plano.find(p => p.vaga === e.chave), b = D.plano.find(p => p.vaga === e.trocar);
    if (a) a.vaga = e.trocar;
    if (b) b.vaga = e.chave;
  }
  // Só quem mudou fica guardado: limpa as vagas antigas (antes do primeiro dia).
  Object.keys(D.semana).forEach(k => { if (k.slice(0, 10) < D.cfg.inicio && k.slice(0, 10) < L.hojeIso()) delete D.semana[k]; });
  arrumar(); guardar(); $('#dlgVaga').close(); render();
};

// ---------- Ordem das secções ----------
function ordemCompleta() {
  const o = D.cfg.ordem.filter(id => window.SECCOES.some(s => s.id === id));
  return o.concat(window.SECCOES.map(s => s.id).filter(id => !o.includes(id)));
}
function abrirOrdem() { desenharOrdem(); $('#dlgOrdem').showModal(); }
function desenharOrdem() {
  const o = ordemCompleta();
  $('#listaOrdem').innerHTML = o.map((id, i) => {
    const s = window.SECCOES.find(x => x.id === id);
    return '<div class="item"><span class="txt">' + s.icone + ' ' + esc(s.nome) + '</span><button class="x" data-m="' + i + '" data-d="-1"' + (i ? '' : ' disabled') +
      '>↑</button><button class="x" data-m="' + i + '" data-d="1"' + (i < o.length - 1 ? '' : ' disabled') + '>↓</button></div>';
  }).join('');
}
$('#listaOrdem').addEventListener('click', e => {
  const b = e.target.closest('button[data-m]');
  if (!b) return;
  const o = ordemCompleta(), i = +b.dataset.m, j = i + +b.dataset.d;
  [o[i], o[j]] = [o[j], o[i]]; D.cfg.ordem = o; guardar(); desenharOrdem();
});
$('#btOrdemRepor').onclick = () => { D.cfg.ordem = []; guardar(); desenharOrdem(); };
$('#btOrdemFechar').onclick = () => { $('#dlgOrdem').close(); render(); };

// ---------- Diálogos ----------
$('#btColarCancelar').onclick = () => $('#dlgColar').close();
$('#btColarOk').onclick = () => {
  try {
    const novas = L.converterClaude(L.extrairJson($('#txtColar').value), D.catalogo, BASE);
    $('#dlgColar').close();
    const n = novas.length;
    aplicarNovas(novas);
    toast(n + ' receitas novas.');
  } catch (e) { alert('Não consegui ler a resposta: ' + e.message); }
};
function desenharFuncoes() {
  $('#listaFuncoes').innerHTML = FUNCOES.map(f => '<label class="item funcao"><input type="checkbox" data-f="' + f.id + '"' + (on(f.id) ? ' checked' : '') +
    '><span class="txt">' + esc(f.nome) + '<small>' + esc(f.desc) + '</small></span></label>').join('');
  mostrarPartilha();
}
function mostrarPartilha() {
  const c = document.querySelector('#listaFuncoes input[data-f="partilhada"]');
  $('#cfgPartilha').style.display = c && c.checked ? '' : 'none';
}
$('#listaFuncoes').addEventListener('change', mostrarPartilha);
$('#btDef').onclick = () => {
  $('#chaveApi').value = localStorage.getItem(GUARDA_CHAVE) || '';
  $('#modelo').value = D.cfg.modelo || 'claude-opus-5-5';
  const g = gh();
  $('#ghRepo').value = g.repo || ''; $('#ghToken').value = g.token || ''; $('#ghFicheiro').value = g.ficheiro || 'lista-compras.json';
  $('#ghEstado').textContent = syncAtivo() ? 'Estado: ' + syncEstado() : '';
  desenharFuncoes();
  $('#versao').textContent = 'Compras ' + VERSAO + ' · ' + BASE.length + ' receitas na app · os dados ficam só neste telemóvel.';
  $('#dlgDef').showModal();
};
$('#btFecharDef').onclick = () => {
  const k = $('#chaveApi').value.trim();
  if (k) localStorage.setItem(GUARDA_CHAVE, k); else localStorage.removeItem(GUARDA_CHAVE);
  D.cfg.modelo = $('#modelo').value;
  D.cfg.funcoes = {};
  document.querySelectorAll('#listaFuncoes input[data-f]').forEach(c => { if (!c.checked) D.cfg.funcoes[c.dataset.f] = false; });
  const antes = JSON.stringify(gh());
  const g = { repo: $('#ghRepo').value.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$/, ''), token: $('#ghToken').value.trim(),
    ficheiro: $('#ghFicheiro').value.trim() || 'lista-compras.json' };
  if (g.repo || g.token) localStorage.setItem(GUARDA_GH, JSON.stringify(g)); else localStorage.removeItem(GUARDA_GH);
  if (JSON.stringify(g) !== antes) sync = Object.assign(sync, { sha: null, etag: null, remota: null, em: 0, erro: '' });
  if (!on('modoCompras')) { modoCompras = false; largarEcra(); }
  guardar(); $('#dlgDef').close(); render();
  if (syncAtivo()) sincronizar();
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
  if (!confirm('Apagar tudo (refeições, lista, produtos, receitas e chaves)?')) return;
  [GUARDA, GUARDA_CHAVE, GUARDA_GH].forEach(k => localStorage.removeItem(k)); D = dadosNovos(); abertas.clear(); $('#dlgDef').close(); render();
};

render();
if (syncAtivo()) sincronizar();
