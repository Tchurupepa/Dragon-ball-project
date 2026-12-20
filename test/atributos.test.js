import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bonusDeAtributos } from '../src/combat/atributos.js';
import { ATRIBUTO_EFEITO, POOL_FOLEGO, POOL_KI, REGUA } from '../src/combat/balance.js';
import { criarParticipante, criarCombate, somarBonus } from '../src/combat/motor.js';
import { derivados } from '../src/rpg/progressao.js';
import { ATRIBUTOS } from '../src/rpg/dados.js';
import { aptidoesDe, efeitoPorPonto, statusDe } from '../src/site/status.js';

const base = { id: 'a', nome: 'A', lado: 'jogador', emoji: '', vidaMax: 100, pos: { x: 0, y: 0 } };

test('todo atributo tem efeito por ponto, só com chaves que o motor conhece', () => {
  assert.deepEqual(Object.keys(ATRIBUTO_EFEITO).sort(), Object.keys(ATRIBUTOS).sort());
  for (const efeitos of Object.values(ATRIBUTO_EFEITO)) for (const k of Object.keys(efeitos)) assert.ok(k in REGUA.tetos, `${k} precisa de teto`);
});

test('bonusDeAtributos: soma por ponto, ignora negativo e desconhecido', () => {
  assert.deepEqual(bonusDeAtributos({}), {});
  assert.deepEqual(bonusDeAtributos({ forca: 3 }), { folegoMax: 15 });
  assert.deepEqual(bonusDeAtributos({ forca: -4, nada: 9 }), {});
});

test('Reserva de Ki e Força aumentam Ki e Fôlego máximos, e a luta já começa cheia', () => {
  const p = criarParticipante({ ...base, atributos: { reserva_ki: 4, forca: 2 } });
  assert.equal(p.kiMax, POOL_KI + 20);
  assert.equal(p.ki, p.kiMax);
  assert.equal(p.folegoMax, POOL_FOLEGO + 10);
  assert.equal(p.folego, p.folegoMax);
  const d = derivados({ nivel: 1, atributos: { reserva_ki: 4, forca: 2 } });
  assert.equal(d.kiMax, p.kiMax);
  assert.equal(d.folegoMax, p.folegoMax);
});

test('Vitalidade e Velocidade viram redução de dano e esquiva; sem atributos nada muda', () => {
  const p = criarParticipante({ ...base, atributos: { vitalidade: 4, velocidade: 6 } });
  assert.equal(p.passivo.reducaoPct, 4);
  assert.equal(p.passivo.esquivaPct, 9);
  const zero = criarParticipante(base);
  assert.equal(zero.kiMax, POOL_KI);
  assert.equal(zero.passivo.esquivaPct, undefined);
});

test('regeneração por atributo arredonda para baixo: 1 ponto não dá nada, 2 pontos dão +1', () => {
  const luta = (pts) => {
    const e = criarCombate({ jogador: { ...base, atributos: { vitalidade: pts, velocidade: 99 } }, inimigo: { id: 'i', nome: 'I', emoji: '', vidaMax: 100, ataque: { nome: 'x', dano: 1 }, atributos: {} } });
    const j = e.participantes.find((x) => x.lado === 'jogador');
    return Math.floor(j.passivo.hpPorTurno ?? 0);
  };
  assert.equal(luta(1), 0);
  assert.equal(luta(2), 1);
});

test('os tetos continuam valendo com atributos altos', () => {
  const total = somarBonus([bonusDeAtributos({ forca: 99, velocidade: 99, vitalidade: 99, reserva_ki: 99, tecnica: 99 })]);
  for (const [k, v] of Object.entries(total)) assert.ok(v <= REGUA.tetos[k], `${k} ${v} passa do teto ${REGUA.tetos[k]}`);
});

test('statusDe: mostra a conta e bate com o participante do combate', () => {
  const ficha = { nivel: 5, talento: 'respiracao_calma', atributos: { forca: 2, velocidade: 3, vitalidade: 2, reserva_ki: 2, tecnica: 1 } };
  const grupos = statusDe(ficha, []);
  const linha = (nome) => grupos.flatMap((g) => g.linhas).find((l) => l.nome === nome);
  const p = criarParticipante({ ...base, vidaMax: derivados(ficha).vidaMax, atributos: ficha.atributos, passivo: { kiPorTurno: 2 } });
  assert.equal(linha('Ki máximo').valor, String(p.kiMax));
  assert.equal(linha('Fôlego máximo').valor, String(p.folegoMax));
  assert.equal(linha('Vida máxima').valor, String(p.hpMax));
  assert.equal(linha('Esquiva').valor, '4,5%');
  assert.equal(linha('Iniciativa').valor, '+3');
  assert.equal(linha('Movimento').valor, '4 casas');
  assert.match(linha('Redução de dano').fontes.join(' '), /Atributos \+2%/);
  assert.match(linha('Regeneração de Ki').fontes.join(' '), /Passivas e Traço \+2 por turno/);
});

test('aptidoesDe: todo status cai em exatamente um lugar (aptidão de atributo ou "Outros")', () => {
  const grupos = statusDe({ nivel: 3, talento: 'foco_de_ki', atributos: { forca: 1 } }, []);
  const todos = grupos.flatMap((g) => g.linhas.map((l) => l.nome));
  const { aptidoes, outros } = aptidoesDe(grupos);
  const vistos = [...Object.values(aptidoes).flat().map((a) => a.nome), ...outros.flatMap((g) => g.linhas.map((l) => l.nome))];
  assert.deepEqual([...vistos].sort(), [...todos].sort());
  assert.deepEqual(Object.keys(aptidoes).sort(), Object.keys(ATRIBUTOS).sort());
  assert.ok(outros.flatMap((g) => g.linhas).some((l) => l.nome === 'Dano geral'), 'dano geral vem só de passivas e traço');
  assert.equal(aptidoes.forca[0].valor, String(105));
});

test('efeitoPorPonto traz um texto por atributo', () => {
  const t = efeitoPorPonto();
  assert.deepEqual(Object.keys(t).sort(), Object.keys(ATRIBUTOS).sort());
  assert.ok(t.velocidade.some((x) => x.includes('iniciativa')));
});
