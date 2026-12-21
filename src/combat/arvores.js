// As árvores: fonte ÚNICA para o site, o combate e a régua. Cada nó descreve o EFEITO; custo, rank, pontos e requisito saem da régua.
// Tipos: raiz | passiva (bonus) | tecnica (dano, alcance, recarga, empurra, puxa, area, unico) | forma (transformação: custo, turnos, bonus)
//        | cura (curaPct da vida máxima, custo, recarga; o rank vem escrito).
import { RACAS } from '../rpg/dados.js';
import { ZENKAI } from '../rpg/balance.js';
import { REGUA } from './balance.js';
import { custoSugerido, rankDe } from './regua.js';

const raiz = (id, nome) => ({ id, nome, tipo: 'raiz', nivel: 1, requer: [] });
const passiva = (id, nome, nivel, requer, bonus) => ({ id, nome, tipo: 'passiva', nivel, requer, bonus });
const tecnica = (id, nome, emoji, nivel, requer, efeito) => ({ id, nome, emoji, tipo: 'tecnica', nivel, requer, alcance: 1, recarga: 0, ...efeito });
const forma = (id, nome, emoji, nivel, requer, custo, turnos, bonus) => ({ id, nome, emoji, tipo: 'forma', nivel, requer, custo, turnos, recarga: 99, bonus });

const cura = (id, nome, emoji, nivel, requer, rank, custo, curaPct, recarga) => ({ id, nome, emoji, tipo: 'cura', nivel, requer, rank, custo, curaPct, recarga });
/** Reação: quando um golpe vai atingir o dono, o combate PERGUNTA; se ele aceitar (gasta Ki, tem recarga), evita aquele golpe inteiro. */
const reacao = (id, nome, emoji, nivel, requer, rank, custo, recarga) => ({ id, nome, emoji, tipo: 'reacao', nivel, requer, rank, custo, recarga });
/** Sentir o Ki: ação que lê o Ki (em %) de até `alvos` inimigos e dá `bonus` por `turnos`. Não exige linha de visão. */
const sentir = (id, nome, emoji, nivel, requer, rank, custo, recarga, alvos, turnos, bonus) => ({ id, nome, emoji, tipo: 'sentir', nivel, requer, rank, custo, recarga, alvos, turnos, bonus });
/** Chave: não faz nada no combate; ter o ensinamento libera a árvore `desbloqueia` no site. */
const chave = (id, nome, emoji, nivel, requer, rank, desbloqueia) => ({ id, nome, emoji, tipo: 'chave', nivel, requer, rank, desbloqueia });
/** Doar Ki: dá `pct`% do Ki MÁXIMO do dono a um aliado. 1 uso por luta, ação comum. */
const doar = (id, nome, emoji, nivel, requer, rank, pct) => ({ id, nome, emoji, tipo: 'doar', nivel, requer, rank, pct, custo: 0, recarga: 99 });
/** Carregar Ki: ação comum que recupera `ki` de Ki, com recarga. */
const carregar = (id, nome, emoji, nivel, requer, rank, ki, recarga) => ({ id, nome, emoji, tipo: 'carregar', nivel, requer, rank, ki, custo: 0, recarga });
/** Elevar Ki: bônus por `turnos`, SOMA com qualquer transformação, 1 uso por luta e não gasta a ação comum. */
const elevar = (id, nome, emoji, nivel, requer, rank, custo, turnos, bonus) => ({ id, nome, emoji, tipo: 'elevar', nivel, requer, rank, custo, turnos, bonus, recarga: 99 });
/** Criação fora de luta (Gênio): não faz nada no combate; vale para a oficina/economia, que ainda não existem. */
const criacao = (id, nome, emoji, nivel, requer, rank, efeito, extra = {}) => ({ id, nome, emoji, tipo: 'criacao', nivel, requer, rank, efeito, ...extra });
/** Troca o rank de um nó (e junta campos extras). */
const rk = (rank, no, extra = {}) => ({ ...no, rank, ...extra });
/** Texto de ambientação do nó (aparece no site). */
const com = (descricao, no) => ({ ...no, descricao });

/** Completa custo, rank, pontos e requisito (= soma dos pontos do caminho até o nó). */
function arvore(meta, nos) {
  const prontos = nos.map((n) => {
    const x = { ...n };
    if (x.tipo === 'tecnica') { x.custo = custoSugerido(x); x.rank = rankDe(x.dano, x.area); if (x.unico) x.recarga = 99; }
    if (x.tipo === 'forma') x.rank = x.rank ?? 'S'; // formas são S, a menos que o nó diga outro rank (Ozaru, formas do Freeza, etc.)
    x.pontos = REGUA.pontos[x.tipo === 'raiz' || x.tipo === 'passiva' ? x.tipo : x.rank];
    return x;
  });
  const porId = Object.fromEntries(prontos.map((n) => [n.id, n]));
  const caminho = (n, v = new Set()) => { v.add(n.id); n.requer.forEach((p) => caminho(porId[p], v)); return v; };
  for (const n of prontos) n.requisito = [...caminho(n)].reduce((s, id) => s + porId[id].pontos, 0);
  return { ...meta, nos: prontos };
}

const ARVORES_BASE = [
  arvore({ id: 'ki_control', nome: 'Ki Control' }, [
    com('Só abre para quem recebeu o ensinamento Ki Control de Karin, Mr. Popo ou Kami-sama.', raiz('despertar_do_ki', 'Despertar do Ki')),
    sentir('sentir_ki', 'Sentir o Ki', '🔎', 5, ['despertar_do_ki'], 'C', 15, 3, 2, 3, { esquivaPct: 10 }),
    com('Voar com o próprio Ki: mais movimento e mais esquiva.', passiva('voar', 'Voar', 8, ['sentir_ki'], { movCasas: 1, esquivaPct: 5 })),
    com('Entrega uma parte do seu Ki máximo a um aliado. Uma vez por luta; gasta a ação comum. (Ainda não há aliados nas lutas.)',
      doar('doar_ki', 'Doar Ki', '🤲', 8, ['sentir_ki'], 'B', 30)),
    com('Concentra o Ki com calma: recupera mais que Concentrar Ki, mas precisa de recarga. Gasta a ação comum.',
      carregar('carregar_ki', 'Carregar Ki', '🔋', 12, ['voar', 'doar_ki'], 'C', 40, 2)),
    com('Eleva o Ki por 2 turnos e soma com qualquer transformação. Uma vez por luta; não gasta a ação comum.',
      elevar('elevar_ki', 'Elevar Ki', '🔥', 20, ['carregar_ki'], 'A', 25, 2, { danoPct: 10 })),
  ]),
  arvore({ id: 'tartaruga', nome: 'Mestre Kame · Escola da Tartaruga' }, [
    com('O velho eremita da ilha: casco nas costas, óculos escuros e o segredo de uma onda que cabe em duas mãos.', raiz('ensinamentos_da_tartaruga', 'Ensinamentos do Mestre Kame')),
    tecnica('jan_ken', 'Punho Jan-Ken', '✊', 1, ['ensinamentos_da_tartaruga'], { dano: 14, fisico: true }),
    com('Carregar o casco de treino por meses endurece o punho: golpes físicos batem mais forte.', passiva('punhos_da_tartaruga', 'Punhos da Tartaruga', 3, ['jan_ken'], { fisicoPct: 10 })),
    tecnica('chute_giratorio', 'Chute Giratório', '🦶', 8, ['punhos_da_tartaruga'], { dano: 20, empurra: 1, recarga: 1, fisico: true, atordoaPct: 25 }),
    com('O peso do casco vira força nas pernas e nos braços: golpes físicos mais fortes e um primeiro passo mais rápido que o do inimigo.', passiva('peso_do_casco', 'Peso do Casco', 8, ['chute_giratorio'], { fisicoPct: 10, iniciativa: 4 })),
    com('A técnica que Mestre Kame ensina e que ninguém mais fez igual: toda a escola caminha até aqui. É o fim da árvore, e não tem outra versão dela.', tecnica('kamehameha', 'Kamehameha', '🌊', 20, ['peso_do_casco'], { dano: 36, alcance: 6, recarga: 3 })),
  ]),
  arvore({ id: 'karin', nome: 'Mestre Karin · Torre Sagrada' }, [
    com('O gato que mora no alto da torre: quem chega até ele aprende a ouvir o Ki e a não estar mais onde o golpe cai.', raiz('subida_da_torre', 'Subida da Torre de Karin')),
    passiva('reflexos_felinos', 'Reflexos Felinos', 3, ['subida_da_torre'], { esquivaPct: 5 }),
    com('Karin ensina a sentir e controlar o Ki. Isso libera a árvore Ki Control (Sentir o Ki, Voar, Doar Ki, Carregar Ki e Elevar Ki).',
      chave('ki_control_karin', 'Ki Control', '🔓', 5, ['subida_da_torre'], 'C', 'ki_control')),
    com('Reação: quando um golpe vai te atingir, o jogo pergunta e VOCÊ escolhe usar. Gasta Ki e evita aquele golpe inteiro. Não é esquiva automática.',
      reacao('zanzoken', 'Zanzoken', '💨', 8, ['ki_control_karin', 'reflexos_felinos'], 'B', 20, 3)),
    passiva('passos_do_gato', 'Passos do Gato', 12, ['zanzoken'], { esquivaPct: 5 }),
  ]),
  arvore({ id: 'popo', nome: 'Mr. Popo · Templo Sagrado' }, [
    com('O gênio que serve o Guardião há séculos. Gentil, paciente e muito mais forte do que o sorriso deixa ver.', raiz('servo_do_templo', 'Servo do Templo Sagrado')),
    passiva('tapete_voador', 'Tapete Voador', 3, ['servo_do_templo'], { movCasas: 1 }),
    passiva('paciencia_do_genio', 'Paciência do Gênio', 3, ['servo_do_templo'], { kiPorTurno: 3 }),
    com('Do arco inédito do anime (Garlic Jr.): Popo despeja a Água Divina e a chuva explode em volta do alvo.', tecnica('chuva_de_agua_divina', 'Chuva de Água Divina', '🌧️', 8, ['tapete_voador'], { dano: 24, alcance: 4, area: true, recarga: 2 })),
    com('Popo também ensina o Ki Control: libera a árvore Ki Control.', chave('ki_control_popo', 'Ki Control', '🔓', 5, ['servo_do_templo'], 'C', 'ki_control')),
    com('Um chá do Templo que fecha feridas.', cura('bencao_de_popo', 'Chá de Popo', '🫖', 8, ['paciencia_do_genio'], 'C', 35, 30, 3)),
    passiva('resistencia_do_genio', 'Resistência do Gênio', 12, ['bencao_de_popo'], { vidaPct: 5 }),
    com('Do arco inédito do anime: o golpe vem do Reino dos Sábios, onde Popo e Kami foram parar.', tecnica('pancada_do_reino_sabio', 'Pancada do Reino dos Sábios', '🌀', 12, ['chuva_de_agua_divina'], { dano: 32, alcance: 5, recarga: 3 })),
    com('Popo abre o poder adormecido de quem treina com ele: dano, resistência e Ki em alta por 3 turnos.',
      forma('despertar_de_potencial', 'Despertar de Potencial', '🌅', 20, ['pancada_do_reino_sabio', 'resistencia_do_genio', 'ki_control_popo'], 35, 3, { danoPct: 25, reducaoPct: 10, kiPorTurno: 4 })),
  ]),
  arvore({ id: 'kami_sama', nome: 'Kami-sama · Guardião da Terra' }, [
    com('O Guardião da Terra: sabedoria de séculos e o poder de quem zela por um planeta inteiro.', raiz('guardiao_da_terra', 'Guardião da Terra')),
    passiva('sabedoria_divina', 'Sabedoria Divina', 3, ['guardiao_da_terra'], { descontoPct: 5 }),
    passiva('aura_do_guardiao', 'Aura do Guardião', 3, ['guardiao_da_terra'], { vidaPct: 10 }),
    com('Do arco inédito do anime (Garlic Jr.): os espíritos dos antigos Guardiões respondem ao chamado de Kami.', tecnica('eco_dos_antigos_deuses', 'Eco dos Antigos Deuses', '👻', 8, ['sabedoria_divina'], { dano: 26, alcance: 5, recarga: 2 })),
    com('Kami-sama também ensina o Ki Control: libera a árvore Ki Control.', chave('ki_control_kami', 'Ki Control', '🔓', 5, ['guardiao_da_terra'], 'C', 'ki_control')),
    com('Uma bênção que renova o corpo: a melhor cura das escolas.', cura('bencao_do_guardiao', 'Bênção do Guardião', '✨', 8, ['aura_do_guardiao'], 'B', 30, 35, 3)),
    com('Quem vigia a Terra enxerga o golpe antes dele sair: esquiva e mais chance de Golpe Meteoro.', passiva('olhar_do_guardiao', 'Olhar do Guardião', 12, ['bencao_do_guardiao'], { esquivaPct: 8, meteoroPp: 3 })),
    com('Do arco inédito do anime: os antigos Guardiões julgam o inimigo todos de uma vez.', tecnica('julgamento_dos_espiritos', 'Julgamento dos Espíritos', '☀️', 15, ['eco_dos_antigos_deuses'], { dano: 32, alcance: 4, area: true, recarga: 3 })),
    com('Kami-sama e o seu outro eu se tornam um: dano, resistência e regeneração por 3 turnos. Só quem tem sangue namekusejin consegue.',
      { ...forma('fusao_divina', 'Fusão Divina', '🟢', 20, ['julgamento_dos_espiritos', 'olhar_do_guardiao', 'ki_control_kami'], 35, 3, { danoPct: 30, reducaoPct: 15, hpPorTurno: 4 }), raca: 'namekusejin' }),
  ]),
  arvore({ id: 'garca', nome: 'Escola da Garça' }, [
    raiz('disciplina_da_garca', 'Disciplina da Garça'),
    tecnica('dodonpa', 'Dodonpa', '👉', 1, ['disciplina_da_garca'], { dano: 15, alcance: 4, recarga: 1 }),
    passiva('respiracao_da_garca', 'Respiração da Garça', 5, ['disciplina_da_garca'], { kiPorTurno: 2 }),
    tecnica('kienzan', 'Disco Cortante (Kienzan)', '🥏', 8, ['dodonpa'], { dano: 24, alcance: 4, recarga: 2 }),
    tecnica('kikoho', 'Kikoho', '🔺', 20, ['kienzan', 'respiracao_da_garca'], { dano: 36, alcance: 3, area: true, unico: true }),
  ]),
  arvore({ id: 'humano', nome: 'Linhagem Humana', raca: 'humano' }, [
    raiz('espirito_humano', 'Espírito Humano'),
    passiva('treino_duro', 'Treino Duro', 3, ['espirito_humano'], { vidaPct: 10 }),
    passiva('mente_focada', 'Mente Focada', 3, ['espirito_humano'], { descontoPct: 5 }),
    passiva('golpe_preciso', 'Golpe Preciso', 8, ['treino_duro'], { meteoroPp: 2 }),
    passiva('folego_de_monge', 'Fôlego de Monge', 8, ['mente_focada'], { kiPorTurno: 2 }),
    forma('potencial_liberado', 'Potencial Liberado', '🌟', 20, ['golpe_preciso', 'folego_de_monge'], 30, 3, { danoPct: 30 }),
  ]),
  arvore({ id: 'saiyajin', nome: 'Linhagem Saiyajin', raca: 'saiyajin' }, [
    raiz('cauda_saiyajin', 'Cauda Saiyajin'),
    passiva('sangue_guerreiro', 'Sangue Guerreiro', 3, ['cauda_saiyajin'], { danoPct: 5 }),
    passiva('corpo_de_batalha', 'Corpo de Batalha', 3, ['cauda_saiyajin'], { vidaPct: 10 }),
    passiva('instinto_de_luta', 'Instinto de Luta', 8, ['sangue_guerreiro'], { meteoroPp: 2 }),
    {
      ...passiva('zenkai', 'Zenkai', 8, ['corpo_de_batalha'], {}),
      descricao: 'O corpo saiyajin não esquece uma surra: quem escapa por um fio volta mais forte.',
      efeito: `depois de um PvP, se terminar com menos de ${ZENKAI.vidaAbaixoPct}% de vida, ganha ${ZENKAI.fracaoDoTreino * 100}% dos pontos de um treino · 1 vez a cada ${ZENKAI.recargaMs / 86400000} dias · aguarda PvP e treinos`,
    },
    com('A lua cheia desperta o macaco gigante: muito dano e resistência, mas a cada turno há risco de perder o controle e ficar sem agir. As variantes Classe Média e Alta controlam melhor.',
      rk('A', forma('ozaru', 'Ozaru', '🦍', 20, ['instinto_de_luta', 'zenkai'], 30, 3, { danoPct: 25, reducaoPct: 10 }), { descontrole: 60 })),
  ]),
  arvore({ id: 'namekusejin', nome: 'Linhagem Namekusejin', raca: 'namekusejin' }, [
    raiz('sangue_de_namek', 'Sangue de Namek'),
    passiva('celulas_vivas', 'Células Vivas', 3, ['sangue_de_namek'], { hpPorTurno: 3 }),
    passiva('corpo_elastico', 'Corpo Elástico', 3, ['sangue_de_namek'], { vidaPct: 10 }),
    cura('regeneracao_namekusejin', 'Regeneração Namekusejin', '💚', 8, ['celulas_vivas'], 'C', 30, 30, 3),
    tecnica('bracos_esticados', 'Braços Esticados', '🫲', 8, ['corpo_elastico'], { dano: 14, alcance: 3, puxa: 2, recarga: 1, fisico: true }),
    tecnica('makankosappo', 'Makankosappo', '🌀', 15, ['bracos_esticados'], { dano: 30, alcance: 6, recarga: 3 }),
    forma('regeneracao_perfeita', 'Regeneração Perfeita', '🟩', 20, ['regeneracao_namekusejin', 'makankosappo'], 30, 3, { hpPorTurno: 5, reducaoPct: 10 }),
  ]),
  arvore({ id: 'arcosiano', nome: 'Linhagem Arcosiana', raca: 'arcosiano' }, [
    raiz('linhagem_fria', 'Linhagem Fria'),
    passiva('corpo_sobrevivente', 'Corpo Sobrevivente', 3, ['linhagem_fria'], { vidaPct: 10 }),
    tecnica('telecinese', 'Telecinese', '🫳', 3, ['linhagem_fria'], { dano: 12, alcance: 5, empurra: 1, recarga: 1 }),
    passiva('cauda_chicote', 'Cauda Chicote', 8, ['corpo_sobrevivente'], { danoPct: 5 }),
    passiva('calma_gelida', 'Calma Gélida', 8, ['telecinese'], { descontoPct: 5 }),
    forma('forma_final', 'Forma Final', '🟣', 20, ['cauda_chicote', 'calma_gelida'], 35, 3, { danoPct: 30, movCasas: 1 }),
  ]),

  // ================= VARIANTES (uma árvore por variante; só a variante sorteada na ficha compra) =================
  // ---- Humano ----
  arvore({ id: 'humano_tres_olhos', nome: 'Humano · Três Olhos', raca: 'humano', variante: 'tres_olhos' }, [
    com('O terceiro olho enxerga o Ki: foco total em energia.', raiz('terceiro_olho', 'Terceiro Olho')),
    passiva('visao_do_ki', 'Visão do Ki', 3, ['terceiro_olho'], { kiPorTurno: 2 }),
    passiva('mente_clara', 'Mente Clara', 3, ['terceiro_olho'], { descontoPct: 5 }),
    tecnica('tri_beam', 'Tri-Beam', '🔺', 8, ['visao_do_ki'], { dano: 26, alcance: 5, recarga: 2 }),
    passiva('foco_total', 'Foco Total', 12, ['mente_clara'], { descontoPct: 5, kiPorTurno: 2 }),
    tecnica('neo_tri_beam', 'Neo Tri-Beam', '🔻', 15, ['tri_beam', 'foco_total'], { dano: 34, alcance: 6, recarga: 3 }),
  ]),
  arvore({ id: 'humano_genio', nome: 'Humano · Gênio', raca: 'humano', variante: 'genio' }, [
    com('A mente mais brilhante da Terra: começa consertando coisas e termina criando o que só os deuses criam. Foco fora de luta, com um pouco de esquiva.', raiz('mente_brilhante', 'Mente Brilhante')),
    passiva('reflexos_de_inventor', 'Reflexos de Inventor', 3, ['mente_brilhante'], { esquivaPct: 5 }),
    criacao('reparos_terrestres', 'Reparos Terrestres', '🔧', 3, ['mente_brilhante'], 'D', 'conserta objetos do planeta Terra (só da Terra)'),
    criacao('radar_temporal', 'Radar do Dragão Temporário', '📡', 5, ['reparos_terrestres'], 'C', 'cria um Radar do Dragão que funciona por 4 dias', { cria: 'radar_temporal' }),
    criacao('poder_monetario', 'Poder Monetário', '💰', 5, ['mente_brilhante'], 'C', 'a fortuna de uma grande empresa: ganha mais dinheiro', { bonus: { dinheiroPct: 25 } }),
    criacao('sala_gravidade_100x', 'Sala de Gravidade 100x', '🪐', 8, ['radar_temporal'], 'B', 'cria uma sala de gravidade de até 100x', { cria: 'sala_gravidade', gravidadeMax: 100 }),
    passiva('gadgets_de_fuga', 'Gadgets de Fuga', 8, ['reflexos_de_inventor'], { esquivaPct: 5 }),
    criacao('linha_de_montagem', 'Linha de Montagem', '🏭', 12, ['sala_gravidade_100x', 'poder_monetario'], 'C', 'criações mais rápidas e com menos material', { bonus: { tempoCriacaoPct: 25, materiaisPct: 25 } }),
    criacao('engenharia_avancada', 'Engenharia Avançada', '⚙️', 16, ['linha_de_montagem'], 'B', 'mais um passo em tempo e material', { bonus: { tempoCriacaoPct: 25, materiaisPct: 25 } }),
    com('Uma criação digna dos deuses: escolhe fazer UM Radar do Dragão permanente OU uma sala de gravidade de até 750x.',
      criacao('criacao_dos_deuses', 'Criação dos Deuses', '🌟', 20, ['engenharia_avancada', 'gadgets_de_fuga'], 'S',
        'escolhe criar: Radar do Dragão permanente ou sala de gravidade de até 750x', { escolha: ['radar_permanente', 'sala_gravidade_750x'] })),
  ]),
  arvore({ id: 'humano_artista_marcial', nome: 'Humano · Artista Marcial', raca: 'humano', variante: 'artista_marcial' }, [
    com('Anos de disciplina: o corpo é a arma.', raiz('disciplina_marcial', 'Disciplina Marcial')),
    passiva('punhos_de_aco', 'Punhos de Aço', 3, ['disciplina_marcial'], { fisicoPct: 10 }),
    passiva('guarda_firme', 'Guarda Firme', 3, ['disciplina_marcial'], { reducaoPct: 5 }),
    tecnica('combo_de_socos', 'Combo de Socos', '👊', 5, ['punhos_de_aco'], { dano: 16, fisico: true }),
    tecnica('voadora', 'Voadora', '🦶', 8, ['guarda_firme'], { dano: 22, fisico: true, empurra: 1, recarga: 1 }),
    passiva('mestre_do_corpo_a_corpo', 'Mestre do Corpo a Corpo', 12, ['combo_de_socos'], { fisicoPct: 10, danoPct: 3 }),
    tecnica('rajada_de_chutes', 'Rajada de Chutes', '🌪️', 15, ['voadora', 'mestre_do_corpo_a_corpo'], { dano: 30, fisico: true, recarga: 3 }),
  ]),

  // ---- Saiyajin ----
  arvore({ id: 'saiyajin_baixa', nome: 'Saiyajin · Classe Baixa', raca: 'saiyajin', variante: 'baixa' }, [
    com('Subestimado desde o berço: quanto mais machucado, mais perigoso.', raiz('sangue_de_classe_baixa', 'Sangue de Classe Baixa')),
    passiva('garra_de_sobrevivente', 'Garra de Sobrevivente', 3, ['sangue_de_classe_baixa'], { vidaPct: 5, reducaoPct: 3 }),
    passiva('sede_de_superacao', 'Sede de Superação', 3, ['sangue_de_classe_baixa'], { desesperoPct: 10 }),
    tecnica('soco_desesperado', 'Soco Desesperado', '✊', 5, ['sede_de_superacao'], { dano: 18, fisico: true, recarga: 1 }),
    tecnica('rajada_de_raiva', 'Rajada de Raiva', '💢', 8, ['garra_de_sobrevivente'], { dano: 22, alcance: 4, recarga: 2 }),
    passiva('coracao_de_ferro', 'Coração de Ferro', 12, ['soco_desesperado', 'rajada_de_raiva'], { desesperoPct: 10, reducaoPct: 3 }),
  ]),
  arvore({ id: 'saiyajin_media', nome: 'Saiyajin · Classe Média', raca: 'saiyajin', variante: 'media' }, [
    com('Soldado de elite: aprende com cada luta e já sabe segurar a cauda quando a lua sobe.', raiz('sangue_de_elite', 'Sangue de Elite')),
    passiva('sangue_afinado', 'Sangue Afinado', 3, ['sangue_de_elite'], { zenkaiPct: 25 }),
    passiva('controle_da_cauda', 'Controle da Cauda', 3, ['sangue_de_elite'], { controleOzaru: 20 }),
    tecnica('galick_ho', 'Galick Ho', '🟣', 8, ['sangue_afinado'], { dano: 28, alcance: 5, recarga: 2 }),
    passiva('disciplina_de_elite', 'Disciplina de Elite', 8, ['controle_da_cauda'], { vidaPct: 5 }),
    passiva('zenkai_refinado', 'Zenkai Refinado', 12, ['sangue_afinado', 'galick_ho', 'disciplina_de_elite'], { zenkaiPct: 25, controleOzaru: 20 }),
  ]),
  arvore({ id: 'saiyajin_alta', nome: 'Saiyajin · Classe Alta', raca: 'saiyajin', variante: 'alta' }, [
    com('Sangue nobre: o poder vem de berço, e o macaco gigante obedece.', raiz('linhagem_real', 'Linhagem Real')),
    passiva('poder_real', 'Poder Real', 3, ['linhagem_real'], { zenkaiPct: 50 }),
    passiva('orgulho_saiyajin', 'Orgulho Saiyajin', 3, ['linhagem_real'], { vidaPct: 5, kiPorTurno: 1, zenkaiPct: 25 }),
    com('O Ozaru deixa de ser um risco: nenhuma chance de perder o controle.', passiva('ozaru_controlado', 'Ozaru Controlado', 8, ['orgulho_saiyajin'], { controleOzaru: 100 })),
    tecnica('big_bang_attack', 'Big Bang Attack', '🌠', 8, ['poder_real'], { dano: 30, alcance: 5, recarga: 3 }),
    tecnica('final_flash', 'Final Flash', '💫', 15, ['big_bang_attack', 'ozaru_controlado'], { dano: 36, alcance: 6, recarga: 3 }),
  ]),

  // ---- Arcosiano ----
  arvore({ id: 'arcosiano_comum', nome: 'Arcosiano · Comum', raca: 'arcosiano', variante: 'comum' }, [
    com('A disciplina de quem treina todo dia, sem atalhos.', raiz('sangue_arcosiano', 'Sangue Arcosiano')),
    passiva('rotina_de_treino', 'Rotina de Treino', 3, ['sangue_arcosiano'], { treinoPct: 10 }),
    passiva('pele_resistente', 'Pele Resistente', 3, ['sangue_arcosiano'], { reducaoPct: 5 }),
    tecnica('raio_mortal', 'Raio Mortal', '☄️', 8, ['pele_resistente'], { dano: 24, alcance: 5, recarga: 2 }),
    passiva('foco_de_batalha', 'Foco de Batalha', 12, ['rotina_de_treino'], { treinoPct: 10, descontoPct: 3 }),
    tecnica('bola_da_morte', 'Bola da Morte', '🔴', 20, ['raio_mortal', 'foco_de_batalha'], { dano: 40, alcance: 6, unico: true }),
  ]),
  arvore({ id: 'arcosiano_mutante', nome: 'Arcosiano · Mutante', raca: 'arcosiano', variante: 'mutante' }, [
    com('Uma mutação rara: o corpo se adapta e o treino rende mais.', raiz('genes_mutantes', 'Genes Mutantes')),
    passiva('rotina_mutante', 'Rotina Mutante', 3, ['genes_mutantes'], { treinoPct: 10 }),
    passiva('mutacao_adaptativa', 'Mutação Adaptativa', 3, ['genes_mutantes'], { vidaPct: 5, hpPorTurno: 1 }),
    tecnica('chicote_mutante', 'Chicote Mutante', '🪢', 8, ['mutacao_adaptativa', 'rotina_mutante'], { dano: 20, alcance: 2, fisico: true, recarga: 1 }),
  ]),
  arvore({ id: 'arcosiano_imperial', nome: 'Arcosiano · Imperial', raca: 'arcosiano', variante: 'imperial' }, [
    com('O sangue do imperador: o maior bônus de treino.', raiz('linhagem_imperial', 'Linhagem Imperial')),
    passiva('treino_imperial', 'Treino Imperial', 3, ['linhagem_imperial'], { treinoPct: 20 }),
    passiva('presenca_imperial', 'Presença Imperial', 3, ['linhagem_imperial'], { descontoPct: 3, kiPorTurno: 1 }),
    tecnica('raio_imperial', 'Raio Imperial', '🔮', 8, ['presenca_imperial', 'treino_imperial'], { dano: 28, alcance: 6, recarga: 2 }),
  ]),

  // ---- Namekusejin ----
  arvore({ id: 'namekusejin_guerreiro', nome: 'Namekusejin · Clã Guerreiro', raca: 'namekusejin', variante: 'cla_guerreiro' }, [
    com('O clã que treina para a guerra: braços fortes e um corpo que fecha as feridas no meio da luta.', raiz('tradicao_guerreira', 'Tradição Guerreira')),
    passiva('musculos_de_namek', 'Músculos de Namek', 3, ['tradicao_guerreira'], { fisicoPct: 10 }),
    passiva('regeneracao_de_batalha', 'Regeneração de Batalha', 3, ['tradicao_guerreira'], { hpPorTurno: 2 }),
    tecnica('golpe_do_cla', 'Golpe do Clã', '🤜', 5, ['musculos_de_namek'], { dano: 16, fisico: true }),
    tecnica('pancada_de_guerra', 'Pancada de Guerra', '💥', 8, ['golpe_do_cla'], { dano: 24, fisico: true, empurra: 2, recarga: 2 }),
    passiva('sangue_de_guerreiro', 'Sangue de Guerreiro', 12, ['regeneracao_de_batalha', 'pancada_de_guerra'], { fisicoPct: 10, hpPorTurno: 2 }),
  ]),
  arvore({ id: 'namekusejin_dragao', nome: 'Namekusejin · Clã Dragão', raca: 'namekusejin', variante: 'cla_dragao' }, [
    com('O clã que cria os Dragões: curas poderosas e a melhor regeneração.', raiz('tradicao_do_dragao', 'Tradição do Dragão')),
    passiva('bencao_do_dragao', 'Bênção do Dragão', 3, ['tradicao_do_dragao'], { hpPorTurno: 2 }),
    passiva('saude_de_dragao', 'Saúde de Dragão', 3, ['tradicao_do_dragao'], { vidaPct: 5 }),
    cura('toque_curativo', 'Toque Curativo', '🌿', 5, ['bencao_do_dragao'], 'C', 25, 25, 3),
    tecnica('sopro_do_dragao', 'Sopro do Dragão', '🐲', 8, ['saude_de_dragao'], { dano: 22, alcance: 4, recarga: 2 }),
    cura('luz_do_dragao', 'Luz do Dragão', '✨', 12, ['toque_curativo'], 'B', 35, 35, 3),
    passiva('regeneracao_ancestral', 'Regeneração Ancestral', 12, ['saude_de_dragao', 'luz_do_dragao', 'sopro_do_dragao'], { hpPorTurno: 2 }),
  ]),
  arvore({ id: 'namekusejin_demoniaca', nome: 'Namekusejin · Linhagem Demoníaca', raca: 'namekusejin', variante: 'demoniaca' }, [
    com('A herança do Rei Demônio: socos pesados, Ki afiado e um corpo que se refaz.', raiz('sangue_demoniaco', 'Sangue Demoníaco')),
    passiva('punhos_demoniacos', 'Punhos Demoníacos', 3, ['sangue_demoniaco'], { fisicoPct: 10 }),
    passiva('ki_demoniaco', 'Ki Demoníaco', 3, ['sangue_demoniaco'], { kiPorTurno: 2, danoPct: 3 }),
    passiva('regeneracao_demoniaca', 'Regeneração Demoníaca', 8, ['ki_demoniaco'], { hpPorTurno: 2 }),
    tecnica('granada_da_zona_infernal', 'Granada da Zona Infernal', '🔥', 8, ['ki_demoniaco'], { dano: 20, alcance: 4, area: true, recarga: 2 }),
    tecnica('golpe_maligno', 'Golpe Maligno', '👹', 12, ['punhos_demoniacos', 'granada_da_zona_infernal', 'regeneracao_demoniaca'], { dano: 28, fisico: true, recarga: 2 }),
  ]),
];

/** Cada árvore bebe de UM atributo: pontos postos nele rendem pontos para gastar nas árvores dele. Mestres e Ki Control têm o seu; as de raça seguem a raça. */
const ATRIBUTO_DO_MESTRE = { ki_control: 'reserva_ki', tartaruga: 'reserva_ki', kami_sama: 'reserva_ki', karin: 'velocidade', popo: 'vitalidade', garca: 'tecnica' };
const ATRIBUTO_DA_RACA = { humano: 'tecnica', saiyajin: 'forca', namekusejin: 'vitalidade', arcosiano: 'velocidade' };
export const atributoDaArvore = (a) => ATRIBUTO_DO_MESTRE[a.id] ?? (a.variante === 'artista_marcial' ? 'forca' : ATRIBUTO_DA_RACA[a.raca]);
export const ARVORES = ARVORES_BASE.map((a) => ({ ...a, atributo: atributoDaArvore(a) }));

export const REGISTRO = Object.fromEntries(ARVORES.map((a) => [a.id, a]));
/** Todos os nós por id (ids são únicos entre as árvores; um teste trava). */
export const NOS = Object.fromEntries(ARVORES.flatMap((a) => a.nos.map((n) => [n.id, { ...n, arvore: a.id }])));
/** Vai para o menu de técnicas do combate. */
export const ehAtiva = (n) => ['tecnica', 'forma', 'cura', 'sentir', 'doar', 'carregar', 'elevar'].includes(n?.tipo);

const ROTULO = {
  danoPct: (v) => `+${v}% de dano`, vidaPct: (v) => `+${v}% de vida`, movCasas: (v) => `+${v} casa de movimento`, kiPorTurno: (v) => `+${v} de Ki por turno`,
  hpPorTurno: (v) => `+${v} de vida por turno`, descontoPct: (v) => `−${v}% no custo de Ki`, reducaoPct: (v) => `−${v}% de dano recebido`,
  meteoroPp: (v) => `+${v} pp de Golpe Meteoro`, iniciativa: (v) => `+${v} de iniciativa (age antes na ordem dos turnos)`, desesperoPct: (v) => `+${v}% de dano com a vida em 50% ou menos`,
  controleOzaru: (v) => (v >= 100 ? 'controla o Ozaru por completo' : `−${v} pontos no risco de perder o controle do Ozaru`),
  zenkaiPct: (v) => `+${v}% nos ganhos de Zenkai (aguarda PvP e treinos)`, treinoPct: (v) => `+${v}% de pontos de treino (aguarda treinos)`,
  dinheiroPct: (v) => `+${v}% de ganho de dinheiro (aguarda a economia)`, tempoCriacaoPct: (v) => `−${v}% no tempo de criação (aguarda a oficina)`,
  defesaBloqueioPct: (v) => `+${v}% de defesa no bloqueio`, resistenciaPct: (v) => `+${v}% de resistência a efeitos`, fugaPct: (v) => `+${v}% de chance de fuga`,
  materiaisPct: (v) => `−${v}% nos materiais de criação (aguarda a oficina)`, fisicoPct: (v) => `+${v}% de dano em golpes físicos`, esquivaPct: (v) => `+${v}% de esquiva`,
};
/** Texto de regras GERADO dos números. */
export function regrasDe(n) {
  const p = [];
  if (n.tipo === 'tecnica') {
    p.push(`dano ${n.dano}${n.area ? ' em área' : ''}`, `${n.custo} de ${n.fisico ? 'Fôlego' : 'Ki'}`, `alcance ${n.alcance}`);
    p.push(n.unico ? '1 uso por luta' : n.recarga ? `recarga ${n.recarga}` : 'sem recarga');
    if (n.empurra) p.push(`empurra ${n.empurra}`);
    if (n.puxa) p.push(`puxa ${n.puxa}`);
    if (n.atordoaPct) p.push(`${n.atordoaPct}% de chance de atordoar (resistência a efeitos reduz)`);
    if (n.fisico) p.push('golpe físico');
  }
  if (n.tipo === 'sentir') p.push(`sente o Ki de até ${n.alvos} alvos (mostra o % de Ki)`, 'sem linha de visão', `${n.custo} de Ki`, `recarga ${n.recarga}`, `bônus por ${n.turnos} turnos`);
  if (n.tipo === 'doar') p.push(`doa ${n.pct}% do seu Ki máximo a um aliado`, 'ação comum', '1 uso por luta');
  if (n.tipo === 'carregar') p.push(`recupera ${n.ki} de Ki`, 'ação comum', `recarga ${n.recarga}`);
  if (n.tipo === 'elevar') p.push(`eleva o Ki por ${n.turnos} turnos`, `${n.custo} de Ki`, '1 uso por luta', 'soma com qualquer transformação', 'não gasta a ação comum');
  if (n.tipo === 'chave') p.push('ensina o Ki Control: libera a árvore Ki Control');
  if (n.tipo === 'reacao') p.push('reação: você escolhe usar contra um golpe e evita ele', `${n.custo} de Ki`, `recarga ${n.recarga}`);
  if (n.raca) p.push(`exclusiva da raça ${RACAS[n.raca].nome}`);
  if (n.tipo === 'cura') p.push(`cura ${n.curaPct}% da vida máxima`, `${n.custo} de Ki`, `recarga ${n.recarga}`);
  if (n.tipo === 'forma') {
    p.push(`transformação por ${n.turnos} turnos`, `${n.custo} de Ki`, '1 uso por luta');
    if (n.evolucao) p.push('evolui: pode trocar por uma forma mais forte da mesma linha');
    if (n.descontrole) p.push(`risco de perder o controle: ${n.descontrole}% por turno`);
  }
  if (n.tipo === 'criacao') p.push('fora de luta');
  for (const [k, f] of Object.entries(ROTULO)) if (n.bonus?.[k]) p.push(f(n.bonus[k]));
  if (n.efeito) p.push(n.efeito);
  return p;
}
