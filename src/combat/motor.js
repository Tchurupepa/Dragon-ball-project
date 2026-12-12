// Motor do combate: PURO sobre o objeto da sessão. `aplicar` clona, valida e devolve o novo estado.
// Toda recusa acontece ANTES de cobrar; todo dano passa por UM funil. O que cada técnica/passiva faz vem dos nós das árvores.
import { randomUUID } from 'node:crypto';
import {
  ATAQUE_BASICO, GRID, INVESTIDA, METEORO, MOV_BASE, MOV_MAX, POOL_KI, POOL_STAMINA, RECUPERAR_KI, RECUPERAR_STAMINA, REGUA,
  SESSION_VERSION, VELOCIDADE_POR_CASA,
} from './balance.js';
import { NOS, ehAtiva } from './arvores.js';
import { custoDoPasso, distancia, empurrar, livre, puxar } from './grid.js';

export class ErroDeCombate extends Error {}
const LIMITE_LOG = 8;

/** Soma bônus e prende nos tetos. */
export function somarBonus(lista) {
  const total = {};
  for (const b of lista) for (const [k, v] of Object.entries(b ?? {})) total[k] = (total[k] ?? 0) + v;
  for (const [k, max] of Object.entries(REGUA.tetos)) if (total[k] > max) total[k] = max;
  return total;
}
/** Bônus em vigor: passivas + transformação ativa, com os mesmos tetos. */
export const bonusDe = (p) => somarBonus([p.passivo, p.forma?.bonus]);
const movimentoDe = (p) => Math.min(MOV_MAX, MOV_BASE + Math.floor((p.velocidade ?? 0) / VELOCIDADE_POR_CASA) + (bonusDe(p).movCasas ?? 0));

export function criarParticipante({ id, nome, lado, emoji, vidaMax, atributos = {}, nos = [], passivo = {}, ataque = null, pos }) {
  const bonus = somarBonus([passivo, ...nos.map((n) => (NOS[n]?.tipo === 'passiva' ? NOS[n].bonus : null))]);
  const vida = Math.round(vidaMax * (1 + (bonus.vidaPct ?? 0) / 100));
  const p = {
    id, nome, lado, emoji, hp: vida, hpMax: vida, ki: POOL_KI, kiMax: POOL_KI, stamina: POOL_STAMINA, staminaMax: POOL_STAMINA, pos: { ...pos },
    velocidade: atributos.velocidade ?? 0, habilidades: nos.filter((n) => ehAtiva(NOS[n])), passivo: bonus, forma: null, fluxo: null, ataque,
    recargas: {}, movidas: 0, usouComum: false,
  };
  p.movMax = movimentoDe(p);
  p.mov = p.movMax;
  return p;
}

export function criarCombate({ jogador, inimigo, id = randomUUID() }) {
  const participantes = [
    criarParticipante({ ...jogador, lado: 'jogador', pos: GRID.inicioJogador }),
    criarParticipante({ ...inimigo, lado: 'inimigo', pos: GRID.inicioInimigo }),
  ];
  const ordem = [...participantes].sort((a, b) => b.velocidade - a.velocidade).map((p) => p.id);
  const estado = { v: SESSION_VERSION, id, grid: structuredClone(GRID), participantes, ordem, turno: 0, rodada: 1, seq: 0, fim: null, log: ['⚔️ A luta começou!'] };
  rodarNpcs(estado);
  return estado;
}

export const porId = (e, id) => e.participantes.find((p) => p.id === id);
export const ativoDe = (e) => porId(e, e.ordem[e.turno]);
export const alvoDe = (e, ator) => e.participantes.filter((p) => p.lado !== ator.lado && p.hp > 0)
  .sort((a, b) => distancia(ator.pos, a.pos) - distancia(ator.pos, b.pos))[0] ?? null;
const registrar = (e, t) => { e.log.push(t); if (e.log.length > LIMITE_LOG) e.log.splice(0, e.log.length - LIMITE_LOG); };

/** Funil ÚNICO de dano. */
function causarDano(e, atacante, alvo, bruto, rotulo) {
  const aumento = (bonusDe(atacante).danoPct ?? 0) + (atacante.fluxo ? METEORO.danoPct : 0);
  const valor = Math.max(1, Math.round(bruto * (1 + aumento / 100) * (1 - (bonusDe(alvo).reducaoPct ?? 0) / 100)));
  alvo.hp = Math.max(0, alvo.hp - valor);
  registrar(e, `   ${rotulo}: **${valor}** em **${alvo.nome}** (${alvo.hp}/${alvo.hpMax})`);
  if (alvo.hp <= 0) registrar(e, `☠️ **${alvo.nome}** caiu.`);
}

/** Chance (em %) de Golpe Meteoro: só lutadores (lado do jogador). */
export function chanceMeteoro(ator) {
  if (ator.lado !== 'jogador') return 0;
  const fluxo = ator.fluxo ? Math.max(0, METEORO.chanceBonus - METEORO.chanceDecai * ator.fluxo.acertos) : 0;
  return Math.min(METEORO.chanceMax, METEORO.chanceBase + (bonusDe(ator).meteoroPp ?? 0) + fluxo);
}

const exigirComum = (a) => { if (a.usouComum) throw new ErroDeCombate('Você já usou a ação comum neste turno.'); };

function passo(e, ator, dx, dy) {
  const custo = custoDoPasso(dx, dy);
  if (ator.mov < custo) throw new ErroDeCombate('Sem movimento suficiente neste turno.');
  const destino = { x: ator.pos.x + dx, y: ator.pos.y + dy };
  if (!livre(e, destino, ator.id)) throw new ErroDeCombate('Essa casa está bloqueada.');
  ator.pos = destino;
  ator.mov -= custo;
  ator.movidas += 1;
}

function ataqueBasico(e, ator, rng) {
  const alvo = alvoDe(e, ator);
  if (!alvo || distancia(ator.pos, alvo.pos) > ATAQUE_BASICO.alcance) throw new ErroDeCombate('Nenhum inimigo ao alcance do corpo a corpo.');
  exigirComum(ator);
  const custo = ator.ataque ? 0 : ATAQUE_BASICO.custoStamina;
  if (ator.stamina < custo) throw new ErroDeCombate(`Stamina insuficiente: o golpe custa ${custo}.`);
  ator.stamina -= custo;
  ator.usouComum = true;
  const base = ator.ataque?.dano ?? ATAQUE_BASICO.dano;
  const nome = ator.ataque?.nome ?? 'Golpe';
  registrar(e, `${ator.emoji} **${ator.nome}** ataca **${alvo.nome}**.`);
  if (ator.lado === 'jogador' && ator.movidas >= INVESTIDA.minCasas && !(ator.recargas.investida > 0)) {
    registrar(e, '💨 **INVESTIDA!**');
    ator.recargas.investida = INVESTIDA.recarga;
    ator.ki = Math.min(ator.kiMax, ator.ki + Math.round((ator.kiMax * INVESTIDA.kiPct) / 100));
    causarDano(e, ator, alvo, base * INVESTIDA.mult, 'Investida');
  } else if (rng() * 100 < chanceMeteoro(ator)) {
    registrar(e, '☄️ **GOLPE METEORO!**');
    causarDano(e, ator, alvo, base * METEORO.mult, 'Meteoro');
    ator.fluxo = { turnos: METEORO.turnos, acertos: ator.fluxo ? ator.fluxo.acertos + 1 : 0 };
  } else {
    causarDano(e, ator, alvo, base, nome);
  }
}

export const custoDe = (ator, n) => Math.round(n.custo * (1 - (bonusDe(ator).descontoPct ?? 0) / 100));

function usarHabilidade(e, ator, id) {
  const n = NOS[id];
  if (!ehAtiva(n) || !ator.habilidades.includes(id)) throw new ErroDeCombate('Você não possui essa técnica.');
  exigirComum(ator);
  if ((ator.recargas[id] ?? 0) > 0) throw new ErroDeCombate(n.recarga >= 99 ? `${n.nome} já foi usada nesta luta.` : `${n.nome} está em recarga.`);
  const custo = custoDe(ator, n);
  if (ator.ki < custo) throw new ErroDeCombate(`Ki insuficiente: ${n.nome} custa ${custo} (você tem ${ator.ki}).`);
  const alvo = alvoDe(e, ator);
  if (n.tipo === 'tecnica' && (!alvo || distancia(ator.pos, alvo.pos) > n.alcance)) throw new ErroDeCombate(`Alvo fora de alcance (máx. ${n.alcance}).`);
  if (n.tipo === 'forma' && ator.forma) throw new ErroDeCombate('Você já está transformado.');
  if (n.tipo === 'cura' && ator.hp >= ator.hpMax) throw new ErroDeCombate('Sua vida já está cheia.');
  // ---- daqui para baixo cobra ----
  ator.ki -= custo;
  ator.usouComum = true;
  ator.recargas[id] = n.recarga;
  if (n.tipo === 'cura') {
    const antes = ator.hp;
    ator.hp = Math.min(ator.hpMax, ator.hp + Math.round((ator.hpMax * n.curaPct) / 100));
    registrar(e, `${n.emoji} **${ator.nome}** usa **${n.nome}** e recupera ${ator.hp - antes} de vida (${ator.hp}/${ator.hpMax}).`);
    return;
  }
  if (n.tipo === 'forma') {
    ator.forma = { id, nome: n.nome, turnos: n.turnos, bonus: n.bonus };
    const novo = movimentoDe(ator);
    ator.mov += Math.max(0, novo - ator.movMax);
    ator.movMax = novo;
    registrar(e, `${n.emoji} **${ator.nome}** entra em **${n.nome}**!`);
    return;
  }
  registrar(e, `${n.emoji} **${ator.nome}** usa **${n.nome}**.`);
  const alvos = n.area ? e.participantes.filter((p) => p.lado !== ator.lado && p.hp > 0 && distancia(p.pos, alvo.pos) <= 1) : [alvo];
  for (const p of alvos) {
    causarDano(e, ator, p, n.dano, n.nome);
    if (p.hp <= 0) continue;
    if (n.empurra) empurrar(e, p, ator, n.empurra);
    if (n.puxa) puxar(e, p, ator, n.puxa);
  }
}

function recuperar(e, ator, campo, valor, nome) {
  exigirComum(ator);
  if (ator[campo] >= ator[`${campo}Max`]) throw new ErroDeCombate(`Sua barra de ${nome} já está cheia.`);
  ator.usouComum = true;
  const antes = ator[campo];
  ator[campo] = Math.min(ator[`${campo}Max`], antes + valor);
  registrar(e, `🔋 **${ator.nome}** recupera ${ator[campo] - antes} de ${nome}.`);
}

const verificarFim = (e) => {
  if (e.fim) return;
  if (!e.participantes.some((p) => p.lado === 'jogador' && p.hp > 0)) e.fim = { vencedor: 'inimigo' };
  else if (!e.participantes.some((p) => p.lado === 'inimigo' && p.hp > 0)) e.fim = { vencedor: 'jogador' };
};

/** Início do turno: recargas andam (uso único não), transformação e Fluxo contam, regeneração entra. */
function proximoTurno(e) {
  for (let volta = 0; volta < e.ordem.length; volta += 1) {
    e.turno = (e.turno + 1) % e.ordem.length;
    if (e.turno === 0) e.rodada += 1;
    const p = ativoDe(e);
    if (p.hp <= 0) continue;
    for (const k of Object.keys(p.recargas)) if (p.recargas[k] > 0 && p.recargas[k] < 99) p.recargas[k] -= 1;
    if (p.forma && (p.forma.turnos -= 1) <= 0) { registrar(e, `**${p.nome}** volta ao normal.`); p.forma = null; }
    if (p.fluxo && (p.fluxo.turnos -= 1) <= 0) p.fluxo = null;
    const b = bonusDe(p);
    const ki = (b.kiPorTurno ?? 0) + (p.fluxo ? Math.round((p.kiMax * METEORO.kiPct) / 100) : 0);
    p.ki = Math.min(p.kiMax, p.ki + ki);
    p.hp = Math.min(p.hpMax, p.hp + (b.hpPorTurno ?? 0));
    p.movMax = movimentoDe(p);
    p.mov = p.movMax;
    p.movidas = 0;
    p.usouComum = false;
    return;
  }
}

function turnoDoNpc(e) {
  const ator = ativoDe(e);
  const alvo = alvoDe(e, ator);
  if (!alvo) return proximoTurno(e);
  while (ator.mov >= 1 && distancia(ator.pos, alvo.pos) > 1) {
    const dx = Math.sign(alvo.pos.x - ator.pos.x);
    const dy = Math.sign(alvo.pos.y - ator.pos.y);
    const ir = [[dx, dy], [dx, 0], [0, dy]]
      .find(([x, y]) => (x || y) && ator.mov >= custoDoPasso(x, y) && livre(e, { x: ator.pos.x + x, y: ator.pos.y + y }, ator.id));
    if (!ir) break;
    passo(e, ator, ir[0], ir[1]);
  }
  if (distancia(ator.pos, alvo.pos) <= 1) ataqueBasico(e, ator, Math.random);
  verificarFim(e);
  if (!e.fim) proximoTurno(e);
}
function rodarNpcs(e) {
  for (let g = 0; g < 10 && !e.fim && ativoDe(e).lado === 'inimigo'; g += 1) turnoDoNpc(e);
}

export function aplicar(estado, acao, rng = Math.random) {
  if (estado.fim) throw new ErroDeCombate('A luta já terminou.');
  const e = structuredClone(estado);
  const ator = ativoDe(e);
  if (ator.lado !== 'jogador') throw new ErroDeCombate('Não é a sua vez.');
  switch (acao.tipo) {
    case 'mover': passo(e, ator, acao.dx, acao.dy); break;
    case 'atacar': ataqueBasico(e, ator, rng); break;
    case 'habilidade': usarHabilidade(e, ator, acao.id); break;
    case 'recuperar': recuperar(e, ator, 'ki', RECUPERAR_KI, 'Ki'); break;
    case 'recuperar_stamina': recuperar(e, ator, 'stamina', RECUPERAR_STAMINA, 'Stamina'); break;
    case 'passar': break;
    default: throw new ErroDeCombate('Ação desconhecida.');
  }
  e.seq += 1;
  verificarFim(e);
  if (!e.fim && (acao.tipo === 'passar' || (ator.usouComum && ator.mov < 1))) { proximoTurno(e); rodarNpcs(e); }
  return e;
}
