# Site das árvores — como o site e o bot conversam

Base: skill `rp-site-portal` (variante JS + `node:http` + `node:sqlite`).

## A ideia em uma frase
O site e o bot são **o mesmo programa**: abrem o mesmo arquivo de banco (`data/bot.db`) e usam as mesmas funções de regra. Não existe "API entre site e bot".
Quando você compra no site, a compra é gravada no banco; o bot lê o banco na próxima luta e a habilidade já está lá.

```
Discord ── /site ──► link mágico ─┐
                                  ▼
Navegador ──► site (src/site/server.js) ──► service.js (regras + transação) ──► data/bot.db ◄── bot (/combate, /ficha)
                  public/ (HTML, JS, CSS)        ▲ mesma regra que o bot usa
```

## O caminho de uma compra
1. No Discord: `/site` → o bot responde (só para você) com um link `…/auth/enter?t=…` (vale 10 minutos, uso único).
2. O link troca o token por um **cookie assinado** (HttpOnly, 7 dias) com o seu ID do Discord. A identidade vem **só do cookie**; o corpo de uma requisição nunca diz quem você é.
3. O site pede `GET /api/state`. O servidor monta tudo: ficha, saldo, as 9 árvores e o **status de cada nó** (`OWNED`, `BUYABLE`, `LOCKED`) com os motivos. O navegador só desenha.
4. Clicar em Comprar faz `POST /api/buy {arvore, no}`. O servidor **revalida tudo dentro de uma transação**: ficha, nível, pré-requisitos, Técnica Inata investida, clã/origem e saldo. Debita `characters.pontos` e grava uma linha em `skill_owned` (a chave primária barra o clique duplo).
5. Em `/combate`, o bot lê `skill_owned` (`compradasParaCombate`) e põe no kit as técnicas e passivas compradas que o motor já sabe executar. Hoje isso vale para a árvore **Zenin · Punhos Mísseis**.

## Onde está cada peça
| Peça | Arquivo |
|---|---|
| Servidor HTTP, rotas, cabeçalhos de segurança, OAuth | `src/site/server.js` |
| Sessão, link mágico, `state` do OAuth | `src/site/auth.js` |
| Regras: estado, compra, ponte para o combate | `src/site/service.js` |
| Quais árvores aparecem, camadas, texto "Efeitos e regras" | `src/site/arvores.js` |
| Variáveis de ambiente | `src/site/config.js` |
| Comando do bot | `src/commands/site.js` |
| Front (sem build) | `public/index.html`, `app.js`, `theme.css` |
| Tabela das compras | migração 3 (`skill_owned`) |
| Conteúdo das árvores | `src/combat/arvores/*.js` (a mesma fonte da régua) |

## Ligar
1. `.env` precisa de `SESSION_SECRET` (32+ caracteres aleatórios). Já foi gerado neste PC. Sem ele o site **não sobe e o bot continua normal**.
2. `npm run deploy` (registra o `/site`) e `npm start`. O log mostra `[site] no ar em http://localhost:3000`.
3. No Discord, rode `/site` e abra o link. O site fica em `http://localhost:3000`: **só você enxerga**, porque escuta apenas neste PC.

## Colocar na internet (os amigos acessarem)
O site escuta em `127.0.0.1`. Para outras pessoas entrarem há três caminhos, do mais simples ao mais sólido:
1. **Túnel (mais rápido, o PC continua sendo o servidor):** Cloudflare Tunnel (`cloudflared`) ou ngrok apontando para `localhost:3000` dá um endereço `https://…`. Ponha esse endereço em `SITE_URL` no `.env` e reinicie. O PC precisa ficar ligado.
2. **VPS pequena** (qualquer Linux com Node 22): sobe o projeto inteiro (bot + site + banco) lá, com `SITE_HOST=0.0.0.0` atrás de um proxy HTTPS (Caddy ou Nginx). Resolve também o bot 24h.
3. **Separar site e bot em máquinas diferentes:** só vale quando crescer. Aí o banco compartilhado vira Postgres (ou o site chama uma API do bot). Não faça antes de precisar.

Qualquer que seja o caminho: `SITE_URL` com `https://`, e o bot e o site **no mesmo lugar** enquanto o banco for SQLite.

## Login direto com o Discord (opcional, para o botão "Entrar")
No Developer Portal → sua aplicação → OAuth2: copie o **Client ID** e o **Client Secret**, adicione o redirect `SITE_URL/auth/callback`, e ponha `DISCORD_CLIENT_ID` e `DISCORD_CLIENT_SECRET` no `.env`. O site pede só o escopo `identify` (guarda apenas o ID e descarta o token).
Sem isso o login é pelo `/site`, que já funciona. **Ainda não foi testado com o Discord de verdade** (só com um Discord simulado nos testes).

## Segurança já embutida (e travada por teste)
Identidade só do cookie assinado · compra revalidada no servidor · `Origin` diferente = 403 · corpo que não é JSON = 415 · corpo grande = 400 · path traversal = 404 · `no-store` + `nosniff` + CSP sem script inline + sem iframe · texto entra como texto (nada de HTML montado) · link mágico de uso único · o site nunca vai ao Discord por requisição.

## Como adicionar uma árvore ou habilidade ao site
1. Crie/edite o arquivo em `src/combat/arvores/` (e passe pela régua: `npm run regua`, `npm test`).
2. Se for árvore nova, inclua em `ARVORES` (`src/site/arvores.js`). Ela aparece sozinha, com os números gerados dos dados.
3. Para a habilidade **valer no `/combate`**, ela precisa de comportamento no motor (`src/combat/tecnicas.js`) e entrar em `ARVORES_DE_TESTE`. Sem isso o nó é comprável mas o site avisa "Ainda sem efeito no combate".

## Limitações atuais e perguntas
- **Saldo:** o jogador ganha 4 pontos por nível e a ficha nova nasce com **0 pontos**, então ninguém compra nada no nível 1. Sugestão: nascer com 4 (1 linha em `confirmarFicha`). Quer?
- **Técnica Inata:** como os 6 status ainda não existem no código, "investida" = pontos gastos + pontos livres. A Força e a Maestria em Armas aparecem como aviso e **não bloqueiam** (`SITE.cobrarStatusSecundario` em `src/rpg/balance.js`); quando o sistema de status existir, vire para `true`.
- **Clãs e origem:** não há clã Nanami nem origem Maldição no jogo, então a Ratio, a Nanami e a Jogo aparecem em "só leitura". O clã Zenin e o Kamo compram normalmente. "Liberação da staff" ainda não existe.
- **Só a Punhos Mísseis vira técnica no combate.** As demais são compráveis mas ficam "sem efeito" até o motor aprender (Queimadura, shikigami, Marca, esquiva e assim por diante).
- Sem imagens por nó (texto por enquanto), sem guias, sem painel da staff, sem distribuição de atributos.

## Como a árvore é desenhada
O servidor calcula a posição de cada nó (`layout` em `src/site/arvores.js`) e manda `col`, `row` e a lista de `arestas`; o navegador só desenha.
- **Linha:** cada nó fica uma linha abaixo do pré-requisito mais fundo (a raiz no topo). **Coluna:** as pontas ocupam colunas seguidas e cada nó fica centrado sobre os que saem dele. Nunca há dois nós na mesma casa nem cartões a menos de uma coluna (teste trava).
- **Galhos:** SVG. Reto na mesma coluna; senão cotovelo com a dobra meia linha acima do filho. Galho que pula linhas sai pelo corredor entre as colunas e nunca passa por baixo de outro cartão. Fica verde quando os dois nós são seus.
- **Nó:** borda verde = comprado, laranja = disponível, cinza = bloqueado. Clicar abre o cartão ao lado com requisitos, regras, motivos e o botão Comprar.
- **Link direto:** `…/#punhos`, `…/#sombras`, `…/#coragem` abrem a árvore certa.
- Ainda não há reembolso/respec: comprar é definitivo.
