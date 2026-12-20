// Simulador do site: monta uma build de teste (nós que o jogador marcou, tenha ou não comprado) e mede o dano contra um alvo.
// Não grava nada. O dano passa pelo MESMO funil do combate (causarDano), então o número do simulador é o número da luta.
import { NOS } from '../combat/arvores.js';
import { ATAQUE_BASICO } from '../combat/balance.js';
import { bonusDe, causarDano, criarParticipante, custoDe } from '../combat/motor.js';
import { TALENTOS } from '../rpg/dados.js';
import { derivados } from '../rpg/progressao.js';
import { getFicha } from '../rpg/ficha-service.js';
import { ErroDeSite } from './service.js';

const LIMITE_NOS = 200;
const inteiro = (v, min, max, padrao) => {
  if (v === undefined || v === null || v === '') return padrao;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new ErroDeSite(`Valor fora do limite (${min} a ${max}).`);
  return n;
};

export function simular(db, userId, corpo = {}) {
  const ficha = getFicha(db, userId);
  if (!ficha) throw new ErroDeSite('Você ainda não tem ficha. Crie uma com /ficha no Discord.');
  const ids = [...new Set(Array.isArray(corpo.nos) ? corpo.nos.map(String) : [])];
  if (ids.length > LIMITE_NOS) throw new ErroDeSite('Nós demais na simulação.');
  const desconhecido = ids.find((id) => !Object.hasOwn(NOS, id));
  if (desconhecido) throw new ErroDeSite('Habilidade inexistente na simulação.');
  const alvo = {
    hp: inteiro(corpo.alvo?.hp, 1, 1_000_000, 200),
    reducaoPct: inteiro(corpo.alvo?.reducaoPct, 0, 90, 0),
    esquivaPct: inteiro(corpo.alvo?.esquivaPct, 0, 90, 0),
  };
  const nos = ids.map((id) => NOS[id]);
  const forma = corpo.forma ? NOS[String(corpo.forma)] : null;
  if (corpo.forma && (!forma || forma.tipo !== 'forma' || !ids.includes(forma.id))) throw new ErroDeSite('Transformação inválida para a simulação.');

  const jogador = criarParticipante({
    id: 'sim', nome: ficha.name, lado: 'jogador', emoji: '', vidaMax: derivados(ficha).vidaMax,
    atributos: ficha.atributos ?? {}, nos: ids, passivo: TALENTOS[ficha.talento]?.bonus ?? {}, pos: { x: 0, y: 0 },
  });
  if (forma) jogador.forma = { bonus: forma.bonus ?? {} };

  // O dano passa por causarDano num alvo de mentira com vida de sobra: o que ele perdeu é o dano da pancada.
  const golpe = (bruto, fisico) => {
    const dummy = { nome: 'Alvo', hp: 1e9, hpMax: 1e9, passivo: { reducaoPct: alvo.reducaoPct } };
    causarDano({ log: [] }, jogador, dummy, bruto, 'sim', () => 1, fisico);
    return 1e9 - dummy.hp;
  };
  const linha = (nome, rotulo, custo, bruto, fisico) => {
    const dano = golpe(bruto, fisico);
    const esperado = Math.max(0, Math.round(dano * (1 - alvo.esquivaPct / 100) * 10) / 10);
    return { nome, rotulo, custo, dano, esperado, golpes: esperado > 0 ? Math.ceil(alvo.hp / esperado) : null };
  };
  const golpes = [linha('Golpe básico', 'Físico', `${ATAQUE_BASICO.custoFolego} de Fôlego`, ATAQUE_BASICO.dano, true)];
  for (const n of nos.filter((x) => x.tipo === 'tecnica' && x.dano > 0)) {
    golpes.push(linha(n.nome, n.fisico ? `Físico · Rank ${n.rank ?? '?'}` : `Ki · Rank ${n.rank ?? '?'}`, `${custoDe(jogador, n)} de ${n.fisico ? 'Fôlego' : 'Ki'}`, n.dano, !!n.fisico));
  }
  const avisos = [];
  for (const n of nos) for (const r of n.requer ?? []) if (!ids.includes(r)) avisos.push(`${n.nome} pede ${NOS[r].nome}, que não está na build.`);
  return {
    pontos: nos.reduce((s, n) => s + n.pontos, 0),
    vidaMax: jogador.hpMax,
    bonus: bonusDe(jogador),
    formas: nos.filter((n) => n.tipo === 'forma').map((n) => ({ id: n.id, nome: n.nome })),
    alvo, golpes, avisos,
  };
}
