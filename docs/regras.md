# Regras do Dragon Ball RPG

## Ficha
Três sorteios, com 3 giros extras em cada: **origem**, **raça** e **talento** (pity por conta: Épico em 50, Lendário em 100).
A ficha nasce com 4 pontos e ganha 4 por nível. Patentes: Recruta, Guerreiro (10), Elite (25); Campeão e Lendário pedem a staff.

| Raça | Chance | Identidade | Transformação no topo |
|---|---|---|---|
| Humano | 40% | gasta pouco Ki, mais Golpe Meteoro | Potencial Liberado |
| Alien | 25% | vida, redução e regeneração | Forma Gigante |
| Namekusejin | 18% | regeneração e braços elásticos | Regeneração Perfeita |
| Saiyajin | 12% | dano e vida | Super Saiyajin |
| Arcosiano | 5% | telecinese e dano | Forma Final |

## Combate
Mapa 10×6. Por turno: movimento (3 a 5 casas) e **uma ação comum** (golpe, técnica, concentrar Ki ou recuperar Stamina).
- **Ki:** 100. Concentrar devolve 20. **Stamina:** 100; o golpe gasta 15 e recuperar devolve 30.
- **Investida:** andar 2 casas e golpear = dano x2 e +20 de Ki (recarga 2).
- **Golpe Meteoro:** chance base 0,5% por lutador, mais passivas (máx. 40%). Dano x2,5 e estado Fluxo (+5% de Ki por turno, +20% de chance que cai a cada acerto, +10% de dano).
- **Transformações:** 1 uso por luta, duram alguns turnos, não acumulam.

## Árvores
`src/combat/arvores.js` é a fonte única (site, combate e régua). Três abertas a todos (Controle de Ki, Escola da Tartaruga, Escola da Garça) e uma por raça.
Cada árvore culmina em um topo. Custo, rank, pontos e requisito são calculados pela régua (`src/combat/regua.js`); tetos em `src/combat/balance.js`.

## O que ficou diferente do projeto de Jujutsu
- Toda técnica, passiva e transformação que se compra **funciona no combate**.
- Sem sistema de requisitos por status: o requisito é o caminho na árvore. Os status Velocidade e Vitalidade já valem (movimento e vida); os outros esperam uma regra.
- A régua é mais simples (sem teto por alcance nem camadas de dano).
- Ainda não há login OAuth testado, guias, painel da staff nem imagens.
