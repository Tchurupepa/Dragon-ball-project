import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { MIGRATIONS, migrate } from '../src/db/migrations.js';
import * as dados from '../src/rpg/dados.js';
import { GIROS_INICIAIS } from '../src/rpg/balance.js';
import { confirmarFicha, girar, iniciarRascunho } from '../src/rpg/ficha-service.js';
import { telaFicha, telaRascunho } from '../src/rpg/ficha-ui.js';
import { estado } from '../src/site/service.js';

const zero = () => 0;
const DADOS = { nome: 'Kairo', idade: 18, historia: 'Um lutador vindo das montanhas do leste.' };
const banco = () => { const db = new DatabaseSync(':memory:'); migrate(db); return db; };

test('o RP não tem mais origem: nem dados, nem giro, nem tela, nem bônus inicial', () => {
  assert.equal(dados.ORIGENS, undefined);
  assert.deepEqual(Object.keys(GIROS_INICIAIS).sort(), ['raca', 'talento', 'variante']);
  const db = banco();
  const r = iniciarRascunho(db, '1', DADOS, zero);
  assert.ok(!('origem' in r) && !('giros_origem' in r));
  assert.throws(() => girar(db, '1', 'origem', zero), /Eixo de sorteio desconhecido/);
  assert.doesNotMatch(JSON.stringify(telaRascunho(r)), /Origem|origem/);
  const f = confirmarFicha(db, '1');
  assert.ok(!('origem' in f));
  assert.deepEqual(Object.values(f.atributos), [0, 0, 0, 0, 0], 'todo atributo começa em 0');
  assert.doesNotMatch(JSON.stringify(telaFicha(f)), /Dojo|Soldado Galáctico|Pupilo/);
  const e = estado(db, '1');
  assert.ok(!('origem' in e.char) && !('origemRaridade' in e.char));
});

test('migração 9: a origem antiga vai para legacy_origem, as colunas saem e a ficha continua inteira', () => {
  const velho = new DatabaseSync(':memory:');
  migrate(velho, MIGRATIONS.filter((m) => m.version <= 8));
  velho.prepare("INSERT INTO characters (discord_id,name,age,story,origem,raca,talento,talento_raridade,grau,nivel,xp,pontos,atributos,created_at) VALUES (?,?,?,?,?,?,?,?,?,1,0,0,?,0)")
    .run('7', 'Antigo', 20, 'uma história qualquer', 'dojo', 'humano', 'determinacao', 'comum', 'recruta', '{"forca":1,"tecnica":1}');
  assert.equal(migrate(velho), MIGRATIONS.length - 8, 'aplica só o que falta: v9 (origem) em diante');
  assert.deepEqual({ ...velho.prepare('SELECT * FROM legacy_origem').get() }, { discord_id: '7', origem: 'dojo' });
  const colunas = (t) => velho.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name);
  assert.ok(!colunas('characters').includes('origem'));
  assert.ok(!colunas('sheet_sessions').includes('origem') && !colunas('sheet_sessions').includes('giros_origem'));
  const f = velho.prepare('SELECT name, atributos FROM characters').get();
  assert.equal(f.name, 'Antigo');
  assert.equal(JSON.parse(f.atributos).forca, 1, 'os atributos já gravados não mudam');
});
