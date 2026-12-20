// Bônus que vêm dos pontos de atributo, no mesmo formato dos bônus das passivas. Regra pura.
import { ATRIBUTO_EFEITO } from './balance.js';

/** Soma `pontos × efeito por ponto` de cada atributo. Atributo desconhecido ou negativo vale 0. */
export function bonusDeAtributos(atributos = {}) {
  const total = {};
  for (const [atributo, efeitos] of Object.entries(ATRIBUTO_EFEITO)) {
    const pontos = Math.max(0, Number(atributos[atributo]) || 0);
    if (!pontos) continue;
    for (const [chave, porPonto] of Object.entries(efeitos)) total[chave] = (total[chave] ?? 0) + porPonto * pontos;
  }
  return total;
}
