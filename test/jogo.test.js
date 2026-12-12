import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { ARVORES, NOS, REGISTRO, ehAtiva } from '../src/combat/arvores.js';
import * as B from '../src/combat/balance.js';
import { agir, getCombate, iniciarTreino } from '../src/combat/combate-service.js';
import { telaCombate, telaFim } from '../src/combat/combate-ui.js';
import { ErroDeCombate, aplicar, bonusDe, chanceMeteoro, criarCombate, porId } from '../src/combat/motor.js';
import { auditarArvore, custoSugerido } from '../src/combat/regua.js';
import { migrate } from '../src/db/migrations.js';
import { PONTOS_INICIAIS } from '../src/rpg/balance.js';
import { RACAS, TALENTOS } from '../src/rpg/dados.js';
import { cancelarRascunho, concederXp, confirmarFicha, getFicha, girar, iniciarRascunho } from '../src/rpg/ficha-service.js';
import { telaFicha, telaRascunho } from '../src/rpg/ficha-ui.js';
import { sortearRaca, sortearTalento } from '../src/rpg/sorteio.js';
import { arestas, layout } from '../src/site/arvores.js';
import { comprar, estado, nosComprados } from '../src/site/service.js';
import { medir } from '../src/ui/limites.js';

const ID = '123456789012345678';
const DADOS = { nome: 'Kairo', idade: 18, historia: 'Um lutador vindo das montanhas do leste.' };
const zero = () => 0;
const nunca = () => 0.99;
const banco = () => { const db = new DatabaseSync(':memory:'); migrate(db); return db; };
function ficha(db, { raca = 'humano', nivel = 1, pontos = 4 } = {}) {
  iniciarRascunho(db, ID, DADOS, zero);
  confirmarFicha(db, ID);
  db.prepare('UPDATE characters SET raca = ?, nivel = ?, pontos = ? WHERE discord_id = ?').run(raca, nivel, pontos, ID);
}
const lutador = (nos = [], extra = {}) => ({ id: 'j', nome: 'Kairo', emoji: '🥋', vidaMax: 100, nos, ...extra });
const luta = (nos, inimigo = B.INIMIGOS.saibaman, extra) => criarCombate({ jogador: lutador(nos, extra), inimigo, id: 't' });
const poe = (e, j, i) => { porId(e, 'j').pos = { ...j }; e.participantes[1].pos = { ...i }; return e; };
const rival = (e) => e.participantes[1];

// ---------- ficha ----------
test('raças: Humano, Saiyajin, Alien, Namekusejin e Arcosiano; pesos somam 10.000 e cada raça tem a sua árvore', () => {
  assert.deepEqual(Object.keys(RACAS).sort(), ['alien', 'arcosiano', 'humano', 'namekusejin', 'saiyajin']);
  assert.equal(Object.values(RACAS).reduce((s, r) => s + r.peso, 0), 10000);
  for (const id of Object.keys(RACAS)) assert.equal(ARVORES.filter((a) => a.raca === id).length, 1, id);
  assert.equal(sortearRaca(() => 9999), 'arcosiano');
});

test('talento: sorteio por raridade e pity', () => {
  assert.equal(sortearTalento({ rng: zero }).raridade, 'comum');
  assert.equal(sortearTalento({ pity: { semEpica: 49 }, rng: zero }).raridade, 'epica');
  assert.equal(sortearTalento({ pity: { semLendaria: 99 }, rng: zero }).talento, 'poder_oculto');
});

test('ficha: sorteia, gira, confirma com 4 pontos; cancelar e recriar funciona; XP paga uma vez', () => {
  const db = banco();
  const r = iniciarRascunho(db, ID, DADOS, zero);
  assert.ok(RACAS[r.raca] && TALENTOS[r.talento]);
  assert.ok(medir(telaRascunho(r)).cabe);
  assert.equal(girar(db, ID, 'raca', zero).giros_raca, r.giros_raca - 1);
  assert.equal(girar(db, ID, 'talento', zero).giros_talento, r.giros_talento - 1);
  assert.equal(girar(db, ID, 'origem', zero).giros_origem, r.giros_origem - 1);
  assert.ok(cancelarRascunho(db, ID));
  iniciarRascunho(db, ID, DADOS, zero);
  const f = confirmarFicha(db, ID);
  assert.equal(f.pontos, PONTOS_INICIAIS);
  assert.ok(medir(telaFicha(f)).cabe);
  assert.equal(concederXp(db, ID, 300, 'combate', 'x').subiu, 1);
  assert.equal(concederXp(db, ID, 300, 'combate', 'x').duplicate, true);
  assert.equal(getFicha(db, ID).pontos, PONTOS_INICIAIS + 4);
});

// ---------- árvores e régua ----------
test('régua: fórmula de custo', () => {
  assert.equal(custoSugerido({ dano: 14 }), 14);
  assert.equal(custoSugerido({ dano: 30 }), 32);
  assert.equal(custoSugerido({ dano: 40, unico: true }), 37);
});

test('árvores: todas passam na régua, culminam em um topo, ids únicos e requisito = soma do caminho', () => {
  for (const a of ARVORES) assert.deepEqual(auditarArvore(a), [], a.id);
  const ids = ARVORES.flatMap((a) => a.nos.map((n) => n.id));
  assert.equal(new Set(ids).size, ids.length);
  for (const a of ARVORES) {
    const exigidos = new Set(a.nos.flatMap((n) => n.requer));
    const topo = a.nos.find((n) => !exigidos.has(n.id));
    assert.equal(topo.requisito, a.nos.reduce((s, n) => s + n.pontos, 0), `${a.id}: o topo exige a árvore toda`);
  }
});

test('tetos: nenhum personagem passa dos tetos de bônus, somando talento, raça, árvores abertas e transformação', () => {
  const abertas = ARVORES.filter((a) => !a.raca);
  for (const raca of Object.keys(RACAS)) {
    for (const t of Object.values(TALENTOS)) {
      const nos = [...abertas, ...ARVORES.filter((a) => a.raca === raca)].flatMap((a) => a.nos);
      const soma = (k) => (t.bonus[k] ?? 0) + nos.reduce((s, n) => s + (n.bonus?.[k] ?? 0), 0);
      for (const k of ['danoPct', 'vidaPct', 'descontoPct', 'reducaoPct', 'meteoroPp', 'kiPorTurno', 'hpPorTurno']) {
        assert.ok(soma(k) <= B.REGUA.tetos[k], `${raca} + ${t.nome}: ${k} = ${soma(k)}`);
      }
    }
  }
});

// ---------- combate: tudo que se compra funciona ----------
test('toda técnica e transformação de toda árvore executa no combate', () => {
  for (const a of ARVORES) {
    for (const n of a.nos.filter(ehAtiva)) {
      const e = poe(luta([n.id]), { x: 1, y: 3 }, { x: 2, y: 3 });
      porId(e, 'j').hp = 50;
      const r = aplicar(e, { tipo: 'habilidade', id: n.id }, nunca);
      assert.ok(porId(r, 'j').ki < 100, n.id);
      if (n.tipo === 'tecnica') assert.ok(rival(r).hp < rival(e).hp, `${n.id} causa dano`);
      else if (n.tipo === 'cura') assert.ok(porId(r, 'j').hp > 50, `${n.id} cura`);
      else assert.equal(porId(r, 'j').forma.id, n.id);
    }
  }
});

test('passivas aplicam vida, desconto e movimento; uso único não recarrega; recusa não cobra', () => {
  const e = poe(luta(['treino_duro', 'concentracao', 'zanzoken', 'onda_suprema']), { x: 1, y: 3 }, { x: 4, y: 3 });
  const j = porId(e, 'j');
  assert.equal(j.hpMax, 110);
  assert.equal(j.movMax, 4);
  let r = aplicar(e, { tipo: 'habilidade', id: 'onda_suprema' });
  assert.equal(porId(r, 'j').ki, 100 - Math.round(NOS.onda_suprema.custo * 0.95));
  r = aplicar(aplicar(r, { tipo: 'passar' }), { tipo: 'passar' });
  assert.throws(() => aplicar(r, { tipo: 'habilidade', id: 'onda_suprema' }), /já foi usada/);
  const longe = poe(luta(['jan_ken']), { x: 1, y: 3 }, { x: 8, y: 2 });
  assert.throws(() => aplicar(longe, { tipo: 'habilidade', id: 'jan_ken' }), ErroDeCombate);
  assert.equal(porId(longe, 'j').ki, 100);
});

test('Super Saiyajin: +30% de dano e +1 de movimento por 3 turnos, depois volta ao normal', () => {
  let e = poe(luta(['super_saiyajin'], B.INIMIGOS.soldado), { x: 1, y: 3 }, { x: 2, y: 3 });
  e = aplicar(e, { tipo: 'habilidade', id: 'super_saiyajin' });
  assert.equal(bonusDe(porId(e, 'j')).danoPct, 30);
  assert.equal(porId(e, 'j').movMax, 4);
  e = aplicar(e, { tipo: 'passar' });
  const antes = rival(e).hp;
  assert.equal(antes - rival(aplicar(e, { tipo: 'atacar' }, nunca)).hp, 13);
  for (let k = 0; k < 3 && !e.fim; k += 1) e = aplicar(e, { tipo: 'passar' });
  assert.equal(porId(e, 'j').forma, null);
});

test('Investida e Golpe Meteoro: gatilho de movimento; chance base para lutadores, nunca para inimigos', () => {
  let e = poe(luta(), { x: 1, y: 3 }, { x: 4, y: 3 });
  e = aplicar(aplicar(e, { tipo: 'mover', dx: 1, dy: 0 }), { tipo: 'mover', dx: 1, dy: 0 });
  const antes = rival(e).hp;
  assert.equal(antes - rival(aplicar(e, { tipo: 'atacar' }, nunca)).hp, 20);
  const colado = poe(luta(), { x: 1, y: 3 }, { x: 2, y: 3 });
  assert.equal(chanceMeteoro(porId(colado, 'j')), B.METEORO.chanceBase);
  assert.equal(chanceMeteoro(rival(colado)), 0);
  const m = aplicar(colado, { tipo: 'atacar' }, zero);
  assert.equal(rival(colado).hp - rival(m).hp, 25);
  assert.ok(porId(m, 'j').fluxo);
});

test('serviço e telas: árvore de teste, cartão velho não executa, pior caso cabe no Discord', () => {
  const db = banco();
  const e = iniciarTreino(db, 'c1', ID, { arvore: 'ki' });
  assert.ok(porId(e, ID).habilidades.length >= 3);
  assert.throws(() => iniciarTreino(db, 'c2', ID, {}), /outra luta/);
  assert.equal(agir(db, 'c1', ID, { tipo: 'mover', dx: 1, dy: 0 }, e.seq).desatualizado, false);
  assert.equal(agir(db, 'c1', ID, { tipo: 'mover', dx: 1, dy: 0 }, e.seq).desatualizado, true);
  assert.ok(getCombate(db, 'c1'));
  const cheio = luta(ARVORES.flatMap((a) => a.nos.map((n) => n.id)));
  cheio.log = Array.from({ length: 8 }, () => '☄️ **Kairo** usa **Kamehameha Concentrado** em **Soldado do Império** com texto longo');
  const t = medir(telaCombate(cheio, { note: '🔄 Esse cartão estava velho; este é o atual.' }));
  assert.ok(t.cabe, `${t.texto} caracteres, ${t.componentes} componentes`);
  assert.ok(medir(telaFim({ ...cheio, fim: { vencedor: 'jogador' } }, { recompensa: { pago: 60, subiu: 1 } })).cabe);
});

test('Namekusejin: regeneração passiva, cura com recarga que não cobra de vida cheia, Braços Esticados puxa', () => {
  const nos = ['celulas_vivas', 'regeneracao_namekusejin', 'bracos_esticados', 'regeneracao_perfeita'];
  let e = poe(luta(nos, B.INIMIGOS.soldado), { x: 1, y: 3 }, { x: 4, y: 3 });
  assert.throws(() => aplicar(e, { tipo: 'habilidade', id: 'regeneracao_namekusejin' }), /vida já está cheia/);
  assert.equal(porId(e, 'j').ki, 100, 'recusa não cobra');
  const puxado = aplicar(e, { tipo: 'habilidade', id: 'bracos_esticados' });
  assert.ok(rival(puxado).pos.x < 4, 'o alvo veio para perto');
  porId(e, 'j').hp = 40;
  const curado = aplicar(e, { tipo: 'habilidade', id: 'regeneracao_namekusejin' });
  assert.equal(porId(curado, 'j').hp, 70, '30% de 100');
  assert.throws(() => aplicar(curado, { tipo: 'habilidade', id: 'regeneracao_namekusejin' }), /recarga|ação comum/);
  const virou = aplicar(curado, { tipo: 'passar' });
  assert.ok(porId(virou, 'j').hp > 0);
  e = poe(luta(nos), { x: 1, y: 3 }, { x: 8, y: 2 });
  porId(e, 'j').hp = 40;
  e = aplicar(e, { tipo: 'habilidade', id: 'regeneracao_perfeita' });
  assert.equal(bonusDe(porId(e, 'j')).hpPorTurno, 8, '3 da passiva + 5 da forma');
  assert.equal(porId(aplicar(e, { tipo: 'passar' }), 'j').hp, 48);
});

// ---------- site ----------
test('site: árvore de raça só para a raça; compra debita, barra repetida e aparece no combate', () => {
  const db = banco();
  ficha(db, { raca: 'saiyajin', pontos: 4 });
  const e = estado(db, ID);
  assert.equal(e.char.raca, 'Saiyajin');
  assert.equal(e.trees.find((t) => t.id === 'saiyajin').aberta, true);
  assert.match(e.trees.find((t) => t.id === 'humano').motivo, /Exclusiva da raça Humano/);
  assert.throws(() => comprar(db, ID, 'humano', 'espirito_humano'), /Exclusiva/);
  assert.throws(() => comprar(db, ID, 'ki', 'rajada_de_ki'), /Requer Despertar do Ki/);
  assert.throws(() => comprar(db, ID, '__proto__', 'x'), /inexistente/);
  comprar(db, ID, 'ki', 'despertar_do_ki');
  comprar(db, ID, 'ki', 'rajada_de_ki');
  assert.throws(() => comprar(db, ID, 'ki', 'rajada_de_ki'), /já tem/);
  assert.equal(getFicha(db, ID).pontos, 2);
  assert.deepEqual(nosComprados(db, ID), ['despertar_do_ki', 'rajada_de_ki']);
  assert.deepEqual(porId(iniciarTreino(db, 'c9', ID, {}), ID).habilidades, ['rajada_de_ki']);
});

test('site: desenho das árvores sem dois nós na mesma casa e um galho por pré-requisito', () => {
  for (const a of ARVORES) {
    const pos = layout(a);
    assert.equal(new Set(Object.values(pos).map((p) => `${p.col},${p.row}`)).size, a.nos.length, a.id);
    for (const n of a.nos) for (const p of n.requer) assert.ok(pos[n.id].row > pos[p].row, `${a.id}.${n.id}`);
    assert.equal(arestas(a).length, a.nos.reduce((s, n) => s + n.requer.length, 0));
  }
  assert.ok(REGISTRO.ki);
});
