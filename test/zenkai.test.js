import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { NOS, REGISTRO, regrasDe } from '../src/combat/arvores.js';
import { migrate } from '../src/db/migrations.js';
import { ZENKAI } from '../src/rpg/balance.js';
import { confirmarFicha, getFicha, iniciarRascunho } from '../src/rpg/ficha-service.js';
import { aplicarZenkai, pontosDoZenkai } from '../src/rpg/zenkai.js';

const DIA = 86400000;

test('Zenkai é uma passiva comum (2 pontos, sem rank), com descrição e regra geradas dos números', () => {
  assert.equal(NOS.zenkai.rank, undefined);
  assert.equal(NOS.zenkai.pontos, 2);
  assert.ok(NOS.zenkai.descricao);
  assert.match(regrasDe(NOS.zenkai).join(' '), /menos de 15% de vida.*50% dos pontos.*1 vez a cada 3 dias/);
  assert.equal(REGISTRO.saiyajin.nos.find((n) => n.id === 'super_saiyajin').requisito, REGISTRO.saiyajin.nos.reduce((s, n) => s + n.pontos, 0));
});

test('Zenkai paga só abaixo de 15% de vida, metade do treino, fora da recarga de 3 dias', () => {
  const base = { vidaMax: 100, pontosDoTreino: 4, agora: 10 * DIA };
  assert.equal(pontosDoZenkai({ ...base, vida: 14 }), 2);
  assert.equal(pontosDoZenkai({ ...base, vida: 0 }), 2, 'quem caiu também está abaixo de 15%');
  assert.equal(pontosDoZenkai({ ...base, vida: 15 }), 0);
  assert.equal(pontosDoZenkai({ ...base, vida: 5, ultimoUso: 8 * DIA }), 0);
  assert.equal(pontosDoZenkai({ ...base, vida: 5, ultimoUso: base.agora - ZENKAI.recargaMs }), 2);
  assert.equal(pontosDoZenkai({ ...base, vida: 5, pontosDoTreino: 1 }), 1);
});

test('Zenkai no banco: só para quem comprou, credita uma vez e respeita a recarga', () => {
  const db = new DatabaseSync(':memory:');
  migrate(db);
  iniciarRascunho(db, '1', { nome: 'Kairo', idade: 18, historia: 'Um lutador vindo das montanhas do leste.' }, () => 0);
  confirmarFicha(db, '1');
  const luta = { vida: 5, vidaMax: 100, pontosDoTreino: 4, agora: 100 * DIA };
  assert.equal(aplicarZenkai(db, '1', luta), 0, 'sem a passiva');
  db.prepare("INSERT INTO skill_owned VALUES ('1', 'saiyajin', 'zenkai', 2, 0)").run();
  const antes = getFicha(db, '1').pontos;
  assert.equal(aplicarZenkai(db, '1', luta), 2);
  assert.equal(aplicarZenkai(db, '1', { ...luta, agora: 101 * DIA }), 0);
  assert.equal(aplicarZenkai(db, '1', { ...luta, agora: 103 * DIA }), 2);
  assert.equal(getFicha(db, '1').pontos, antes + 4);
});
