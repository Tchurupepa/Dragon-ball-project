// Árvore de técnica JOGO (Desastre de Fogo). Paga e exige Técnica Inata. Origem exigida: Maldição (ou liberação da staff). Só DADOS por enquanto.
// Números em JOGO (balance.js). `proposta`: nós escritos pela régua (o dono enviou 23 dos 33 pontos; faltava o topo S de 10).
// `aguarda`: debuffs (Queimadura, Imobilizar), mini_vulcao (o Mini Vulcão "ativo": quanto dura?), origem (Maldição não existe nas origens), staff (liberação).
import { JOGO as J } from '../balance.js';

const queima = (chance, turnos) => ({ id: 'dot', duracao: turnos, chance });

export const ARVORE_JOGO = {
  id: 'jogo', nome: 'Jogo (Desastre de Fogo)', stat: 'tecnica_inata', origem: 'maldicao', ouLiberacaoDaStaff: true, totalDeclarado: 33,
  proposta: ['montanha_em_chamas'],
  caminhos: {
    lamina: ['brasa_de_vulcao', 'raio_de_calor', 'insetos_de_brasa', 'mini_vulcao', 'maos_de_lava', 'meteoro_maximo'],
    cabeca: ['brasa_de_vulcao', 'cabeca_vulcanica'],
    propulsao: ['brasa_de_vulcao', 'propulsao_de_brasa'],
    topo: ['meteoro_maximo', 'montanha_em_chamas'], // topo proposto
  },
  nos: [
    { id: 'brasa_de_vulcao', nome: 'Brasa de Vulcão', tipo: 'raiz', pontos: 1, nivel: 1, requisito: 1, requer: [], aguarda: ['origem', 'staff'] },
    { id: 'raio_de_calor', nome: 'Raio de Calor', tipo: 'tecnica', rank: 'D', pontos: 1, nivel: 1, requisito: 2, requer: ['brasa_de_vulcao'],
      custo: J.raioCalor.custo, recarga: J.raioCalor.recarga, aguarda: ['debuffs'],
      regua: { dano: J.raioCalor.dano, efeitos: [queima(J.raioCalor.queimChance, J.raioCalor.queimTurnos)] } },
    { id: 'cabeca_vulcanica', nome: 'Cabeça Vulcânica', tipo: 'passiva', pontos: 2, nivel: 3, requisito: 3, requer: ['brasa_de_vulcao'], aguarda: ['debuffs'],
      bonus: [{ janela: 'cond', reducaoPct: J.cabecaVulcanica.reducaoFogoPct }] }, // só contra fogo e Queimadura
    { id: 'propulsao_de_brasa', nome: 'Propulsão de Brasa', tipo: 'passiva', pontos: 3, nivel: 5, requisito: 4, requer: ['brasa_de_vulcao'],
      bonus: [{ janela: 'perm', movCasas: J.propulsao.movCasas }] }, // +2 casas (o motor corta em 5) e ignora terreno difícil
    { id: 'insetos_de_brasa', nome: 'Insetos de Brasa', tipo: 'tecnica', rank: 'C', pontos: 3, nivel: 5, requisito: 5, requer: ['raio_de_calor'],
      custo: J.insetos.custo, recarga: J.insetos.recarga,
      regua: { dano: J.insetos.dano, area: true, casas: J.insetos.lado ** 2 } },
    { id: 'mini_vulcao', nome: 'Mini Vulcão', tipo: 'tecnica', rank: 'C', pontos: 3, nivel: 8, requisito: 8, requer: ['insetos_de_brasa'],
      custo: J.miniVulcao.custo, recarga: J.miniVulcao.recarga, aguarda: ['debuffs', 'mini_vulcao'],
      regua: { dano: J.miniVulcao.dano, area: true, casas: J.miniVulcao.lado ** 2, efeitos: [queima(J.miniVulcao.queimChance, J.miniVulcao.queimTurnos)] } },
    { id: 'maos_de_lava', nome: 'Mãos de Lava', tipo: 'tecnica', rank: 'B', pontos: 4, nivel: 12, requisito: 12, requer: ['mini_vulcao'],
      custo: J.maosLava.custo, recarga: J.maosLava.recarga, aguarda: ['debuffs'],
      regua: { dano: J.maosLava.dano, efeitos: [{ id: 'imobilizar', duracao: J.maosLava.imobilizaTurnos, chance: 1 }] } },
    { id: 'meteoro_maximo', nome: 'Meteoro Máximo', tipo: 'tecnica', rank: 'A', pontos: 6, nivel: 20, requisito: 18, requer: ['maos_de_lava'],
      custo: J.meteoro.custo, recarga: J.meteoro.recarga, aguarda: ['debuffs', 'mini_vulcao'],
      // exige um Mini Vulcão ativo = preparo (-10%)
      regua: { dano: J.meteoro.dano, area: true, casas: J.meteoro.lado ** 2, preparo: true, efeitos: [queima(J.meteoro.queimChance, J.meteoro.queimTurnos)] } },
    // TOPO PROPOSTO: Domínio de fogo, acerto garantido (inesquivável e imbloqueável), 5x5, uso único, 1 rodada de Sobrecarga depois
    { id: 'montanha_em_chamas', nome: 'Montanha em Chamas', tipo: 'tecnica', rank: 'S', pontos: 10, nivel: 30, requisito: 28, requer: ['meteoro_maximo'],
      custo: J.montanha.custo, recarga: 99, aguarda: ['debuffs'],
      regua: {
        dano: J.montanha.dano, area: true, casas: J.montanha.lado ** 2, final: true, usoUnico: true, inesquivavel: true, imbloqueavel: true,
        efeitos: [queima(J.montanha.queimChance, J.montanha.queimTurnos)],
      } },
  ],
};
