import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { migrate } from '../src/db/migrations.js';
import { confirmarFicha, iniciarRascunho } from '../src/rpg/ficha-service.js';
import { avatarUrl, guardarAvatar } from '../src/rpg/avatar.js';
import { estado } from '../src/site/service.js';

const ID = '123456789012345678';
const HASH = 'a'.repeat(32);
const banco = () => {
  const db = new DatabaseSync(':memory:');
  migrate(db);
  iniciarRascunho(db, ID, { nome: 'Kairo', idade: 18, historia: 'Um lutador vindo das montanhas do leste.' }, () => 0);
  confirmarFicha(db, ID);
  return db;
};

test('avatar: sem foto guardada usa a padrão do Discord; com hash válido usa o CDN do Discord', () => {
  const db = banco();
  assert.match(estado(db, ID).char.avatar, /^https:\/\/cdn\.discordapp\.com\/embed\/avatars\/[0-5]\.png$/);
  assert.equal(guardarAvatar(db, ID, HASH), HASH);
  assert.equal(estado(db, ID).char.avatar, `https://cdn.discordapp.com/avatars/${ID}/${HASH}.png?size=96`);
  assert.equal(estado(db, ID).char.zeni, 0);
});

test('avatar: hash estranho nunca vira link (cai na foto padrão) e quem não tem ficha não quebra nada', () => {
  const db = banco();
  for (const ruim of ['../../x', 'http://evil.test/x.png', '', null, undefined, 5, 'A'.repeat(32)]) {
    assert.equal(guardarAvatar(db, ID, ruim), null);
    assert.match(estado(db, ID).char.avatar, /embed\/avatars\/[0-5]\.png$/);
  }
  assert.equal(guardarAvatar(db, '999999999', HASH), HASH); // sem ficha: UPDATE não casa ninguém
  assert.match(avatarUrl('lixo', HASH), /embed\/avatars\/0\.png$/);
});
