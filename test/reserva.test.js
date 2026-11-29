import test from 'node:test';
import assert from 'node:assert/strict';
import { RESERVA_EA, POOL_EA, RECUPERAR_EA } from '../src/combat/balance.js';
import { recuperarDa, reservaEsperada, sortearReserva } from '../src/rpg/reserva.js';

test('roleta da reserva: chances somam 100, a Reserva Baixa é o pool base e a esperada é 114', () => {
  assert.equal(RESERVA_EA.reduce((s, r) => s + r.chance, 0), 100);
  assert.deepEqual(RESERVA_EA.map((r) => [r.ea, r.chance]), [[100, 59], [120, 20], [140, 15], [160, 5], [200, 1]]);
  assert.equal(RESERVA_EA[0].ea, POOL_EA, 'a régua mede contra a Reserva Baixa');
  assert.equal(reservaEsperada(), 114);
});

test('roleta da reserva: cada faixa de 0 a 99 cai na reserva certa (59 / 20 / 15 / 5 / 1)', () => {
  const de = (n) => sortearReserva(() => n).id;
  assert.deepEqual([0, 58, 59, 78, 79, 93, 94, 98, 99].map(de), ['baixa', 'baixa', 'normal', 'normal', 'alta', 'alta', 'colossal', 'colossal', 'infinita']);
  // distribuição: percorrendo todos os 100 resultados possíveis sai exatamente a chance de cada uma
  const contagem = {};
  for (let n = 0; n < 100; n += 1) contagem[de(n)] = (contagem[de(n)] ?? 0) + 1;
  assert.deepEqual(contagem, { baixa: 59, normal: 20, alta: 15, colossal: 5, infinita: 1 });
});

test('recuperação: só a Colossal e a Infinita ganham +5 no Recuperar', () => {
  const por = Object.fromEntries(RESERVA_EA.map((r) => [r.id, recuperarDa(r, RECUPERAR_EA)]));
  assert.deepEqual(por, { baixa: 20, normal: 20, alta: 20, colossal: 25, infinita: 25 });
});
