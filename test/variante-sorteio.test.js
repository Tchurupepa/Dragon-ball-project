import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { migrate } from '../src/db/migrations.js';
import { RACAS, VARIANTES } from '../src/rpg/dados.js';
import { confirmarFicha, girar, iniciarRascunho } from '../src/rpg/ficha-service.js';
import { telaRascunho } from '../src/rpg/ficha-ui.js';
import { sortearVariante } from '../src/rpg/sorteio.js';
import { estado } from '../src/site/service.js';

const zero = () => 0;
const ultimo = (min, max) => max - 1;
const DADOS = { nome: 'Kairo', idade: 18, historia: 'Um lutador vindo das montanhas do leste.' };
const banco = () => { const db = new DatabaseSync(':memory:'); migrate(db); return db; };

test('toda raça tem exatamente três variantes: Comum 60%, Épica 30% e Lendária 10%', () => {
  for (const raca of Object.keys(RACAS)) {
    const v = Object.values(VARIANTES[raca]);
    assert.deepEqual(v.map((x) => [x.raridade, x.peso]), [['comum', 60], ['epica', 30], ['lendaria', 10]], raca);
  }
});

test('o sorteio da variante respeita a faixa de cada raridade', () => {
  const rolagem = (n) => () => n; // 0..99 sobre o total de 100
  const raridade = (raca, n) => VARIANTES[raca][sortearVariante(raca, rolagem(n))].raridade;
  for (const raca of Object.keys(RACAS)) {
    assert.equal(raridade(raca, 0), 'comum');
    assert.equal(raridade(raca, 59), 'comum');
    assert.equal(raridade(raca, 60), 'epica');
    assert.equal(raridade(raca, 89), 'epica');
    assert.equal(raridade(raca, 90), 'lendaria');
    assert.equal(raridade(raca, 99), 'lendaria');
  }
});

test('ficha: a variante tem giro próprio, que não mexe na raça nem no talento; o giro de raça sorteia outra variante de graça', () => {
  const db = banco();
  const r = iniciarRascunho(db, '1', DADOS, zero);
  assert.equal(r.giros_variante, 3);
  assert.equal(r.variante, 'artista_marcial');
  const g = girar(db, '1', 'variante', ultimo);
  assert.equal(g.variante, 'tres_olhos');
  assert.equal(g.giros_variante, 2);
  assert.deepEqual([g.raca, g.talento, g.giros_raca, g.giros_talento], [r.raca, r.talento, r.giros_raca, r.giros_talento]);
  const outraRaca = girar(db, '1', 'raca', ultimo);
  assert.equal(outraRaca.giros_variante, 2, 'trocar de raça não gasta giro de variante');
  assert.ok(VARIANTES[outraRaca.raca][outraRaca.variante], 'a variante pertence à raça nova');
  assert.equal(girar(db, '1', 'variante', zero).giros_variante, 1);
  girar(db, '1', 'variante', zero);
  assert.throws(() => girar(db, '1', 'variante', zero), /giros/);
});

test('a tela do rascunho mostra a variante como bloco próprio, com raridade e botão de giro', () => {
  const db = banco();
  const texto = JSON.stringify(telaRascunho(iniciarRascunho(db, '2', DADOS, zero)));
  assert.match(texto, /Variante\\n\*\*Artista Marcial\*\* · Comum/);
  assert.match(texto, /ficha:girar:2:variante/);
  assert.match(texto, /variante 3/);
});

test('ficha pronta e site mostram a raridade da variante (só Comum, Épica ou Lendária)', () => {
  const db = banco();
  iniciarRascunho(db, '3', DADOS, zero);
  girar(db, '3', 'variante', () => 85); // 60..89 = Épica
  confirmarFicha(db, '3');
  const e = estado(db, '3');
  assert.equal(e.char.varianteRaridade, 'Épica');
  assert.deepEqual([...new Set(e.trees.filter((t) => t.variante).map((t) => t.raridade))].sort(), ['Comum', 'Lendária', 'Épica'].sort());
});
