# Compras

App para o telemóvel (PWA) que planeia as refeições da semana e faz a lista de compras.
Abre em **https://jokasman.github.io/compras/** e, no Chrome, "Adicionar ao ecrã principal" para ficar como uma app.
Os dados ficam só no telemóvel (sem contas nem servidores).

## Como se usa

1. **🍽️ Refeições** — escolhe quantas refeições queres (1 a 14) e para quem (adultos, criança de 3 anos, bebé),
   os utensílios que tens (fogão, forno, air fryer, micro-ondas, panela de pressão, robot, varinha) e o que **não**
   queres nas receitas (ex.: carne, pescada, porco, marisco, picante — ou qualquer ingrediente escrito à mão).
   Carrega em **Gerar**. Cada refeição tem a receita completa (ingredientes já ajustados à família, passos e notas
   para a criança e o bebé). Podes **fixar** as que gostas (ficam quando voltas a gerar), **trocar** uma só ou tirá-la.
2. **🥕 Ingredientes** — tudo o que é preciso para essas refeições, somado e por secção do supermercado. Desmarca o
   que já tens em casa (os básicos como sal e azeite começam desmarcados) e carrega em **Pôr na lista**.
3. **🏪 Supermercado** — o que compras sempre para a casa, por secções (frutas e legumes, talho, charcutaria,
   laticínios, mercearia, temperos, congelados, bebé, limpeza, higiene...). Toca num produto para o pôr ou tirar da
   lista. Em **✏️ Editar** juntas ou apagas produtos.
4. **🛒 Lista** — a lista final por secções. Nas compras, marca o que já está no carrinho. Também dá para partilhar
   (WhatsApp), copiar, procurar cada produto no site/app do Auchan (🔎) e juntar produtos à mão.

## Receitas

- **Da app**: 55 receitas económicas, simples e boas para crianças (frango, carne picada, porco, peixe, ovos,
  leguminosas, vegetarianas). A app escolhe ao acaso, varia o tipo e evita as que saíram há pouco.
- **Novas com o Claude**: receitas inventadas na hora, com as mesmas regras (económicas, simples, os teus
  utensílios, sem o que excluíste) e um pedido extra opcional.
  - Com uma chave da API da Anthropic (⚙️ Definições), a app pede diretamente ao Claude. Cada geração custa
    alguns cêntimos na conta da API. A chave fica só no telemóvel.
  - Sem chave: **Copiar pedido** → cola na app do Claude → copia a resposta → **Colar resposta**.

Porções: adulto = 1, criança de 3 anos = ½, bebé = ¼ (as receitas são escritas para 4 adultos e a app ajusta).

## Funcionalidades extra (⚙️ Definições → Funcionalidades)

Todas vêm ligadas. Desligada, uma funcionalidade fica escondida e sem efeito; o que já guardaste não se perde.

1. **⭐ Favoritas e 👎 "não voltar a sugerir"** — as favoritas saem mais vezes (também as do Claude, que ficam
   guardadas) e podem ir para o plano com **＋ Plano**; as 👎 nunca mais aparecem (desfaz-se em ⭐ Favoritas).
2. **🏠 "Tenho sempre em casa"** — toca em 🏠 num ingrediente (ou escreve-o no fim do separador): fica desmarcado.
3. **📦 Quantidades em embalagens** — "1 pacote de 1 l (precisas de 340 ml)", "2 caixas de 6", "1 saco de 2 kg".
4. **📅 Plano por dias** — escolhe o primeiro dia e quantos dias; cada dia tem almoço e jantar. Toca no ✏️ de uma
   refeição para dizer se se **cozinha**, se são **sobras** de outra refeição ou se **não é preciso planear**, e quem
   come (adultos, criança, bebé). As sobras juntam-se à refeição de onde vêm: um jantar de domingo para os 4 com sobras
   para o almoço de segunda de 1 adulto (marmita) é cozinhado para 3 adultos e as 2 crianças. Os ingredientes contam as
   pessoas de cada refeição. No ✏️ também se troca a receita com outro dia; "Repor" volta à família e ao que está nas
   preferências ("Cozinhar, por omissão, ao").
5. **🍼 Bebé com idade em meses** — a porção e as notas seguem a idade (até 6 meses só leite; puré; pedacinhos...).
6. **📒 As nossas receitas** — receitas da família (ingredientes um por linha, ex.: "500 g peito de frango",
   "2 cebolas", "sal q.b."); entram nas sugestões e podem ir para o plano.
7. **🛍️ Modo compras** — na Lista: ecrã sempre ligado, letra grande, um toque para pôr no carrinho;
   **↕️ Ordem das secções** põe as secções pela ordem do teu supermercado.
8. **🔁 Compras habituais** — no Supermercado, os mais comprados aparecem primeiro e há
   **O mesmo da última vez** (o que foi tirado do carrinho na última compra, sem os ingredientes das refeições).
9. **🔄 Lista partilhada** — a mesma lista em vários telemóveis, guardada num ficheiro de um repositório **privado**
   do GitHub. Em cada telemóvel põe o repositório (ex.: `jokasman/compras-dados`) e um token *fine-grained* só com
   "Contents: Read and write" nesse repositório. Atualiza sozinha (a cada 20 s com a app aberta).
10. **💶 Preço estimado** — toca em **€?** num produto da lista e escreve o preço de uma unidade/embalagem
    (fica guardado); a lista e os ingredientes mostram o total aproximado.

## Cópia de segurança

⚙️ Definições → **Guardar cópia** (ficheiro JSON) e **Restaurar cópia**. A chave do Claude e o token do GitHub não vão na cópia.

## Para quem mexe no código

Ver `CLAUDE.md`. Testes: `node --test test/*.test.js`.
