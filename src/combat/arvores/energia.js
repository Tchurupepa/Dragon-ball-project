// Árvore ENERGIA AMALDIÇOADA (base, aberta a todos). Paga e exige Reserva CE (o dono chama de "Energia"). Só DADOS por enquanto. Números em ENERGIA (balance.js).
// Ramos: depois do Bloqueio, abrem o Controle (Reforço) e o Output (dano). `grupo`: bônus que se SUBSTITUEM (vale o maior, nunca somam).
// `aguarda`: reserva (a roleta do Despertar e o pool variável), evento_kokusen ("ter acertado um Kokusen antes"), kokusen_zona (o x2,5 e o efeito de Zona),
// reacao, esquiva, maldicoes (atacar maldições exige o Reforço).
import { ENERGIA as E } from '../balance.js';

export const ARVORE_ENERGIA = {
  id: 'energia', nome: 'Energia Amaldiçoada', stat: 'reserva_ce', base: true, precoPassiva: 'faixa',
  caminhos: {
    base: ['despertar_de_energia', 'reforco_de_energia_1', 'bloqueio_de_energia_1'],
    controle: ['bloqueio_de_energia_1', 'controle_de_energia_1', 'controle_de_energia_2', 'reforco_de_energia_2', 'faiscas_negras_1', 'faiscas_negras_2', 'controle_perfeito'],
    output: ['bloqueio_de_energia_1', 'canalizacao_amaldicoada', 'explosao_de_energia', 'marco_de_energia_amaldicoada', 'output_amaldicoado_alto', 'golpe_amaldicoado', 'output_amaldicoado_perfeito'],
  },
  nos: [
    { id: 'despertar_de_energia', nome: 'Despertar de Energia', tipo: 'raiz', pontos: 1, nivel: 1, requisito: 1, requer: [], aguarda: ['reserva'] },
    { id: 'reforco_de_energia_1', nome: 'Reforço de Energia I', tipo: 'buff', rank: 'D', pontos: 1, nivel: 1, requisito: 2, requer: ['despertar_de_energia'],
      custo: E.reforco1.custo, recarga: 0, aguarda: ['maldicoes'],
      // ação bônus; 5 para ativar e 2 por turno para manter (modo com manutenção); +5% de dano físico; permite atacar maldições
      regua: { semDano: true, acao: 'bonus', manutencao: E.reforco1.manutencao },
      bonus: [{ janela: 'cond', danoFisicoPct: E.reforco1.danoFisicoPct, grupo: 'reforco' }] },
    { id: 'bloqueio_de_energia_1', nome: 'Bloqueio de Energia I', tipo: 'buff', rank: 'D', pontos: 2, nivel: 3, requisito: 4, requer: ['reforco_de_energia_1'],
      custo: E.bloqueio.custo, recarga: E.bloqueio.recarga, aguarda: ['reacao'],
      regua: { semDano: true, acao: 'reacao' } }, // bloqueia 60% do dano recebido
    { id: 'controle_de_energia_1', nome: 'Controle de Energia I', tipo: 'passiva', pontos: 2, nivel: 8, requisito: 6, requer: ['bloqueio_de_energia_1'] },
    { id: 'controle_de_energia_2', nome: 'Controle de Energia II', tipo: 'passiva', pontos: 2, nivel: 10, requisito: 8, requer: ['controle_de_energia_1'] },
    { id: 'reforco_de_energia_2', nome: 'Reforço de Energia II', tipo: 'buff', rank: 'B', pontos: 4, nivel: 15, requisito: 16, requer: ['controle_de_energia_2'],
      custo: E.reforco2.custo, recarga: 0, aguarda: ['maldicoes', 'kokusen_zona'],
      regua: { semDano: true, acao: 'bonus', manutencao: E.reforco2.manutencao },
      bonus: [{ janela: 'cond', danoFisicoPct: E.reforco2.danoFisicoPct, grupo: 'reforco' }, { janela: 'cond', kokusenPp: E.reforco2.kokusenPct }] },
    { id: 'faiscas_negras_1', nome: 'Faíscas Negras I', tipo: 'passiva', pontos: 4, nivel: 17, requisito: 20, requer: ['reforco_de_energia_2'], aguarda: ['kokusen_zona'],
      bonus: [{ janela: 'perm', kokusenPp: E.faiscas1.kokusenPct - E.reforco2.kokusenPct }] }, // a chance sobe de 1% para 5%
    { id: 'faiscas_negras_2', nome: 'Faíscas Negras II', tipo: 'passiva', pontos: 4, nivel: 20, requisito: 24, requer: ['faiscas_negras_1'], aguarda: ['evento_kokusen', 'kokusen_zona'],
      exigeEvento: 'kokusen', bonus: [{ janela: 'perm', descontoPct: E.faiscas2.descontoPct, kokusenPp: E.faiscas2.kokusenPp }] },
    { id: 'controle_perfeito', nome: 'Controle Perfeito', tipo: 'passiva', pontos: 6, nivel: 25, requisito: 30, requer: ['faiscas_negras_2'], aguarda: ['evento_kokusen', 'maldicoes'],
      exigeEvento: 'kokusen', bonus: [{ janela: 'perm', danoFisicoPct: E.controlePerfeito.danoFisicoPct }] }, // substitui o Reforço II como passiva de custo 0
    { id: 'canalizacao_amaldicoada', nome: 'Canalização Amaldiçoada', tipo: 'passiva', pontos: 2, nivel: 8, requisito: 6, requer: ['bloqueio_de_energia_1'],
      bonus: [{ janela: 'perm', danoPct: E.canalizacao.danoPct, grupo: 'output', camada: 'base' }] },
    { id: 'explosao_de_energia', nome: 'Explosão de Energia', tipo: 'tecnica', rank: 'D', pontos: 2, nivel: 10, requisito: 8, requer: ['canalizacao_amaldicoada'],
      custo: E.explosao.custo, recarga: E.explosao.recarga,
      // ação bônus; dano "baixo" amaldiçoado em quem está adjacente (3x3 ao redor de você), empurra 2 casas
      regua: { dano: E.explosao.dano, area: true, casas: 9, empurra: E.explosao.empurra, acao: 'bonus' } },
    { id: 'marco_de_energia_amaldicoada', nome: 'Marco de Energia Amaldiçoada', tipo: 'passiva', pontos: 2, nivel: 15, requisito: 16, requer: ['explosao_de_energia'], aguarda: ['esquiva'],
      bonus: [{ janela: 'perm', esquivaPp: E.marco.esquivaPp }] },
    { id: 'output_amaldicoado_alto', nome: 'Output Amaldiçoado Alto', tipo: 'passiva', pontos: 4, nivel: 25, requisito: 20, requer: ['marco_de_energia_amaldicoada'],
      bonus: [{ janela: 'perm', danoPct: E.outputAlto.danoPct, grupo: 'output', camada: 'base' }] },
    { id: 'golpe_amaldicoado', nome: 'Golpe Amaldiçoado', tipo: 'tecnica', rank: 'B', pontos: 4, nivel: 30, requisito: 24, requer: ['output_amaldicoado_alto'],
      custo: E.golpe.custo, recarga: 0,
      // ação comum, punhos ou arma, dano "médio" amaldiçoado, empurra 1 casa
      regua: { dano: E.golpe.dano, empurra: E.golpe.empurra } },
    { id: 'output_amaldicoado_perfeito', nome: 'Output Amaldiçoado Perfeito', tipo: 'passiva', pontos: 6, nivel: 40, requisito: 30, requer: ['golpe_amaldicoado'], aguarda: ['evento_kokusen'],
      exigeEvento: 'kokusen', bonus: [{ janela: 'perm', danoPct: E.outputPerfeito.danoPct, grupo: 'output', camada: 'base' }] },
  ],
};

