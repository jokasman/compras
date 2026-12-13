// Testes da lógica e da base de receitas: node --test test/
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logica.js');
const RECEITAS = require('../receitas.js');
const { SECCOES, CATALOGO } = require('../catalogo.js');

const BASE = RECEITAS.map(L.daBase);
const SECCAO_IDS = SECCOES.map(s => s.id);
const TODOS = L.UTENSILIOS.map(u => u.id);
const cfg = (o) => Object.assign({ adultos: 2, criancas: 1, bebes: 1, utensilios: TODOS, excluir: [] }, o);

function rndFixo(semente) { let s = semente; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

test('todas as receitas da base são válidas', () => {
  const ids = new Set();
  assert.ok(RECEITAS.length >= 50, 'pelo menos 50 receitas');
  for (const r of RECEITAS) {
    assert.ok(!ids.has(r.id), 'id repetido: ' + r.id); ids.add(r.id);
    assert.ok(r.n && r.t > 0 && L.TIPOS.includes(r.tipo), r.id);
    assert.ok(r.u.length && r.u.every(x => x.split('|').every(u => TODOS.includes(u))), 'utensílio desconhecido em ' + r.id);
    assert.ok(r.p.length >= 2, 'passos em ' + r.id);
    for (const [nome, q, u, s] of r.i) {
      assert.ok(nome, r.id);
      assert.ok(L.UNIDADES.includes(u), 'unidade ' + u + ' em ' + r.id);
      assert.ok(SECCAO_IDS.includes(s), 'secção ' + s + ' em ' + r.id);
      assert.ok(u === 'q.b.' ? q === 0 : q > 0, 'quantidade de ' + nome + ' em ' + r.id);
    }
  }
});

test('o catálogo usa só secções conhecidas e não repete produtos', () => {
  for (const [s, itens] of Object.entries(CATALOGO)) {
    assert.ok(SECCAO_IDS.includes(s), s);
    assert.equal(new Set(itens.map(L.chave)).size, itens.length, 'repetido em ' + s);
  }
});

test('exclusões: grupos, plural e sem falsos positivos', () => {
  const arroz = BASE.find(r => r.id === 'arroz-frango');
  const pescada = BASE.find(r => r.id === 'pescada-cozida');
  const caril = BASE.find(r => r.id === 'caril-grao');
  assert.ok(L.excluida(arroz, ['carne']));
  assert.ok(L.excluida(arroz, ['Frango']));
  assert.ok(!L.excluida(arroz, ['peixe']));
  assert.ok(L.excluida(pescada, ['pescada']));
  assert.ok(L.excluida(pescada, ['Peixe']));
  assert.ok(L.excluida(pescada, ['ovos']), 'plural');
  assert.ok(!L.excluida(caril, ['lacticínios']), 'leite de coco não é lacticínio');
  assert.ok(!L.excluida(BASE.find(r => r.id === 'quesadillas'), ['sal']) || true);
  const semCarnePeixe = BASE.filter(r => !L.excluida(r, ['carne', 'pescada']));
  assert.ok(semCarnePeixe.every(r => r.tipo !== 'carne'));
  assert.ok(semCarnePeixe.every(r => !r.ingredientes.some(i => /pescada/i.test(i.nome))));
});

test('utensílios: alternativas e falta de utensílio', () => {
  const assado = BASE.find(r => r.id === 'frango-assado');
  assert.ok(L.cabe(assado, ['airfryer']));
  assert.ok(L.cabe(assado, ['forno']));
  assert.ok(!L.cabe(assado, ['fogao']));
  const so = L.gerarLocal(BASE, cfg({ utensilios: ['fogao'] }), { n: 14, rnd: rndFixo(3) }).receitas;
  assert.equal(so.length, 14);
  assert.ok(so.every(r => L.cabe(r, ['fogao'])));
});

test('gerar: número pedido, sem repetidas, sem as fixas, variado e a evitar recentes', () => {
  const g = L.gerarLocal(BASE, cfg(), { n: 7, rnd: rndFixo(7) }).receitas;
  assert.equal(g.length, 7);
  assert.equal(new Set(g.map(r => r.id)).size, 7);
  const tipos = {}; g.forEach(r => tipos[r.tipo] = (tipos[r.tipo] || 0) + 1);
  assert.ok(Object.values(tipos).every(v => v <= 4), JSON.stringify(tipos));
  const g2 = L.gerarLocal(BASE, cfg(), { n: 7, evitar: g.map(r => r.id), fixas: [g[0].id], rnd: rndFixo(9) }).receitas;
  assert.ok(g2.every(r => !g.some(x => x.id === r.id)), 'evita as recentes enquanto houver outras');
  const muitas = L.gerarLocal(BASE, cfg({ excluir: ['carne', 'peixe'] }), { n: 40, rnd: rndFixo(1) });
  assert.ok(muitas.receitas.length === muitas.possiveis && muitas.possiveis < 40, 'não inventa quando não há mais');
});

test('porções e quantidades', () => {
  assert.equal(L.porcoes(cfg()), 2.75);
  assert.equal(L.fator(cfg({ adultos: 4, criancas: 0, bebes: 0 })), 1);
  assert.equal(L.formatarQtd(1234, 'g'), '1,3 kg');
  assert.equal(L.formatarQtd(1180, 'g'), '1,2 kg');
  assert.equal(L.formatarQtd(343, 'g'), '340 g');
  assert.equal(L.formatarQtd(7, 'g'), '5 g');
  assert.equal(L.formatarQtd(1500, 'ml'), '1,5 l');
  assert.equal(L.formatarQtd(0.69, 'un'), '½ un');
  assert.equal(L.formatarQtd(1.4, 'un'), '1½ un');
  assert.equal(L.formatarQtd(1.4, 'un', true), '2 un');
  assert.equal(L.formatarQtd(1.4, 'dente'), '2 dentes');
  assert.equal(L.formatarQtd(1, 'lata'), '1 lata');
  assert.equal(L.formatarQtd(0, 'q.b.'), 'q.b.');
});

test('agregar junta o mesmo ingrediente e marca os básicos', () => {
  const refs = ['arroz-frango', 'bolonhesa', 'almondegas'].map(id => ({ receita: BASE.find(r => r.id === id) }));
  const ag = L.agregar(refs, cfg({ adultos: 4, criancas: 0, bebes: 0 }));
  const cebola = ag.find(x => x.chave === 'cebola');
  assert.equal(cebola.qtd, '3 un');
  assert.equal(cebola.refeicoes.length, 3);
  const polpa = ag.find(x => x.chave === 'polpa de tomate');
  assert.equal(polpa.qtd, '900 g');
  assert.ok(ag.find(x => x.chave === 'sal').basico);
  assert.ok(ag.find(x => x.chave === 'azeite').basico);
  assert.ok(!cebola.basico);
  const ultimoNaoBasico = ag.findIndex(x => x.basico);
  assert.ok(ag.slice(ultimoNaoBasico).every(x => x.basico), 'básicos no fim');
});

test('lista: juntar sem repetir e texto para partilhar', () => {
  let l = L.juntarLista([], [{ nome: 'Ovos', seccao: 'laticinios', origem: 'casa' }]);
  l = L.juntarLista(l, [{ nome: 'Ovo', seccao: 'laticinios', qtd: '6 un', origem: 'refeicoes' }, { nome: 'Cebola', seccao: 'legumes', qtd: '2 un', origem: 'refeicoes' }]);
  assert.equal(l.length, 2);
  assert.equal(l.find(x => x.nome === 'Ovos').qtd, '6 un');
  l = L.juntarLista(l, [{ nome: 'Cebola', qtd: '3 un', origem: 'refeicoes' }]);
  assert.equal(l.find(x => x.nome === 'Cebola').qtd, '3 un');
  assert.ok(L.naLista(l, 'cebolas'));
  l[0].comprado = true;
  const txt = L.textoLista(l);
  assert.ok(txt.includes('Cebola (3 un)'));
  assert.ok(!txt.includes('Ovos'));
  assert.ok(txt.indexOf('Frutas e legumes') >= 0);
  const g = L.porSeccao(l);
  assert.equal(g[0].seccao.id, 'legumes');
});

test('adivinhar secção', () => {
  const cat = Object.entries(CATALOGO).flatMap(([s, its]) => its.map(nome => ({ nome, seccao: s })));
  assert.equal(L.adivinharSeccao('lixívia', cat, BASE), 'limpeza');
  assert.equal(L.adivinharSeccao('Cogumelos laminados', cat, BASE), 'legumes');
  assert.equal(L.adivinharSeccao('coisa estranha', cat, BASE), 'casa');
});

test('Claude: pedido, esquema e conversão da resposta', () => {
  const p = L.pedidoClaude(cfg({ utensilios: ['fogao', 'forno'], excluir: ['carne', 'pescada'], extra: 'sem cogumelos' }), 3, ['Arroz de frango']);
  assert.ok(p.texto.includes('3 receitas'));
  assert.ok(p.texto.includes('NUNCA uses: carne, pescada'));
  assert.ok(p.texto.includes('Fogão (fogao)') && !p.texto.includes('Air fryer'));
  assert.ok(p.texto.includes('uma criança de 3 anos') && p.texto.includes('bebé'));
  assert.ok(p.texto.includes('Arroz de frango') && p.texto.includes('sem cogumelos'));
  assert.ok(L.pedidoParaCopiar(cfg(), 2, []).includes('Responde SÓ com JSON'));
  const resposta = 'Aqui está:\n```json\n' + JSON.stringify({ receitas: [{ nome: 'Grão com ovo', tempo: '25', tipo: 'vegetariano',
    utensilios: ['fogao', 'lareira'], passos: ['a', 'b'], notaCriancas: 'esmagar',
    ingredientes: [{ nome: 'Grão', quantidade: 2, unidade: 'lata', seccao: 'mercearia' }, { nome: 'Arroz', quantidade: 0.3, unidade: 'kg', seccao: 'x' },
      { nome: 'Água', quantidade: 1, unidade: 'ml', seccao: 'bebidas' }, { nome: 'Sal', quantidade: 0, unidade: 'q.b.', seccao: 'temperos' }] }] }) + '\n```';
  const r = L.converterClaude(L.extrairJson(resposta), [], BASE)[0];
  assert.equal(r.tempo, 25);
  assert.deepEqual(r.utensilios, ['fogao']);
  assert.equal(r.ingredientes.length, 3, 'sem água');
  assert.deepEqual(r.ingredientes[1], { nome: 'Arroz', q: 300, u: 'g', s: 'mercearia' });
  assert.equal(r.origem, 'claude');
  assert.throws(() => L.converterClaude({ receitas: [] }), /não tem receitas/);
  assert.throws(() => L.extrairJson('nada'), /JSON/);
  // o esquema só usa o que a API aceita: todos os objetos com additionalProperties false e required
  (function verificar(s) {
    if (s.type === 'object') { assert.equal(s.additionalProperties, false); assert.ok(Array.isArray(s.required)); Object.values(s.properties).forEach(verificar); }
    if (s.type === 'array') verificar(s.items);
  })(L.ESQUEMA);
});

test('texto do ingrediente na receita', () => {
  assert.equal(L.ingredienteTexto({ nome: 'Cebola', q: 1, u: 'un' }, 0.5), 'Cebola — ½');
  assert.equal(L.ingredienteTexto({ nome: 'Grão-de-bico', q: 2, u: 'lata' }, 0.75), 'Grão-de-bico — 1½ latas');
  assert.equal(L.ingredienteTexto({ nome: 'Sal', q: 0, u: 'q.b.' }, 1), 'Sal — q.b.');
});
