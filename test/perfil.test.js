import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { agir, getCombate, iniciarTreino } from '../src/combat/combate-service.js';
import { migrate } from '../src/db/migrations.js';
import { confirmarFicha, iniciarRascunho } from '../src/rpg/ficha-service.js';
import { estado } from '../src/site/service.js';
import { CONQUISTAS, conquistasDe } from '../src/site/conquistas.js';
import { PESO_TALENTO } from '../src/rpg/balance.js';
import { TALENTOS } from '../src/rpg/dados.js';

const ID = '123456789012345678';
const DADOS = { nome: 'Kairo', idade: 18, historia: 'Um lutador vindo das montanhas do leste.' };
const banco = () => { const db = new DatabaseSync(':memory:'); migrate(db); iniciarRascunho(db, ID, DADOS, () => 0); confirmarFicha(db, ID); return db; };

/** Começa uma luta e já a termina do jeito pedido (grava `fim` no estado e deixa o `agir` fechar, como acontece no fim de uma luta de verdade). */
function terminar(db, fim, inimigo = 'saibaman') {
  iniciarTreino(db, 'c1', ID, { inimigo });
  const e = getCombate(db, 'c1').estado;
  e.fim = fim; e.rodada = 4;
  db.prepare('UPDATE combats SET state = ? WHERE channel_id = ?').run(JSON.stringify(e), 'c1');
  return agir(db, 'c1', ID, { tipo: 'atacar' }, e.seq);
}

test('histórico: vitória, derrota e fuga entram no perfil, da mais nova para a mais velha', () => {
  const db = banco();
  assert.deepEqual(estado(db, ID).char.historico, [], 'sem lutas, sem histórico');
  const v = terminar(db, { vencedor: 'jogador' });
  assert.ok(v.recompensa.pago > 0);
  terminar(db, { vencedor: 'inimigo' }, 'soldado');
  terminar(db, { vencedor: null, fugiu: true });
  const c = estado(db, ID).char;
  assert.deepEqual(c.lutas, { vitorias: 1, derrotas: 1, fugas: 1 });
  assert.deepEqual(c.historico.map((l) => l.resultado), ['fuga', 'derrota', 'vitoria']);
  assert.equal(c.historico[2].xp, v.recompensa.pago, 'a vitória guarda o XP ganho');
  assert.equal(c.historico[1].inimigo, 'Soldado do Império');
  assert.equal(c.historico[0].xp, 0);
  assert.equal(c.historico[0].rodadas, 4);
});

test('histórico: a mesma luta nunca é registrada duas vezes', () => {
  const db = banco();
  terminar(db, { vencedor: 'jogador' });
  const id = db.prepare('SELECT combate_id FROM combat_log').get().combate_id;
  assert.throws(() => db.prepare('INSERT INTO combat_log (combate_id, discord_id, inimigo, resultado, at) VALUES (?, ?, ?, ?, ?)').run(id, ID, 'saibaman', 'vitoria', 1), /UNIQUE/);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM combat_log').get().n, 1);
});

test('histórico: o perfil mostra só as 8 lutas mais recentes', () => {
  const db = banco();
  for (let i = 0; i < 10; i++) terminar(db, { vencedor: 'jogador' });
  const c = estado(db, ID).char;
  assert.equal(c.historico.length, 8);
  assert.equal(c.lutas.vitorias, 10, 'a contagem usa todas as lutas, não só as 8 mostradas');
});

test('conquistas: derivadas do que já existe, com progresso limitado à meta', () => {
  const db = banco();
  let c = estado(db, ID).char;
  assert.equal(c.conquistas.length, CONQUISTAS.length);
  assert.equal(c.conquistas.find((x) => x.id === 'primeiro_sangue').feita, false);
  terminar(db, { vencedor: 'jogador' });
  c = estado(db, ID).char;
  assert.equal(c.conquistas.find((x) => x.id === 'primeiro_sangue').feita, true);
  const vet = c.conquistas.find((x) => x.id === 'veterano');
  assert.deepEqual([vet.atual, vet.meta, vet.feita], [1, 10, false]);
  const nivel = conquistasDe({ raca: 'humano', nivel: 80, talento_raridade: 'comum' }, [], { vitorias: 0, fugas: 0 }).find((x) => x.id === 'elite');
  assert.equal(nivel.atual, 25, 'o progresso nunca passa da meta');
});

test('perfil: próximo grau', () => {
  const db = banco();
  const g = estado(db, ID).char.proximoGrau;
  assert.deepEqual([g.nome, g.nivel], ['Guerreiro', 10]);
  db.prepare("UPDATE characters SET grau = 'lendario' WHERE discord_id = ?").run(ID);
  assert.equal(estado(db, ID).char.proximoGrau, null, 'no último grau não há próximo');
});
test('guia de traços: cada traço tem id e a chance da raridade dividida entre os da raridade; o traço e o pity da conta vão junto', () => {
  const db = banco();
  const g = estado(db, ID).guiaTracos;
  for (const r of g.raridades) {
    const esperado = `${(PESO_TALENTO[r.id] / r.tracos.length / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
    for (const x of r.tracos) { assert.ok(TALENTOS[x.id], `${x.id} existe`); assert.equal(x.chance, esperado, `${x.nome}: chance`); }
  }
  const ficha = db.prepare('SELECT talento, talento_raridade FROM characters WHERE discord_id = ?').get(ID);
  assert.equal(g.meu.id, ficha.talento);
  assert.equal(g.meu.raridade, ficha.talento_raridade);
  assert.deepEqual(Object.keys(g.meu.pity).sort(), ['semEpica', 'semLendaria', 'semMitica', 'semSecreta']);
  assert.ok(g.raridades.at(-1).tracos.every((x) => x.efeito === '???'), 'o efeito Secreto continua escondido');
});