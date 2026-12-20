import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { migrate } from '../src/db/migrations.js';
import { confirmarFicha, iniciarRascunho } from '../src/rpg/ficha-service.js';
import { ErroDeInventario, conceder, listar } from '../src/rpg/inventario.js';
import { estado } from '../src/site/service.js';

const ID = '123456789012345678';
const banco = () => {
  const db = new DatabaseSync(':memory:');
  migrate(db);
  iniciarRascunho(db, ID, { nome: 'Kairo', idade: 18, historia: 'Um lutador vindo das montanhas do leste.' }, () => 0);
  confirmarFicha(db, ID);
  return db;
};

test('inventário: nasce vazio, aparece no estado do site e item fora do catálogo não some', () => {
  const db = banco();
  assert.deepEqual(listar(db, ID), []);
  assert.deepEqual(estado(db, ID).inventario, []);
  db.prepare('INSERT INTO inventario (discord_id, item, quantidade, at) VALUES (?, ?, ?, ?)').run(ID, 'item_misterioso', 3, 1);
  const [i] = estado(db, ID).inventario;
  assert.deepEqual([i.id, i.nome, i.quantidade], ['item_misterioso', 'item_misterioso', 3]);
  assert.deepEqual(listar(db, '999'), [], 'cada jogador só vê o seu');
});

test('inventário: conceder recusa item fora do catálogo e quantidade inválida; a tabela recusa quantidade zero', () => {
  const db = banco();
  assert.throws(() => conceder(db, ID, 'nao_existe'), ErroDeInventario);
  assert.throws(() => conceder(db, ID, 'nao_existe', 0), ErroDeInventario);
  assert.throws(() => db.prepare('INSERT INTO inventario VALUES (?, ?, 0, 1)').run(ID, 'x'));
  assert.equal(listar(db, ID).length, 0);
});
