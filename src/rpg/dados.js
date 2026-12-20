// Conteúdo do universo (Dragon Ball como tema de fã). Só DADOS: nenhuma regra aqui. Nada de texto ou arte oficial.
export const RARIDADES = ['comum', 'rara', 'epica', 'lendaria', 'mitica', 'secreta'];
export const NOME_RARIDADE = { comum: 'Comum', rara: 'Rara', epica: 'Épica', lendaria: 'Lendária', mitica: 'Mítica', secreta: 'Secreta' };

/** Os cinco status. Todo personagem começa com 0 em cada um (não há origem que dê bônus inicial). */
export const ATRIBUTOS = {
  forca: 'Força', velocidade: 'Velocidade', vitalidade: 'Vitalidade',
  reserva_ki: 'Reserva de Ki', tecnica: 'Técnica',
};

/** Raça. Cada uma tem a sua árvore de passivas, que culmina numa transformação (src/combat/arvores.js). */
export const RACAS = {
  humano: { nome: 'Humano', emoji: '🧑', raridade: 'comum', peso: 5500, resumo: 'Aprende rápido e gasta o Ki como ninguém.' },
  namekusejin: { nome: 'Namekusejin', emoji: '🐌', raridade: 'rara', peso: 2500, resumo: 'Corpo que se refaz: quem quer vencer precisa derrubar de uma vez.' },
  saiyajin: { nome: 'Saiyajin', emoji: '🐒', raridade: 'epica', peso: 1500, resumo: 'Nascido para lutar; vira lenda quando passa do limite.' },
  arcosiano: { nome: 'Arcosiano', emoji: '❄️', raridade: 'lendaria', peso: 500, resumo: 'Sobrevivente frio, com formas que escondem o verdadeiro poder.' },
};

/**
 * Variantes de cada raça: três por raça, uma Comum (60%), uma Épica (30%) e uma Lendária (10%). Têm o sorteio próprio na ficha (o giro de raça sorteia uma nova junto).`n * Cada uma tem a sua árvore (src/combat/arvores.js).
 * Quem ficou sem variante (ficha antiga) vale como a de maior peso da raça.
 */
export const VARIANTES = {
  humano: {
    artista_marcial: { nome: 'Artista Marcial', emoji: '🥋', raridade: 'comum', peso: 60, resumo: 'Corpo a corpo: socos, chutes e disciplina.' },
    genio: { nome: 'Gênio', emoji: '🧪', raridade: 'epica', peso: 30, resumo: 'Esquiva e engenhocas: radar, sala de gravidade e fortuna.' },
    tres_olhos: { nome: 'Três Olhos', emoji: '👁️', raridade: 'lendaria', peso: 10, resumo: 'O Ki em primeiro lugar: mais Ki, menos custo e raios do terceiro olho.' },
  },
  saiyajin: {
    baixa: { nome: 'Classe Baixa', emoji: '🪨', raridade: 'comum', peso: 60, resumo: 'Cresce na dor: quanto menos vida, mais dano.' },
    media: { nome: 'Classe Média', emoji: '⚔️', raridade: 'epica', peso: 30, resumo: 'Mais ganhos de Zenkai e mais facilidade para controlar o Ozaru.' },
    alta: { nome: 'Classe Alta', emoji: '👑', raridade: 'lendaria', peso: 10, resumo: 'Ganhos enormes de Zenkai e o Ozaru sob controle.' },
  },
  arcosiano: {
    comum: { nome: 'Comum', emoji: '❄️', raridade: 'comum', peso: 60, resumo: 'Disciplina de treino e golpes mortais.' },
    mutante: { nome: 'Mutante', emoji: '🧬', raridade: 'epica', peso: 30, resumo: 'Corpo que se adapta e treina mais.' },
    imperial: { nome: 'Imperial', emoji: '🏛️', raridade: 'lendaria', peso: 10, resumo: 'O maior bônus de treino e golpes imperiais.' },
  },
  namekusejin: {
    cla_guerreiro: { nome: 'Clã Guerreiro', emoji: '🛡️', raridade: 'comum', peso: 60, resumo: 'Corpo a corpo e regeneração de batalha.' },
    cla_dragao: { nome: 'Clã Dragão', emoji: '🐉', raridade: 'epica', peso: 30, resumo: 'Curas e a melhor regeneração.' },
    demoniaca: { nome: 'Linhagem Demoníaca', emoji: '😈', raridade: 'lendaria', peso: 10, resumo: 'Corpo a corpo, Ki e regeneração.' },
  },
};
/** Variante efetiva de uma ficha: a gravada ou, se faltar, a de maior peso da raça (null se a raça não tem). */
export function varianteDe(ficha) {
  const v = VARIANTES[ficha?.raca];
  if (!v) return null;
  return v[ficha.variante] ? ficha.variante : Object.entries(v).sort((a, b) => b[1].peso - a[1].peso)[0][0];
}

/** Eixo 3: talento (passiva de nascença, sorteada com pity). Seis raridades; os números de chance e de pity moram em balance.js. */
export const TALENTOS = {
  // Comum: um bônus pequeno e limpo
  determinacao: { nome: 'Determinação', raridade: 'comum', resumo: '+5% de vida máxima.', bonus: { vidaPct: 5 } },
  punhos_firmes: { nome: 'Punhos Firmes', raridade: 'comum', resumo: '+6% de dano nos golpes físicos.', bonus: { fisicoPct: 6 } },
  foco_de_ki: { nome: 'Foco de Ki', raridade: 'comum', resumo: '+5% de dano.', bonus: { danoPct: 5 } },
  guarda_de_dojo: { nome: 'Guarda de Dojo', raridade: 'comum', resumo: '−5% de dano recebido.', bonus: { reducaoPct: 5 } },
  respiracao_calma: { nome: 'Respiração Calma', raridade: 'comum', resumo: '+2 de Ki por turno.', bonus: { kiPorTurno: 2 } },
  passos_leves: { nome: 'Passos Leves', raridade: 'comum', resumo: '+4% de esquiva.', bonus: { esquivaPct: 4 } },
  mira_firme: { nome: 'Mira Firme', raridade: 'comum', resumo: '+1 casa de alcance nas técnicas à distância.', bonus: { alcanceBonus: 1 } },
  pulmoes_de_lutador: { nome: 'Pulmões de Lutador', raridade: 'comum', resumo: '+3 de Fôlego por turno.', bonus: { folegoPorTurno: 3 } },
  guarda_firme: { nome: 'Guarda Firme', raridade: 'comum', resumo: '+8% de defesa no bloqueio.', bonus: { defesaBloqueioPct: 8 } },
  mente_serena: { nome: 'Mente Serena', raridade: 'comum', resumo: '+10% de resistência a efeitos (atordoamento).', bonus: { resistenciaPct: 10 } },
  pes_ligeiros: { nome: 'Pés Ligeiros', raridade: 'comum', resumo: '+10% de chance de fuga.', bonus: { fugaPct: 10 } },
  // Rara: utilidade
  muralha_viva: { nome: 'Muralha Viva', raridade: 'rara', resumo: '+15% de defesa no bloqueio e +10% de resistência a efeitos.', bonus: { defesaBloqueioPct: 15, resistenciaPct: 10 } },
  ki_refinado: { nome: 'Ki Refinado', raridade: 'rara', resumo: '−10% no custo de Ki.', bonus: { descontoPct: 10 } },
  instinto_de_caca: { nome: 'Instinto de Caça', raridade: 'rara', resumo: '+2 pontos de chance de Golpe Meteoro.', bonus: { meteoroPp: 2 } },
  furia_contida: { nome: 'Fúria Contida', raridade: 'rara', resumo: '+12% de dano com a vida em 50% ou menos.', bonus: { desesperoPct: 12 } },
  voo_habil: { nome: 'Voo Hábil', raridade: 'rara', resumo: '+1 casa de movimento e +2% de esquiva.', bonus: { movCasas: 1, esquivaPct: 2 } },
  coracao_forte: { nome: 'Coração Forte', raridade: 'rara', resumo: '+8% de vida máxima.', bonus: { vidaPct: 8 } },
  empurrao_firme: { nome: 'Empurrão Firme', raridade: 'rara', resumo: 'Técnicas que empurram ou puxam levam o alvo 1 casa a mais.', bonus: { empurraoBonus: 1 } },
  faro_para_zeni: { nome: 'Faro para Zeni', raridade: 'rara', resumo: '+25% de Zeni ganho (vale quando a economia chegar).', bonus: { dinheiroPct: 25 } },
  treino_incansavel: { nome: 'Treino Incansável', raridade: 'rara', resumo: '+15% de pontos de treino (vale quando os treinos chegarem).', bonus: { treinoPct: 15 } },
  folego_de_ferro: { nome: 'Fôlego de Ferro', raridade: 'rara', resumo: '−10% no custo de Fôlego dos golpes físicos.', bonus: { descontoFolegoPct: 10 } },
  // Épica: bônus forte, ou com preço, ou que muda o jeito de lutar no mapa
  vontade_de_aco: { nome: 'Vontade de Aço', raridade: 'epica', resumo: '+30% de resistência a efeitos, +12% de defesa no bloqueio e +10% de chance de fuga.', bonus: { resistenciaPct: 30, defesaBloqueioPct: 12, fugaPct: 10 } },
  genio_marcial: { nome: 'Gênio Marcial', raridade: 'epica', resumo: '+7% de dano.', bonus: { danoPct: 7 } },
  pele_de_aco: { nome: 'Pele de Aço', raridade: 'epica', resumo: '−8% de dano recebido.', bonus: { reducaoPct: 8 } },
  sangue_de_batalha: { nome: 'Sangue de Batalha', raridade: 'epica', resumo: '+18% de dano com a vida em 50% ou menos e +20% nos ganhos de Zenkai.', bonus: { desesperoPct: 18, zenkaiPct: 20 } },
  alem_dos_limites: { nome: 'Além dos Limites', raridade: 'epica', resumo: '+15% de dano com a vida em 50% ou menos e +2 de vida por turno.', bonus: { desesperoPct: 15, hpPorTurno: 2 } },
  orgulho_teimoso: { nome: 'Orgulho Teimoso', raridade: 'epica', resumo: '+15% de dano, mas −10% de vida máxima.', bonus: { danoPct: 15, vidaPct: -10 } },
  impacto_de_parede: { nome: 'Impacto de Parede', raridade: 'epica', resumo: 'Quem você empurra e bate em obstáculo, borda ou outra criatura leva +40% do golpe, sem poder esquivar.', bonus: { colisaoPct: 40 } },
  explosao_ampla: { nome: 'Explosão Ampla', raridade: 'epica', resumo: 'Técnicas em área atingem 1 casa a mais de raio, mas você causa 8% menos dano.', bonus: { areaBonus: 1, danoPct: -8 } },
  franco_atirador: { nome: 'Franco-Atirador', raridade: 'epica', resumo: '+2 casas de alcance nas técnicas à distância e +4% de dano.', bonus: { alcanceBonus: 2, danoPct: 4 } },
  segundo_folego: { nome: 'Segundo Fôlego', raridade: 'epica', resumo: '+6 de Fôlego por turno e −10% no custo de Fôlego.', bonus: { folegoPorTurno: 6, descontoFolegoPct: 10 } },
  // Lendária: grande bônus, em geral com uma contrapartida
  poder_oculto: { nome: 'Poder Oculto', raridade: 'lendaria', resumo: '+10% de vida e +1 casa de movimento.', bonus: { vidaPct: 10, movCasas: 1 } },
  lutador_puro: { nome: 'Lutador Puro', raridade: 'lendaria', resumo: '+30% de dano físico, +10% de vida e −15% no custo de Fôlego, mas as técnicas de Ki custam 15% mais.', bonus: { fisicoPct: 30, vidaPct: 10, descontoFolegoPct: 15, descontoPct: -15 } },
  mestre_do_ki: { nome: 'Mestre do Ki', raridade: 'lendaria', resumo: '−20% no custo de Ki e +4 de Ki por turno, mas −20% de dano físico e −8% de vida.', bonus: { descontoPct: 20, kiPorTurno: 4, fisicoPct: -20, vidaPct: -8 } },
  genio_do_combate: { nome: 'Gênio do Combate', raridade: 'lendaria', resumo: '+12% de dano, −10% no custo de Ki e +2 de Ki por turno.', bonus: { danoPct: 12, descontoPct: 10, kiPorTurno: 2 } },
  heranca_dupla: { nome: 'Herança Dupla', raridade: 'lendaria', resumo: '+10% de dano, +12% de vida e +5% de esquiva.', bonus: { danoPct: 10, vidaPct: 12, esquivaPct: 5 } },
  rompe_defesas: { nome: 'Rompe-Defesas', raridade: 'lendaria', resumo: 'Seus golpes ignoram 30% da redução de dano do alvo e causam +4% de dano.', bonus: { penetracaoPct: 30, danoPct: 4 } },
  predador_furtivo: { nome: 'Predador Furtivo', raridade: 'lendaria', resumo: 'O primeiro golpe da luta causa +50% de dano, e você ganha +5% de esquiva.', bonus: { abrirLutaPct: 50, esquivaPct: 5 } },
  // Mítica: faz o jogador sentir que tirou a sorte grande
  escolhido_de_shenlong: { nome: 'Escolhido de Shenlong', raridade: 'mitica', resumo: '+12% de dano, +15% de vida e +3 de Ki por turno.', bonus: { danoPct: 12, vidaPct: 15, kiPorTurno: 3 } },
  furia_primal: { nome: 'Fúria Primal', raridade: 'mitica', resumo: '+16% de dano e +25% com a vida em 50% ou menos, mas recebe 8% mais dano.', bonus: { danoPct: 16, desesperoPct: 25, reducaoPct: -8 } },
  instinto_superior: { nome: 'Instinto Superior', raridade: 'mitica', resumo: '+15% de dano, +12% de esquiva, +8% de vida e +1 casa de movimento.', bonus: { danoPct: 15, esquivaPct: 12, vidaPct: 8, movCasas: 1 } },
  espirito_indomavel: { nome: 'Espírito Indomável', raridade: 'mitica', resumo: 'Uma vez por luta, aguenta um golpe fatal com 1 de vida. Também +20% de dano ferido e +10% de vida.', bonus: { ultimoFolego: 1, desesperoPct: 20, vidaPct: 10 } },
  // Secreta: o site mostra só o nome
  vontade_do_dragao: { nome: 'Vontade do Dragão', raridade: 'secreta', resumo: '+15% de dano, +20% de vida, −10% de dano recebido, +5 de Ki por turno e +8% de esquiva.', bonus: { danoPct: 15, vidaPct: 20, reducaoPct: 10, kiPorTurno: 5, esquivaPct: 8 } },
  ki_divino: { nome: 'Ki Divino', raridade: 'secreta', resumo: '+16% de dano, −20% no custo de Ki, +4 de vida por turno e +1 casa de movimento.', bonus: { danoPct: 16, descontoPct: 20, hpPorTurno: 4, movCasas: 1 } },
  rastro_divino: { nome: 'Rastro Divino', raridade: 'secreta', resumo: '+2 casas de alcance, +1 de raio nas áreas, ignora 20% da defesa e o empurrão bate com +30% do golpe.', bonus: { alcanceBonus: 2, areaBonus: 1, penetracaoPct: 20, colisaoPct: 30 } },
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
