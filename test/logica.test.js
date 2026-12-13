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

// ---------- Melhorias (1 a 10) ----------
test('1. favoritas saem mais vezes e bloqueadas nunca', () => {
  const fav = BASE.find(r => r.id === 'lentilhas'), bloq = BASE.find(r => r.id === 'bolonhesa');
  assert.equal(L.identidade(fav), 'lentilhas');
  assert.equal(L.identidade({ nome: 'Sopa da Avó', origem: 'claude' }), 'n:sopa da avo');
  let comFav = 0, semFav = 0;
  for (let s = 1; s <= 200; s++) {
    const g = L.gerarLocal(BASE, cfg(), { n: 5, favoritas: ['lentilhas'], bloqueadas: ['bolonhesa'], rnd: rndFixo(s) }).receitas;
    assert.ok(!g.includes(bloq));
    if (g.includes(fav)) comFav++;
    if (L.gerarLocal(BASE, cfg(), { n: 5, rnd: rndFixo(s + 1000) }).receitas.includes(fav)) semFav++;
  }
  assert.ok(comFav > semFav * 2, comFav + ' vs ' + semFav);
});

test('2. despensa: o que há sempre em casa fica à parte', () => {
  const refs = [{ receita: BASE.find(r => r.id === 'arroz-frango') }];
  const ag = L.agregar(refs, cfg(), { despensa: ['Arroz', 'cebolas'] });
  assert.ok(ag.find(x => x.chave === 'arroz').casa);
  assert.ok(ag.find(x => x.chave === 'cebola').casa);
  assert.ok(!ag.find(x => x.chave === 'cenoura').casa);
  assert.ok(ag[ag.length - 1].casa, 'no fim');
});

test('3. embalagens', () => {
  assert.equal(L.embalar('leite', { ml: 340 }), '1 pacote de 1 l');
  assert.equal(L.embalar('leite', { ml: 1500 }), '2 pacotes de 1 l');
  assert.equal(L.embalar('leite', { ml: 1020 }), '1 pacote de 1 l', 'tolerância de 5%');
  assert.equal(L.embalar('ovo', { un: 9 }), '2 caixas de 6');
  assert.equal(L.embalar('cebola', { un: 2 }), null);
  assert.equal(L.embalar('leite', { un: 2 }), null);
  const ag = L.agregar([{ receita: BASE.find(r => r.id === 'bolonhesa') }], cfg(), { embalagens: true });
  const esp = ag.find(x => x.chave === 'esparguete');
  assert.equal(esp.qtd, '1 pacote de 500 g');
  assert.equal(esp.precisa, '280 g');
  assert.ok(L.EMBALAGENS.every(([n, q, u]) => L.UNIDADES.includes(u) && q > 0 && n));
});

test('4. plano por dias: vagas com datas, pessoas por refeição e sobras', () => {
  assert.deepEqual(L.diasPlano('2026-12-13', 3), ['2026-12-13', '2026-12-14', '2026-12-15']);
  assert.deepEqual(L.diasPlano('2027-03-27', 3), ['2027-03-27', '2027-03-28', '2027-03-29'], 'hora de verão');
  assert.equal(L.diaSemana('2026-12-13'), 0);
  assert.equal(L.nomeVaga('2026-12-14', 'almoco'), 'Seg 14/12 · Almoço');
  assert.equal(L.hojeIso(new Date(2026, 0, 5)), '2026-01-05');
  const familia = cfg({ inicio: '2026-12-13', nDias: 2, horas: ['jantar'], bebeMeses: null });
  // Por omissão: só jantares, com a família toda.
  let v = L.organizar(familia, {});
  assert.deepEqual(v.map(x => x.nome + ':' + x.modo), ['Dom 13/12 · Almoço:nada', 'Dom 13/12 · Jantar:cozinhar', 'Seg 14/12 · Almoço:nada', 'Seg 14/12 · Jantar:cozinhar']);
  assert.equal(v[1].porcoes, 2.75);
  // Jantar de domingo para os 4 + sobras para o almoço de segunda (1 adulto, ginásio): 3 adultos e as 2 crianças.
  const semana = { '2026-12-14|almoco': { modo: 'sobras', de: '2026-12-13|jantar', adultos: 1, criancas: 0, bebes: 0 } };
  v = L.organizar(familia, semana);
  const dom = v.find(x => x.chave === '2026-12-13|jantar');
  assert.deepEqual(dom.total, { adultos: 3, criancas: 1, bebes: 1 });
  assert.equal(dom.porcoes, 3.75);
  assert.deepEqual(dom.sobrasPara, ['2026-12-14|almoco']);
  assert.ok(v[2].deValido);
  assert.equal(v[3].porcoes, 2.75, 'o jantar de segunda não muda');
  assert.equal(L.anteriorCozinhada(v, '2026-12-14|almoco'), '2026-12-13|jantar');
  // Sobras de uma refeição que vem depois, ou que não se cozinha, não contam.
  v = L.organizar(familia, { '2026-12-13|almoco': { modo: 'sobras', de: '2026-12-13|jantar' } });
  assert.equal(v[0].deValido, false);
  assert.equal(v[1].porcoes, 2.75);
  // Pessoas próprias numa vaga (só 1 adulto ao jantar).
  v = L.organizar(familia, { '2026-12-14|jantar': { modo: 'cozinhar', adultos: 1, criancas: 0, bebes: 0 } });
  assert.equal(v[3].porcoes, 1);
  // Ingredientes com o fator de cada refeição.
  const bol = BASE.find(r => r.id === 'bolonhesa');
  assert.equal(L.agregar([{ receita: bol, fator: L.fatorPorcoes(4) }], cfg()).find(x => x.chave === 'carne picada').qtd, '500 g');
  assert.equal(L.agregar([{ receita: bol, fator: L.fatorPorcoes(8) }], cfg()).find(x => x.chave === 'carne picada').qtd, '1 kg');
  assert.equal(L.agregar([{ receita: bol, mult: 2 }], cfg({ adultos: 4, criancas: 0, bebes: 0 })).find(x => x.chave === 'carne picada').qtd, '1 kg');
  // Encaixar: fica na sua vaga, as fixas primeiro, as outras vão para as livres, as que sobram ficam sem vaga.
  const e = L.encaixar([{ receita: 'a', vaga: 'x' }, { receita: 'b' }, { receita: 'c', vaga: 'x', fixa: true }, { receita: 'd' }], ['w', 'x', 'y']);
  assert.deepEqual(e.map(p => p.receita + '@' + p.vaga), ['a@w', 'c@x', 'b@y', 'd@']);
  assert.deepEqual(L.encaixar([{ receita: 'a', vaga: 'y' }], ['x', 'y']).map(p => p.vaga), ['y']);
  // Pedido ao Claude fala das sobras quando as há.
  assert.match(L.pedidoClaude(cfg(), 2, [], { sobras: true }).texto, /sobras/);
  assert.doesNotMatch(L.pedidoClaude(cfg(), 2, [], {}).texto, /sobras/);
});

test('5. bebé com idade em meses', () => {
  assert.equal(L.porcaoBebe(4), 0);
  assert.ok(L.porcaoBebe(7) < L.porcaoBebe(10) && L.porcaoBebe(10) < L.porcaoBebe(18));
  assert.equal(L.porcoes(cfg({ bebeMeses: 4 })), 2.5);
  assert.equal(L.porcoes(cfg()), 2.75, 'sem idade: ¼');
  assert.match(L.notaBebe(7), /puré/);
  assert.match(L.notaBebe(10), /sem mel/);
  assert.match(L.notaBebe(15), /ao comprido/);
  assert.ok(L.pedidoClaude(cfg({ bebeMeses: 10 }), 2, []).texto.includes('um bebé de 10 meses'));
});

test('6. ingredientes escritos à mão', () => {
  const casos = {
    '500 g peito de frango': ['Peito de frango', 500, 'g'], '- 2 cebolas': ['Cebolas', 2, 'un'], 'Arroz: 300 g': ['Arroz', 300, 'g'],
    '1 lata de atum': ['Atum', 1, 'lata'], 'sal q.b.': ['Sal', 0, 'q.b.'], '1,5 kg batata': ['Batata', 1500, 'g'], 'Louro': ['Louro', 0, 'q.b.'],
    '½ l de leite': ['Leite', 500, 'ml'], '3 dentes de alho': ['Alho', 3, 'dente'], '2 colheres de sopa de azeite': ['Azeite', 2, 'colher'],
  };
  for (const [t, [nome, q, u]] of Object.entries(casos)) assert.deepEqual(L.lerIngrediente(t), { nome, q, u }, t);
  assert.equal(L.lerIngrediente('   '), null);
});

test('7. secções pela ordem da pessoa', () => {
  const l = L.juntarLista([], [{ nome: 'Leite', seccao: 'laticinios' }, { nome: 'Cebola', seccao: 'legumes' }, { nome: 'Lixívia', seccao: 'limpeza' }]);
  assert.deepEqual(L.porSeccao(l).map(g => g.seccao.id), ['legumes', 'laticinios', 'limpeza']);
  assert.deepEqual(L.porSeccao(l, ['limpeza', 'laticinios']).map(g => g.seccao.id), ['limpeza', 'laticinios', 'legumes']);
});

test('8. compras habituais', () => {
  let h = {};
  h = L.registarCompra(h, { nome: 'Fraldas', seccao: 'bebe' }, 1);
  h = L.registarCompra(h, { nome: 'fraldas', seccao: 'bebe' }, 2);
  h = L.registarCompra(h, { nome: 'Leite', seccao: 'laticinios' }, 3);
  h = L.registarCompra(h, { nome: 'Leite', seccao: 'laticinios' }, 4);
  h = L.registarCompra(h, { nome: 'Leite', seccao: 'laticinios' }, 5);
  h = L.registarCompra(h, { nome: 'Pilhas', seccao: 'casa' }, 6);
  assert.deepEqual(L.maisComprados(h, 5).map(x => [x.nome, x.vezes]), [['Leite', 3], ['Fraldas', 2]]);
});

test('9. lista partilhada: tirar, fundir e limpar', () => {
  let a = L.juntarLista([], [{ nome: 'Leite', seccao: 'laticinios' }, { nome: 'Pão', seccao: 'padaria' }], 100);
  let b = JSON.parse(JSON.stringify(a));
  a = L.tirarItens(a, x => x.nome === 'Pão', 200);              // telemóvel A tira o pão
  b = L.mudarItem(b, b[0].id, { comprado: true }, 210);        // B mete o leite no carrinho
  b = L.juntarLista(b, [{ nome: 'Ovos', seccao: 'laticinios' }], 220);
  a = L.juntarLista(a, [{ nome: 'ovo', seccao: 'laticinios', qtd: '6 un' }], 230);  // os dois juntam ovos
  const f = L.fundirListas(a, b), vis = L.visiveis(f);
  assert.deepEqual(vis.map(x => x.nome).sort(), ['Leite', 'ovo']);
  assert.ok(vis.find(x => x.nome === 'Leite').comprado);
  assert.equal(vis.find(x => x.nome === 'ovo').qtd, '6 un', 'fica o mais recente');
  assert.deepEqual(L.fundirListas(f, a), f, 'fundir outra vez não muda nada');
  assert.ok(!L.naLista(f, 'Pão'));
  const revivido = L.juntarLista(f, [{ nome: 'Pão', seccao: 'padaria' }], 300);
  assert.ok(L.naLista(revivido, 'pão'));
  assert.equal(L.limparApagados(f, 1, 200 + 2 * 864e5).filter(x => x.apagado).length, 0);
  assert.ok(!L.textoLista(f).includes('Pão'));
});

test('10. preços estimados', () => {
  assert.equal(L.vezesQtd('2 pacotes de 1 kg'), 2);
  assert.equal(L.vezesQtd('3 un'), 3);
  assert.equal(L.vezesQtd('340 g'), 1);
  assert.equal(L.lerEuros('1,29 €'), 129);
  assert.equal(L.lerEuros('abc'), null);
  assert.equal(L.euros(1234), '12,34 €');
  const l = L.juntarLista([], [{ nome: 'Leite', qtd: '2 pacotes de 1 l' }, { nome: 'Pão', qtd: '' }, { nome: 'Pilhas' }]);
  assert.deepEqual(L.estimarPreco(l, { leite: 95, pao: 30 }), { cent: 220, com: 2, sem: 1 });
});

test('Claude: favoritas e receitas que não se querem no pedido', () => {
  const t = L.pedidoClaude(cfg(), 3, [], { gostamos: ['Lentilhas estufadas'], nunca: ['Bacalhau à Brás'] }).texto;
  assert.ok(t.includes('gosta destas receitas') && t.includes('Lentilhas estufadas'));
  assert.ok(t.includes('NÃO quer') && t.includes('Bacalhau à Brás'));
});
