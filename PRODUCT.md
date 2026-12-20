# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
Existing codebase: front estático em `public/` (HTML, CSS e JS puro, sem build), servido pelo próprio bot (node:http, porta 3000). Regra do projeto: sem build, sem HTML montado como texto (só createTextNode), CSP restritiva.

## Users
Jogadores do servidor de Discord "Dragon Ball Project" (RP de Dragon Ball). Entram pelo link mágico do comando /site, abrem a ficha do próprio personagem e compram habilidades nas árvores. Usam celular e PC por igual, normalmente ao lado do Discord.

## Product Purpose
Site do bot de RP: mostrar a ficha do personagem (raça, variante, status, Ki, pontos) e permitir explorar e comprar nós das árvores de habilidade (raça, variante, mestres, Ki Control). O bot é a autoridade; o site só reflete e executa compras em transação. Sucesso: o jogador entende o que tem, o que pode comprar e o que falta, sem sair do site.

## Positioning
Um portal de ficha e árvores de habilidade de Dragon Ball em que a raça decide a árvore, a variante (sorteada junto com a raça) aparece como mini aba dentro da raça, e os quatro mestres (Kame, Karin, Mr. Popo, Kami-sama) abrem árvores próprias e a de Ki Control.

## Operating Context
Discord (comandos /ficha, /perfil, /site, /ping) -> link mágico -> site com cookie assinado. Árvores com requisitos em cadeia (nó final único por árvore), regras de raça/variante/chave (mestre abre Ki Control), compra única por nó. Textos em português do Brasil.

## Capabilities and Constraints
- Raças: Humano, Namekusejin, Saiyajin, Arcosiano (sem Alien). Variantes por raça (3 cada), todas sem transformação por enquanto; Saiyajin termina no Ozaru.
- Mestres: Kame, Karin, Mr. Popo, Kami-sama; Ki Control liberada por um nó "Ki Control" de um mestre.
- Telas existentes: ficha, árvores (com mini abas das variantes e trava por raça/variante/chave), compra.
- Sem build; tudo em `public/` (index.html, app.js, theme.css); texto sempre por createTextNode.
- Indefinido: transformações das variantes (o dono vai escolher depois); comando /combate arquivado.

## Brand Commitments
- Nome do site: **Shenlong** (do servidor "Dragon Ball Project").
- Logo: esfera do dragão de uma estrela, laranja com contorno amarelo e estrela vermelha, sobre fundo escuro; arquivo em `public/img/esfera.png`.

## Evidence on Hand
Dados reais do jogo vêm do próprio bot (árvores em `src/combat/arvores.js`, regras em `docs/regras.md`). Não há depoimentos, ranking nem imagens de personagens; nada disso deve ser inventado.

## Product Principles
1. A raça e a variante do jogador sempre à vista; o que não é dele aparece como leitura, claramente marcado.
2. Mestres e variantes são parte da experiência, não rodapé de menu.
3. Toda trava explica o motivo (raça, variante, chave, pontos, nível).
4. Celular e PC com a mesma qualidade.
5. Compra é uma decisão: mostrar custo, efeito e consequência antes de confirmar.

## Accessibility & Inclusion
Nenhum requisito específico confirmado; manter contraste legível, foco visível e alvos de toque confortáveis no celular.
