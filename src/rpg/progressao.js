// Progressão: curva de XP, nível, pontos, vida e graus. Regra pura.
import { NIVEL_MAX, PONTOS_POR_NIVEL, VIDA_BASE, VIDA_POR_NIVEL, VIDA_POR_VITALIDADE } from './balance.js';
import { GRAUS } from './dados.js';
import { POOL_FOLEGO, POOL_KI } from '../combat/balance.js';
import { bonusDeAtributos } from '../combat/atributos.js';

export const xpParaSubir = (n) => (n >= 20 ? 200 + 100 * n : 200 + 70 * n);

export function aplicarXp({ nivel, xp }, quantidade) {
  let n = nivel;
  let resto = xp + Math.max(0, Math.floor(quantidade));
  while (n < NIVEL_MAX && resto >= xpParaSubir(n)) { resto -= xpParaSubir(n); n += 1; }
  if (n >= NIVEL_MAX) resto = 0;
  return { nivel: n, xp: resto, subiu: n - nivel, pontos: (n - nivel) * PONTOS_POR_NIVEL };
}
export const grauAutomatico = (nivel) => [...GRAUS].reverse().find((g) => g.auto && nivel >= g.nivelMin)?.id ?? GRAUS[0].id;
const ordemGrau = (id) => GRAUS.findIndex((g) => g.id === id);
export function promover(grauAtual, nivel) {
  const alvo = grauAutomatico(nivel);
  return ordemGrau(alvo) > ordemGrau(grauAtual) ? alvo : grauAtual;
}
/** Vida máxima pelo nível e pela Vitalidade (o combate aplica por cima os bônus de % das passivas). */
export const derivados = ({ nivel, atributos = {} }) => ({
  vidaMax: VIDA_BASE + (nivel - 1) * VIDA_POR_NIVEL + (atributos.vitalidade ?? 0) * VIDA_POR_VITALIDADE,
  kiMax: POOL_KI + Math.floor(bonusDeAtributos(atributos).kiMax ?? 0),
  folegoMax: POOL_FOLEGO + Math.floor(bonusDeAtributos(atributos).folegoMax ?? 0),
});
