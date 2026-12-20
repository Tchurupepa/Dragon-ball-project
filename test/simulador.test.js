import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { NOS } from '../src/combat/arvores.js';
import { migrate } from '../src/db/migrations.js';
import { confirmarFicha, iniciarRascunho } from '../src/rpg/ficha-service.js';
import { ErroDeSite } from '../src/site/service.js';
import { simular } from '../src/site/simulador.js';

const ID = '123456789012345678';
const banco = () => {
  const db = new DatabaseSync(':memory:');
  migrate(db);
  iniciarRascunho(db, ID, { nome: 'Kairo', idade: 18, historia: 'Um lutador vindo das montanhas do leste.' }, () => 0);
  confirmarFicha(db, ID);
  return db;
};
const tecnica = Object.values(NOS).find((n) => n.tipo === 'tecnica' && n.dano > 0);
const forma = Object.values(NOS).find((n) => n.tipo === 'forma');

test('simulador: sem nós só existe o golpe básico, e a redução do alvo e a esquiva mudam o número', () => {
  const db = banco();
  const a = simular(db, ID, { alvo: { hp: 100 } });
  assert.equal(a.golpes.length, 1);
  assert.equal(a.pontos, 0);
  assert.ok(a.golpes[0].dano >= 1);
  const b = simular(db, ID, { alvo: { hp: 100, reducaoPct: 50 } });
  assert.ok(b.golpes[0].dano < a.golpes[0].dano, 'a redução do alvo diminui o dano');
  const c = simular(db, ID, { alvo: { hp: 100, esquivaPct: 50 } });
  assert.equal(c.golpes[0].dano, a.golpes[0].dano);
  assert.ok(c.golpes[0].esperado < a.golpes[0].esperado, 'a esquiva do alvo diminui o dano esperado');
  assert.ok(c.golpes[0].golpes >= a.golpes[0].golpes);
});

test('simulador: soma os pontos, lista a técnica com custo e avisa requisito faltando', () => {
  const db = banco();
  const r = simular(db, ID, { nos: [tecnica.id], alvo: { hp: 500 } });
  assert.equal(r.pontos, tecnica.pontos);
  const linha = r.golpes.find((g) => g.nome === tecnica.nome);
  assert.ok(linha && linha.dano >= 1 && linha.custo.length > 0);
  assert.equal(linha.golpes, Math.ceil(500 / linha.esperado));
  assert.equal(r.avisos.length, tecnica.requer.length, 'cada pré-requisito fora da build vira aviso');
});

test('simulador: transformação escolhida muda os bônus; recusa nó, valor e forma inválidos; não grava nada', () => {
  const db = banco();
  const sem = simular(db, ID, { nos: [forma.id] });
  const com = simular(db, ID, { nos: [forma.id], forma: forma.id });
  assert.deepEqual(sem.formas.map((f) => f.id), [forma.id]);
  assert.notDeepEqual(com.bonus, sem.bonus);
  assert.throws(() => simular(db, ID, { nos: ['nao_existe'] }), ErroDeSite);
  assert.throws(() => simular(db, ID, { alvo: { hp: 0 } }), ErroDeSite);
  assert.throws(() => simular(db, ID, { alvo: { reducaoPct: 95 } }), ErroDeSite);
  assert.throws(() => simular(db, ID, { nos: [tecnica.id], forma: tecnica.id }), ErroDeSite);
  assert.throws(() => simular(db, ID, { nos: [forma.id], forma: 'outra' }), ErroDeSite);
  assert.throws(() => simular(db, '999', {}), ErroDeSite);
  assert.equal(db.prepare('SELECT COUNT(*) c FROM skill_owned').get().c, 0);
});
