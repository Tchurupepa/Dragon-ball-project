import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { ARVORES, NOS, REGISTRO, ehAtiva } from '../src/combat/arvores.js';
import * as B from '../src/combat/balance.js';
import { agir, getCombate, iniciarTreino } from '../src/combat/combate-service.js';
import { telaCombate, telaFim } from '../src/combat/combate-ui.js';
import { ErroDeCombate, aplicar as aplicarComSorte, bonusDe, chanceMeteoro, criarCombate, porId, recursoDe } from '../src/combat/motor.js';
import { auditarArvore, custoSugerido } from '../src/combat/regua.js';
import { migrate } from '../src/db/migrations.js';
import { PONTOS_INICIAIS } from '../src/rpg/balance.js';
import { ATRIBUTOS, RACAS, TALENTOS, VARIANTES, varianteDe } from '../src/rpg/dados.js';
import { CRIACOES, custoDeCriacao, perfilForaDeLuta } from '../src/rpg/fora-de-luta.js';
import { pontosDoZenkai } from '../src/rpg/zenkai.js';
import { MIGRATIONS } from '../src/db/migrations.js';
import { cancelarRascunho, concederXp, confirmarFicha, getFicha, girar, iniciarRascunho } from '../src/rpg/ficha-service.js';
import { telaFicha, telaRascunho } from '../src/rpg/ficha-ui.js';
import { sortearRaca, sortearTalento, sortearVariante } from '../src/rpg/sorteio.js';
import { arestas, layout } from '../src/site/arvores.js';
import { comprar, estado, nosComprados, subirAtributo } from '../src/site/service.js';
import { medir } from '../src/ui/limites.js';

const ID = '123456789012345678';
const DADOS = { nome: 'Kairo', idade: 18, historia: 'Um lutador vindo das montanhas do leste.' };
const zero = () => 0;
const nunca = () => 0.99;
/** Sem sorte por padrão: o Soldado atordoa em 20% dos golpes, e um teste que não fala disso não pode depender do acaso. */
const aplicar = (estado, acao, rng = nunca) => aplicarComSorte(estado, acao, rng);
const banco = () => { const db = new DatabaseSync(':memory:'); migrate(db); return db; };
function ficha(db, { raca = 'humano', variante = undefined, nivel = 1, pontos = 4 } = {}) {
  iniciarRascunho(db, ID, DADOS, zero);
  confirmarFicha(db, ID);
  db.prepare('UPDATE characters SET raca = ?, variante = ?, nivel = ?, pontos = ? WHERE discord_id = ?').run(raca, variante ?? varianteDe({ raca }), nivel, pontos, ID);
  // a maioria dos testes é sobre as árvores: dá saldo de sobra em todos os atributos (os testes de atributo zeram isso)
  db.prepare('UPDATE characters SET atr_pontos = ? WHERE discord_id = ?').run(JSON.stringify({ forca: 99, velocidade: 99, vitalidade: 99, reserva_ki: 99, tecnica: 99 }), ID);
}
const lutador = (nos = [], extra = {}) => ({ id: 'j', nome: 'Kairo', emoji: '🥋', vidaMax: 100, nos, ...extra });
const luta = (nos, inimigo = B.INIMIGOS.saibaman, extra) => criarCombate({ jogador: lutador(nos, extra), inimigo, id: 't' });
const poe = (e, j, i) => { porId(e, 'j').pos = { ...j }; e.participantes[1].pos = { ...i }; return e; };
const rival = (e) => e.participantes[1];
const ativoDeId = (e) => e.ordem[e.turno];

// ---------- ficha ----------
test('raças: Humano, Saiyajin, Namekusejin e Arcosiano; pesos somam 10.000 e cada raça tem a sua árvore', () => {
  assert.deepEqual(Object.keys(RACAS).sort(), ['arcosiano', 'humano', 'namekusejin', 'saiyajin']);
  assert.equal(Object.values(RACAS).reduce((s, r) => s + r.peso, 0), 10000);
  for (const id of Object.keys(RACAS)) {
    assert.equal(ARVORES.filter((a) => a.raca === id && !a.variante).length, 1, id);
    // toda raça tem 3 variantes e cada variante tem exatamente uma árvore
    assert.equal(Object.keys(VARIANTES[id]).length, 3, `3 variantes em ${id}`);
    assert.deepEqual(ARVORES.filter((a) => a.raca === id && a.variante).map((a) => a.variante).sort(), Object.keys(VARIANTES[id]).sort(), `variantes de ${id}`);
  }
  for (const v of Object.values(VARIANTES)) assert.equal(Object.values(v).reduce((s, x) => s + x.peso, 0), 100, 'pesos das variantes somam 100');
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

test('tetos: raça + variante + talento + a MAIOR árvore aberta + o buff de Sentir o Ki + UMA transformação nunca passam dos tetos', () => {
  // Quem define o personagem é a raça, a variante e o talento; das árvores abertas conta a que mais soma (ninguém compra todas) e
  // formas não acumulam. Se um dia passar, o motor corta no teto (somarBonus), mas o desenho não deveria depender disso.
  const abertas = ARVORES.filter((a) => !a.raca);
  const fixosDe = (nos) => nos.filter((n) => n.tipo !== 'forma' && n.tipo !== 'sentir');
  const maior = (lista, k) => Math.max(0, ...lista.map((n) => n.bonus?.[k] ?? 0));
  const CHAVES = ['danoPct', 'vidaPct', 'descontoPct', 'reducaoPct', 'meteoroPp', 'kiPorTurno', 'hpPorTurno', 'fisicoPct', 'esquivaPct',
    'desesperoPct', 'descontoFolegoPct', 'folegoPorTurno', 'alcanceBonus', 'areaBonus', 'empurraoBonus', 'colisaoPct', 'penetracaoPct', 'abrirLutaPct', 'ultimoFolego', 'controleOzaru', 'defesaBloqueioPct', 'resistenciaPct', 'fugaPct', 'zenkaiPct', 'treinoPct', 'dinheiroPct', 'tempoCriacaoPct', 'materiaisPct'];
  for (const raca of Object.keys(RACAS)) {
    for (const variante of Object.keys(VARIANTES[raca] ?? { _: 1 })) {
      for (const t of Object.values(TALENTOS)) {
        const proprios = ARVORES.filter((a) => a.raca === raca && (!a.variante || a.variante === variante)).flatMap((a) => a.nos).filter((n) => !n.raca || n.raca === raca);
        const todas = [...abertas.flatMap((a) => a.nos), ...proprios].filter((n) => !n.raca || n.raca === raca);
        const soma = (k) => (t.bonus[k] ?? 0) + fixosDe(proprios).reduce((s, n) => s + (n.bonus?.[k] ?? 0), 0)
          + Math.max(0, ...abertas.map((a) => fixosDe(a.nos).reduce((s, n) => s + (n.bonus?.[k] ?? 0), 0)))
          + maior(todas.filter((n) => n.tipo === 'forma'), k) + maior(todas.filter((n) => n.tipo === 'sentir'), k);
        for (const k of CHAVES) assert.ok(soma(k) <= B.REGUA.tetos[k], `${raca}/${variante} + ${t.nome}: ${k} = ${soma(k)} (teto ${B.REGUA.tetos[k]})`);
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
      if (n.tipo === 'doar') continue; // precisa de aliado: testado à parte
      if (n.tipo === 'carregar') porId(e, 'j').ki = 30;
      const r = aplicar(e, { tipo: 'habilidade', id: n.id }, nunca);
      if (n.tipo === 'carregar') { assert.equal(porId(r, 'j').ki, 30 + n.ki, n.id); continue; }
      assert.ok(porId(r, 'j')[recursoDe(n)] < 100, `${n.id} gasta ${recursoDe(n)}`);
      if (n.tipo === 'tecnica') assert.ok(rival(r).hp < rival(e).hp, `${n.id} causa dano`);
      else if (n.tipo === 'cura') assert.ok(porId(r, 'j').hp > 50, `${n.id} cura`);
      else if (n.tipo === 'sentir') assert.equal(porId(r, 'j').sentindo.id, n.id);
      else if (n.tipo === 'elevar') assert.equal(porId(r, 'j').elevado.id, n.id);
      else assert.equal(porId(r, 'j').forma.id, n.id);
    }
  }
});

test('passivas aplicam vida, desconto e movimento; uso único não recarrega; recusa não cobra', () => {
  const e = poe(luta(['treino_duro', 'mente_focada', 'tapete_voador', 'bola_da_morte']), { x: 1, y: 3 }, { x: 4, y: 3 });
  const j = porId(e, 'j');
  assert.equal(j.hpMax, 110);
  assert.equal(j.movMax, 4);
  let r = aplicar(e, { tipo: 'habilidade', id: 'bola_da_morte' });
  assert.equal(porId(r, 'j').ki, 100 - Math.round(NOS.bola_da_morte.custo * 0.95));
  r = aplicar(aplicar(r, { tipo: 'passar' }), { tipo: 'passar' });
  assert.throws(() => aplicar(r, { tipo: 'habilidade', id: 'bola_da_morte' }), /já foi usada/);
  const longe = poe(luta(['jan_ken']), { x: 1, y: 3 }, { x: 8, y: 2 });
  assert.throws(() => aplicar(longe, { tipo: 'habilidade', id: 'jan_ken' }), ErroDeCombate);
  assert.equal(porId(longe, 'j').ki, 100);
});

test('Transformação (Forma Final do Arcosiano): +30% de dano e +1 de movimento por 3 turnos, depois volta ao normal', () => {
  let e = poe(luta(['forma_final'], B.INIMIGOS.soldado), { x: 1, y: 3 }, { x: 2, y: 3 });
  e = aplicar(e, { tipo: 'habilidade', id: 'forma_final' });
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
  const e = iniciarTreino(db, 'c1', ID, { arvore: 'ki_control' });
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

test('Mestre Kame: golpes físicos ganham o bônus; Kamehameha não', () => {
  const colado = { x: 1, y: 3 };
  const dano = (nos, acao) => {
    const e = poe(luta(nos, B.INIMIGOS.soldado), colado, { x: 2, y: 3 });
    return rival(e).hp - rival(aplicar(e, acao, nunca)).hp;
  };
  assert.equal(dano([], { tipo: 'atacar' }), 10);
  assert.equal(dano(['punhos_da_tartaruga', 'peso_do_casco'], { tipo: 'atacar' }), 12, 'golpe básico é físico: +20%');
  assert.equal(dano(['jan_ken'], { tipo: 'habilidade', id: 'jan_ken' }), 14);
  assert.equal(dano(['jan_ken', 'punhos_da_tartaruga'], { tipo: 'habilidade', id: 'jan_ken' }), 15, '14 +10%');
  assert.equal(dano(['kamehameha', 'punhos_da_tartaruga'], { tipo: 'habilidade', id: 'kamehameha' }), 36, 'energia não é física');
  const e = poe(luta(['chute_giratorio'], B.INIMIGOS.soldado), colado, { x: 2, y: 3 });
  assert.equal(rival(aplicar(e, { tipo: 'habilidade', id: 'chute_giratorio' }, nunca)).pos.x, 3, 'o chute empurra');
});

test('Ki Control: Sentir o Ki lê o % de Ki e dá esquiva; Zanzoken (Karin) é uma escolha com recarga', () => {
  let e = poe(luta(['sentir_ki'], B.INIMIGOS.soldado), { x: 1, y: 3 }, { x: 8, y: 2 });
  rival(e).ki = 40;
  e = aplicar(e, { tipo: 'habilidade', id: 'sentir_ki' });
  assert.match(e.log.at(-1), /Soldado do Império\*\* com 40% de Ki/);
  assert.equal(bonusDe(porId(e, 'j')).esquivaPct, 10);
  assert.match(JSON.stringify(telaCombate(e)), /Ki 40%/, 'a tela mostra o Ki lido');
  assert.doesNotMatch(JSON.stringify(telaCombate(luta([]))), /Ki \d+%/, 'sem sentir, o Ki do inimigo fica oculto');
  assert.throws(() => aplicar(e, { tipo: 'habilidade', id: 'sentir_ki' }), /recarga|ação comum/);

  // esquiva: o rng decide (0 = sempre esquiva; 0.99 = nunca)
  const alvo = () => poe(luta(['reflexos_felinos', 'passos_do_gato'], B.INIMIGOS.soldado), { x: 1, y: 3 }, { x: 2, y: 3 });
  assert.equal(bonusDe(porId(alvo(), 'j')).esquivaPct, 10);
  // Zanzoken é ESCOLHA: o golpe fica suspenso e o jogador decide
  const z = () => poe(luta(['zanzoken'], B.INIMIGOS.soldado), { x: 1, y: 3 }, { x: 2, y: 3 });
  assert.equal(porId(z(), 'j').reacoes[0], 'zanzoken');
  const pendente = aplicar(z(), { tipo: 'passar' }, nunca);
  assert.ok(pendente.pendente, 'o golpe esperou pela resposta');
  assert.equal(porId(pendente, 'j').hp, 100, 'nada acertou ainda');
  assert.throws(() => aplicar(pendente, { tipo: 'atacar' }), /reação ou receber/, 'não dá para agir sem responder');
  assert.match(JSON.stringify(telaCombate(pendente)), /Usar Zanzoken/);
  assert.ok(medir(telaCombate(pendente)).cabe);
  const usou = aplicar(pendente, { tipo: 'reagir', usar: true }, nunca);
  assert.equal(usou.pendente, null);
  assert.equal(porId(usou, 'j').hp, 100, 'o golpe foi evitado');
  assert.equal(porId(usou, 'j').ki, 100 - NOS.zanzoken.custo);
  assert.equal(porId(usou, 'j').recargas.zanzoken, NOS.zanzoken.recarga - 1, 'a recarga já andou 1 no início do turno do dono');
  assert.equal(ativoDeId(usou), 'j', 'a vez voltou ao jogador');
  const recebeu = aplicar(pendente, { tipo: 'reagir', usar: false }, nunca);
  assert.ok(porId(recebeu, 'j').hp < 100, 'recusar a reação: o golpe acerta');
  assert.equal(porId(recebeu, 'j').ki, 100, 'e não cobra Ki');
  assert.throws(() => aplicar(z(), { tipo: 'reagir', usar: true }), /Não há golpe/);
  const semKi = z();
  porId(semKi, 'j').ki = 5;
  const direto = aplicar(semKi, { tipo: 'passar' }, nunca);
  assert.ok(!direto.pendente && porId(direto, 'j').hp < 100, 'sem Ki nem pergunta: o golpe acerta');
});

test('Mr. Popo e Kami-sama: mais fortes que as escolas abertas e entregam o que prometem', () => {
  const pontos = (id) => REGISTRO[id].nos.reduce((s, n) => s + n.pontos, 0);
  for (const mestre of ['popo', 'kami_sama']) for (const escola of ['karin', 'tartaruga', 'garca']) assert.ok(pontos(mestre) > pontos(escola), `${mestre} > ${escola}`);
  const forca = (id) => REGISTRO[id].nos.find((n) => n.tipo === 'forma').bonus;
  assert.ok(forca('kami_sama').danoPct >= forca('popo').danoPct);
  let e = poe(luta(['bencao_do_guardiao', 'fusao_divina']), { x: 1, y: 3 }, { x: 8, y: 2 });
  porId(e, 'j').hp = 40;
  e = aplicar(e, { tipo: 'habilidade', id: 'bencao_do_guardiao' });
  assert.equal(porId(e, 'j').hp, 75, '35% de 100');
  assert.ok(NOS.julgamento_dos_espiritos.area && NOS.chuva_de_agua_divina.area);
});

test('Ki Control: Karin, Popo e Kami-sama ensinam a chave que abre a árvore; Fusão Divina é só de Namekusejin', () => {
  for (const a of ['karin', 'popo', 'kami_sama']) assert.ok(REGISTRO[a].nos.some((n) => n.tipo === 'chave' && n.desbloqueia === 'ki_control'), a);
  assert.ok(!ARVORES.some((a) => a.nos.some((n) => n.tipo === 'sentir') && a.id !== 'ki_control'), 'Sentir o Ki só existe no Ki Control');
  const db = banco();
  ficha(db, { raca: 'humano', nivel: 20, pontos: 99 });
  const aberta = () => estado(db, ID).trees.find((t) => t.id === 'ki_control');
  assert.equal(aberta().aberta, false);
  assert.match(aberta().motivo, /Ki Control de Mestre Karin, Mr\. Popo, Kami-sama/);
  assert.throws(() => comprar(db, ID, 'ki_control', 'despertar_do_ki'), /Só abre com o ensinamento/);
  comprar(db, ID, 'karin', 'subida_da_torre');
  comprar(db, ID, 'karin', 'ki_control_karin');
  assert.equal(aberta().aberta, true);
  assert.equal(comprar(db, ID, 'ki_control', 'despertar_do_ki').habilidade, 'Despertar do Ki');
  assert.deepEqual(luta(['ki_control_karin', 'ki_control_popo']).participantes[0].habilidades, [], 'a chave não vira técnica');
  db.prepare('DELETE FROM skill_owned').run();
  db.prepare('UPDATE characters SET raca = ? WHERE discord_id = ?').run('humano', ID);
  db.prepare('UPDATE characters SET raca = ?, pontos = 99 WHERE discord_id = ?').run('saiyajin', ID);
  const fusao = (r) => r.trees.find((t) => t.id === 'kami_sama').nos.find((n) => n.id === 'fusao_divina');
  assert.match(fusao(estado(db, ID)).motivos.join(' '), /Exclusiva da raça Namekusejin/);
  db.prepare('UPDATE characters SET raca = ? WHERE discord_id = ?').run('namekusejin', ID);
  assert.doesNotMatch(fusao(estado(db, ID)).motivos.join(' '), /Exclusiva/);
  db.prepare('UPDATE characters SET raca = ? WHERE discord_id = ?').run('humano', ID);
  for (const n of REGISTRO.kami_sama.nos.filter((x) => x.id !== 'fusao_divina')) db.prepare('INSERT INTO skill_owned (discord_id, tree_id, node_id, spent, at) VALUES (?, ?, ?, 0, 0)').run(ID, 'kami_sama', n.id);
  assert.throws(() => comprar(db, ID, 'kami_sama', 'fusao_divina'), /Exclusiva da raça Namekusejin/);
  db.prepare('UPDATE characters SET raca = ? WHERE discord_id = ?').run('namekusejin', ID);
  assert.equal(comprar(db, ID, 'kami_sama', 'fusao_divina').habilidade, 'Fusão Divina');
});

test('Ki Control: Voar dá movimento e esquiva; Carregar Ki gasta a ação comum; Elevar Ki soma com a transformação e dura 2 turnos', () => {
  const colado = { x: 1, y: 3 };
  const voando = poe(luta(['voar']), colado, { x: 8, y: 2 });
  assert.equal(porId(voando, 'j').movMax, 4);
  assert.equal(bonusDe(porId(voando, 'j')).esquivaPct, 5);
  // Carregar Ki: +40, ação comum, recarga, recusa com Ki cheio
  let e = poe(luta(['carregar_ki']), colado, { x: 8, y: 2 });
  assert.throws(() => aplicar(e, { tipo: 'habilidade', id: 'carregar_ki' }), /já está cheia/);
  porId(e, 'j').ki = 30;
  e = aplicar(e, { tipo: 'habilidade', id: 'carregar_ki' });
  assert.equal(porId(e, 'j').ki, 70);
  assert.equal(porId(e, 'j').usouComum, true);
  assert.throws(() => aplicar(e, { tipo: 'recuperar' }), /ação comum/);

  // Elevar Ki: soma com a transformação, 2 turnos, 1 uso, e NÃO gasta a ação comum
  e = poe(luta(['forma_final', 'elevar_ki'], B.INIMIGOS.soldado), colado, { x: 2, y: 3 });
  const elevado = aplicar(e, { tipo: 'habilidade', id: 'elevar_ki' });
  assert.equal(porId(elevado, 'j').ki, 100 - NOS.elevar_ki.custo);
  assert.equal(porId(elevado, 'j').usouComum, false, 'não gasta a ação comum');
  assert.throws(() => aplicar(elevado, { tipo: 'habilidade', id: 'elevar_ki' }), /já foi usada/);
  assert.match(JSON.stringify(telaCombate(elevado)), /Ki elevado/);
  const duplo = aplicar(elevado, { tipo: 'habilidade', id: 'forma_final' }); // ainda dá para se transformar no mesmo turno
  assert.equal(bonusDe(porId(duplo, 'j')).danoPct, 30 + NOS.elevar_ki.bonus.danoPct, 'soma com a transformação');
  assert.equal(rival(elevado).hp - rival(aplicar(elevado, { tipo: 'atacar' }, nunca)).hp, 11, 'golpe de 10 com +10%');
  let t = elevado;
  t = aplicar(t, { tipo: 'passar' }, nunca); // começa o 2º turno
  assert.ok(porId(t, 'j').elevado, 'ainda ativo no 2º turno');
  t = aplicar(t, { tipo: 'passar' }, nunca);
  assert.equal(porId(t, 'j').elevado, null, 'acabou depois de 2 turnos');
  assert.throws(() => aplicar(t, { tipo: 'habilidade', id: 'elevar_ki' }), /já foi usada/);
});

test('Ki Control: Doar Ki entrega % do Ki máximo a um aliado, 1 vez por luta; sem aliado recusa sem cobrar', () => {
  let e = poe(luta(['doar_ki']), { x: 1, y: 3 }, { x: 8, y: 2 });
  assert.throws(() => aplicar(e, { tipo: 'habilidade', id: 'doar_ki' }), /Não há aliado/);
  assert.equal(porId(e, 'j').ki, 100, 'recusa não cobra');
  assert.match(JSON.stringify(telaCombate(e)), /sem aliado/);
  // aliado de mentira (hoje as lutas não têm aliados): mesmo lado do jogador
  e.participantes.push({ ...structuredClone(rival(e)), id: 'amigo', nome: 'Amigo', lado: 'jogador', ki: 20, kiMax: 100, hp: 50, pos: { x: 1, y: 4 } });
  const r = aplicar(e, { tipo: 'habilidade', id: 'doar_ki', alvo: 'amigo' });
  assert.equal(porId(r, 'amigo').ki, 50, '30% de 100 de Ki máximo');
  assert.equal(porId(r, 'j').ki, 70);
  assert.equal(porId(r, 'j').recargas.doar_ki, 99, 'uma vez por luta');
  porId(e, 'amigo').ki = 95;
  assert.equal(porId(aplicar(e, { tipo: 'habilidade', id: 'doar_ki', alvo: 'amigo' }), 'j').ki, 95, 'só doa o que cabe');
  porId(e, 'amigo').ki = 100;
  assert.throws(() => aplicar(e, { tipo: 'habilidade', id: 'doar_ki' }), /Ki cheio/);
});

// ---------- variantes ----------
test('variantes: sorteadas junto com a raça, o giro de raça sorteia de novo, ficha antiga ganha a mais comum', () => {
  const ultimo = (min, max) => max - 1;
  assert.equal(sortearVariante('humano', zero), 'artista_marcial');
  assert.equal(sortearVariante('humano', ultimo), 'tres_olhos');
  assert.equal(sortearVariante('saiyajin', ultimo), 'alta');
  assert.equal(sortearVariante('arcosiano', ultimo), 'imperial');
  assert.equal(sortearVariante('namekusejin', ultimo), 'demoniaca');
  assert.equal(sortearVariante('raca_inexistente', ultimo), null, 'raça sem variantes sorteia null');

  const db = banco();
  const r = iniciarRascunho(db, ID, DADOS, zero);
  assert.deepEqual([r.raca, r.variante], ['humano', 'artista_marcial']);
  const girou = girar(db, ID, 'raca', ultimo);
  assert.deepEqual([girou.raca, girou.variante], ['arcosiano', 'imperial'], 'a variante vem junto com a raça');
  assert.equal(girar(db, ID, 'talento', zero).variante, 'imperial', 'girar outro eixo não mexe na variante');
  assert.ok(medir(telaRascunho(girou)).cabe);
  assert.match(JSON.stringify(telaRascunho(girou)), /Imperial\*\* · Lendária/);
  const f = confirmarFicha(db, ID);
  assert.equal(f.variante, 'imperial');
  assert.match(JSON.stringify(telaFicha(f)), /Arcosiano \(Imperial\)/);
  assert.equal(varianteDe({ raca: 'raca_inexistente', variante: null }), null);
  assert.equal(varianteDe({ raca: 'saiyajin', variante: null }), 'baixa', 'sem variante gravada vale a mais comum');

  const velho = new DatabaseSync(':memory:');
  migrate(velho, MIGRATIONS.slice(0, 4));
  velho.prepare("INSERT INTO characters (discord_id,name,age,story,origem,raca,talento,talento_raridade,grau,nivel,xp,pontos,atributos,created_at) VALUES (?,?,?,?,?,?,?,?,?,1,0,0,?,0)")
    .run('1', 'Velho', 20, 'uma história qualquer', 'dojo', 'saiyajin', 'determinacao', 'comum', 'recruta', '{}');
  assert.equal(migrate(velho), MIGRATIONS.length - 4, 'aplica só as migrações que faltam (v5 em diante)');
  assert.equal(velho.prepare('SELECT variante FROM characters').get().variante, 'baixa');
});

test('variantes: Classe Baixa bate mais forte machucada; Ozaru pode tirar o controle e as classes Média e Alta controlam', () => {
  const colado = { x: 1, y: 3 };
  const dano = (nos, hp) => {
    const e = poe(luta(nos, B.INIMIGOS.soldado), colado, { x: 2, y: 3 });
    porId(e, 'j').hp = hp;
    return rival(e).hp - rival(aplicar(e, { tipo: 'atacar' }, nunca)).hp;
  };
  assert.equal(dano(['sede_de_superacao'], 100), 10, 'vida cheia: sem bônus');
  assert.equal(dano(['sede_de_superacao'], 40), 11, 'vida em 50% ou menos: +10%');
  assert.equal(dano([], 40), 10);

  const semAcao = (nos, rng) => {
    let e = poe(luta(nos, B.INIMIGOS.soldado), colado, { x: 8, y: 2 });
    e = aplicar(e, { tipo: 'habilidade', id: 'ozaru' }, rng);
    assert.equal(porId(e, 'j').forma.descontrole, 60);
    e = aplicar(e, { tipo: 'passar' }, rng);
    return porId(e, 'j').usouComum;
  };
  assert.equal(semAcao(['ozaru'], zero), true, 'sem controle: perde a ação comum');
  assert.equal(semAcao(['ozaru'], nunca), false, 'com sorte, mantém o controle');
  assert.equal(semAcao(['ozaru', 'controle_da_cauda', 'zenkai_refinado'], () => 0.1), true, 'Média: risco cai de 60% para 20% (sorte 10 ainda perde)');
  assert.equal(semAcao(['ozaru', 'controle_da_cauda', 'zenkai_refinado'], () => 0.3), false, 'Média: sorte 30 já mantém o controle');
  assert.equal(semAcao(['ozaru', 'ozaru_controlado'], zero), false, 'Alta: Ozaru controlado, risco zero');
});

test('transformações em sequência (`evolucao`): uma mais forte da mesma linha substitui a atual; as demais não acumulam', () => {
  // Nenhuma variante tem transformação hoje; a regra fica no motor para quando elas forem escolhidas. Nós temporários só para o teste.
  const forma = (id, evolucao, danoPct) => ({ id, nome: `Forma ${id}`, emoji: '🧪', tipo: 'forma', nivel: 1, requer: [], custo: 20, turnos: 3, recarga: 99, bonus: { danoPct }, ...(evolucao ? { evolucao } : {}) });
  Object.assign(NOS, { t_a1: forma('t_a1', 1, 10), t_a2: forma('t_a2', 2, 15), t_solta: forma('t_solta', null, 20) });
  try {
    let e = poe(luta(['t_a1', 't_a2', 't_solta'], B.INIMIGOS.soldado), { x: 1, y: 3 }, { x: 8, y: 2 });
    e = aplicar(aplicar(e, { tipo: 'habilidade', id: 't_a1' }), { tipo: 'passar' }, nunca);
    assert.equal(porId(e, 'j').forma.id, 't_a1');
    assert.throws(() => aplicar(e, { tipo: 'habilidade', id: 't_solta' }), /já está transformado/, 'forma de outra linha não acumula');
    assert.throws(() => aplicar(e, { tipo: 'habilidade', id: 't_a1' }), /já foi usada/);
    e = aplicar(e, { tipo: 'habilidade', id: 't_a2' });
    assert.equal(porId(e, 'j').forma.id, 't_a2', 'evoluiu para a forma mais forte');
    assert.match(e.log.join(' '), /evolui para \*\*Forma t_a2/);
    assert.equal(bonusDe(porId(e, 'j')).danoPct, 15);
  } finally { for (const id of ['t_a1', 't_a2', 't_solta']) delete NOS[id]; }
});

test('nenhuma variante tem transformação; a árvore Saiyajin não tem Super Saiyajin e termina no Ozaru', () => {
  for (const a of ARVORES.filter((x) => x.variante)) assert.deepEqual(a.nos.filter((n) => n.tipo === 'forma').map((n) => n.id), [], a.id);
  assert.equal(NOS.super_saiyajin, undefined);
  const nos = REGISTRO.saiyajin.nos;
  const exigidos = new Set(nos.flatMap((n) => n.requer));
  assert.deepEqual(nos.filter((n) => !exigidos.has(n.id)).map((n) => n.id), ['ozaru'], 'o Ozaru é o único nó final');
  assert.deepEqual(NOS.ozaru.requer.sort(), ['instinto_de_luta', 'zenkai']);
  assert.equal(NOS.ozaru.nivel, 20);
});

test('variantes: bônus fora de luta (treino, Zenkai) e as criações do Gênio, com redução de tempo e material', () => {
  assert.equal(perfilForaDeLuta(['rotina_de_treino', 'foco_de_batalha']).treinoPct, 20);
  assert.equal(perfilForaDeLuta(['treino_imperial']).treinoPct, 20);
  assert.equal(perfilForaDeLuta(['sangue_afinado', 'zenkai_refinado']).zenkaiPct, 50, 'Classe Média');
  assert.equal(perfilForaDeLuta(['poder_real', 'orgulho_saiyajin']).zenkaiPct, 75, 'Classe Alta ganha mais que a Média');
  const base = { vida: 10, vidaMax: 100, pontosDoTreino: 10 };
  assert.deepEqual([0, 50, 75].map((zenkaiPct) => pontosDoZenkai({ ...base, zenkaiPct })), [5, 7, 8]);

  const genio = REGISTRO.humano_genio.nos.map((n) => n.id);
  assert.deepEqual(perfilForaDeLuta(['reparos_terrestres', 'radar_temporal']).criacoes, ['reparo_terra', 'radar_temporal']);
  assert.equal(CRIACOES.radar_temporal.duracaoMs, 4 * 24 * 60 * 60 * 1000, 'Radar temporário dura 4 dias');
  assert.equal(CRIACOES.sala_gravidade_100x.gravidadeMax, 100);
  assert.equal(CRIACOES.sala_gravidade_750x.gravidadeMax, 750);
  assert.equal(CRIACOES.radar_permanente.duracaoMs, null);
  const tudo = perfilForaDeLuta(genio);
  assert.deepEqual([tudo.tempoCriacaoPct, tudo.materiaisPct, tudo.dinheiroPct], [50, 50, 25]);
  assert.equal(tudo.escolhaDeusesPendente, true);
  assert.deepEqual(tudo.opcoesDeuses, ['radar_permanente', 'sala_gravidade_750x']);
  assert.ok(!tudo.criacoes.includes('sala_gravidade_750x'), 'sem escolher, nada de 750x');
  assert.ok(perfilForaDeLuta(genio, { escolhaDeuses: 'sala_gravidade_750x' }).criacoes.includes('sala_gravidade_750x'));
  assert.ok(!perfilForaDeLuta(genio, { escolhaDeuses: 'sala_gravidade_750x' }).criacoes.includes('radar_permanente'), 'só UMA das duas');
  const sem = perfilForaDeLuta([]);
  const com = custoDeCriacao('sala_gravidade_100x', tudo);
  assert.ok(com.tempoMs < custoDeCriacao('sala_gravidade_100x', sem).tempoMs && com.materiais < custoDeCriacao('sala_gravidade_100x', sem).materiais);
  assert.ok(custoDeCriacao('reparo_terra', tudo).materiais >= 1);
  assert.throws(() => custoDeCriacao('nada', tudo));
});

test('variantes no site: mini abas por raça, só a variante da ficha compra, as outras são só leitura', () => {
  const db = banco();
  ficha(db, { raca: 'namekusejin', variante: 'cla_dragao', nivel: 20, pontos: 99 });
  const e = estado(db, ID);
  assert.equal(e.char.variante, 'Clã Dragão');
  const doGrupo = e.trees.filter((t) => t.raca === 'namekusejin');
  assert.deepEqual(doGrupo.map((t) => t.variante).sort(), ['cla_dragao', 'cla_guerreiro', 'demoniaca', null], 'a árvore da raça (variante null) + uma por variante');
  assert.equal(doGrupo.find((t) => t.variante === 'cla_dragao').sua, true);
  assert.equal(doGrupo.find((t) => t.variante === 'cla_dragao').aberta, true);
  assert.match(doGrupo.find((t) => t.variante === 'cla_guerreiro').motivo, /Exclusiva da variante Clã Guerreiro \(a sua é Clã Dragão\)/);
  assert.equal(doGrupo.find((t) => t.variante === 'cla_guerreiro').varianteNome, 'Clã Guerreiro');
  assert.throws(() => comprar(db, ID, 'namekusejin_guerreiro', 'tradicao_guerreira'), /Exclusiva da variante/);
  assert.equal(comprar(db, ID, 'namekusejin_dragao', 'tradicao_do_dragao').habilidade, 'Tradição do Dragão');
  assert.throws(() => comprar(db, ID, 'humano_genio', 'mente_brilhante'), /Exclusiva da raça Humano/);
  for (const raca of Object.keys(RACAS)) {
    assert.equal(e.trees.filter((t) => t.raca === raca).length, 4, `${raca}: a árvore da raça + 3 variantes`);
  }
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
  assert.throws(() => comprar(db, ID, 'tartaruga', 'jan_ken'), /Requer Ensinamentos do Mestre Kame/);
  assert.throws(() => comprar(db, ID, '__proto__', 'x'), /inexistente/);
  comprar(db, ID, 'tartaruga', 'ensinamentos_da_tartaruga');
  comprar(db, ID, 'tartaruga', 'jan_ken');
  assert.throws(() => comprar(db, ID, 'tartaruga', 'jan_ken'), /já tem/);
  assert.equal(getFicha(db, ID).pontos, 4, 'nó não gasta ponto livre: gasta o saldo do atributo');
  assert.deepEqual(nosComprados(db, ID), ['ensinamentos_da_tartaruga', 'jan_ken']);
  assert.deepEqual(porId(iniciarTreino(db, 'c9', ID, {}), ID).habilidades, ['jan_ken']);
});

test('site: desenho das árvores sem dois nós na mesma casa e um galho por pré-requisito', () => {
  for (const a of ARVORES) {
    const pos = layout(a);
    assert.equal(new Set(Object.values(pos).map((p) => `${p.col},${p.row}`)).size, a.nos.length, a.id);
    for (const n of a.nos) for (const p of n.requer) assert.ok(pos[n.id].row > pos[p].row, `${a.id}.${n.id}`);
    assert.equal(arestas(a).length, a.nos.reduce((s, n) => s + n.requer.length, 0));
  }
  assert.ok(REGISTRO.ki_control);
});

test('atributos: o ponto vira valor + saldo da árvore do atributo; cada árvore bebe de um só atributo', () => {
  const db = banco();
  ficha(db, { raca: 'humano', pontos: 3 });
  db.prepare("UPDATE characters SET atr_pontos = '{}' WHERE discord_id = ?").run(ID);
  const base = estado(db, ID).char.atributos.find((a) => a.id === 'reserva_ki').valor;
  assert.throws(() => comprar(db, ID, 'tartaruga', 'ensinamentos_da_tartaruga'), /Reserva de Ki/, 'sem ponto no atributo, nada de árvore');
  assert.equal(subirAtributo(db, ID, 'reserva_ki').valor, base + 1);
  subirAtributo(db, ID, 'reserva_ki'); subirAtributo(db, ID, 'reserva_ki');
  assert.throws(() => subirAtributo(db, ID, 'reserva_ki'), /não tem ponto livre/);
  assert.throws(() => subirAtributo(db, ID, '__proto__'), /inexistente/);
  const e = estado(db, ID).char;
  assert.equal(e.pontos, 0);
  assert.equal(e.atributos.find((a) => a.id === 'reserva_ki').saldoArvore, 3);
  // o saldo de Ki não paga árvore de outro atributo (Karin bebe de Velocidade)
  assert.throws(() => comprar(db, ID, 'karin', 'subida_da_torre'), /Velocidade/);
  const r = comprar(db, ID, 'tartaruga', 'ensinamentos_da_tartaruga');
  assert.equal(r.saldo, 3 - r.custo);
  for (const a of ARVORES) assert.ok(a.atributo && Object.hasOwn(ATRIBUTOS, a.atributo), `${a.id} precisa de um atributo`);
});
