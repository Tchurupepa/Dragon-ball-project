# Regras do Dragon Ball RPG

## Ficha
Três sorteios, com 3 giros extras em cada: **origem**, **raça** e **talento** (pity por conta: Épico em 50, Lendário em 100).
A ficha nasce com 4 pontos e ganha 4 por nível. Patentes: Recruta, Guerreiro (10), Elite (25); Campeão e Lendário pedem a staff.

| Raça | Chance | Identidade | Transformação no topo |
|---|---|---|---|
| Humano | 55% | gasta pouco Ki, mais Golpe Meteoro | Potencial Liberado |
| Namekusejin | 25% | regeneração e braços elásticos | Regeneração Perfeita |
| Saiyajin | 15% | dano e vida | Ozaru |
| Arcosiano | 5% | telecinese e dano | Forma Final |

## Combate
Mapa 10×6. Por turno: movimento (3 a 5 casas) e **uma ação comum** (golpe, técnica, concentrar Ki ou recuperar Stamina).
- **Ki:** 100. Concentrar devolve 20. **Stamina:** 100; o golpe gasta 15 e recuperar devolve 30.
- **Investida:** andar 2 casas e golpear = dano x2 e +20 de Ki (recarga 2).
- **Golpe Meteoro:** chance base 0,5% por lutador, mais passivas (máx. 40%). Dano x2,5 e estado Fluxo (+5% de Ki por turno, +20% de chance que cai a cada acerto, +10% de dano).
- **Transformações:** 1 uso por luta, duram alguns turnos, não acumulam.

## Árvores
`src/combat/arvores.js` é a fonte única (site, combate e régua). Abertas a todos: Escola da Garça, os quatro mestres e o **Ki Control** (esta só abre para quem comprou o ensinamento *Ki Control* de Karin, Mr. Popo ou Kami-sama). Mais uma exclusiva por raça.

### Ki Control (19 pontos)
Despertar do Ki → **Sentir o Ki** → **Voar** (+1 casa de movimento, +5% de esquiva) e **Doar Ki** → **Carregar Ki** → **Elevar Ki**.
- **Sentir o Ki:** até 2 alvos, mostra o % de Ki, +10% de esquiva por 3 turnos.
- **Doar Ki:** entrega 30% do SEU Ki máximo a um aliado (só o que couber). 1 uso por luta, gasta a ação comum. Hoje as lutas não têm aliados, então o botão aparece como "sem aliado".
- **Carregar Ki:** recupera 40 de Ki, gasta a ação comum, recarga 2 (o Concentrar Ki comum recupera 20, sem recarga).
- **Elevar Ki:** +10% de dano (físico e de Ki) por 2 turnos, 25 de Ki, 1 uso por luta. **Soma com qualquer transformação** e não gasta a ação comum. Por isso o teto de dano subiu de 40% para 50%.

### Variantes de raça
A variante é **sorteada junto com a raça** (girar a raça sorteia a variante de novo; os pesos abaixo são relativos dentro da raça). No site, cada raça mostra as variantes como mini abas: a sua leva ★ e é a única que compra; as outras são só leitura.
| Raça | Variante (peso) | Foco |
|---|---|---|
| Humano | Artista Marcial (55) | corpo a corpo: +20% de dano físico, Combo de Socos, Voadora, Rajada de Chutes |
| | Gênio (35) | um pouco de esquiva (+10%) e o resto **fora de luta** (ver abaixo) |
| | Três Olhos (10) | Ki: +Ki por turno, −custo de Ki, Tri-Beam e Neo Tri-Beam |
| Saiyajin | Classe Baixa (60) | +20% de dano com a vida em 50% ou menos, Soco Desesperado, Rajada de Raiva |
| | Classe Média (30) | +50% nos ganhos de Zenkai, risco do Ozaru cai de 60% para 20%, Galick Ho |
| | Classe Alta (10) | +75% nos ganhos de Zenkai, **Ozaru controlado** (risco 0), Big Bang Attack, Final Flash |
| Arcosiano | Comum (65) | +20% de pontos de treino, Raio Mortal, Bola da Morte |
| | Mutante (28) | +10% de treino e Chicote Mutante (as transformações virão depois) |
| | Imperial (7) | +20% de treino e Raio Imperial (as transformações virão depois) |
| Namekusejin | Clã Guerreiro (50) | corpo a corpo e regeneração (+4 de vida por turno) |
| | Clã Dragão (40) | duas curas (Toque Curativo 25%, Luz do Dragão 35%) e a melhor regeneração |
| | Linhagem Demoníaca (10) | corpo a corpo, Ki e regeneração, Granada da Zona Infernal e Golpe Maligno |

- **Variantes sem transformação:** por enquanto nenhuma variante tem transformação (a lista virá depois). O Ozaru continua sendo a transformação dos Saiyajins.
- **Ozaru** (nó final da árvore base Saiyajin, nível 20; o Super Saiyajin foi removido): +25% de dano e −10% de dano recebido por 3 turnos, mas a cada turno há 60% de chance de **perder o controle** (fica sem a ação comum). `controleOzaru` das variantes tira pontos desse risco.
- **Transformações em sequência:** o motor já aceita formas com `evolucao`: com uma ativa, dá para **evoluir** para uma mais forte da mesma linha (cada uma 1x por luta). Hoje nenhum nó usa isso. Formas de outras linhas continuam não acumulando.
- **Gênio, fora de luta** (aguarda oficina e economia): Reparos Terrestres (só da Terra), Radar do Dragão temporário (4 dias), Sala de Gravidade até 100x, Poder Monetário (+25% de dinheiro), Linha de Montagem e Engenharia Avançada (−25% de tempo e de material cada) e a **Criação dos Deuses**: escolher UM entre Radar do Dragão permanente ou sala de gravidade até 750x. Os tempos e materiais base estão em `src/rpg/fora-de-luta.js` e são provisórios.
- **Pontos de treino e Zenkai**: os bônus já são calculados (`perfilForaDeLuta`, `pontosDoZenkai`), mas só valem quando existirem treinos e PvP.

### Os mestres
| Mestre | Foco | Pontos | O que ensina |
|---|---|---|---|
| **Mestre Kame** (Tartaruga) | golpes físicos | 22 | Kamehameha (3 níveis), Jan-Ken e Chute Giratório (físicos), +10% e +10% de dano em golpes físicos |
| **Mestre Karin** | esquiva | 12 | Ki Control (abre a árvore Ki Control), Zanzoken (reação escolhida), +15% de esquiva em passivas |
| **Mr. Popo** | suporte e Ki | 31 | Tapete Voador (+1 casa), Ki Control (abre a árvore Ki Control), Chuva de Água Divina (área) e Pancada do Reino dos Sábios (ataques do arco inédito do anime), Chá de Popo (cura 30%), Despertar de Potencial |
| **Kami-sama** | divino | 34 | Ki Control (abre a árvore Ki Control), Eco dos Antigos Deuses e Julgamento dos Espíritos (área; arco inédito do anime), Bênção do Guardião (cura 35%), esquiva, **Fusão Divina (só Namekusejin)** |

Popo e Kami-sama custam mais pontos e têm transformações mais completas (dano + resistência + Ki/regeneração). O ensinamento Ki Control é o mesmo nos três mestres: comprar de um deles já basta.
Os nomes dos ataques de Popo e Kami-sama são adaptações do arco anime-original do Garlic Jr.; troque por outros se quiser.

- **Golpe físico:** ataque básico, Investida, Meteoro e técnicas marcadas como físicas. Energia (Kamehameha etc.) não conta.
- **Esquiva:** chance em % de evitar um golpe inteiro. Teto 35%.
- **Reação (Zanzoken):** é uma escolha. Quando um inimigo vai te atacar e a reação está disponível (fora de recarga, com Ki), o golpe fica suspenso e você escolhe usar ou receber o golpe. Usar gasta Ki e evita aquele golpe inteiro. A esquiva em % é separada e só vem de pontos (passivas e Sentir o Ki).
- **Sentir o Ki:** o Ki do inimigo só aparece em % enquanto o efeito dura. O combate ainda não tem linha de visão, então "sem linha de visão" é só regra escrita.
Cada árvore culmina em um topo. Custo, rank, pontos e requisito são calculados pela régua (`src/combat/regua.js`); tetos em `src/combat/balance.js`.

## O que ficou diferente do projeto de Jujutsu
- Toda técnica, passiva e transformação que se compra **funciona no combate**.
- Sem sistema de requisitos por status: o requisito é o caminho na árvore. Os status Velocidade e Vitalidade já valem (movimento e vida); os outros esperam uma regra.
- A régua é mais simples (sem teto por alcance nem camadas de dano).
- Ainda não há login OAuth testado, guias, painel da staff nem imagens.
