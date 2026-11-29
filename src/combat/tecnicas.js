// Habilidades de combate = DADOS + `executar(ctx)`. Os números vêm de balance.js; o texto de regras é GERADO desses números
// (nunca escreva à mão uma regra que o código já escreve). ctx = { estado, ator, alvo, dano(alvo, bruto, rotulo), log(texto) }.
import { AZUL, KOKUSEN, PUNHO_ENERGIA, STATUS, VERMELHO } from './balance.js';
import { ARVORE_PUNHOS } from './arvores/punhos.js';
import { distancia, empurrar, puxar } from './grid.js';

const temStatus = (p, id) => p.status.some((s) => s.id === id);
const tirarStatus = (p, id) => { p.status = p.status.filter((s) => s.id !== id); };

/**
 * Técnicas EXECUTÁVEIS da árvore Zenin · Punhos Mísseis (teste: `/combate arvore:punhos`). A árvore (src/combat/arvores/punhos.js) é a fonte:
 * custo, recarga, dano e descritor da régua vêm dos nós; aqui só entra o comportamento. Barreira e Enxame (vários alvos) ainda não existem no treino.
 */
const noPunhos = (id) => ARVORE_PUNHOS.nos.find((n) => n.id === id);
const daArvorePunhos = (id, { emoji, cena, alcance, texto, executar }) => {
  const n = noPunhos(id);
  return { id, nome: n.nome, emoji, cena, texto, tipo: 'comum', arvore: 'punhos', custo: n.custo, recarga: n.recarga, alcance, dano: n.regua.dano, nivel: n.nivel, regua: n.regua, executar };
};
const empurra = (estado, ator, alvo, casas, log) => {
  const { movidas, bateu } = empurrar(estado, alvo, ator, casas);
  log(`💨 **${alvo.nome}** é empurrado ${movidas} casa(s)${bateu ? ' e bate em algo' : ''}.`);
};
const PUNHOS_EXECUTAVEIS = {
  soco_acompanhado: daArvorePunhos('soco_acompanhado', {
    emoji: '👊', cena: 'O punho gigante acompanha o soco.', alcance: 1, texto: 'corpo a corpo; empurra o alvo 1 casa',
    executar({ ator, alvo, estado, dano, log }) {
      log(`👊 **${ator.nome}** acerta **${alvo.nome}** com o Soco Acompanhado.`);
      dano(alvo, noPunhos('soco_acompanhado').regua.dano, 'Soco Acompanhado');
      if (alvo.hp > 0) empurra(estado, ator, alvo, noPunhos('soco_acompanhado').regua.empurra, log);
    },
  }),
  rajada_de_punhos: daArvorePunhos('rajada_de_punhos', {
    emoji: '🌠', cena: 'Uma sequência de punhos lançados pelo ar.', alcance: 5, texto: 'empurra o alvo 2 casas',
    executar({ ator, alvo, estado, dano, log }) {
      log(`🌠 **${ator.nome}** lança a Rajada de Punhos em **${alvo.nome}**.`);
      dano(alvo, noPunhos('rajada_de_punhos').regua.dano, 'Rajada de Punhos');
      if (alvo.hp > 0) empurra(estado, ator, alvo, noPunhos('rajada_de_punhos').regua.empurra, log);
    },
  }),
  punho_gigante: daArvorePunhos('punho_gigante', {
    emoji: '✊', cena: 'Um único punho enorme esmaga o alvo.', alcance: 3, texto: 'quebra a Barreira (sem Barreira no treino)',
    executar({ ator, alvo, dano, log }) {
      log(`✊ **${ator.nome}** esmaga **${alvo.nome}** com o Punho Gigante.`);
      dano(alvo, noPunhos('punho_gigante').regua.dano, 'Punho Gigante');
    },
  }),
  chuva_de_punhos: daArvorePunhos('chuva_de_punhos', {
    emoji: '☄️', cena: 'Uma barragem de punhos cai numa área 3x3.', alcance: 6, texto: 'área 3x3 ao redor do alvo; atinge aliados',
    executar({ ator, alvo, estado, dano, log }) {
      log(`☄️ **${ator.nome}** faz chover punhos ao redor de **${alvo.nome}**.`);
      // área 3x3 (raio de 1 casa) centrada no alvo: todos os vivos dentro dela, aliados incluídos (exceto quem lança)
      for (const p of estado.participantes) {
        if (p.id !== ator.id && p.hp > 0 && distancia(p.pos, alvo.pos) <= 1) dano(p, noPunhos('chuva_de_punhos').regua.dano, 'Chuva de Punhos');
      }
    },
  }),
  sete_punhos: daArvorePunhos('sete_punhos', {
    emoji: '🖐️', cena: 'Os sete punhos caem de uma vez sobre um único alvo.', alcance: 5, texto: '1 uso por combate',
    executar({ ator, alvo, dano, log }) {
      log(`🖐️ **${ator.nome}** solta os **Sete Punhos** sobre **${alvo.nome}**!`);
      dano(alvo, noPunhos('sete_punhos').regua.dano, 'Sete Punhos');
    },
  }),
};

export const HABILIDADES = {
  ...PUNHOS_EXECUTAVEIS,
  azul: {
    id: 'azul', nome: 'Azul', emoji: '🔵', cena: 'Uma esfera de energia que dobra o espaço e arrasta tudo para dentro.',
    ...AZUL, tipo: 'comum',
    nivel: 1,
    regua: { dano: AZUL.dano, alcance: AZUL.alcance, puxa: AZUL.puxa, efeitos: [{ id: 'vulneravel', duracao: STATUS.atraido }] }, // Atraído = Vulnerável ao Vermelho
    executar({ ator, alvo, estado, dano, log }) {
      const { movidas } = puxar(estado, alvo, ator, AZUL.puxa);
      log(`🔵 **${ator.nome}** usa **Azul** e puxa **${alvo.nome}** ${movidas} casa(s).`);
      dano(alvo, AZUL.dano, 'Azul');
      if (alvo.hp > 0) {
        tirarStatus(alvo, 'atraido');
        alvo.status.push({ id: 'atraido', turnos: STATUS.atraido });
      }
    },
  },
  vermelho: {
    id: 'vermelho', nome: 'Vermelho', emoji: '🔴', cena: 'Uma esfera de energia reversa que explode para fora, repelindo tudo.',
    ...VERMELHO, tipo: 'comum',
    nivel: 12, // rank B abre no nível 12 (régua)
    regua: { dano: VERMELHO.dano, alcance: VERMELHO.alcance, empurra: VERMELHO.empurra, colisao: true },
    executar({ ator, alvo, estado, dano, log }) {
      const combo = temStatus(alvo, 'atraido');
      let bruto = VERMELHO.dano;
      if (combo) {
        bruto = Math.round(bruto * VERMELHO.comboMult);
        tirarStatus(alvo, 'atraido');
      }
      log(`🔴 **${ator.nome}** usa **Vermelho** em **${alvo.nome}**${combo ? ' (combo com o Azul!)' : ''}.`);
      dano(alvo, bruto, 'Vermelho');
      if (alvo.hp <= 0) return;
      const { movidas, bateu } = empurrar(estado, alvo, ator, VERMELHO.empurra);
      log(`💨 **${alvo.nome}** é lançado ${movidas} casa(s).`);
      if (bateu) {
        log('💥 Impacto!');
        dano(alvo, VERMELHO.impacto, 'Impacto');
      }
    },
  },
  punho_energia: {
    id: 'punho_energia', nome: 'Punho de Energia', emoji: '👊', cena: 'Energia amaldiçoada concentrada nos punhos, a um passo do Kokusen.',
    ...PUNHO_ENERGIA, tipo: 'comum',
    regua: { semDano: true, buffsProprios: 1 },
    executar({ ator, log }) {
      tirarStatus(ator, 'punho');
      ator.status.push({ id: 'punho', turnos: PUNHO_ENERGIA.turnos });
      log(`👊 **${ator.nome}** envolve os punhos em energia amaldiçoada (+${PUNHO_ENERGIA.forcaPct}% de dano físico).`);
    },
  },
};

/** "Efeitos e regras" gerado dos números do balance. */
export function regrasDe(id) {
  const h = HABILIDADES[id];
  if (id === 'punho_energia') {
    return `Ação comum · custo ${h.custo} de EA · recarga ${h.recarga} turnos · ${h.turnos - 1} turnos: ataque básico +${h.forcaPct}% de dano. `
      + `Kokusen: dano x${KOKUSEN.mult}; por ${KOKUSEN.turnos - 1} turnos recupera ${KOKUSEN.eaPct}% de EA por turno, +${KOKUSEN.chanceBonus}% de chance de Kokusen (cai ${KOKUSEN.chanceDecai} a cada Kokusen acertado) e +${KOKUSEN.danoPct}% de dano.`;
  }
  if (h.arvore === 'punhos') {
    return `Ação comum · custo ${h.custo} de EA · alcance ${h.alcance} · ${h.recarga >= 99 ? '1 uso por combate' : `recarga ${h.recarga} turnos`} · dano ${h.dano} · ${h.texto}.`;
  }
  const base = `Ação comum · custo ${h.custo} de EA · alcance ${h.alcance} · recarga ${h.recarga} turnos · dano ${h.dano}`;
  if (id === 'azul') return `${base} · puxa o alvo até ${h.puxa} casas e o deixa Atraído (${STATUS.atraido} turnos).`;
  return `${base} · empurra o alvo até ${h.empurra} casas; impacto de +${h.impacto} ao bater; dano x${h.comboMult} contra Atraído.`;
}

/** Técnica inata (id de src/rpg/dados.js) → habilidades de combate que ela libera. */
export const HABILIDADES_DA_TECNICA = { infinito_lunar: ['azul', 'vermelho'] };
/** Árvores de TESTE (`/combate arvore:...`): habilidades e passivas liberadas, sem exigir requisitos. */
export const ARVORES_DE_TESTE = {
  punhos: {
    nome: 'Zenin · Punhos Mísseis',
    habilidades: Object.keys(PUNHOS_EXECUTAVEIS),
    passivas: ['corpo_macico', 'temperamento_explosivo'], // Corpo Maciço: +10% de vida; Temperamento Explosivo: ver motor.js
  },
};
export const habilidadesDe = (tecnicaId) => HABILIDADES_DA_TECNICA[tecnicaId] ?? [];
