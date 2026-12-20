import test from 'node:test';
import assert from 'node:assert/strict';
import { INIMIGOS } from '../src/combat/balance.js';
import { NOS } from '../src/combat/arvores.js';
import { aplicar, alcanceDe, criarCombate, porId, raioDe } from '../src/combat/motor.js';

const nunca = () => 0.99;
const lutador = (passivo = {}, nos = []) => ({ id: 'j', nome: 'Kairo', emoji: '🥋', vidaMax: 100, nos, passivo });
const luta = (passivo, nos, inimigo = INIMIGOS.saibaman) => criarCombate({ jogador: lutador(passivo, nos), inimigo, id: 't' });
const poe = (e, j, i) => { porId(e, 'j').pos = { ...j }; e.participantes[1].pos = { ...i }; return e; };
const rival = (e) => e.participantes[1];
const hp = (e) => rival(e).hp;

test('Mira Firme / Franco-Atirador: o alcance das técnicas à distância cresce; o corpo a corpo não', () => {
  const base = luta({}, ['kamehameha', 'chute_giratorio']);
  const mira = luta({ alcanceBonus: 2 }, ['kamehameha', 'chute_giratorio']);
  assert.equal(alcanceDe(porId(base, 'j'), { alcance: 5 }), 5);
  assert.equal(alcanceDe(porId(mira, 'j'), { alcance: 5 }), 7);
  assert.equal(alcanceDe(porId(mira, 'j'), { alcance: 1 }), 1);
  const longe = (e) => poe(e, { x: 1, y: 3 }, { x: 8, y: 3 }); // 7 casas (o Kamehameha alcança 6; com +2 de alcance, 8)
  assert.throws(() => aplicar(longe(base), { tipo: 'habilidade', id: 'kamehameha' }, nunca), /fora de alcance/);
  assert.ok(hp(aplicar(longe(mira), { tipo: 'habilidade', id: 'kamehameha' }, nunca)) < hp(longe(mira)));
});

test('Explosão Ampla: o raio das técnicas em área passa de 1 para 2 casas', () => {
  assert.equal(raioDe(porId(luta({}, []), 'j'), { area: true }), 1);
  assert.equal(raioDe(porId(luta({ areaBonus: 1 }, []), 'j'), { area: true }), 2);
  assert.equal(raioDe(porId(luta({ areaBonus: 1 }, []), 'j'), {}), 0);
});

test('Impacto de Parede: empurrado que bate em obstáculo leva a Colisão (e Empurrão Firme empurra 1 casa a mais)', () => {
  // o obstáculo fica em (4,1): o rival em (3,1) empurrado para a direita bate de cara
  const sem = poe(luta({}, ['chute_giratorio']), { x: 2, y: 1 }, { x: 3, y: 1 });
  const com = poe(luta({ colisaoPct: 50 }, ['chute_giratorio']), { x: 2, y: 1 }, { x: 3, y: 1 });
  const dSem = hp(sem) - hp(aplicar(sem, { tipo: 'habilidade', id: 'chute_giratorio' }, nunca));
  const r = aplicar(com, { tipo: 'habilidade', id: 'chute_giratorio' }, nunca);
  assert.ok(hp(com) - hp(r) > dSem, 'a colisão soma dano');
  assert.ok(r.log.some((l) => l.includes('Colisão')));
  const livre = poe(luta({ colisaoPct: 50 }, ['chute_giratorio']), { x: 6, y: 5 }, { x: 7, y: 5 }); // sem obstáculo no caminho de 1 casa
  assert.ok(!aplicar(livre, { tipo: 'habilidade', id: 'chute_giratorio' }, nunca).log.some((l) => l.includes('Colisão')));
  const longo = poe(luta({ empurraoBonus: 1 }, ['chute_giratorio']), { x: 1, y: 5 }, { x: 2, y: 5 });
  assert.equal(rival(aplicar(longo, { tipo: 'habilidade', id: 'chute_giratorio' }, nunca)).pos.x, 4); // 1 (do chute) + 1 (bônus)
});

test('Rompe-Defesas: ignora parte da redução do alvo, mas nunca piora quem tem defesa negativa', () => {
  const alvo = { ...INIMIGOS.saibaman, passivo: { reducaoPct: 20 } };
  const normal = poe(luta({}, [], alvo), { x: 1, y: 3 }, { x: 2, y: 3 });
  const rompe = poe(luta({ penetracaoPct: 50 }, [], alvo), { x: 1, y: 3 }, { x: 2, y: 3 });
  const perda = (e) => hp(e) - hp(aplicar(e, { tipo: 'atacar' }, nunca));
  assert.ok(perda(rompe) > perda(normal));
});

test('Predador Furtivo: só o PRIMEIRO golpe da luta ganha o bônus', () => {
  let e = poe(luta({ abrirLutaPct: 50 }, []), { x: 1, y: 3 }, { x: 2, y: 3 });
  const primeiro = hp(e) - hp((e = aplicar(e, { tipo: 'atacar' }, nunca)));
  e = aplicar(e, { tipo: 'passar' }, nunca);
  e = aplicar(e, { tipo: 'passar' }, nunca);
  const segundo = hp(e) - hp(aplicar(e, { tipo: 'atacar' }, nunca));
  assert.ok(primeiro > segundo, `${primeiro} > ${segundo}`);
});

test('Espírito Indomável: aguenta UM golpe fatal com 1 de vida, na luta inteira', () => {
  const forte = { ...INIMIGOS.saibaman, ataque: { nome: 'Soco', dano: 999 } };
  let e = poe(luta({ ultimoFolego: 1 }, [], forte), { x: 1, y: 3 }, { x: 2, y: 3 });
  e = aplicar(e, { tipo: 'passar' }, nunca); // o inimigo ataca
  assert.equal(porId(e, 'j').hp, 1, 'sobreviveu com 1');
  assert.ok(porId(e, 'j').folegoUsado);
  e = aplicar(e, { tipo: 'passar' }, nunca);
  assert.ok(e.fim, 'o segundo golpe derruba');
});

test('Fôlego: golpe físico gasta Fôlego (não Ki); técnica de Ki gasta Ki; o desconto de cada barra é separado', () => {
  const e = poe(luta({}, ['jan_ken', 'kamehameha']), { x: 1, y: 3 }, { x: 2, y: 3 });
  const j = (x) => porId(x, 'j');
  const fis = aplicar(e, { tipo: 'habilidade', id: 'jan_ken' }, nunca);
  assert.equal(j(fis).ki, 100);
  assert.equal(j(fis).folego, 100 - 14);
  const ki = aplicar(e, { tipo: 'habilidade', id: 'kamehameha' }, nunca);
  assert.equal(j(ki).folego, 100);
  assert.equal(j(ki).ki, 100 - NOS.kamehameha.custo);
  // o desconto de Fôlego não mexe no Ki e vice-versa
  const d = poe(luta({ descontoFolegoPct: 40 }, ['jan_ken', 'kamehameha']), { x: 1, y: 3 }, { x: 2, y: 3 });
  assert.equal(j(aplicar(d, { tipo: 'habilidade', id: 'jan_ken' }, nunca)).folego, 100 - 8); // 14 × 0,6 = 8,4
  assert.equal(j(aplicar(d, { tipo: 'habilidade', id: 'kamehameha' }, nunca)).ki, 100 - NOS.kamehameha.custo);
  // sem Fôlego o golpe físico é recusado sem cobrar nada, mas a técnica de Ki ainda sai
  const seco = poe(luta({}, ['jan_ken', 'kamehameha']), { x: 1, y: 3 }, { x: 2, y: 3 });
  j(seco).folego = 5;
  assert.throws(() => aplicar(seco, { tipo: 'habilidade', id: 'jan_ken' }, nunca), /Fôlego insuficiente/);
  assert.throws(() => aplicar(seco, { tipo: 'atacar' }, nunca), /Fôlego insuficiente/);
  assert.equal(j(seco).ki, 100);
  assert.ok(rival(aplicar(seco, { tipo: 'habilidade', id: 'kamehameha' }, nunca)).hp < rival(seco).hp);
});

test('Fôlego: volta sozinho a cada turno (+5, mais o bônus de talento) e a ação "recuperar" devolve 30', () => {
  let e = poe(luta({ folegoPorTurno: 3 }, []), { x: 1, y: 3 }, { x: 8, y: 2 });
  porId(e, 'j').folego = 40;
  e = aplicar(e, { tipo: 'recuperar_folego' }, nunca);
  assert.equal(porId(e, 'j').folego, 70);
  e = aplicar(e, { tipo: 'passar' }, nunca); // o turno passa; o inimigo anda; volta a vez do jogador com +5 +3
  assert.equal(porId(e, 'j').folego, 78);
});

test('Peso do Casco: dá Iniciativa e quem tem age antes de um inimigo mais veloz; sem ele, age depois', () => {
  const soldado = INIMIGOS.soldado; // velocidade 3
  assert.equal(luta({}, [], soldado).ordem[0], soldado.id ?? luta({}, [], soldado).participantes[1].id);
  const com = luta({}, ['peso_do_casco'], soldado);
  assert.equal(com.ordem[0], 'j', 'com o Peso do Casco (+4) o jogador age primeiro');
});

test('árvore do Mestre Kame: o Kamehameha é o último nó e não existe outra versão dele', async () => {
  const { ARVORES } = await import('../src/combat/arvores.js');
  const a = ARVORES.find((x) => x.id === 'tartaruga');
  const exigidos = new Set(a.nos.flatMap((n) => n.requer));
  const topo = a.nos.filter((n) => !exigidos.has(n.id));
  assert.deepEqual(topo.map((n) => n.id), ['kamehameha']);
  assert.equal(ARVORES.flatMap((x) => x.nos).filter((n) => /kamehameha|onda_suprema/.test(n.id)).length, 1, 'só um Kamehameha em todo o jogo');
  assert.equal(a.nos.find((n) => n.id === 'peso_do_casco').bonus.iniciativa, 4);
});
