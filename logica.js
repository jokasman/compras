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

  // Identidade estável de uma receita: o id das da app, o nome das outras (Claude ou da família).
  function identidade(r) { return r.origem === 'app' || !r.origem ? r.id : 'n:' + chave(r.nome); }

  function baralhar(a, rnd) {
    const r = a.slice();
    for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
    return r;
  }

  // Escolhe `n` receitas da base que caibam nos utensílios e não tenham nada excluído, variando o tipo
  // e evitando as que saíram há pouco (`evitar`: ids). `fixas`: ids que já estão no plano e não se repetem.
  // `favoritas`: identidades (`identidade`) que saem mais vezes; `bloqueadas`: nunca saem.
  function gerarLocal(base, cfg, opc) {
    const n = opc.n, rnd = opc.rnd || Math.random;
    const evitar = new Set(opc.evitar || []), fixas = new Set(opc.fixas || []);
    const fav = new Set(opc.favoritas || []), bloq = new Set(opc.bloqueadas || []);
    const possiveis = base.filter(r => !fixas.has(r.id) && !bloq.has(identidade(r)) && cabe(r, cfg.utensilios) && !excluida(r, cfg.excluir));
    // Favoritas à frente com mais probabilidade (não sempre, para variar).
    const misturar = a => a.map(r => [rnd() - (fav.has(identidade(r)) ? 0.45 : 0), r]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
    const novas = misturar(possiveis.filter(r => !evitar.has(r.id)));
    const antigas = misturar(possiveis.filter(r => evitar.has(r.id)));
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
  // Bebé: com a idade em meses (`cfg.bebeMeses`), a porção e as notas seguem a idade; sem ela, ¼ de porção.
  function porcaoBebe(meses) {
    if (meses == null) return 0.25;
    if (meses < 6) return 0;
    if (meses < 9) return 0.15;
    if (meses < 12) return 0.25;
    if (meses < 24) return 0.35;
    return 0.5;
  }
  function notaBebe(meses) {
    if (meses == null) return 'Bebé: separa a porção antes do sal e de molhos picantes ou salgados; esmaga ou tritura conforme a idade.';
    if (meses < 6) return 'Até aos 6 meses o bebé só bebe leite: não conta nas porções.';
    if (meses < 9) return 'Bebé (' + meses + ' meses): puré liso ou bem esmagado, sem sal nem açúcar e sem mel. Carne, peixe e ovo bem cozidos e triturados; tira todas as espinhas.';
    if (meses < 12) return 'Bebé (' + meses + ' meses): esmagado com pedacinhos macios e tiras que pegue com os dedos. Sem sal nem açúcar e sem mel antes de 1 ano. Tira espinhas e ossos.';
    if (meses < 24) return 'Bebé (' + meses + ' meses): pode comer o mesmo, cortado em pedaços pequenos e com pouco sal. Uvas, tomate-cereja e salsichas cortados ao comprido; nada de frutos secos inteiros.';
    return 'Criança pequena: o mesmo da família, cortado em pedaços pequenos e com pouco sal.';
  }
  function porcoes(cfg) { return (cfg.adultos || 0) + 0.5 * (cfg.criancas || 0) + porcaoBebe(cfg.bebeMeses) * (cfg.bebes || 0); }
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
  // `opc.embalagens`: quantidade em embalagens (`qtd`) e a da receita em `precisa`;
  // `opc.despensa`: chaves do que há sempre em casa (marcadas `casa`). Cada refeição pode ter `fator` próprio
  // (pessoas dessa refeição, com as sobras) ou `mult` (multiplica o da família).
  function agregar(refeicoes, cfg, opc) {
    opc = opc || {};
    const f0 = fator(cfg), mapa = new Map(), despensa = new Set((opc.despensa || []).map(chave));
    refeicoes.forEach(ref => {
      const rec = ref.receita || ref, f = ref.fator != null ? ref.fator : f0 * (ref.mult || 1);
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
      const precisa = nums.length ? nums.map(u => formatarQtd(e.partes[u], u, true)).join(' + ') : '';
      const emb = opc.embalagens ? embalar(e.chave, e.partes) : null;
      const basico = e.seccao === 'temperos' || BASICOS.includes(e.chave);
      out.push({ chave: e.chave, nome: e.nome, seccao: e.seccao, qtd: emb || precisa, precisa: emb ? precisa : '',
        refeicoes: e.refeicoes, basico, casa: despensa.has(e.chave) });
    });
    const grupo = x => x.casa ? 2 : x.basico ? 1 : 0;
    out.sort((a, b) => (grupo(a) - grupo(b)) || (ordemSeccao(a.seccao) - ordemSeccao(b.seccao)) || a.nome.localeCompare(b.nome, 'pt'));
    return out;
  }

  // ---------- Lista de compras ----------
  function idNovo() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  // Junta itens à lista; o mesmo produto (mesma chave) não se repete.
  // Vindo das refeições, a quantidade substitui a anterior das refeições; de outra origem, só preenche se faltar.
  // Os itens tirados ficam marcados `apagado` (com a hora `em`), para a lista partilhada saber que saíram.
  const visiveis = lista => lista.filter(x => !x.apagado);

  function juntarLista(lista, itens, agora) {
    const r = lista.slice(), em = agora || Date.now();
    itens.forEach(it => {
      const k = chave(it.nome);
      const i = r.findIndex(x => !x.apagado && chave(x.nome) === k);
      if (i < 0) {
        r.push({ id: idNovo(), nome: it.nome, seccao: it.seccao || 'casa', qtd: it.qtd || '', origem: it.origem || 'manual', comprado: false, em });
        return;
      }
      const x = Object.assign({}, r[i], { comprado: false, em });
      if (it.qtd && (!x.qtd || (x.origem === 'refeicoes' && it.origem === 'refeicoes'))) x.qtd = it.qtd;
      r[i] = x;
    });
    return r;
  }

  function mudarItem(lista, id, mudancas, agora) {
    return lista.map(x => x.id === id ? Object.assign({}, x, mudancas, { em: agora || Date.now() }) : x);
  }
  function tirarItens(lista, teste, agora) {
    const em = agora || Date.now();
    return lista.map(x => !x.apagado && teste(x) ? { id: x.id, nome: x.nome, seccao: x.seccao, apagado: true, em } : x);
  }
  // Apaga de vez os itens tirados há mais de `dias`.
  function limparApagados(lista, dias, agora) {
    const limite = (agora || Date.now()) - dias * 864e5;
    return lista.filter(x => !x.apagado || x.em > limite);
  }

  // Junta duas cópias da lista (deste telemóvel e da partilhada): por item, ganha a mudança mais recente;
  // o mesmo produto acrescentado nos dois lados fica uma vez só.
  function fundirListas(a, b) {
    const m = new Map();
    a.concat(b).forEach(x => { const y = m.get(x.id); if (!y || (x.em || 0) > (y.em || 0)) m.set(x.id, x); });
    const r = Array.from(m.values()), vistos = new Map();
    r.slice().sort((x, y) => (y.em || 0) - (x.em || 0)).forEach(x => {
      if (x.apagado) return;
      const k = chave(x.nome);
      if (vistos.has(k)) { const i = r.indexOf(x); r[i] = { id: x.id, nome: x.nome, seccao: x.seccao, apagado: true, em: x.em }; }
      else vistos.set(k, x);
    });
    return r.sort((x, y) => String(x.id).localeCompare(String(y.id)));
  }

  function naLista(lista, nome) { const k = chave(nome); return lista.some(x => !x.apagado && chave(x.nome) === k); }

  // `ordem`: ids das secções pela ordem do supermercado da pessoa (as que faltarem vão no fim, pela ordem normal).
  function porSeccao(lista, ordem) {
    const pos = id => { const i = ordem ? ordem.indexOf(id) : -1; return i < 0 ? 100 + ordemSeccao(id) : i; };
    const g = new Map();
    visiveis(lista).sort((a, b) => (pos(a.seccao) - pos(b.seccao)) || a.nome.localeCompare(b.nome, 'pt'))
      .forEach(x => { if (!g.has(x.seccao)) g.set(x.seccao, []); g.get(x.seccao).push(x); });
    return Array.from(g, ([id, itens]) => ({ seccao: SECCOES.find(s => s.id === id) || { id, nome: id, icone: '•' }, itens }));
  }

  function textoLista(lista, ordem) {
    const falta = visiveis(lista).filter(x => !x.comprado);
    if (!falta.length) return 'Lista de compras vazia.';
    const linhas = ['🛒 Lista de compras', ''];
    porSeccao(falta, ordem).forEach(g => {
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

  // ---------- Embalagens ----------
  // Tamanho habitual no supermercado: [nome do ingrediente, quantidade, unidade, embalagem, texto do tamanho].
  const EMBALAGENS = [
    ['Leite', 1000, 'ml', 'pacote', '1 l'], ['Natas', 200, 'ml', 'pacote', '200 ml'], ['Leite de coco', 1, 'lata', 'lata', '400 ml'],
    ['Arroz', 1000, 'g', 'pacote', '1 kg'], ['Arroz carolino', 1000, 'g', 'pacote', '1 kg'], ['Massa', 500, 'g', 'pacote', '500 g'],
    ['Esparguete', 500, 'g', 'pacote', '500 g'], ['Massinhas para sopa', 250, 'g', 'pacote', '250 g'], ['Placas de lasanha', 500, 'g', 'pacote', '500 g'],
    ['Farinha', 1000, 'g', 'pacote', '1 kg'], ['Açúcar', 1000, 'g', 'pacote', '1 kg'], ['Pão ralado', 250, 'g', 'pacote', '250 g'],
    ['Lentilhas', 500, 'g', 'pacote', '500 g'], ['Lentilhas vermelhas', 500, 'g', 'pacote', '500 g'], ['Batata palha', 200, 'g', 'pacote', '200 g'],
    ['Polpa de tomate', 500, 'g', 'pacote', '500 g'], ['Queijo ralado', 150, 'g', 'pacote', '150 g'],
    ['Queijo mozzarella ralado', 200, 'g', 'pacote', '200 g'], ['Manteiga', 250, 'g', 'embalagem', '250 g'],
    ['Iogurte natural', 4, 'un', 'pack', '4'], ['Ovo', 6, 'un', 'caixa', '6'], ['Tortilhas de trigo', 8, 'un', 'pacote', '8'],
    ['Pão de forma', 20, 'un', 'pacote', '20 fatias'], ['Queijo fatiado', 10, 'un', 'pacote', '10 fatias'],
    ['Carne picada', 500, 'g', 'embalagem', '500 g'], ['Peito de frango', 500, 'g', 'embalagem', '~500 g'],
    ['Coxas de frango', 1000, 'g', 'embalagem', '~1 kg'], ['Bifes de peru', 500, 'g', 'embalagem', '~500 g'],
    ['Febras de porco', 600, 'g', 'embalagem', '~600 g'], ['Batata', 2000, 'g', 'saco', '2 kg'],
    ['Cogumelos laminados', 250, 'g', 'cuvete', '250 g'], ['Ervilhas', 1000, 'g', 'saco', '1 kg'], ['Espinafres', 750, 'g', 'saco', '750 g'],
    ['Feijão-verde', 1000, 'g', 'saco', '1 kg'], ['Pescada', 1000, 'g', 'saco', '1 kg'], ['Filetes de pescada congelados', 800, 'g', 'saco', '800 g'],
    ['Bacalhau desfiado congelado', 400, 'g', 'saco', '400 g'], ['Legumes para saltear', 400, 'g', 'saco', '400 g'],
    ['Legumes para cozer a vapor', 400, 'g', 'saco', '400 g'], ['Fiambre em cubos', 150, 'g', 'embalagem', '150 g'],
    ['Fiambre', 200, 'g', 'embalagem', '200 g'], ['Salsichas', 8, 'un', 'lata', '8'], ['Atum', 3, 'lata', 'pack', '3 latas'],
  ];
  const PLURAL_EMB = { pacote: 'pacotes', saco: 'sacos', caixa: 'caixas', embalagem: 'embalagens', cuvete: 'cuvetes', pack: 'packs',
    lata: 'latas', frasco: 'frascos' };
  const MAPA_EMB = new Map(EMBALAGENS.map(([n, q, u, e, t]) => [chave(n), { q, u, e, t }]));

  // Texto em embalagens (ex.: "1 pacote de 1 l") ou null se não houver tamanho conhecido.
  function embalar(k, partes) {
    const e = MAPA_EMB.get(k);
    const nums = Object.keys(partes).filter(u => u !== 'q.b.' && partes[u] > 0);
    if (!e || nums.length !== 1 || nums[0] !== e.u) return null;
    const n = Math.max(1, Math.ceil(partes[e.u] / e.q - 0.05));
    return n + ' ' + (n > 1 ? PLURAL_EMB[e.e] : e.e) + ' de ' + e.t;
  }

  // ---------- Plano por dias ----------
  // Cada refeição do plano é uma "vaga": um dia (data real) + almoço ou jantar, com as suas pessoas e um modo:
  // 'cozinhar' (leva receita), 'sobras' (come-se o que sobrou da vaga `de`, que fica maior) ou 'nada'.
  // `semana[chave]` guarda só as vagas que a pessoa mudou; as outras seguem `cfg.horas` e a família de `cfg`.
  const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const DIAS_LONGOS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const HORAS = [{ id: 'almoco', nome: 'Almoço' }, { id: 'jantar', nome: 'Jantar' }];
  const MODOS = ['nada', 'cozinhar', 'sobras'];
  const PESSOAS = ['adultos', 'criancas', 'bebes'];

  function hojeIso(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  // Datas ISO a partir de `inicio`, `n` dias (contas em UTC para não haver saltos com a hora de verão).
  function diasPlano(inicio, n) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(inicio || '');
    if (!m) return [];
    const t0 = Date.UTC(+m[1], +m[2] - 1, +m[3]), r = [];
    for (let i = 0; i < n; i++) r.push(new Date(t0 + i * 864e5).toISOString().slice(0, 10));
    return r;
  }
  function diaSemana(iso) { const m = iso.split('-'); return new Date(Date.UTC(+m[0], +m[1] - 1, +m[2])).getUTCDay(); }
  function dataCurta(iso) { const m = iso.split('-'); return m[2] + '/' + m[1]; }
  function nomeVaga(data, hora) {
    return DIAS_SEMANA[diaSemana(data)] + ' ' + dataCurta(data) + ' · ' + ((HORAS.find(h => h.id === hora) || {}).nome || hora);
  }
  const somaPessoas = (a, b) => ({ adultos: a.adultos + b.adultos, criancas: a.criancas + b.criancas, bebes: a.bebes + b.bebes });

  // Lista das vagas, pela ordem, com as pessoas e, nas de cozinhar, o total com as sobras (`total`, `porcoes`, `sobrasPara`).
  // Sobras só valem de uma vaga de cozinhar anterior (`deValido`).
  function organizar(cfg, semana) {
    semana = semana || {};
    const horas = cfg.horas || ['jantar'], r = [];
    diasPlano(cfg.inicio, cfg.nDias || 7).forEach(data => HORAS.forEach(h => {
      const k = data + '|' + h.id, s = semana[k] || {};
      const v = { chave: k, data, hora: h.id, nome: nomeVaga(data, h.id),
        modo: MODOS.includes(s.modo) ? s.modo : horas.includes(h.id) ? 'cozinhar' : 'nada', de: s.de || '' };
      PESSOAS.forEach(c => { v[c] = s[c] != null ? Math.max(0, +s[c] || 0) : (cfg[c] || 0); });
      r.push(v);
    }));
    const pos = new Map(r.map((v, i) => [v.chave, i]));
    r.forEach(v => { if (v.modo === 'cozinhar') { v.total = { adultos: v.adultos, criancas: v.criancas, bebes: v.bebes }; v.sobrasPara = []; } });
    r.forEach((v, i) => {
      if (v.modo !== 'sobras') return;
      const o = pos.has(v.de) ? r[pos.get(v.de)] : null;
      v.deValido = !!(o && o.modo === 'cozinhar' && pos.get(v.de) < i);
      if (v.deValido) { o.total = somaPessoas(o.total, v); o.sobrasPara.push(v.chave); }
    });
    r.forEach(v => { if (v.total) v.porcoes = porcoes(Object.assign({}, v.total, { bebeMeses: cfg.bebeMeses })); });
    return r;
  }
  // A vaga de cozinhar anterior mais próxima (para as sobras por omissão).
  function anteriorCozinhada(vagas, chave) {
    const i = vagas.findIndex(v => v.chave === chave);
    for (let j = i - 1; j >= 0; j--) if (vagas[j].modo === 'cozinhar') return vagas[j].chave;
    return '';
  }
  const fatorPorcoes = p => Math.max(0.25, p) / 4;

  // Põe cada refeição do plano numa vaga de cozinhar: as que já têm vaga livre ficam (as fixas primeiro),
  // as outras vão para as vagas livres pela ordem; as que não cabem ficam sem vaga (''). Devolve cópias, pela ordem das vagas.
  function encaixar(plano, chaves) {
    const livres = new Set(chaves), out = plano.map(p => Object.assign({}, p, { vaga: '' }));
    const ordem = [...out.keys()].sort((a, b) => (out[b].fixa ? 1 : 0) - (out[a].fixa ? 1 : 0) || a - b);
    ordem.forEach(i => { const v = plano[i].vaga; if (v && livres.has(v)) { out[i].vaga = v; livres.delete(v); } });
    ordem.forEach(i => { if (!out[i].vaga && livres.size) { const v = chaves.find(c => livres.has(c)); out[i].vaga = v; livres.delete(v); } });
    const pos = new Map(chaves.map((c, i) => [c, i]));
    return out.map((p, i) => [p, i]).sort((a, b) => (a[0].vaga ? pos.get(a[0].vaga) : 1e9) - (b[0].vaga ? pos.get(b[0].vaga) : 1e9) || a[1] - b[1]).map(x => x[0]);
  }

  // ---------- Receitas escritas à mão ----------
  const UNID_TEXTO = [
    [/^(kg|kilos?|quilos?)$/, 'g', 1000], [/^(g|gr|gramas?)$/, 'g', 1], [/^(l|lt|litros?)$/, 'ml', 1000], [/^dl$/, 'ml', 100],
    [/^(ml|mililitros?)$/, 'ml', 1], [/^(un|unid|unidades?)$/, 'un', 1], [/^dentes?$/, 'dente', 1], [/^latas?$/, 'lata', 1],
    [/^(colher|colheres)( de sopa)?$/, 'colher', 1], [/^pacotes?$/, 'pacote', 1], [/^molhos?$/, 'molho', 1],
  ];
  const RE_NUM = '(\\d+(?:[.,]\\d+)?|½|1/2)';
  const RE_UNI = '(kg|kilos?|quilos?|gramas?|gr|g|litros?|lt|l|dl|ml|mililitros?|unidades?|unid|un|dentes?|latas?|colher(?:es)?(?: de sopa)?|pacotes?|molhos?)';
  function lerNumero(t) { return t === '½' || t === '1/2' ? 0.5 : parseFloat(t.replace(',', '.')); }
  function lerUnidade(t) {
    if (!t) return ['un', 1];
    const n = normalizar(t);
    for (const [re, u, m] of UNID_TEXTO) if (re.test(n)) return [u, m];
    return ['un', 1];
  }
  function capitalizar(t) { t = t.trim(); return t.charAt(0).toUpperCase() + t.slice(1); }
  // Uma linha como "500 g peito de frango", "2 cebolas", "Arroz: 300 g", "1 lata de atum" ou "sal q.b.".
  function lerIngrediente(linha) {
    let t = String(linha || '').replace(/^[\s\-•*·]+/, '').trim();
    if (!t) return null;
    if (/\bq\.?\s?b\.?$/i.test(t)) return { nome: capitalizar(t.replace(/[:\-–]?\s*q\.?\s?b\.?$/i, '')), q: 0, u: 'q.b.' };
    let m = new RegExp('^' + RE_NUM + '\\s*' + RE_UNI + '?\\.?\\s+(?:de\\s+)?(.+)$', 'i').exec(t);
    if (m) { const [u, f] = lerUnidade(m[2]); return { nome: capitalizar(m[3]), q: lerNumero(m[1]) * f, u }; }
    m = new RegExp('^(.+?)\\s*[:\\-–]?\\s+' + RE_NUM + '\\s*' + RE_UNI + '?\\.?$', 'i').exec(t);
    if (m) { const [u, f] = lerUnidade(m[3]); return { nome: capitalizar(m[1]), q: lerNumero(m[2]) * f, u }; }
    return { nome: capitalizar(t), q: 0, u: 'q.b.' };
  }

  // ---------- Preços ----------
  // Quantas embalagens/unidades diz o texto da quantidade ("2 pacotes de 1 kg" → 2; "340 g" → 1).
  function vezesQtd(qtd) {
    const m = /^(\d+)\s*(pacote|saco|caixa|embalage|cuvete|pack|lata|frasco|un\b|dente|molho)/i.exec(String(qtd || '').trim());
    return m ? +m[1] : 1;
  }
  // `precos`: chave → preço de uma embalagem/unidade, em cêntimos.
  function estimarPreco(lista, precos) {
    let cent = 0, com = 0, sem = 0;
    visiveis(lista).forEach(x => {
      const p = precos[chave(x.nome)];
      if (p > 0) { cent += p * vezesQtd(x.qtd); com++; } else sem++;
    });
    return { cent, com, sem };
  }
  function euros(cent) { return (Math.round(cent) / 100).toFixed(2).replace('.', ',') + ' €'; }
  function lerEuros(t) {
    const v = parseFloat(String(t || '').replace('€', '').replace(',', '.').trim());
    return isFinite(v) && v >= 0 ? Math.round(v * 100) : null;
  }

  // ---------- Compras habituais ----------
  function registarCompra(hist, item, agora) {
    const k = chave(item.nome), h = hist[k] || { nome: item.nome, seccao: item.seccao, vezes: 0 };
    const r = Object.assign({}, hist);
    r[k] = Object.assign({}, h, { vezes: h.vezes + 1, ultima: agora || Date.now(), seccao: item.seccao || h.seccao });
    return r;
  }
  function maisComprados(hist, n) {
    return Object.keys(hist).map(k => Object.assign({ chave: k }, hist[k])).filter(h => h.vezes >= 2)
      .sort((a, b) => (b.vezes - a.vezes) || ((b.ultima || 0) - (a.ultima || 0))).slice(0, n);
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
    if (cfg.bebes) {
      const idade = cfg.bebeMeses != null ? ' de ' + cfg.bebeMeses + ' meses' : ' (a comer papas e comida esmagada)';
      p.push((cfg.bebes === 1 ? 'um bebé' : cfg.bebes + ' bebés') + idade);
    }
    return p.join(', ') || '2 adultos';
  }

  const SISTEMA = 'És um cozinheiro português que planeia as refeições da semana de uma família em Portugal. ' +
    'Escreves sempre em português de Portugal (ex.: "frigideira", "tacho", "natas", "fiambre", "ecrã").';

  // `opc.gostamos`/`opc.nunca`: nomes de receitas favoritas e das que não se querem.
  function pedidoClaude(cfg, n, evitarNomes, opc) {
    opc = opc || {};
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
      opc.sobras ? '- Algumas refeições também dão sobras para comer noutra refeição (por exemplo, marmita para o trabalho): inclui pratos que se aqueçam bem no dia seguinte.' : '',
      opc.gostamos && opc.gostamos.length ? '- A família gosta destas receitas (inspira-te no estilo, sem as repetir): ' + opc.gostamos.join('; ') + '.' : '',
      opc.nunca && opc.nunca.length ? '- A família NÃO quer estas receitas nem parecidas: ' + opc.nunca.join('; ') + '.' : '',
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
  function pedidoParaCopiar(cfg, n, evitarNomes, opc) {
    const p = pedidoClaude(cfg, n, evitarNomes, opc);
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
    pedidoClaude, pedidoParaCopiar, extrairJson, converterClaude, idNovo, descreverFamilia, identidade, porcaoBebe, notaBebe,
    EMBALAGENS, embalar, DIAS_SEMANA, DIAS_LONGOS, HORAS, MODOS, hojeIso, diasPlano, diaSemana, dataCurta, nomeVaga, organizar,
    anteriorCozinhada, fatorPorcoes, encaixar, lerIngrediente, vezesQtd, estimarPreco, euros, lerEuros,
    registarCompra, maisComprados, visiveis, mudarItem, tirarItens, limparApagados, fundirListas,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = exp;
  else raiz.Logica = exp;
})(this);
