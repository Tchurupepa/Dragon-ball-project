import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { migrate } from '../src/db/migrations.js';
import { confirmarFicha, iniciarRascunho } from '../src/rpg/ficha-service.js';
import { ErroDeTema, TEMAS, TEMA_PADRAO, temaDe, trocarTema } from '../src/rpg/temas.js';
import { estado } from '../src/site/service.js';

const ID = '123456789012345678';
const banco = () => {
  const db = new DatabaseSync(':memory:');
  migrate(db);
  iniciarRascunho(db, ID, { nome: 'Kairo', idade: 18, historia: 'Um lutador vindo das montanhas do leste.' }, () => 0);
  confirmarFicha(db, ID);
  return db;
};

test('temas: ficha nova usa o padrão, a escolha fica gravada e aparece no estado do site', () => {
  const db = banco();
  assert.equal(estado(db, ID).char.tema, TEMA_PADRAO);
  assert.deepEqual(estado(db, ID).temas.map((t) => t.id), Object.keys(TEMAS));
  assert.equal(trocarTema(db, ID, 'namek'), 'namek');
  assert.equal(estado(db, ID).char.tema, 'namek');
  assert.equal(temaDe({ tema: 'tema_que_sumiu' }), TEMA_PADRAO, 'tema gravado que não existe mais cai no padrão');
});

test('temas: recusa tema desconhecido e jogador sem ficha, e não mexe no tema atual', () => {
  const db = banco();
  trocarTema(db, ID, 'espaco');
  for (const ruim of ['nao_existe', '', null, undefined, 7, '__proto__', 'constructor']) assert.throws(() => trocarTema(db, ID, ruim), ErroDeTema);
  assert.throws(() => trocarTema(db, '999', 'namek'), ErroDeTema);
  assert.equal(estado(db, ID).char.tema, 'espaco');
});
