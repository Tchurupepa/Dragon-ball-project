// Sorteio de raça (com variante) e talento. Regra pura; `rng(min, max)` injetável ([min, max), como node:crypto.randomInt).
import { randomInt } from 'node:crypto';
import { PESO_TALENTO, PITY } from './balance.js';
import { RACAS, RARIDADES, TALENTOS, VARIANTES } from './dados.js';

export function sortearPorPeso(pesos, rng = randomInt) {
  const entradas = Object.entries(pesos).filter(([, p]) => p > 0);
  let alvo = rng(0, entradas.reduce((s, [, p]) => s + p, 0));
  for (const [chave, peso] of entradas) {
    if (alvo < peso) return chave;
    alvo -= peso;
  }
  return entradas.at(-1)[0];
}
const pesosDe = (t) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, v.peso]));
export const sortearRaca = (rng = randomInt) => sortearPorPeso(pesosDe(RACAS), rng);

/** Sorteia a variante da raça (null se a raça não tem variantes). */
export function sortearVariante(raca, rng = randomInt) {
  return VARIANTES[raca] ? sortearPorPeso(pesosDe(VARIANTES[raca]), rng) : null;
}

const ordem = (r) => RARIDADES.indexOf(r);
const FAIXAS = [['secreta', 'semSecreta'], ['mitica', 'semMitica'], ['lendaria', 'semLendaria'], ['epica', 'semEpica']]; // da mais rara para a menos
/** Piso garantido pelo pity (só sobe a raridade), ou null. */
export function pisoDoPity(pity = {}) {
  for (const [raridade, campo] of FAIXAS) if ((pity[campo] ?? 0) + 1 >= PITY[raridade]) return raridade;
  return null;
}
/** Cada contador zera quando sai aquela raridade ou uma melhor; senão cresce. */
export function atualizarPity(pity = {}, raridade) {
  return Object.fromEntries(FAIXAS.map(([r, campo]) => [campo, ordem(raridade) >= ordem(r) ? 0 : (pity[campo] ?? 0) + 1]));
}
export function sortearTalento({ pity = {}, rng = randomInt } = {}) {
  const piso = pisoDoPity(pity);
  let raridade = sortearPorPeso(PESO_TALENTO, rng);
  if (piso && ordem(raridade) < ordem(piso)) raridade = piso;
  const candidatos = Object.keys(TALENTOS).filter((id) => TALENTOS[id].raridade === raridade);
  return { talento: candidatos[rng(0, candidatos.length)], raridade, pity: atualizarPity(pity, raridade) };
}
