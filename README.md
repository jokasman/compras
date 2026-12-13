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

## Cópia de segurança

⚙️ Definições → **Guardar cópia** (ficheiro JSON) e **Restaurar cópia**.

## Para quem mexe no código

Ver `CLAUDE.md`. Testes: `node --test test/*.test.js`.
