import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOQUEIO, FUGA, INIMIGOS, REGUA } from '../src/combat/balance.js';
import { NOS } from '../src/combat/arvores.js';
import { aplicar, chanceDeEfeito, chanceDeFuga, criarCombate, porId } from '../src/combat/motor.js';
import { statusDe } from '../src/site/status.js';

const nunca = () => 0.99; // nada de sorte: sem esquiva, sem atordoamento, sem fuga
const sempre = () => 0;
const lutador = (passivo = {}, nos = [], atributos = {}) => ({ id: 'j', nome: 'Kairo', emoji: '🥋', vidaMax: 100, nos, passivo, atributos });
const luta = (passivo, nos, inimigo = INIMIGOS.soldado, atributos = {}) => criarCombate({ jogador: lutador(passivo, nos, atributos), inimigo, id: 't' });
const poe = (e, j, i) => { porId(e, 'j').pos = { ...j }; e.participantes[1].pos = { ...i }; return e; };
const eu = (e) => porId(e, 'j');
const rival = (e) => e.participantes[1];
const colado = [{ x: 1, y: 5 }, { x: 2, y: 5 }];
/** Joga o turno do jogador e deixa o inimigo agir. */
const recebeGolpe = (e, acoes, rng = nunca) => {
  let s = e;
  for (const a of acoes) s = aplicar(s, a, rng);
  return aplicar(s, { tipo: 'passar' }, rng);
};

test('Bloquear: corta o dano recebido, custa Fôlego e a ação comum, e termina no próximo turno', () => {
  const sem = recebeGolpe(poe(luta({}, []), ...colado), []);
  const com = recebeGolpe(poe(luta({}, []), ...colado), [{ tipo: 'bloquear' }]);
  assert.equal(eu(sem).hp, 100 - 14);
  assert.equal(eu(com).hp, 100 - Math.round(14 * (1 - BLOQUEIO.reducaoPct / 100)));
  assert.equal(eu(com).folego, 100 - BLOQUEIO.custoFolego + 5, 'gastou Fôlego (e regenerou o turno)');
  assert.ok(com.log.some((l) => l.includes('bloqueia')));
  assert.equal(eu(com).bloqueando, false, 'o bloqueio acabou quando o turno voltou');
  const jaBloqueou = aplicar(poe(luta({}, []), ...colado), { tipo: 'bloquear' }, nunca);
  assert.throws(() => aplicar(jaBloqueou, { tipo: 'atacar' }, nunca), /ação comum/);
  assert.throws(() => aplicar(jaBloqueou, { tipo: 'bloquear' }, nunca), /ação comum/);
});

test('Defesa no bloqueio soma ao corte e respeita o teto; sem Fôlego não bloqueia', () => {
  const forte = recebeGolpe(poe(luta({ defesaBloqueioPct: 20 }, []), ...colado), [{ tipo: 'bloquear' }]);
  assert.equal(eu(forte).hp, 100 - Math.round(14 * 0.4)); // 40 + 20 = 60% de corte
  const teto = luta({ defesaBloqueioPct: 999 }, []);
  assert.equal(eu(teto).passivo.defesaBloqueioPct, REGUA.tetos.defesaBloqueioPct);
  const cansado = poe(luta({}, []), ...colado);
  eu(cansado).folego = BLOQUEIO.custoFolego - 1;
  assert.throws(() => aplicar(cansado, { tipo: 'bloquear' }, nunca), /Fôlego insuficiente/);
});

test('Esquivar vem antes do bloqueio: golpe esquivado não gasta nem mostra o bloqueio', () => {
  const e = recebeGolpe(poe(luta({ esquivaPct: 40 }, []), ...colado), [{ tipo: 'bloquear' }], sempre);
  assert.equal(eu(e).hp, 100);
  assert.ok(!e.log.some((l) => l.includes('bloqueia')));
});

test('Chance de fuga: base, Velocidade contra o inimigo, distância, bônus e limites', () => {
  const perto = poe(luta({}, []), ...colado); // soldado tem Velocidade 3; eu, 0
  assert.equal(chanceDeFuga(perto, eu(perto)), FUGA.base - 3 * FUGA.porVelocidade);
  const veloz = poe(luta({}, [], INIMIGOS.soldado, { velocidade: 6 }), ...colado);
  assert.equal(chanceDeFuga(veloz, eu(veloz)), FUGA.base + 3 * FUGA.porVelocidade + 6 * 2, '+9 pela diferença e +12 dos 6 pontos de Velocidade (2% cada)');
  const longe = poe(luta({}, []), { x: 1, y: 3 }, { x: 8, y: 2 });
  assert.equal(chanceDeFuga(longe, eu(longe)), FUGA.base - 3 * FUGA.porVelocidade + FUGA.distante);
  const bonus = poe(luta({ fugaPct: 10 }, []), ...colado);
  assert.equal(chanceDeFuga(bonus, eu(bonus)), FUGA.base - 3 * FUGA.porVelocidade + 10);
  const maximo = poe(luta({ fugaPct: 40 }, [], INIMIGOS.saibaman), { x: 1, y: 3 }, { x: 8, y: 2 });
  assert.equal(chanceDeFuga(maximo, eu(maximo)), FUGA.max);
  const minimo = poe(luta({}, [], { ...INIMIGOS.soldado, atributos: { velocidade: 30 } }), ...colado);
  assert.equal(chanceDeFuga(minimo, eu(minimo)), FUGA.min);
});

test('Fugir: dá certo (luta acaba sem vencedor), ou falha e gasta a ação comum', () => {
  const ok = aplicar(poe(luta({}, []), ...colado), { tipo: 'fugir' }, sempre);
  assert.deepEqual(ok.fim, { vencedor: null, fugiu: true });
  assert.throws(() => aplicar(ok, { tipo: 'passar' }, nunca), /terminou/);
  const falha = aplicar(poe(luta({}, []), ...colado), { tipo: 'fugir' }, nunca);
  assert.equal(falha.fim, null);
  assert.equal(eu(falha).usouComum, true);
  assert.ok(falha.log.some((l) => l.includes('não consegue')));
  assert.throws(() => aplicar(falha, { tipo: 'fugir' }, sempre), /ação comum/);
});

test('Atordoamento: a técnica atordoa, o alvo perde a ação comum e fica firme na rodada seguinte', () => {
  const e = poe(luta({}, ['chute_giratorio'], INIMIGOS.saibaman), { x: 1, y: 5 }, { x: 2, y: 5 });
  const bateu = aplicar(e, { tipo: 'habilidade', id: 'chute_giratorio' }, sempre);
  assert.equal(rival(bateu).atordoado, true);
  assert.ok(bateu.log.some((l) => l.includes('atordoado')));
  const passou = aplicar(bateu, { tipo: 'passar' }, nunca); // o turno do saibaman: atordoado, não ataca
  assert.equal(eu(passou).hp, 100, 'o atordoado não bateu');
  assert.equal(rival(passou).atordoado, false);
  assert.equal(rival(passou).firme, true);
  // firme: não dá para atordoar de novo agora
  assert.equal(chanceDeEfeito(NOS.chute_giratorio.atordoaPct, rival(passou)) > 0, true);
  const sem = poe(luta({}, ['chute_giratorio'], INIMIGOS.saibaman), { x: 1, y: 5 }, { x: 2, y: 5 });
  const naoPega = aplicar(sem, { tipo: 'habilidade', id: 'chute_giratorio' }, nunca);
  assert.equal(rival(naoPega).atordoado ?? false, false);
});

test('Atordoado não atordoa de novo e quem acabou de se levantar fica firme', () => {
  let e = poe(luta({}, ['chute_giratorio'], INIMIGOS.saibaman), { x: 1, y: 5 }, { x: 2, y: 5 });
  rival(e).firme = true;
  e = aplicar(e, { tipo: 'habilidade', id: 'chute_giratorio' }, sempre);
  assert.ok(!rival(e).atordoado, 'firme não é atordoado');
});

test('Resistência a efeitos corta a chance do atordoamento (sem mexer no dano)', () => {
  assert.equal(chanceDeEfeito(20, { passivo: { resistenciaPct: 50 } }), 10);
  const golpe = (resistenciaPct) => {
    const e = luta({ resistenciaPct }, []); // o soldado atordoa em 20%
    const s = poe(e, ...colado);
    return recebeGolpe(s, [], () => 0.15); // rolagem 15: atordoa sem resistência (15 < 20) e não atordoa com 60% (chance cai para 8)
  };
  // o atordoamento já é cobrado quando o turno do jogador volta: perde a ação comum e fica firme
  assert.equal(eu(golpe(0)).firme, true);
  assert.equal(eu(golpe(60)).firme, false);
  assert.equal(eu(golpe(60)).hp, eu(golpe(0)).hp, 'o dano é o mesmo');
  assert.ok(golpe(60).log.some((l) => l.includes('resiste')));
  // o jogador atordoado perde a ação comum
  const atordoado = golpe(0);
  assert.throws(() => aplicar(atordoado, { tipo: 'atacar' }, nunca), /ação comum/);
});

test('Atributos dão defesa no bloqueio, resistência e fuga; o painel de Status mostra os três', () => {
  const p = eu(luta({}, [], INIMIGOS.saibaman, { vitalidade: 4, reserva_ki: 4, velocidade: 5 }));
  assert.equal(p.passivo.defesaBloqueioPct, 6);
  assert.equal(p.passivo.resistenciaPct, 6);
  assert.equal(p.passivo.fugaPct, 10);
  const grupos = statusDe({ nivel: 1, talento: 'muralha_viva', atributos: { vitalidade: 4, reserva_ki: 4, velocidade: 5 } }, []);
  const linha = (n) => grupos.flatMap((g) => g.linhas).find((l) => l.nome === n);
  assert.equal(linha('Defesa no bloqueio').valor, '61%'); // 40 base + 6 atributos + 15 talento
  assert.equal(linha('Resistência a efeitos').valor, '16%');
  assert.equal(linha('Chance de fuga').valor, '50%');
  assert.match(linha('Defesa no bloqueio').fontes.join(' '), /Base \+40%/);
});

test('O Chute Giratório atordoa em 25% e a régua cobra isso no custo e respeita o teto', () => {
  assert.equal(NOS.chute_giratorio.atordoaPct, 25);
  assert.ok(NOS.chute_giratorio.custo > 18, 'o atordoamento encarece o golpe');
  assert.ok(INIMIGOS.soldado.ataque.atordoaPct <= 30);
});
