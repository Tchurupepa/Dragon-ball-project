# Dragon Ball RPG

Bot de RP de Dragon Ball para Discord (discord.js v14, SQLite) com site de árvores de habilidades. Projeto de fã.

## Ligar
1. Use o mesmo aplicativo do Discord de antes: só o tema mudou. Não ligue as duas versões ao mesmo tempo.
2. Copie `.env.example` para `.env` e preencha `DISCORD_TOKEN`, `GUILD_ID` e `SESSION_SECRET`.
3. `npm install`, `npm run deploy`, `npm start`.

`npm test` roda os testes · `npm run regua` imprime a tabela das árvores.

## Comandos
`/ficha` · `/perfil` · `/site` · `/ping`
O `/combate` está desativado por enquanto (o motor, as telas e os testes continuam no código). O comando guardado está em `docs/arquivado/combate-comando.js.txt`; para reativar, copie-o para `src/commands/combate.js` e rode `npm run deploy`.

## Regras
Veja [docs/regras.md](docs/regras.md).
