// Roleta da Reserva de EA (Despertar de Energia). Regra pura: o sorteio recebe o rng para o teste ser determinístico.
import { randomInt } from 'node:crypto';
import { RESERVA_EA } from '../combat/balance.js';

/** Sorteia a reserva pelas chances (somam 100). `rng(n)` devolve um inteiro em [0, n). */
export function sortearReserva(rng = randomInt) {
  let sorte = rng(100);
  for (const r of RESERVA_EA) {
    if (sorte < r.chance) return r;
    sorte -= r.chance;
  }
  return RESERVA_EA[0];
}

/** EA que o "Recuperar" devolve para essa reserva (as duas maiores ganham +5). */
export const recuperarDa = (reserva, base) => base + reserva.recuperarMais;

/** Reserva esperada (média ponderada), para a régua e para o dono saber o que a roleta paga em média. */
export const reservaEsperada = () => RESERVA_EA.reduce((s, r) => s + (r.ea * r.chance) / 100, 0);
