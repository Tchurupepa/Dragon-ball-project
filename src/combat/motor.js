// Motor do combate: PURO sobre o objeto da sessão. `aplicar` clona, valida e devolve o novo estado.
// Toda recusa acontece ANTES de cobrar; todo dano passa por UM funil. O que cada técnica/passiva faz vem dos nós das árvores.
import { randomUUID } from 'node:crypto';
import {
  ATAQUE_BASICO, BLOQUEIO, FUGA, GRID, INVESTIDA, METEORO, MOV_BASE, MOV_MAX, FOLEGO_POR_TURNO, POOL_FOLEGO, POOL_KI, RECUPERAR_FOLEGO, RECUPERAR_KI, REGUA,
  SESSION_VERSION, VELOCIDADE_POR_CASA,
} from './balance.js';
import { NOS, ehAtiva } from './arvores.js';
import { bonusDeAtributos } from './atributos.js';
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
export const bonusDe = (p) => somarBonus([p.passivo, p.forma?.bonus, p.sentindo?.bonus, p.elevado?.bonus]);
const movimentoDe = (p) => Math.min(MOV_MAX, MOV_BASE + Math.floor((p.velocidade ?? 0) / VELOCIDADE_POR_CASA) + (bonusDe(p).movCasas ?? 0));

export function criarParticipante({ id, nome, lado, emoji, vidaMax, atributos = {}, nos = [], passivo = {}, ataque = null, pos }) {
  const bonus = somarBonus([passivo, bonusDeAtributos(atributos), ...nos.map((n) => (NOS[n]?.tipo === 'passiva' ? NOS[n].bonus : null))]);
  const vida = Math.round(vidaMax * (1 + (bonus.vidaPct ?? 0) / 100));
  const kiMax = POOL_KI + Math.floor(bonus.kiMax ?? 0);
  const folegoMax = POOL_FOLEGO + Math.floor(bonus.folegoMax ?? 0);
  const p = {
    id, nome, lado, emoji, hp: vida, hpMax: vida, ki: kiMax, kiMax, folego: folegoMax, folegoMax, pos: { ...pos },
    velocidade: atributos.velocidade ?? 0, passivo: bonus,
    // o mesmo ensinamento comprado em duas árvores (ex.: Sentir o Ki) aparece uma vez só no menu
    habilidades: nos.filter((n, i) => ehAtiva(NOS[n]) && nos.findIndex((m) => ehAtiva(NOS[m]) && NOS[m].nome === NOS[n].nome) === i), forma: null, fluxo: null, ataque,
    reacoes: nos.filter((n) => NOS[n]?.tipo === 'reacao'), sentindo: null, elevado: null,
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
  // Quem age primeiro: Velocidade + o bônus de Iniciativa (ex.: Peso do Casco). Empate mantém a ordem de entrada.
  const iniciativa = (p) => p.velocidade + (bonusDe(p).iniciativa ?? 0);
  const ordem = [...participantes].sort((a, b) => iniciativa(b) - iniciativa(a)).map((p) => p.id);
  const estado = { v: SESSION_VERSION, id, grid: structuredClone(GRID), participantes, ordem, turno: 0, rodada: 1, seq: 0, fim: null, log: ['⚔️ A luta começou!'] };
  rodarNpcs(estado);
  return estado;
}

export const porId = (e, id) => e.participantes.find((p) => p.id === id);
export const ativoDe = (e) => porId(e, e.ordem[e.turno]);
export const alvoDe = (e, ator) => e.participantes.filter((p) => p.lado !== ator.lado && p.hp > 0)
  .sort((a, b) => distancia(ator.pos, a.pos) - distancia(ator.pos, b.pos))[0] ?? null;
const registrar = (e, t) => { e.log.push(t); if (e.log.length > LIMITE_LOG) e.log.splice(0, e.log.length - LIMITE_LOG); };

/** Esquiva: só pontos (chance em %) vindos das passivas e do Sentir o Ki. Nada de desvio automático além disso. */
function golpeEvitado(e, alvo, rotulo, rng) {
  const chance = bonusDe(alvo).esquivaPct ?? 0;
  if (chance > 0 && rng() * 100 < chance) {
    registrar(e, `   💨 **${alvo.nome}** esquivou de ${rotulo}!`);
    return true;
  }
  return false;
}

/** Alcance real de uma técnica: o do nó + o bônus de talento (só técnicas à distância; o corpo a corpo não ganha). */
export const alcanceDe = (ator, n) => (n.alcance > 1 ? n.alcance + (bonusDe(ator).alcanceBonus ?? 0) : n.alcance);
/** Raio real de uma técnica em área (1 casa em volta do alvo, mais o bônus de talento). */
export const raioDe = (ator, n) => (n.area ? 1 + (bonusDe(ator).areaBonus ?? 0) : 0);

/** A reação (Zanzoken) que o alvo pode escolher agora: fora de recarga e com Ki. */
export const reacaoDisponivel = (p) => p.reacoes?.find((r) => !(p.recargas[r] > 0) && p.ki >= custoDe(p, NOS[r])) ?? null;

/** Funil ÚNICO de dano. Devolve false se o alvo evitou o golpe. `fisico` soma o bônus de golpes físicos. */
export function causarDano(e, atacante, alvo, bruto, rotulo, rng, fisico = false) {
  if (golpeEvitado(e, alvo, rotulo, rng)) return false;
  const b = bonusDe(atacante);
  const desespero = atacante.hp * 2 <= atacante.hpMax ? b.desesperoPct ?? 0 : 0; // Saiyajin Classe Baixa: ferido, bate mais forte
  const abertura = !atacante.golpeou ? b.abrirLutaPct ?? 0 : 0; // o primeiro golpe da luta
  atacante.golpeou = true;
  const aumento = (b.danoPct ?? 0) + (fisico ? b.fisicoPct ?? 0 : 0) + desespero + abertura + (atacante.fluxo ? METEORO.danoPct : 0);
  const reducao = bonusDe(alvo).reducaoPct ?? 0;
  const reducaoEfetiva = reducao > 0 ? reducao * (1 - (b.penetracaoPct ?? 0) / 100) : reducao; // penetração só corta defesa de verdade
  const bloqueio = alvo.bloqueando ? Math.min(100, BLOQUEIO.reducaoPct + (bonusDe(alvo).defesaBloqueioPct ?? 0)) : 0; // quem bloqueia corta TODO dano, inclusive o da Colisão
  let valor = Math.max(1, Math.round(bruto * (1 + aumento / 100) * (1 - reducaoEfetiva / 100) * (1 - bloqueio / 100)));
  if (bloqueio) registrar(e, `   🛡️ **${alvo.nome}** bloqueia (−${bloqueio}%).`);
  if (alvo.hp - valor <= 0 && (bonusDe(alvo).ultimoFolego ?? 0) > 0 && !alvo.folegoUsado) { // Último Fôlego: aguenta um golpe fatal, uma vez por luta
    alvo.folegoUsado = true;
    valor = Math.max(0, alvo.hp - 1);
    registrar(e, `   🔥 **${alvo.nome}** aguenta o golpe com 1 de vida!`);
  }
  alvo.hp = Math.max(0, alvo.hp - valor);
  registrar(e, `   ${rotulo}: **${valor}** em **${alvo.nome}** (${alvo.hp}/${alvo.hpMax})`);
  if (alvo.hp <= 0) registrar(e, `☠️ **${alvo.nome}** caiu.`);
  return true;
}

/** Chance real (em %) de um efeito pegar: a do golpe, cortada pela resistência a efeitos do alvo. */
export const chanceDeEfeito = (pct, alvo) => Math.max(0, pct * (1 - (bonusDe(alvo).resistenciaPct ?? 0) / 100));

/** Atordoamento: o alvo perde a ação comum no próximo turno. Não acumula e quem acabou de ser atordoado fica firme por uma rodada. */
function tentarAtordoar(e, alvo, pct, rng) {
  if (!pct || alvo.hp <= 0 || alvo.atordoado || alvo.firme) return;
  if (rng() * 100 < chanceDeEfeito(pct, alvo)) {
    alvo.atordoado = true;
    registrar(e, `   💫 **${alvo.nome}** fica atordoado!`);
  } else if ((bonusDe(alvo).resistenciaPct ?? 0) > 0) {
    registrar(e, `   🧿 **${alvo.nome}** resiste ao atordoamento.`);
  }
}

/** Chance (em %) de fugir agora: base + bônus + Velocidade contra o inimigo mais próximo + distância. */
export function chanceDeFuga(e, ator) {
  const inimigo = alvoDe(e, ator);
  const dif = inimigo ? (ator.velocidade ?? 0) - (inimigo.velocidade ?? 0) : 0;
  const longe = !inimigo || distancia(ator.pos, inimigo.pos) > FUGA.longe ? FUGA.distante : 0;
  return Math.round(Math.min(FUGA.max, Math.max(FUGA.min, FUGA.base + (bonusDe(ator).fugaPct ?? 0) + dif * FUGA.porVelocidade + longe)));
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
  const custo = ator.ataque ? 0 : Math.round(ATAQUE_BASICO.custoFolego * (1 - (bonusDe(ator).descontoFolegoPct ?? 0) / 100));
  if (ator.folego < custo) throw new ErroDeCombate(`Fôlego insuficiente: o golpe custa ${custo}.`);
  ator.folego -= custo;
  ator.usouComum = true;
  const base = ator.ataque?.dano ?? ATAQUE_BASICO.dano;
  const nome = ator.ataque?.nome ?? 'Golpe';
  registrar(e, `${ator.emoji} **${ator.nome}** ataca **${alvo.nome}**.`);
  let acertou;
  if (ator.lado === 'jogador' && ator.movidas >= INVESTIDA.minCasas && !(ator.recargas.investida > 0)) {
    registrar(e, '💨 **INVESTIDA!**');
    ator.recargas.investida = INVESTIDA.recarga;
    ator.ki = Math.min(ator.kiMax, ator.ki + Math.round((ator.kiMax * INVESTIDA.kiPct) / 100));
    acertou = causarDano(e, ator, alvo, base * INVESTIDA.mult, 'Investida', rng, true);
  } else if (rng() * 100 < chanceMeteoro(ator)) {
    registrar(e, '☄️ **GOLPE METEORO!**');
    acertou = causarDano(e, ator, alvo, base * METEORO.mult, 'Meteoro', rng, true);
    ator.fluxo = { turnos: METEORO.turnos, acertos: ator.fluxo ? ator.fluxo.acertos + 1 : 0 };
  } else {
    acertou = causarDano(e, ator, alvo, base, nome, rng, true);
  }
  if (acertou) tentarAtordoar(e, alvo, ator.ataque?.atordoaPct, rng);
}

/** Do que a habilidade gasta: golpe físico gasta Fôlego; o resto (técnicas de Ki, reações, transformações...) gasta Ki. */
export const recursoDe = (n) => (n.tipo === 'tecnica' && n.fisico ? 'folego' : 'ki');
/** Custo na barra certa, com o desconto certo (descontoFolegoPct para o Fôlego, descontoPct para o Ki). */
export const custoDe = (ator, n) => {
  const desconto = recursoDe(n) === 'folego' ? bonusDe(ator).descontoFolegoPct : bonusDe(ator).descontoPct;
  return Math.round(n.custo * (1 - (desconto ?? 0) / 100));
};

/** Aliado que recebe o Ki: o escolhido (`alvoId`) ou o primeiro aliado vivo. */
export const aliadoDe = (e, ator, alvoId = null) => e.participantes
  .find((p) => p.id !== ator.id && p.lado === ator.lado && p.hp > 0 && (!alvoId || p.id === alvoId)) ?? null;

function usarHabilidade(e, ator, id, rng, alvoId = null) {
  const n = NOS[id];
  if (!ehAtiva(n) || !ator.habilidades.includes(id)) throw new ErroDeCombate('Você não possui essa técnica.');
  const livre = n.tipo === 'elevar'; // o Elevar Ki não gasta a ação comum
  if (!livre) exigirComum(ator);
  if ((ator.recargas[id] ?? 0) > 0) throw new ErroDeCombate(n.recarga >= 99 ? `${n.nome} já foi usada nesta luta.` : `${n.nome} está em recarga.`);
  const custo = custoDe(ator, n);
  const recurso = recursoDe(n);
  if (ator[recurso] < custo) throw new ErroDeCombate(recurso === 'folego' ? `Fôlego insuficiente: ${n.nome} custa ${custo} (você tem ${ator.folego}).` : `Ki insuficiente: ${n.nome} custa ${custo} (você tem ${ator.ki}).`);
  const alvo = alvoDe(e, ator);
  if (n.tipo === 'tecnica' && (!alvo || distancia(ator.pos, alvo.pos) > alcanceDe(ator, n))) throw new ErroDeCombate(`Alvo fora de alcance (máx. ${alcanceDe(ator, n)}).`);
  // Transformações em sequência (Freeza): uma `evolucao` maior pode substituir a atual; as demais não acumulam.
  if (n.tipo === 'forma' && ator.forma && !(n.evolucao && ator.forma.evolucao && n.evolucao > ator.forma.evolucao)) throw new ErroDeCombate('Você já está transformado.');
  if (n.tipo === 'cura' && ator.hp >= ator.hpMax) throw new ErroDeCombate('Sua vida já está cheia.');
  if (n.tipo === 'carregar' && ator.ki >= ator.kiMax) throw new ErroDeCombate('Sua barra de Ki já está cheia.');
  const aliado = n.tipo === 'doar' ? aliadoDe(e, ator, alvoId) : null;
  const doacao = n.tipo === 'doar' ? Math.round((ator.kiMax * n.pct) / 100) : 0;
  if (n.tipo === 'doar') {
    if (!aliado) throw new ErroDeCombate('Não há aliado para receber o seu Ki.');
    if (aliado.ki >= aliado.kiMax) throw new ErroDeCombate(`${aliado.nome} já está com o Ki cheio.`);
    if (ator.ki < doacao) throw new ErroDeCombate(`Ki insuficiente: doar ${n.pct}% do máximo são ${doacao} (você tem ${ator.ki}).`);
  }
  const sentidos = n.tipo === 'sentir'
    ? e.participantes.filter((p) => p.lado !== ator.lado && p.hp > 0).sort((a, b) => distancia(ator.pos, a.pos) - distancia(ator.pos, b.pos)).slice(0, n.alvos) : [];
  if (n.tipo === 'sentir' && !sentidos.length) throw new ErroDeCombate('Não há nenhum Ki para sentir.');
  // ---- daqui para baixo cobra ----
  ator[recurso] -= custo;
  if (!livre) ator.usouComum = true;
  ator.recargas[id] = n.recarga;
  if (n.tipo === 'carregar') {
    const antes = ator.ki;
    ator.ki = Math.min(ator.kiMax, ator.ki + n.ki);
    registrar(e, `${n.emoji} **${ator.nome}** usa **${n.nome}** e recupera ${ator.ki - antes} de Ki.`);
    return;
  }
  if (n.tipo === 'elevar') {
    ator.elevado = { id, turnos: n.turnos, bonus: n.bonus };
    registrar(e, `${n.emoji} **${ator.nome}** usa **${n.nome}**: o Ki sobe por ${n.turnos} turnos!`);
    return;
  }
  if (n.tipo === 'doar') {
    const dado = Math.min(doacao, aliado.kiMax - aliado.ki);
    ator.ki -= dado;
    aliado.ki += dado;
    registrar(e, `${n.emoji} **${ator.nome}** doa ${dado} de Ki a **${aliado.nome}**.`);
    return;
  }
  if (n.tipo === 'sentir') {
    ator.sentindo = { id, turnos: n.turnos, alvos: sentidos.map((p) => p.id), bonus: n.bonus };
    registrar(e, `${n.emoji} **${ator.nome}** usa **${n.nome}**: ${sentidos.map((p) => `**${p.nome}** com ${Math.round((p.ki / p.kiMax) * 100)}% de Ki`).join(', ')}.`);
    return;
  }
  if (n.tipo === 'cura') {
    const antes = ator.hp;
    ator.hp = Math.min(ator.hpMax, ator.hp + Math.round((ator.hpMax * n.curaPct) / 100));
    registrar(e, `${n.emoji} **${ator.nome}** usa **${n.nome}** e recupera ${ator.hp - antes} de vida (${ator.hp}/${ator.hpMax}).`);
    return;
  }
  if (n.tipo === 'forma') {
    const evoluiu = !!ator.forma;
    ator.forma = { id, nome: n.nome, turnos: n.turnos, bonus: n.bonus, evolucao: n.evolucao ?? null, descontrole: n.descontrole ?? 0 };
    const novo = movimentoDe(ator);
    ator.mov += Math.max(0, novo - ator.movMax);
    ator.movMax = novo;
    registrar(e, `${n.emoji} **${ator.nome}** ${evoluiu ? 'evolui para' : 'entra em'} **${n.nome}**!`);
    return;
  }
  registrar(e, `${n.emoji} **${ator.nome}** usa **${n.nome}**.`);
  const alvos = n.area ? e.participantes.filter((p) => p.lado !== ator.lado && p.hp > 0 && distancia(p.pos, alvo.pos) <= raioDe(ator, n)) : [alvo];
  const b = bonusDe(ator);
  for (const p of alvos) {
    const acertou = causarDano(e, ator, p, n.dano, n.nome, rng, !!n.fisico);
    if (!acertou || p.hp <= 0) continue;
    tentarAtordoar(e, p, n.atordoaPct, rng);
    if (n.empurra) {
      const { bateu } = empurrar(e, p, ator, n.empurra + (b.empurraoBonus ?? 0));
      if (bateu && (b.colisaoPct ?? 0) > 0 && p.hp > 0) { // bateu em obstáculo, borda ou criatura: leva parte do golpe de novo (não dá para esquivar)
        registrar(e, `   💥 **${p.nome}** bate com força!`);
        causarDano(e, ator, p, Math.round((n.dano * b.colisaoPct) / 100), 'Colisão', () => 0.999, !!n.fisico);
      }
    }
    if (n.puxa) puxar(e, p, ator, n.puxa + (b.empurraoBonus ?? 0));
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

/** Bloquear: gasta a ação comum e Fôlego; até o início do seu próximo turno todo dano que você recebe é cortado (ver BLOQUEIO). */
function bloquear(e, ator) {
  exigirComum(ator);
  const custo = Math.round(BLOQUEIO.custoFolego * (1 - (bonusDe(ator).descontoFolegoPct ?? 0) / 100));
  if (ator.folego < custo) throw new ErroDeCombate(`Fôlego insuficiente: bloquear custa ${custo}.`);
  ator.folego -= custo;
  ator.usouComum = true;
  ator.bloqueando = true;
  registrar(e, `🛡️ **${ator.nome}** se prepara para bloquear.`);
}

/** Fugir: ação comum com chance (ver FUGA). Deu certo: a luta acaba sem vencedor e sem XP. Falhou: a ação comum se foi. */
function fugir(e, ator, rng) {
  exigirComum(ator);
  ator.usouComum = true;
  if (rng() * 100 < chanceDeFuga(e, ator)) {
    registrar(e, `🏳️ **${ator.nome}** consegue fugir!`);
    e.fim = { vencedor: null, fugiu: true };
  } else {
    registrar(e, `🏳️ **${ator.nome}** tenta fugir, mas não consegue!`);
  }
}

const verificarFim = (e) => {
  if (e.fim) return;
  if (!e.participantes.some((p) => p.lado === 'jogador' && p.hp > 0)) e.fim = { vencedor: 'inimigo' };
  else if (!e.participantes.some((p) => p.lado === 'inimigo' && p.hp > 0)) e.fim = { vencedor: 'jogador' };
};

/** Início do turno: recargas andam (uso único não), transformação e Fluxo contam, regeneração entra. */
function proximoTurno(e, rng = Math.random) {
  for (let volta = 0; volta < e.ordem.length; volta += 1) {
    e.turno = (e.turno + 1) % e.ordem.length;
    if (e.turno === 0) e.rodada += 1;
    const p = ativoDe(e);
    if (p.hp <= 0) continue;
    for (const k of Object.keys(p.recargas)) if (p.recargas[k] > 0 && p.recargas[k] < 99) p.recargas[k] -= 1;
    if (p.forma && (p.forma.turnos -= 1) <= 0) { registrar(e, `**${p.nome}** volta ao normal.`); p.forma = null; }
    if (p.fluxo && (p.fluxo.turnos -= 1) <= 0) p.fluxo = null;
    if (p.sentindo && (p.sentindo.turnos -= 1) <= 0) p.sentindo = null;
    if (p.elevado && (p.elevado.turnos -= 1) <= 0) p.elevado = null;
    const b = bonusDe(p);
    const ki = Math.floor(b.kiPorTurno ?? 0) + (p.fluxo ? Math.round((p.kiMax * METEORO.kiPct) / 100) : 0);
    p.ki = Math.min(p.kiMax, p.ki + ki);
    p.folego = Math.min(p.folegoMax, p.folego + FOLEGO_POR_TURNO + Math.floor(b.folegoPorTurno ?? 0));
    p.hp = Math.min(p.hpMax, p.hp + Math.floor(b.hpPorTurno ?? 0));
    p.movMax = movimentoDe(p);
    p.mov = p.movMax;
    p.movidas = 0;
    p.usouComum = false;
    p.bloqueando = false; // o bloqueio dura até o início do seu próximo turno
    if (p.atordoado) { // perde a ação comum e fica firme (não pode ser atordoado de novo) até o turno seguinte
      p.atordoado = false;
      p.firme = true;
      p.usouComum = true;
      registrar(e, `💫 **${p.nome}** está atordoado e perde a ação comum!`);
    } else p.firme = false;
    // Ozaru: a cada turno há risco de perder o controle (fica sem a ação comum); `controleOzaru` das variantes Saiyajin reduz o risco
    const risco = Math.max(0, (p.forma?.descontrole ?? 0) - (b.controleOzaru ?? 0));
    if (risco > 0 && rng() * 100 < risco) {
      p.usouComum = true;
      registrar(e, `🦍 **${p.nome}** perde o controle e fica sem agir!`);
    }
    return;
  }
}

function turnoDoNpc(e, rng = Math.random) {
  const ator = ativoDe(e);
  const alvo = alvoDe(e, ator);
  if (!alvo) return proximoTurno(e, rng);
  while (ator.mov >= 1 && distancia(ator.pos, alvo.pos) > 1) {
    const dx = Math.sign(alvo.pos.x - ator.pos.x);
    const dy = Math.sign(alvo.pos.y - ator.pos.y);
    const ir = [[dx, dy], [dx, 0], [0, dy]]
      .find(([x, y]) => (x || y) && ator.mov >= custoDoPasso(x, y) && livre(e, { x: ator.pos.x + x, y: ator.pos.y + y }, ator.id));
    if (!ir) break;
    passo(e, ator, ir[0], ir[1]);
  }
  if (distancia(ator.pos, alvo.pos) <= 1 && !ator.usouComum) { // atordoado: anda, mas não ataca
    const reacao = reacaoDisponivel(alvo);
    if (reacao) { // o golpe fica suspenso até o jogador escolher (ver `aplicar`, ação 'reagir')
      e.pendente = { atacante: ator.id, alvo: alvo.id, reacao };
      registrar(e, `⚠️ **${ator.nome}** vai atacar **${alvo.nome}**!`);
      return;
    }
    ataqueBasico(e, ator, rng);
  }
  verificarFim(e);
  if (!e.fim) proximoTurno(e, rng);
}
function rodarNpcs(e, rng = Math.random) {
  for (let g = 0; g < 10 && !e.fim && !e.pendente && ativoDe(e).lado === 'inimigo'; g += 1) turnoDoNpc(e, rng);
}

/** Resposta do jogador a um golpe suspenso: usa a reação (gasta Ki, evita o golpe) ou recebe o golpe. */
function responder(e, usar, rng) {
  const { atacante: idAtk, alvo: idAlvo, reacao } = e.pendente;
  e.pendente = null;
  const atacante = porId(e, idAtk);
  const alvo = porId(e, idAlvo);
  if (usar) {
    const n = NOS[reacao];
    alvo.ki -= custoDe(alvo, n);
    alvo.recargas[reacao] = n.recarga;
    registrar(e, `${n.emoji} **${alvo.nome}** usa **${n.nome}** e evita o golpe de **${atacante.nome}**!`);
  } else {
    ataqueBasico(e, atacante, rng);
  }
  verificarFim(e);
  if (!e.fim) { proximoTurno(e, rng); rodarNpcs(e, rng); }
}

export function aplicar(estado, acao, rng = Math.random) {
  if (estado.fim) throw new ErroDeCombate('A luta já terminou.');
  const e = structuredClone(estado);
  if (e.pendente || acao.tipo === 'reagir') {
    if (!e.pendente) throw new ErroDeCombate('Não há golpe para reagir agora.');
    if (acao.tipo !== 'reagir') throw new ErroDeCombate('Um golpe está chegando: escolha usar a reação ou receber o golpe.');
    responder(e, !!acao.usar, rng);
    e.seq += 1;
    return e;
  }
  const ator = ativoDe(e);
  if (ator.lado !== 'jogador') throw new ErroDeCombate('Não é a sua vez.');
  switch (acao.tipo) {
    case 'mover': passo(e, ator, acao.dx, acao.dy); break;
    case 'atacar': ataqueBasico(e, ator, rng); break;
    case 'habilidade': usarHabilidade(e, ator, acao.id, rng, acao.alvo); break;
    case 'recuperar': recuperar(e, ator, 'ki', RECUPERAR_KI, 'Ki'); break;
    case 'recuperar_folego': recuperar(e, ator, 'folego', RECUPERAR_FOLEGO, 'Fôlego'); break;
    case 'bloquear': bloquear(e, ator); break;
    case 'fugir': fugir(e, ator, rng); break;
    case 'passar': break;
    default: throw new ErroDeCombate('Ação desconhecida.');
  }
  e.seq += 1;
  verificarFim(e);
  if (!e.fim && (acao.tipo === 'passar' || (ator.usouComum && ator.mov < 1))) { proximoTurno(e, rng); rodarNpcs(e, rng); }
  return e;
}
