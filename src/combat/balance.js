// Todo número do combate mora aqui. Os números das técnicas ficam nos nós de src/combat/arvores.js. Testes travam os dois.
export const SESSION_VERSION = 1;
export const GRID = {
  w: 10, h: 6,
  obstaculos: [{ x: 4, y: 1 }, { x: 4, y: 2 }, { x: 5, y: 3 }, { x: 5, y: 4 }],
  inicioJogador: { x: 1, y: 3 }, inicioInimigo: { x: 8, y: 2 },
};
export const POOL_KI = 100;
export const RECUPERAR_KI = 20; // ação comum
export const POOL_STAMINA = 100;
export const RECUPERAR_STAMINA = 30;
export const MOV_BASE = 3;
export const MOV_MAX = 5;
export const VELOCIDADE_POR_CASA = 3; // cada 3 pontos de Velocidade = +1 casa
export const CUSTO_PASSO = { reto: 1, diagonal: 1.5 };
export const ATAQUE_BASICO = { dano: 10, alcance: 1, custoStamina: 15 };
/** Investida: golpe depois de se mover `minCasas`. Gatilho, não chance. */
export const INVESTIDA = { minCasas: 2, mult: 2, kiPct: 20, recarga: 2 };
/**
 * Golpe Meteoro: cada lutador tem a sua chance base (%), mais os bônus das passivas (pontos percentuais). Dano x`mult` e abre o estado
 * Fluxo: +kiPct% de Ki por turno, +chanceBonus pp de chance (cai `chanceDecai` a cada acerto) e +danoPct% de dano.
 */
export const METEORO = { mult: 2.5, turnos: 4, kiPct: 5, chanceBonus: 20, chanceDecai: 5, danoPct: 10, chanceBase: 0.5, chanceMax: 40 };

export const INIMIGOS = {
  saibaman: { id: 'saibaman', nome: 'Saibaman', emoji: '🌱', vidaMax: 80, xp: 60, ataque: { nome: 'Garra', dano: 9 }, atributos: { velocidade: 0 } },
  soldado: { id: 'soldado', nome: 'Soldado do Império', emoji: '👾', vidaMax: 140, xp: 130, ataque: { nome: 'Soco blindado', dano: 14 }, atributos: { velocidade: 3 } },
};

export const REGUA = {
  vidaBase: 100, vidaPorNivel: 3,
  custo: { base: 6, faixas: [[20, 0.55], [35, 1.5], [40, 0.15], [Infinity, 0.6]], porCasa: 0.75, area: 1.15, descontoUnico: 0.1 },
  picoPorRecarga: [[0, 15], [2, 25], [3, 35], [Infinity, 40]], // dano máx. em % da vida de referência
  apice: 40, // nenhum dano escrito passa disto
  custoPctPool: { max: 40, maxUnico: 60 },
  danoPorKiMin: 0.6,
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
    danoPct: 50, vidaPct: 35, movCasas: 2, descontoPct: 25, reducaoPct: 35, meteoroPp: 10, kiPorTurno: 15, hpPorTurno: 12, fisicoPct: 50, esquivaPct: 35,
    desesperoPct: 30, // +% de dano com a vida em 50% ou menos
    controleOzaru: 100,
    // fora de luta (esperam treinos e economia): ganhos de Zenkai, pontos de treino, dinheiro e custo de criação
    zenkaiPct: 100, treinoPct: 40, dinheiroPct: 50, tempoCriacaoPct: 50, materiaisPct: 50,
  },
};
