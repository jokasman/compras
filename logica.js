// Compras — lógica sem interface (testada com `node --test`): filtros, geração, quantidades, agregação, lista e Claude.
(function (raiz) {
  const cat = (typeof require === 'function' && typeof module !== 'undefined') ? require('./catalogo.js') : raiz;
  const SECCOES = cat.SECCOES;
  const SECCAO_IDS = SECCOES.map(s => s.id);

  const UTENSILIOS = [
    { id: 'fogao', nome: 'Fogão' }, { id: 'forno', nome: 'Forno' }, { id: 'airfryer', nome: 'Air fryer' },
    { id: 'microondas', nome: 'Micro-ondas' }, { id: 'pressao', nome: 'Panela de pressão' },
    { id: 'robot', nome: 'Robot de cozinha' }, { id: 'varinha', nome: 'Varinha mágica' },
  ];
  const UTENSILIO_IDS = UTENSILIOS.map(u => u.id);
  const UNIDADES = ['g', 'ml', 'un', 'dente', 'lata', 'colher', 'pacote', 'molho', 'q.b.'];
  const TIPOS = ['carne', 'peixe', 'vegetariano'];

  // Palavras que uma exclusão abrange ("carne" tira frango, porco, salsichas...).
  const GRUPOS = {
    carne: { tipo: 'carne', palavras: ['carne', 'frango', 'galinha', 'peru', 'porco', 'vaca', 'febra', 'lombo', 'salsicha',
      'chourico', 'fiambre', 'bacon', 'presunto', 'entrecosto', 'almondega', 'hamburguer', 'pato', 'caldo de galinha'] },
    peixe: { tipo: 'peixe', palavras: ['peixe', 'pescada', 'bacalhau', 'atum', 'salmao', 'sardinha', 'carapau', 'douradinho',
      'filete', 'dourada', 'robalo', 'perca', 'maruca', 'polvo', 'lula', 'choco', 'camarao', 'marisco'] },
    marisco: { palavras: ['marisco', 'camarao', 'ameijoa', 'mexilhao', 'polvo', 'lula', 'choco', 'gamba'] },
    porco: { palavras: ['porco', 'febra', 'lombo', 'chourico', 'fiambre', 'bacon', 'presunto', 'salsicha', 'entrecosto'] },
    lacticinio: { palavras: ['leite', 'queijo', 'natas', 'manteiga', 'iogurte', 'mozzarella', 'massa quebrada'], exceto: ['leite de coco'] },
    lactose: { palavras: ['leite', 'queijo', 'natas', 'manteiga', 'iogurte', 'mozzarella', 'massa quebrada'], exceto: ['leite de coco'] },
    gluten: { palavras: ['massa', 'esparguete', 'farinha', 'pao', 'tortilha', 'lasanha', 'douradinho', 'bolacha', 'massinha',
      'molho de soja'] },
    picante: { palavras: ['picante', 'piri', 'malagueta', 'chili', 'chouriço', 'chourico'] },
    leguminosa: { palavras: ['feijao', 'grao', 'lentilha', 'ervilha'] },
  };
  GRUPOS.lacticinios = GRUPOS.lacticinio; GRUPOS.laticinio = GRUPOS.lacticinio; GRUPOS.laticinios = GRUPOS.lacticinio;
  GRUPOS.leguminosas = GRUPOS.leguminosa; GRUPOS.carnes = GRUPOS.carne; GRUPOS.peixes = GRUPOS.peixe; GRUPOS.mariscos = GRUPOS.marisco;

  // Básicos que normalmente há em casa: começam desmarcados no separador dos ingredientes.
  const BASICOS = ['sal', 'pimenta', 'azeite', 'oleo', 'vinagre', 'acucar', 'farinha', 'louro', 'oregao', 'oregaos'];

  function normalizar(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  }
  function singular(s) { return s.length > 3 ? s.replace(/s$/, '') : s; }
  // Chave para juntar o mesmo ingrediente (sem acentos, maiúsculas nem plural no fim).
  function chave(nome) { return singular(normalizar(nome).replace(/\s*\(.*?\)\s*/g, ' ').trim()); }

  function comecaPalavra(texto, termo) {
    const i = texto.indexOf(termo);
    if (i < 0) return false;
    let j = i;
    while (j >= 0) {
      if (j === 0 || /[^a-z0-9]/.test(texto[j - 1])) return true;
      j = texto.indexOf(termo, j + 1);
    }
    return false;
  }

  // ---------- Receitas ----------
  // Receita da base (formato compacto) → formato da app (igual ao das geradas pelo Claude).
  function daBase(r) {
    return {
      id: r.id, nome: r.n, tempo: r.t, tipo: r.tipo, utensilios: r.u.slice(), origem: 'app',
      ingredientes: r.i.map(([nome, q, u, s]) => ({ nome, q, u, s })), passos: r.p.slice(), nota: r.c || '',
    };
  }

  function cabe(rec, tenho) {
    const t = new Set(tenho || []);
    return (rec.utensilios || []).every(req => String(req).split('|').some(u => t.has(u)));
  }

  function excluida(rec, excluir) {
    const textos = [normalizar(rec.nome)].concat((rec.ingredientes || []).map(i => normalizar(i.nome)));
    return (excluir || []).some(e => {
      const ne = normalizar(e);
      if (!ne) return false;
      const g = GRUPOS[ne] || GRUPOS[singular(ne)];
      if (g && g.tipo && rec.tipo === g.tipo) return true;
      const termos = g ? g.palavras.map(normalizar) : [singular(ne)];
      const exceto = g && g.exceto ? g.exceto.map(normalizar) : [];
      return textos.some(tx => !exceto.some(x => tx.includes(x)) && termos.some(t => comecaPalavra(tx, t)));
    });
  }

  function baralhar(a, rnd) {
    const r = a.slice();
    for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
    return r;
  }

  // Escolhe `n` receitas da base que caibam nos utensílios e não tenham nada excluído, variando o tipo
  // e evitando as que saíram há pouco (`evitar`: ids). `fixas`: ids que já estão no plano e não se repetem.
  function gerarLocal(base, cfg, opc) {
    const n = opc.n, rnd = opc.rnd || Math.random;
    const evitar = new Set(opc.evitar || []), fixas = new Set(opc.fixas || []);
    const possiveis = base.filter(r => !fixas.has(r.id) && cabe(r, cfg.utensilios) && !excluida(r, cfg.excluir));
    const novas = baralhar(possiveis.filter(r => !evitar.has(r.id)), rnd);
    const antigas = baralhar(possiveis.filter(r => evitar.has(r.id)), rnd);
    const limite = Math.max(1, Math.ceil(n / 2));
    const conta = {}, escolhidas = [];
    for (const r of novas) {
      if (escolhidas.length >= n) break;
      if ((conta[r.tipo] || 0) >= limite) continue;
      conta[r.tipo] = (conta[r.tipo] || 0) + 1; escolhidas.push(r);
    }
    for (const r of novas.concat(antigas)) {
      if (escolhidas.length >= n) break;
      if (!escolhidas.includes(r)) escolhidas.push(r);
    }
    return { receitas: baralhar(escolhidas, rnd), possiveis: possiveis.length };
  }

  // ---------- Quantidades ----------
  // Porções: adulto 1, criança de 3 anos 0,5, bebé 0,25. As receitas são para 4 adultos.
  function porcoes(cfg) { return (cfg.adultos || 0) + 0.5 * (cfg.criancas || 0) + 0.25 * (cfg.bebes || 0); }
  function fator(cfg) { return Math.max(0.25, porcoes(cfg)) / 4; }

  const PLURAL = { dente: 'dentes', lata: 'latas', colher: 'colheres', pacote: 'pacotes', molho: 'molhos', un: 'un' };
  const SINGULAR_TXT = { dente: 'dente', lata: 'lata', colher: 'colher', pacote: 'pacote', molho: 'molho', un: 'un' };

  function decimal(v) { return String(Math.round(v * 10) / 10).replace('.', ','); }
  function fracao(v) {
    const inteiro = Math.floor(v), resto = v - inteiro;
    if (resto === 0) return String(inteiro);
    return (inteiro ? String(inteiro) : '') + '½';
  }
  function arredondarPeso(v) {
    if (v < 20) return Math.max(5, Math.round(v / 5) * 5);
    if (v < 1000) return Math.round(v / 10) * 10;
    return Math.round(v / 50) * 50;
  }

  // Texto de uma quantidade. `compra`: arredonda para cima o que se compra à unidade.
  function formatarQtd(q, u, compra) {
    if (u === 'q.b.' || !(q > 0)) return 'q.b.';
    if (u === 'g' || u === 'ml') {
      const v = arredondarPeso(q);
      if (v >= 1000) return decimal(v / 1000) + (u === 'g' ? ' kg' : ' l');
      return v + ' ' + u;
    }
    let v;
    if (u === 'colher') v = Math.max(0.5, Math.round(q * 2) / 2);
    else if (compra || u === 'dente') v = Math.ceil(q - 1e-9);
    else v = Math.max(0.5, Math.round(q * 2) / 2);
    return fracao(v) + ' ' + (v > 1 ? PLURAL[u] : SINGULAR_TXT[u] || u);
  }

  function ingredienteTexto(ing, f) {
    return ing.nome + ' — ' + (ing.u === 'q.b.' || !(ing.q > 0) ? 'q.b.' : formatarQtd(ing.q * f, ing.u).replace(/ un$/, ''));
  }

  function ordemSeccao(id) { const i = SECCAO_IDS.indexOf(id); return i < 0 ? 99 : i; }

  // Junta os ingredientes de todas as refeições (quantidades já ajustadas à família).
  function agregar(refeicoes, cfg) {
    const f = fator(cfg), mapa = new Map();
    refeicoes.forEach(ref => {
      const rec = ref.receita || ref;
      (rec.ingredientes || []).forEach(ing => {
        const k = chave(ing.nome);
        if (!k) return;
        let e = mapa.get(k);
        if (!e) { e = { chave: k, nome: ing.nome, seccao: ing.s, partes: {}, refeicoes: [] }; mapa.set(k, e); }
        const u = UNIDADES.includes(ing.u) ? ing.u : 'un';
        e.partes[u] = (e.partes[u] || 0) + (u === 'q.b.' ? 0 : (ing.q || 0) * f);
        if (!e.refeicoes.includes(rec.nome)) e.refeicoes.push(rec.nome);
      });
    });
    const out = [];
    mapa.forEach(e => {
      const nums = Object.keys(e.partes).filter(u => u !== 'q.b.' && e.partes[u] > 0);
      const qtd = nums.length ? nums.map(u => formatarQtd(e.partes[u], u, true)).join(' + ') : '';
      const basico = e.seccao === 'temperos' || BASICOS.includes(e.chave);
      out.push({ chave: e.chave, nome: e.nome, seccao: e.seccao, qtd, refeicoes: e.refeicoes, basico });
    });
    out.sort((a, b) => (a.basico - b.basico) || (ordemSeccao(a.seccao) - ordemSeccao(b.seccao)) || a.nome.localeCompare(b.nome, 'pt'));
    return out;
  }

  // ---------- Lista de compras ----------
  function idNovo() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  // Junta itens à lista; o mesmo produto (mesma chave) não se repete.
  // Vindo das refeições, a quantidade substitui a anterior das refeições; de outra origem, só preenche se faltar.
  function juntarLista(lista, itens) {
    const r = lista.slice();
    itens.forEach(it => {
      const k = chave(it.nome);
      const i = r.findIndex(x => chave(x.nome) === k);
      if (i < 0) {
        r.push({ id: idNovo(), nome: it.nome, seccao: it.seccao || 'casa', qtd: it.qtd || '', origem: it.origem || 'manual', comprado: false });
        return;
      }
      const x = Object.assign({}, r[i], { comprado: false });
      if (it.qtd && (!x.qtd || (x.origem === 'refeicoes' && it.origem === 'refeicoes'))) x.qtd = it.qtd;
      r[i] = x;
    });
    return r;
  }

  function naLista(lista, nome) { const k = chave(nome); return lista.some(x => chave(x.nome) === k); }

  function porSeccao(lista) {
    const g = new Map();
    lista.slice().sort((a, b) => (ordemSeccao(a.seccao) - ordemSeccao(b.seccao)) || a.nome.localeCompare(b.nome, 'pt'))
      .forEach(x => { if (!g.has(x.seccao)) g.set(x.seccao, []); g.get(x.seccao).push(x); });
    return Array.from(g, ([id, itens]) => ({ seccao: SECCOES.find(s => s.id === id) || { id, nome: id, icone: '•' }, itens }));
  }

  function textoLista(lista) {
    const falta = lista.filter(x => !x.comprado);
    if (!falta.length) return 'Lista de compras vazia.';
    const linhas = ['🛒 Lista de compras', ''];
    porSeccao(falta).forEach(g => {
      linhas.push(g.seccao.icone + ' ' + g.seccao.nome);
      g.itens.forEach(x => linhas.push('▫️ ' + x.nome + (x.qtd ? ' (' + x.qtd + ')' : '')));
      linhas.push('');
    });
    return linhas.join('\n').trim();
  }

  // Secção provável de um produto escrito à mão (pelo catálogo e pelos ingredientes das receitas).
  function adivinharSeccao(nome, catalogo, receitas) {
    const k = chave(nome);
    if (!k) return 'casa';
    for (const it of catalogo || []) if (chave(it.nome) === k) return it.seccao;
    for (const r of receitas || []) for (const i of r.ingredientes || []) if (chave(i.nome) === k) return i.s;
    for (const it of catalogo || []) { const c = chave(it.nome); if (c.length > 3 && (k.includes(c) || c.includes(k))) return it.seccao; }
    return 'casa';
  }

  // ---------- Claude ----------
  const ESQUEMA = {
    type: 'object', additionalProperties: false, required: ['receitas'],
    properties: {
      receitas: {
        type: 'array',
        items: {
          type: 'object', additionalProperties: false,
          required: ['nome', 'tempo', 'tipo', 'utensilios', 'ingredientes', 'passos', 'notaCriancas'],
          properties: {
            nome: { type: 'string' },
            tempo: { type: 'integer', description: 'minutos' },
            tipo: { type: 'string', enum: TIPOS },
            utensilios: { type: 'array', items: { type: 'string', enum: UTENSILIO_IDS } },
            ingredientes: {
              type: 'array',
              items: {
                type: 'object', additionalProperties: false, required: ['nome', 'quantidade', 'unidade', 'seccao'],
                properties: {
                  nome: { type: 'string' }, quantidade: { type: 'number' },
                  unidade: { type: 'string', enum: UNIDADES }, seccao: { type: 'string', enum: SECCAO_IDS },
                },
              },
            },
            passos: { type: 'array', items: { type: 'string' } },
            notaCriancas: { type: 'string' },
          },
        },
      },
    },
  };

  function descreverFamilia(cfg) {
    const p = [];
    if (cfg.adultos) p.push(cfg.adultos + (cfg.adultos === 1 ? ' adulto' : ' adultos'));
    if (cfg.criancas) p.push(cfg.criancas === 1 ? 'uma criança de 3 anos' : cfg.criancas + ' crianças de 3 anos');
    if (cfg.bebes) p.push(cfg.bebes === 1 ? 'um bebé (a comer papas e comida esmagada)' : cfg.bebes + ' bebés');
    return p.join(', ') || '2 adultos';
  }

  const SISTEMA = 'És um cozinheiro português que planeia as refeições da semana de uma família em Portugal. ' +
    'Escreves sempre em português de Portugal (ex.: "frigideira", "tacho", "natas", "fiambre", "ecrã").';

  function pedidoClaude(cfg, n, evitarNomes) {
    const tenho = UTENSILIOS.filter(u => (cfg.utensilios || []).includes(u.id)).map(u => u.nome + ' (' + u.id + ')');
    const linhas = [
      'Cria ' + n + (n === 1 ? ' receita nova' : ' receitas novas e diferentes entre si') + ' de almoço ou jantar para esta família: ' + descreverFamilia(cfg) + '.',
      '',
      'Regras:',
      '- Económicas: ingredientes baratos que há em qualquer supermercado português (Auchan, Continente, Pingo Doce). Nada de ingredientes caros ou difíceis de encontrar.',
      '- Simples: poucos passos, no máximo ~45 minutos de trabalho, sem técnicas difíceis.',
      '- Boas para crianças pequenas: sem picante, sabores suaves. Em "notaCriancas" diz como adaptar para a criança de 3 anos e para o bebé (cortar, esmagar, separar antes do sal...).',
      '- Utensílios disponíveis: ' + (tenho.join(', ') || 'só fogão') + '. Usa APENAS estes; em "utensilios" põe os ids que a receita usa.',
      cfg.excluir && cfg.excluir.length ? '- NUNCA uses: ' + cfg.excluir.join(', ') + ' (nem ingredientes desse tipo).' : '',
      evitarNomes && evitarNomes.length ? '- Não repitas estas receitas (já estão no plano ou saíram há pouco): ' + evitarNomes.join('; ') + '.' : '',
      cfg.extra ? '- Pedido da família: ' + cfg.extra : '',
      '- Varia: mistura carne, peixe e pratos vegetarianos/ovos/leguminosas, e varia arroz, massa, batata.',
      '- As quantidades são para 4 porções de adulto (a app ajusta-as à família).',
      '- Ingredientes com nomes simples, no singular quando se contam (ex.: "Cebola", "Ovo", "Peito de frango", "Arroz", "Atum"), ' +
        'com a unidade (g, ml, un, dente, lata, colher, pacote, molho, q.b. com quantidade 0) e a secção do supermercado: ' +
        SECCOES.map(s => s.id + ' = ' + s.nome).join(', ') + '. Não incluas água.',
      '- Passos curtos e claros, cada um uma frase ou duas, com temperaturas e tempos.',
    ];
    return { sistema: SISTEMA, texto: linhas.filter(Boolean).join('\n') };
  }

  // Pedido para copiar e colar numa conversa com o Claude (sem chave da API).
  function pedidoParaCopiar(cfg, n, evitarNomes) {
    const p = pedidoClaude(cfg, n, evitarNomes);
    const exemplo = { receitas: [{ nome: 'Arroz de frango', tempo: 40, tipo: 'carne', utensilios: ['fogao'],
      ingredientes: [{ nome: 'Peito de frango', quantidade: 500, unidade: 'g', seccao: 'talho' }, { nome: 'Sal', quantidade: 0, unidade: 'q.b.', seccao: 'temperos' }],
      passos: ['...'], notaCriancas: '...' }] };
    return SISTEMA + '\n\n' + p.texto + '\n\nResponde SÓ com JSON válido (sem mais texto), neste formato:\n' + JSON.stringify(exemplo);
  }

  function extrairJson(texto) {
    const t = String(texto || '').replace(/```(?:json)?/gi, '');
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a < 0 || b < a) throw new Error('Não encontrei JSON na resposta.');
    return JSON.parse(t.slice(a, b + 1));
  }

  function numero(v) { const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.')); return isFinite(n) && n > 0 ? n : 0; }

  // Resposta do Claude → receitas da app (valida e corrige o que for possível).
  function converterClaude(obj, catalogo, base) {
    const lista = Array.isArray(obj) ? obj : obj && obj.receitas;
    if (!Array.isArray(lista) || !lista.length) throw new Error('A resposta não tem receitas.');
    return lista.map((r, k) => {
      if (!r || !r.nome || !Array.isArray(r.ingredientes) || !r.ingredientes.length || !Array.isArray(r.passos) || !r.passos.length)
        throw new Error('A receita ' + (k + 1) + ' está incompleta.');
      const ingredientes = r.ingredientes.filter(i => i && i.nome && chave(i.nome) !== 'agua').map(i => {
        let q = numero(i.quantidade), u = normalizar(i.unidade).replace(/\.$/, '');
        if (u === 'kg') { q *= 1000; u = 'g'; } else if (u === 'l' || u === 'litro' || u === 'litros') { q *= 1000; u = 'ml'; }
        else if (u === 'qb' || u === 'q.b') u = 'q.b.';
        else if (!UNIDADES.includes(u)) u = q > 0 ? 'un' : 'q.b.';
        if (u !== 'q.b.' && !q) u = 'q.b.';
        const s = SECCAO_IDS.includes(i.seccao) ? i.seccao : adivinharSeccao(i.nome, catalogo, base);
        return { nome: String(i.nome).trim(), q: u === 'q.b.' ? 0 : q, u, s };
      });
      return {
        id: 'c-' + idNovo(), nome: String(r.nome).trim(), tempo: Math.round(numero(r.tempo)) || 30,
        tipo: TIPOS.includes(r.tipo) ? r.tipo : 'vegetariano',
        utensilios: (r.utensilios || []).filter(u => UTENSILIO_IDS.includes(u)), origem: 'claude',
        ingredientes, passos: r.passos.map(String), nota: r.notaCriancas ? String(r.notaCriancas) : '',
      };
    });
  }

  const exp = {
    UTENSILIOS, UNIDADES, TIPOS, GRUPOS, BASICOS, ESQUEMA, SISTEMA, normalizar, chave, daBase, cabe, excluida, gerarLocal,
    porcoes, fator, formatarQtd, ingredienteTexto, agregar, juntarLista, naLista, porSeccao, textoLista, adivinharSeccao,
    pedidoClaude, pedidoParaCopiar, extrairJson, converterClaude, idNovo, descreverFamilia,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = exp;
  else raiz.Logica = exp;
})(this);
