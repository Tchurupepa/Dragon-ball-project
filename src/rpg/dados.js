// Conteúdo do universo (Dragon Ball como tema de fã). Só DADOS: nenhuma regra aqui. Nada de texto ou arte oficial.
export const RARIDADES = ['comum', 'rara', 'epica', 'lendaria', 'mitica'];
export const NOME_RARIDADE = { comum: 'Comum', rara: 'Rara', epica: 'Épica', lendaria: 'Lendária', mitica: 'Mítica' };

/** Os cinco status (o bônus da origem dá o valor inicial). */
export const ATRIBUTOS = {
  forca: 'Força', velocidade: 'Velocidade', vitalidade: 'Vitalidade',
  reserva_ki: 'Reserva de Ki', tecnica: 'Técnica',
};

/** Eixo 1: origem (de onde veio). */
export const ORIGENS = {
  dojo: { nome: 'Lutador de Dojo', emoji: '🥋', raridade: 'comum', peso: 7500, bonus: { tecnica: 1, forca: 1 } },
  soldado: { nome: 'Soldado Galáctico', emoji: '🛰️', raridade: 'rara', peso: 2000, bonus: { velocidade: 2, reserva_ki: 1 } },
  guardiao: { nome: 'Pupilo de um Guardião', emoji: '✨', raridade: 'lendaria', peso: 500, bonus: { tecnica: 2, reserva_ki: 2, vitalidade: 1 } },
};

/** Eixo 2: raça. Cada uma tem a sua árvore de passivas, que culmina numa transformação (src/combat/arvores.js). */
export const RACAS = {
  humano: { nome: 'Humano', emoji: '🧑', raridade: 'comum', peso: 5500, resumo: 'Aprende rápido e gasta o Ki como ninguém.' },
  namekusejin: { nome: 'Namekusejin', emoji: '🐌', raridade: 'rara', peso: 2500, resumo: 'Corpo que se refaz: quem quer vencer precisa derrubar de uma vez.' },
  saiyajin: { nome: 'Saiyajin', emoji: '🐒', raridade: 'epica', peso: 1500, resumo: 'Nascido para lutar; vira lenda quando passa do limite.' },
  arcosiano: { nome: 'Arcosiano', emoji: '❄️', raridade: 'lendaria', peso: 500, resumo: 'Sobrevivente frio, com formas que escondem o verdadeiro poder.' },
};

/**
 * Variantes de cada raça (sorteadas junto com a raça; o peso é relativo dentro da raça). Cada uma tem a sua árvore (src/combat/arvores.js).
 * Quem ficou sem variante (ficha antiga) vale como a de maior peso da raça.
 */
export const VARIANTES = {
  humano: {
    artista_marcial: { nome: 'Artista Marcial', emoji: '🥋', peso: 55, resumo: 'Corpo a corpo: socos, chutes e disciplina.' },
    genio: { nome: 'Gênio', emoji: '🧪', peso: 35, resumo: 'Esquiva e engenhocas: radar, sala de gravidade e fortuna.' },
    tres_olhos: { nome: 'Três Olhos', emoji: '👁️', peso: 10, resumo: 'O Ki em primeiro lugar: mais Ki, menos custo e raios do terceiro olho.' },
  },
  saiyajin: {
    baixa: { nome: 'Classe Baixa', emoji: '🪨', peso: 60, resumo: 'Cresce na dor: quanto menos vida, mais dano.' },
    media: { nome: 'Classe Média', emoji: '⚔️', peso: 30, resumo: 'Mais ganhos de Zenkai e mais facilidade para controlar o Ozaru.' },
    alta: { nome: 'Classe Alta', emoji: '👑', peso: 10, resumo: 'Ganhos enormes de Zenkai e o Ozaru sob controle.' },
  },
  arcosiano: {
    comum: { nome: 'Comum', emoji: '❄️', peso: 65, resumo: 'Disciplina de treino e golpes mortais.' },
    mutante: { nome: 'Mutante', emoji: '🧬', peso: 28, resumo: 'Corpo que se adapta e treina mais.' },
    imperial: { nome: 'Imperial', emoji: '🏛️', peso: 7, resumo: 'O maior bônus de treino e golpes imperiais.' },
  },
  namekusejin: {
    cla_guerreiro: { nome: 'Clã Guerreiro', emoji: '🛡️', peso: 50, resumo: 'Corpo a corpo e regeneração de batalha.' },
    cla_dragao: { nome: 'Clã Dragão', emoji: '🐉', peso: 40, resumo: 'Curas e a melhor regeneração.' },
    demoniaca: { nome: 'Linhagem Demoníaca', emoji: '😈', peso: 10, resumo: 'Corpo a corpo, Ki e regeneração.' },
  },
};
/** Variante efetiva de uma ficha: a gravada ou, se faltar, a de maior peso da raça (null se a raça não tem). */
export function varianteDe(ficha) {
  const v = VARIANTES[ficha?.raca];
  if (!v) return null;
  return v[ficha.variante] ? ficha.variante : Object.entries(v).sort((a, b) => b[1].peso - a[1].peso)[0][0];
}

/** Eixo 3: talento (passiva de nascença, sorteada com pity). Mítica não sai por sorteio. */
export const TALENTOS = {
  determinacao: { nome: 'Determinação', raridade: 'comum', resumo: '+5% de vida máxima.', bonus: { vidaPct: 5 } },
  punhos_firmes: { nome: 'Punhos Firmes', raridade: 'comum', resumo: '+3% de dano.', bonus: { danoPct: 3 } },
  ki_refinado: { nome: 'Ki Refinado', raridade: 'rara', resumo: '−5% no custo de Ki.', bonus: { descontoPct: 5 } },
  instinto_de_caca: { nome: 'Instinto de Caça', raridade: 'rara', resumo: '+1 ponto de chance de Golpe Meteoro.', bonus: { meteoroPp: 1 } },
  genio_marcial: { nome: 'Gênio Marcial', raridade: 'epica', resumo: '+5% de dano.', bonus: { danoPct: 5 } },
  pele_de_aco: { nome: 'Pele de Aço', raridade: 'epica', resumo: '−8% de dano recebido.', bonus: { reducaoPct: 8 } },
  poder_oculto: { nome: 'Poder Oculto', raridade: 'lendaria', resumo: '+10% de vida e +1 casa de movimento.', bonus: { vidaPct: 10, movCasas: 1 } },
};

/** Patentes de poder. `auto`: sobe sozinho pelo nível; as demais exigem aprovação da staff. */
export const GRAUS = [
  { id: 'recruta', nome: 'Recruta', nivelMin: 1, auto: true },
  { id: 'guerreiro', nome: 'Guerreiro', nivelMin: 10, auto: true },
  { id: 'elite', nome: 'Elite', nivelMin: 25, auto: true },
  { id: 'campeao', nome: 'Campeão', nivelMin: 45, auto: false },
  { id: 'lendario', nome: 'Lendário', nivelMin: 70, auto: false },
];
export const nomeDoGrau = (id) => GRAUS.find((g) => g.id === id)?.nome ?? id;
