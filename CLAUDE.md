# Compras — guia para agentes de IA

Lê isto antes de mexer no código. Funcionalidades explicadas ao utilizador no `README.md`. Mantém este ficheiro
atualizado quando mudares a estrutura ou as regras.

## Resumo

- PWA sem build nem bibliotecas (GitHub Pages: `https://jokasman.github.io/compras/`), em **português de Portugal**.
- Planeia refeições da semana (receitas da app ou geradas pelo Claude), junta os ingredientes, tem um "supermercado"
  com o que a família compra sempre e faz a lista de compras por secções (para ir às compras ou à app do Auchan).
- Dados só no telemóvel: `localStorage` `compras-v1` (tudo) e `compras-chave-claude` (chave da API, à parte, fora
  das cópias de segurança).

## Ficheiros

| Ficheiro | O que faz |
|---|---|
| `index.html` | HTML e CSS, diálogos (definições, colar resposta), carrega os scripts por esta ordem: `catalogo.js`, `receitas.js`, `logica.js`, `app.js`. |
| `catalogo.js` | `SECCOES` (ids, nomes, ícones, **pela ordem do supermercado**) e `CATALOGO` inicial (produtos da casa por secção). |
| `receitas.js` | `RECEITAS`: base de receitas em formato compacto (`n`, `t`, `tipo`, `u`, `i: [nome, q, unidade, secção]`, `p`, `c`), para 4 porções de adulto. Utensílios `'a|b'` = a ou b. |
| `logica.js` | Sem DOM, testado: exclusões (`GRUPOS`: "carne" tira frango, porco...), utensílios (`cabe`), `gerarLocal`, porções (`fator`), `formatarQtd`, `agregar`, `juntarLista`, `porSeccao`, `textoLista`, `adivinharSeccao`, pedido ao Claude (`pedidoClaude`, `pedidoParaCopiar`, `ESQUEMA`) e `converterClaude`. Exporta `module.exports` (Node) ou `window.Logica`. |
| `app.js` | Interface: estado `D`, `render()` por separador (`refeicoes`, `ingredientes`, `super`, `lista`), ações por `data-acao`, chamada ao Claude (`pedirClaude`, SSE). |
| `sw.js` | Service worker (rede primeiro, cache de reserva). Só faz cache da própria origem. |
| `test/logica.test.js` | Testes `node --test` (base de receitas válida, catálogo, exclusões, geração, quantidades, agregação, lista, Claude). Correm no CI (`.github/workflows/testes.yml`). |

## Regras (não partir)

- **Ao mudar ficheiros da app, subir `CACHE` em `sw.js`** (e `VERSAO` em `app.js`), senão os telemóveis ficam com a versão antiga.
- Lógica nova sem DOM vai para `logica.js`, com testes. Uma receita nova da base tem de passar o teste "todas as
  receitas da base são válidas" (unidades de `UNIDADES`, secções de `SECCOES`, utensílios de `UTENSILIOS`).
- Formato dos dados (`D.versao = 1`): `{cfg, plano: [{receita, fixa}], escolha: {chave: bool}, recentes, catalogo: [{id, nome, seccao}], lista: [{id, nome, seccao, qtd, origem, comprado}]}`.
  Receita (da base via `daBase` ou do Claude): `{id, nome, tempo, tipo, utensilios, origem, ingredientes: [{nome, q, u, s}], passos, nota}`.
  Mudanças incompatíveis: subir `versao` e converter em `carregar()`.
- O mesmo produto reconhece-se por `chave(nome)` (sem acentos, maiúsculas, parênteses nem "s" final): é assim que a
  lista não repete "Ovo" e "Ovos".
- **Claude**: chamada direta do browser com a chave da própria pessoa (`anthropic-dangerous-direct-browser-access`),
  modelo escolhido nas definições (por omissão `claude-opus-5-5`), `output_config.format` com `ESQUEMA` (JSON
  Schema: todos os objetos com `additionalProperties: false` e `required`; sem `minimum`/`maxLength`), streaming,
  `fallbacks: "default"` com o beta `server-side-fallback-2026-07-01` (exceto Haiku). A chave nunca vai para
  outro sítio nem para a cópia de segurança.
- Privacidade primeiro: sem analytics nem serviços de terceiros (só a API da Anthropic, se a pessoa puser a chave).

## Testes

```bash
node --test test/*.test.js
```

Nada testa a interface automaticamente: para a ver, serve a pasta (`python3 -m http.server`) e abre no browser
(ou com Playwright, emulando um telemóvel). Dizer sempre ao utilizador o que ficou por testar num telemóvel real
(a API real do Claude, partilhar, instalar a PWA, links do Auchan).

## Convenções

- Textos, comentários, commits e documentação em português de Portugal.
- Código compacto, no estilo dos ficheiros existentes.
