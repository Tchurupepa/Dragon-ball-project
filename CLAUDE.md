# Dragon Ball RPG — bot de RP (Discord) + site

Node ESM puro, discord.js v14 Components V2, `node:sqlite`, `node:test`. Regras do jogo em `docs/regras.md`. Rode `npm test` antes de qualquer commit.

- Toda mensagem é um container (`panel()`/`notice()` de `src/ui/panel.js`); cor só de `src/ui/cores.js`.
- `customId` = `<comando>:<ação>:<dono>...`; o prefixo é o nome do comando.
- Habilidade nova = um nó em `src/combat/arvores.js` (só o efeito; custo/rank/pontos saem da régua). Efeito novo exige suporte em `src/combat/motor.js` e teste.
- Site: o bot é a autoridade; identidade só do cookie assinado; compra em transação; front sem build e sem HTML montado como texto.
- Segredos só no `.env`. É o MESMO bot do `Jujutsu-project` com outro tema: nunca ligue os dois ao mesmo tempo; `npm run deploy` troca os comandos do servidor.
