# Compras — guia para agentes de IA

Lê isto antes de mexer no código. Funcionalidades explicadas ao utilizador no `README.md`. Mantém este ficheiro
atualizado quando mudares a estrutura ou as regras.

## Resumo

- PWA sem build nem bibliotecas (GitHub Pages: `https://jokasman.github.io/compras/`), em **português de Portugal**.
- Planeia refeições da semana (receitas da app ou geradas pelo Claude), junta os ingredientes, tem um "supermercado"
  com o que a família compra sempre e faz a lista de compras por secções (para ir às compras ou à app do Auchan).
- Dados no telemóvel: `localStorage` `compras-v1` (tudo), `compras-chave-claude` (chave da API) e `compras-github`
  (`{repo, token, ficheiro}` da lista partilhada). Os dois últimos ficam fora das cópias de segurança.
- 10 funcionalidades que se desligam em ⚙️ Definições (`FUNCOES` em `app.js`, `D.cfg.funcoes[id] === false` =
  desligada, `on(id)`): `favoritas`, `despensa`, `embalagens`, `dias`, `bebeIdade`, `minhas`, `modoCompras`,
  `habituais`, `partilhada`, `precos`. Desligada = escondida e sem efeito (`cfgEfetiva()`, `poolLocal()`,
  `ordemSeccoes()`...), mas os dados ficam. Funcionalidade nova: entrada em `FUNCOES` e verificar `on(id)` em todo
  o lado onde tem efeito.

## Ficheiros

| Ficheiro | O que faz |
|---|---|
| `index.html` | HTML e CSS, diálogos (definições, colar resposta), carrega os scripts por esta ordem: `catalogo.js`, `receitas.js`, `logica.js`, `app.js`. |
| `catalogo.js` | `SECCOES` (ids, nomes, ícones, **pela ordem do supermercado**) e `CATALOGO` inicial (produtos da casa por secção). |
| `receitas.js` | `RECEITAS`: base de receitas em formato compacto (`n`, `t`, `tipo`, `u`, `i: [nome, q, unidade, secção]`, `p`, `c`), para 4 porções de adulto. Utensílios `'a|b'` = a ou b. |
| `logica.js` | Sem DOM, testado: exclusões (`GRUPOS`: "carne" tira frango, porco...), utensílios (`cabe`), `gerarLocal` (com `favoritas`/`bloqueadas` por `identidade`), porções (`fator`, `porcaoBebe`, `notaBebe`), `formatarQtd`, `agregar` (com `fator` ou `mult` por refeição, `embalagens` → `EMBALAGENS`/`embalar`, `despensa`), dias (`diasPlano`, `organizar`: vagas com pessoas, modo e sobras; `encaixar`: receitas nas vagas; `fatorPorcoes`), `lerIngrediente`, lista (`juntarLista`, `mudarItem`, `tirarItens`, `fundirListas`, `limparApagados`, `porSeccao` com ordem, `textoLista`), preços (`estimarPreco`, `vezesQtd`, `euros`), habituais (`registarCompra`, `maisComprados`), `adivinharSeccao`, Claude (`pedidoClaude`, `pedidoParaCopiar`, `ESQUEMA`, `converterClaude`). Exporta `module.exports` (Node) ou `window.Logica`. |
| `app.js` | Interface: estado `D`, `FUNCOES`/`on()`, `render()` por separador (`refeicoes`, `ingredientes`, `super`, `lista`) e `renderModoCompras`, ações por `data-acao`, chamada ao Claude (`pedirClaude`, SSE), lista partilhada (`sincronizar`: GitHub Contents API), formulário das nossas receitas, ordem das secções, plano por dias (`renderDias`, `cartaoReceita`, diálogo da refeição `abrirVaga`). |
| `sw.js` | Service worker (rede primeiro, cache de reserva). Só faz cache da própria origem. |
| `test/logica.test.js` | Testes `node --test` (base de receitas válida, catálogo, exclusões, geração, quantidades, agregação, lista, Claude). Correm no CI (`.github/workflows/testes.yml`). |

## Regras (não partir)

- **Ao mudar ficheiros da app, subir `CACHE` em `sw.js`** (e `VERSAO` em `app.js`), senão os telemóveis ficam com a versão antiga.
- Lógica nova sem DOM vai para `logica.js`, com testes. Uma receita nova da base tem de passar o teste "todas as
  receitas da base são válidas" (unidades de `UNIDADES`, secções de `SECCOES`, utensílios de `UTENSILIOS`).
- Formato dos dados (`D.versao = 1`; campos novos têm valor por omissão em `dadosNovos()`): `{cfg: {..., inicio, nDias, horas}, plano: [{receita, fixa, vaga}], semana: {'AAAA-MM-DD|jantar': {modo, adultos, criancas, bebes, de}},
  escolha: {chave: bool}, recentes: [{id, nome}], catalogo: [{id, nome, seccao}], lista: [{id, nome, seccao, qtd, origem, comprado, contado, em, apagado}],
  favoritas: [receita], bloqueadas: [{id: identidade, nome}], despensa: [nome], minhas: [receita], historico: {chave: {nome, seccao, vezes, ultima}},
  ultimaCompra: [{nome, seccao, qtd, origem}], precos: {chave: cêntimos}}`.
  Receita (da base via `daBase` ou do Claude): `{id, nome, tempo, tipo, utensilios, origem, ingredientes: [{nome, q, u, s}], passos, nota}`.
  Mudanças incompatíveis: subir `versao` e converter em `carregar()`.
- **Plano por dias**: uma vaga = data + `almoco`/`jantar`; `D.semana` só guarda as vagas que a pessoa mudou (as outras
  seguem `cfg.horas` e a família). Modo `cozinhar` leva receita (`plano[].vaga`), `sobras` soma as suas pessoas à vaga
  `de` (só se for anterior e de cozinhar), `nada` não conta. Os ingredientes usam o `fator` de cada vaga
  (`paraAgregar()`). Depois de mudar vagas, pessoas ou datas, chamar `arrumar()` (põe as receitas nas vagas livres;
  as que não cabem ficam "Sem dia" e não entram nos ingredientes).
- **Lista**: todas as mudanças passam por `mudarLista()` e pelas funções da `logica.js` que põem a hora `em`; tirar um
  item deixa-o `apagado` (para a lista partilhada saber), e `visiveis()` esconde-os. Nunca filtrar `D.lista` à mão
  para tirar itens. A partilha junta as duas cópias com `fundirListas` (por item, ganha o `em` mais recente).
- **Lista partilhada**: ficheiro `{versao: 1, lista}` num repositório privado do GitHub, com o token da pessoa;
  conflito (409/422) → ler, juntar e tentar outra vez. Só a lista é partilhada.
- O mesmo produto reconhece-se por `chave(nome)` (sem acentos, maiúsculas, parênteses nem "s" final): é assim que a
  lista não repete "Ovo" e "Ovos".
- **Claude**: chamada direta do browser com a chave da própria pessoa (`anthropic-dangerous-direct-browser-access`),
  modelo escolhido nas definições (por omissão `claude-opus-5-5`), `output_config.format` com `ESQUEMA` (JSON
  Schema: todos os objetos com `additionalProperties: false` e `required`; sem `minimum`/`maxLength`), streaming,
  `fallbacks: "default"` com o beta `server-side-fallback-2026-07-01` (exceto Haiku). A chave nunca vai para
  outro sítio nem para a cópia de segurança.
- Privacidade primeiro: sem analytics nem serviços de terceiros (só a API da Anthropic e a do GitHub, se a pessoa as configurar).

## Testes

```bash
node --test test/*.test.js
```

Nada testa a interface automaticamente: para a ver, serve a pasta (`python3 -m http.server`) e abre no browser
(ou com Playwright, emulando um telemóvel). Dizer sempre ao utilizador o que ficou por testar num telemóvel real
(a API real do Claude e do GitHub, partilhar, instalar a PWA, links do Auchan, ecrã sempre ligado).

## Convenções

- Textos, comentários, commits e documentação em português de Portugal.
- Código compacto, no estilo dos ficheiros existentes.
