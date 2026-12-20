// Números da ficha e da progressão. Um teste trava os principais.
/** Pesos (soma 10.000) da raridade do talento: 47,4% / 30% / 17% / 5% / 0,5% / 0,1%. */
export const PESO_TALENTO = { comum: 4740, rara: 3000, epica: 1700, lendaria: 500, mitica: 50, secreta: 10 };
/** Pity por CONTA (sobrevive a recriar a ficha): sorteios seguidos sem a raridade (ou melhor) até ela ser garantida. */
export const PITY = { epica: 10, lendaria: 40, mitica: 200, secreta: 350 };
export const GIROS_INICIAIS = { raca: 3, variante: 3, talento: 3 };

export const NIVEL_MAX = 100;
export const PONTOS_POR_NIVEL = 4;
export const PONTOS_INICIAIS = 4; // a ficha nova já nasce podendo comprar (nível 1 = 4 pontos)
export const VIDA_BASE = 100;
export const VIDA_POR_NIVEL = 3; // mesma escala da régua
export const VIDA_POR_VITALIDADE = 5;

export const NOME = { min: 2, max: 24 };
export const IDADE = { min: 12, max: 999 };
export const HISTORIA = { min: 20, max: 1500 };

/** Zenkai: vida final ABAIXO de 15% num PvP paga 50% dos pontos de um treino, no máximo 1 vez a cada 3 dias. */
export const ZENKAI = { vidaAbaixoPct: 15, fracaoDoTreino: 0.5, recargaMs: 3 * 24 * 60 * 60 * 1000 };
