// Todo número do combate mora aqui. Os números das técnicas ficam nos nós de src/combat/arvores.js. Testes travam os dois.
export const SESSION_VERSION = 2; // 2: Stamina virou Fôlego (campos folego/folegoMax); luta salva na versão 1 é descartada
export const GRID = {
  w: 10, h: 6,
  obstaculos: [{ x: 4, y: 1 }, { x: 4, y: 2 }, { x: 5, y: 3 }, { x: 5, y: 4 }],
  inicioJogador: { x: 1, y: 3 }, inicioInimigo: { x: 8, y: 2 },
};
export const POOL_KI = 100;
export const RECUPERAR_KI = 20; // ação comum
/** Fôlego: a barra dos golpes físicos (como o Ki é a dos golpes de Ki). Anda sozinho um pouco a cada turno e se recupera como ação comum. */
export const POOL_FOLEGO = 100;
export const RECUPERAR_FOLEGO = 30;
export const FOLEGO_POR_TURNO = 5;
/**
 * Bloqueio: ação comum que gasta Fôlego e corta `reducaoPct`% de TODO dano até o início do seu próximo turno (esquivar ainda vem antes).
 * `defesaBloqueioPct` (atributo, talento) soma a esse corte, até o teto. Nada impede de bloquear de novo no turno seguinte.
 */
export const BLOQUEIO = { reducaoPct: 40, custoFolego: 10 };
/**
 * Fuga: ação comum, com chance. base + `fugaPct` + 3 por ponto de Velocidade a mais que o inimigo mais próximo (ou a menos, tira)
 * + `distante` se ele está a mais de `longe` casas. Fica entre `min` e `max`. Falhou: perdeu a ação comum.
 */
export const FUGA = { base: 40, porVelocidade: 3, longe: 3, distante: 20, min: 10, max: 90 };
/** Atordoamento: o golpe que atordoa tira a ação comum do alvo no turno seguinte. Depois disso o alvo fica firme (imune) por uma rodada. */
export const ATORDOAMENTO = { chanceMax: 30 };
export const MOV_BASE = 3;
export const MOV_MAX = 5;
export const VELOCIDADE_POR_CASA = 3; // cada 3 pontos de Velocidade = +1 casa
export const CUSTO_PASSO = { reto: 1, diagonal: 1.5 };
export const ATAQUE_BASICO = { dano: 10, alcance: 1, custoFolego: 15 };
/** Investida: golpe depois de se mover `minCasas`. Gatilho, não chance. */
export const INVESTIDA = { minCasas: 2, mult: 2, kiPct: 20, recarga: 2 };
/**
 * Golpe Meteoro: cada lutador tem a sua chance base (%), mais os bônus das passivas (pontos percentuais). Dano x`mult` e abre o estado
 * Fluxo: +kiPct% de Ki por turno, +chanceBonus pp de chance (cai `chanceDecai` a cada acerto) e +danoPct% de dano.
 */
export const METEORO = { mult: 2.5, turnos: 4, kiPct: 5, chanceBonus: 20, chanceDecai: 5, danoPct: 10, chanceBase: 0.5, chanceMax: 40 };

/**
 * O que cada PONTO de atributo dá (as mesmas chaves dos bônus das passivas, então tudo passa pelos mesmos tetos).
 * Além disto: Vitalidade dá +5 de vida (VIDA_POR_VITALIDADE) e Velocidade dá +1 de iniciativa e +1 casa a cada 3 pontos.
 * Regeneração por turno é somada e arredondada para baixo no fim (0,5 por ponto = +1 a cada 2 pontos).
 */
export const ATRIBUTO_EFEITO = {
  forca: { folegoMax: 5 },
  velocidade: { esquivaPct: 1.5, fugaPct: 2 },
  vitalidade: { reducaoPct: 1, hpPorTurno: 0.5, defesaBloqueioPct: 1.5 },
  reserva_ki: { kiMax: 5, kiPorTurno: 0.5, resistenciaPct: 1.5 },
  tecnica: { meteoroPp: 0.5 },
};

export const INIMIGOS = {
  saibaman: { id: 'saibaman', nome: 'Saibaman', emoji: '🌱', vidaMax: 80, xp: 60, ataque: { nome: 'Garra', dano: 9 }, atributos: { velocidade: 0 } },
  soldado: { id: 'soldado', nome: 'Soldado do Império', emoji: '👾', vidaMax: 140, xp: 130, ataque: { nome: 'Soco blindado', dano: 14, atordoaPct: 20 }, atributos: { velocidade: 3 } },
};

export const REGUA = {
  vidaBase: 100, vidaPorNivel: 3,
  custo: { base: 6, faixas: [[20, 0.55], [35, 1.5], [40, 0.15], [Infinity, 0.6]], porCasa: 0.75, area: 1.15, descontoUnico: 0.1 },
  picoPorRecarga: [[0, 15], [2, 25], [3, 35], [Infinity, 40]], // dano máx. em % da vida de referência
  apice: 40, // nenhum dano escrito passa disto
  custoPctPool: { max: 40, maxUnico: 60 },
  danoPorKiMin: 0.6,
  porAtordoa: 0.12, // custo por ponto de % de atordoamento (25% = +3 de custo)
  rank: [['D', 18], ['C', 24], ['B', 32], ['A', 40], ['S', Infinity]], // dano x1,15 se for área
  pontos: { raiz: 1, passiva: 2, D: 1, C: 3, B: 4, A: 6, S: 10 },
  formaDanoMax: 30,
  cura: { pctMax: 35, recargaMin: 3 }, // habilidade de cura: % máx. da vida por uso e recarga mínima
  reacao: { recargaMin: 3 }, // reação automática: recarga mínima (o custo segue o teto de % do pool)
  sentir: { alvosMax: 2, turnosMax: 3, esquivaMax: 15, recargaMin: 3 },
  // Ki Control: carregar recupera mais que Concentrar (RECUPERAR_KI), mas com recarga; doar e elevar valem 1x por luta.
  carregar: { kiMax: 45, recargaMin: 2 },
  doar: { pctMax: 40 },
  elevar: { danoMax: 12, turnosMax: 2 }, // soma com qualquer transformação, por isso o teto de dano sobe (50)
  // Variantes de raça: o Ozaru dá dano mas pode tirar o controle; `controleOzaru` (pp) corta esse risco; 100 = controlado.
  ozaru: { descontroleMax: 60 },
  tetos: {
    danoPct: 62, vidaPct: 47, movCasas: 2, descontoPct: 40, reducaoPct: 35, meteoroPp: 10, kiPorTurno: 20, hpPorTurno: 16, fisicoPct: 70, esquivaPct: 42,
    desesperoPct: 45, // +% de dano com a vida em 50% ou menos
    controleOzaru: 100,
    // talentos de posição e de área
    descontoFolegoPct: 40, folegoPorTurno: 15,
    iniciativa: 6, kiMax: 100, folegoMax: 60, // reservas extras (somam ao pool base de 100)
    defesaBloqueioPct: 30, resistenciaPct: 60, fugaPct: 40, // bloqueio chega a 70% no máximo (40 base + 30); resistência corta a chance de efeitos
    alcanceBonus: 2, areaBonus: 1, empurraoBonus: 2, colisaoPct: 100, penetracaoPct: 40, abrirLutaPct: 60, ultimoFolego: 1,
    // fora de luta (esperam treinos e economia): ganhos de Zenkai, pontos de treino, dinheiro e custo de criação
    zenkaiPct: 100, treinoPct: 40, dinheiroPct: 50, tempoCriacaoPct: 50, materiaisPct: 50,
  },
};
