// Árvore de técnica HANAMI (Desastre de Plantas). Paga e exige Técnica Inata. Origem exigida: Maldição (ou liberação da staff). Só DADOS por enquanto.
// Números em HANAMI (balance.js). `aguarda`: debuffs (Vulnerável, Atordoar, Imobilizar), terreno (plantas no chão), campo (o "Campo de Flores ativo":
// quanto dura?), origem (Maldição não existe nas origens), staff (liberação).
import { HANAMI as H } from '../balance.js';

const efeito = (id, duracao, chance = 1) => ({ id, duracao, chance });

export const ARVORE_HANAMI = {
  id: 'hanami', nome: 'Hanami (Desastre de Plantas)', stat: 'tecnica_inata', origem: 'maldicao', ouLiberacaoDaStaff: true, totalDeclarado: 32,
  caminhos: {
    galhos: ['semente_da_floresta', 'espeto_de_madeira', 'raizes', 'galhos_prisioneiros', 'floresta_amaldicoada'],
    monstro: ['semente_da_floresta', 'campo_de_flores', 'broto_amaldicoado', 'monstro_de_madeira', 'floresta_amaldicoada'],
    flores: ['semente_da_floresta', 'oferenda_de_flores', 'passagem_de_raizes'],
  },
  nos: [
    { id: 'semente_da_floresta', nome: 'Semente da Floresta', tipo: 'raiz', pontos: 1, nivel: 1, requisito: 1, requer: [], aguarda: ['origem', 'staff', 'terreno'] },
    { id: 'espeto_de_madeira', nome: 'Espeto de Madeira', tipo: 'tecnica', rank: 'D', pontos: 1, nivel: 1, requisito: 2, requer: ['semente_da_floresta'],
      custo: H.espeto.custo, recarga: H.espeto.recarga, regua: { dano: H.espeto.dano } },
    { id: 'campo_de_flores', nome: 'Campo de Flores', tipo: 'tecnica', rank: 'D', pontos: 1, nivel: 1, requisito: 2, requer: ['semente_da_floresta'],
      custo: H.campo.custo, recarga: H.campo.recarga, aguarda: ['debuffs', 'campo'],
      // perde metade do efeito se você estiver abaixo de 50% da vida
      regua: { dano: H.campo.dano, area: true, casas: H.campo.lado ** 2, efeitos: [efeito('vulneravel', H.campo.vulTurnos, H.campo.vulChance)] } },
    { id: 'oferenda_de_flores', nome: 'Oferenda de Flores', tipo: 'passiva', pontos: 3, nivel: 6, requisito: 4, requer: ['semente_da_floresta'], aguarda: ['debuffs', 'campo'],
      bonus: [{ janela: 'cond', eaPorRodada: H.oferenda.eaPorRodadaMax }] }, // +2 EA por golpe em Vulnerável do Campo, máx. 6 por rodada
    { id: 'passagem_de_raizes', nome: 'Passagem de Raízes', tipo: 'passiva', pontos: 2, nivel: 6, requisito: 6, requer: ['oferenda_de_flores'], aguarda: ['terreno'],
      bonus: [{ janela: 'cond', movCasas: H.passagem.movCasas }] }, // em terreno com plantas
    { id: 'raizes', nome: 'Raízes', tipo: 'tecnica', rank: 'C', pontos: 3, nivel: 5, requisito: 5, requer: ['espeto_de_madeira'],
      // escolha ao usar: rápida (alcance 3) ou lenta (alcance 6, o alvo pode esquivar com +20%); o descritor usa o maior alcance
      custo: H.raizes.custo, recarga: H.raizes.recarga, aguarda: ['esquiva'], regua: { dano: H.raizes.dano, alcance: H.raizes.alcanceLenta } },
    { id: 'broto_amaldicoado', nome: 'Broto Amaldiçoado', tipo: 'tecnica', rank: 'C', pontos: 3, nivel: 5, requisito: 5, requer: ['campo_de_flores'],
      custo: H.broto.custo, recarga: H.broto.recarga, aguarda: ['debuffs'],
      regua: { dano: H.broto.dano, efeitos: [efeito('atordoar', H.broto.atordoaTurnos, H.broto.atordoaChance)] } },
    { id: 'monstro_de_madeira', nome: 'Monstro de Madeira', tipo: 'tecnica', rank: 'B', pontos: 4, nivel: 12, requisito: 9, requer: ['broto_amaldicoado'],
      custo: H.monstro.custo, recarga: H.monstro.recarga, regua: { dano: H.monstro.dano } },
    { id: 'galhos_prisioneiros', nome: 'Galhos Prisioneiros', tipo: 'tecnica', rank: 'B', pontos: 4, nivel: 12, requisito: 9, requer: ['raizes'],
      custo: H.galhos.custo, recarga: H.galhos.recarga, aguarda: ['debuffs'],
      regua: { dano: H.galhos.dano, efeitos: [efeito('imobilizar', H.galhos.imobilizaTurnos)] } },
    { id: 'floresta_amaldicoada', nome: 'Floresta Amaldiçoada', tipo: 'tecnica', rank: 'S', pontos: 10, nivel: 30, requisito: 27, requer: ['galhos_prisioneiros', 'monstro_de_madeira'],
      custo: H.floresta.custo, recarga: H.floresta.recarga, aguarda: ['debuffs', 'campo'],
      // topo: exige um Campo de Flores ativo (preparo, -10%); final do estilo com recarga 5
      regua: {
        dano: H.floresta.dano, area: true, casas: H.floresta.lado ** 2, final: true, preparo: true,
        efeitos: [efeito('imobilizar', H.floresta.imobilizaTurnos)],
      } },
  ],
};
