// O que as árvores dão FORA do combate: pontos de treino, Zenkai, dinheiro e as criações do Gênio (oficina). Regra pura, sem banco.
// Treinos, economia e oficina ainda NÃO existem: quem implementar chama `perfilForaDeLuta` com os nós comprados e aplica o resultado.
// Os números de `CRIACOES` (tempo e material base) são PROVISÓRIOS: servem de base para a redução do Gênio até a oficina existir.
import { REGUA } from '../combat/balance.js';
import { NOS } from '../combat/arvores.js';

const HORA = 60 * 60 * 1000;
export const CRIACOES = {
  reparo_terra: { nome: 'Reparar objeto (só da Terra)', tempoBaseMs: 1 * HORA, materiaisBase: 1 },
  radar_temporal: { nome: 'Radar do Dragão (dura 4 dias)', tempoBaseMs: 6 * HORA, materiaisBase: 3, duracaoMs: 4 * 24 * HORA },
  sala_gravidade_100x: { nome: 'Sala de gravidade (até 100x)', tempoBaseMs: 24 * HORA, materiaisBase: 10, gravidadeMax: 100 },
  radar_permanente: { nome: 'Radar do Dragão (permanente)', tempoBaseMs: 72 * HORA, materiaisBase: 20, duracaoMs: null },
  sala_gravidade_750x: { nome: 'Sala de gravidade (até 750x)', tempoBaseMs: 96 * HORA, materiaisBase: 40, gravidadeMax: 750 },
};

const SOMAS = ['treinoPct', 'zenkaiPct', 'dinheiroPct', 'tempoCriacaoPct', 'materiaisPct'];

/**
 * Perfil fora de luta de quem comprou `nos` (ids). Soma os bônus (com os mesmos tetos da régua) e diz o que o Gênio pode criar.
 * `escolhaDeuses`: 'radar_permanente' ou 'sala_gravidade_750x' (a Criação dos Deuses deixa escolher UMA).
 */
export function perfilForaDeLuta(nos, { escolhaDeuses = null } = {}) {
  const dono = nos.map((id) => NOS[id]).filter(Boolean);
  const perfil = Object.fromEntries(SOMAS.map((k) => [k, Math.min(REGUA.tetos[k], dono.reduce((s, n) => s + (n.bonus?.[k] ?? 0), 0))]));
  const tem = (id) => dono.some((n) => n.id === id);
  const criacoes = [];
  if (tem('reparos_terrestres')) criacoes.push('reparo_terra');
  if (tem('radar_temporal')) criacoes.push('radar_temporal');
  if (tem('sala_gravidade_100x')) criacoes.push('sala_gravidade_100x');
  const deuses = dono.find((n) => n.escolha);
  if (deuses && deuses.escolha.includes(escolhaDeuses)) criacoes.push(escolhaDeuses);
  return { ...perfil, criacoes, escolhaDeusesPendente: !!deuses && !deuses.escolha.includes(escolhaDeuses), opcoesDeuses: deuses?.escolha ?? [] };
}

/** Tempo e material de uma criação depois das reduções do perfil (nunca abaixo de 1 material). */
export function custoDeCriacao(id, perfil) {
  const c = CRIACOES[id];
  if (!c) throw new Error(`Criação desconhecida: ${id}`);
  return {
    tempoMs: Math.round(c.tempoBaseMs * (1 - perfil.tempoCriacaoPct / 100)),
    materiais: Math.max(1, Math.round(c.materiaisBase * (1 - perfil.materiaisPct / 100))),
  };
}
