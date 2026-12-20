import test from 'node:test';
import assert from 'node:assert/strict';
import { PESO_TALENTO, PITY } from '../src/rpg/balance.js';
import { NOME_RARIDADE, RARIDADES, TALENTOS } from '../src/rpg/dados.js';
import { atualizarPity, pisoDoPity, sortearTalento } from '../src/rpg/sorteio.js';

test('talentos: seis raridades, todas com ao menos um talento, e os pesos somam 10.000', () => {
  assert.deepEqual(RARIDADES, ['comum', 'rara', 'epica', 'lendaria', 'mitica', 'secreta']);
  assert.deepEqual(Object.values(NOME_RARIDADE), ['Comum', 'Rara', 'Épica', 'Lendária', 'Mítica', 'Secreta']);
  for (const r of RARIDADES) assert.ok(Object.values(TALENTOS).some((t) => t.raridade === r), `sem talento ${r}`);
  assert.equal(Object.values(PESO_TALENTO).reduce((s, p) => s + p, 0), 10000);
  for (const [id, t] of Object.entries(TALENTOS)) assert.ok(t.nome && t.resumo && RARIDADES.includes(t.raridade) && Object.keys(t.bonus).length, id);
});

test('pity: Épico 10, Lendário 40, Mítico 200, Secreto 350; o contador zera com a raridade (ou uma melhor)', () => {
  assert.deepEqual(PITY, { epica: 10, lendaria: 40, mitica: 200, secreta: 350 });
  assert.equal(pisoDoPity({}), null);
  assert.equal(pisoDoPity({ semEpica: 9 }), 'epica');
  assert.equal(pisoDoPity({ semEpica: 8 }), null);
  assert.equal(pisoDoPity({ semEpica: 9, semLendaria: 39 }), 'lendaria');
  assert.equal(pisoDoPity({ semLendaria: 39, semMitica: 199 }), 'mitica');
  assert.equal(pisoDoPity({ semMitica: 199, semSecreta: 349 }), 'secreta');
  assert.deepEqual(atualizarPity({ semEpica: 5, semLendaria: 5, semMitica: 5, semSecreta: 5 }, 'lendaria'), { semSecreta: 6, semMitica: 6, semLendaria: 0, semEpica: 0 });
  assert.deepEqual(atualizarPity({ semEpica: 5, semLendaria: 5, semMitica: 5, semSecreta: 5 }, 'secreta'), { semSecreta: 0, semMitica: 0, semLendaria: 0, semEpica: 0 });
});

test('pity: com o contador cheio o sorteio entrega a raridade garantida, mesmo com o pior rng', () => {
  const pior = () => 0; // o menor número cai sempre em Comum
  assert.equal(sortearTalento({ pity: { semSecreta: 349 }, rng: pior }).raridade, 'secreta');
  assert.equal(sortearTalento({ pity: { semMitica: 199 }, rng: pior }).raridade, 'mitica');
  assert.equal(sortearTalento({ pity: { semLendaria: 39 }, rng: pior }).raridade, 'lendaria');
  assert.equal(TALENTOS[sortearTalento({ pity: { semSecreta: 349 }, rng: pior }).talento].raridade, 'secreta');
});

test('talentos: Mítica (0,5%) e Secreta (0,1%) saem por sorteio, nas pontas da faixa', () => {
  const total = Object.values(PESO_TALENTO).reduce((s, p) => s + p, 0);
  const fim = (max) => (max === total ? total - 1 : 0); // cai no último peso (a Secreta)
  assert.equal(sortearTalento({ rng: (min, max) => fim(max) }).raridade, 'secreta');
  const mitica = (max) => (max === total ? total - PESO_TALENTO.secreta - 1 : 0); // cai no fim da faixa da Mítica
  assert.equal(sortearTalento({ rng: (min, max) => mitica(max) }).raridade, 'mitica');
});
