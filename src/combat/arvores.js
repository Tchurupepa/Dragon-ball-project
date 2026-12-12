// As árvores: fonte ÚNICA para o site, o combate e a régua. Cada nó descreve o EFEITO; custo, rank, pontos e requisito saem da régua.
// Tipos: raiz | passiva (bonus) | tecnica (dano, alcance, recarga, empurra, puxa, area, unico) | forma (transformação: custo, turnos, bonus)
//        | cura (curaPct da vida máxima, custo, recarga; o rank vem escrito).
import { ZENKAI } from '../rpg/balance.js';
import { REGUA } from './balance.js';
import { custoSugerido, rankDe } from './regua.js';

const raiz = (id, nome) => ({ id, nome, tipo: 'raiz', nivel: 1, requer: [] });
const passiva = (id, nome, nivel, requer, bonus) => ({ id, nome, tipo: 'passiva', nivel, requer, bonus });
const tecnica = (id, nome, emoji, nivel, requer, efeito) => ({ id, nome, emoji, tipo: 'tecnica', nivel, requer, alcance: 1, recarga: 0, ...efeito });
const forma = (id, nome, emoji, nivel, requer, custo, turnos, bonus) => ({ id, nome, emoji, tipo: 'forma', nivel, requer, custo, turnos, recarga: 99, bonus });

const cura = (id, nome, emoji, nivel, requer, rank, custo, curaPct, recarga) => ({ id, nome, emoji, tipo: 'cura', nivel, requer, rank, custo, curaPct, recarga });

/** Completa custo, rank, pontos e requisito (= soma dos pontos do caminho até o nó). */
function arvore(meta, nos) {
  const prontos = nos.map((n) => {
    const x = { ...n };
    if (x.tipo === 'tecnica') { x.custo = custoSugerido(x); x.rank = rankDe(x.dano, x.area); if (x.unico) x.recarga = 99; }
    if (x.tipo === 'forma') x.rank = 'S';
    x.pontos = REGUA.pontos[x.tipo === 'raiz' || x.tipo === 'passiva' ? x.tipo : x.rank];
    return x;
  });
  const porId = Object.fromEntries(prontos.map((n) => [n.id, n]));
  const caminho = (n, v = new Set()) => { v.add(n.id); n.requer.forEach((p) => caminho(porId[p], v)); return v; };
  for (const n of prontos) n.requisito = [...caminho(n)].reduce((s, id) => s + porId[id].pontos, 0);
  return { ...meta, nos: prontos };
}

export const ARVORES = [
  arvore({ id: 'ki', nome: 'Controle de Ki' }, [
    raiz('despertar_do_ki', 'Despertar do Ki'),
    tecnica('rajada_de_ki', 'Rajada de Ki', '✴️', 1, ['despertar_do_ki'], { dano: 14, alcance: 4 }),
    tecnica('kiai', 'Kiai', '📣', 3, ['despertar_do_ki'], { dano: 10, alcance: 3, empurra: 2, recarga: 1 }),
    passiva('concentracao', 'Concentração', 5, ['rajada_de_ki'], { descontoPct: 5 }),
    tecnica('explosao_de_aura', 'Explosão de Aura', '💥', 8, ['kiai'], { dano: 16, alcance: 2, area: true, recarga: 2 }),
    passiva('aura_perfeita', 'Aura Perfeita', 20, ['concentracao', 'explosao_de_aura'], { kiPorTurno: 3 }),
  ]),
  arvore({ id: 'tartaruga', nome: 'Escola da Tartaruga' }, [
    raiz('ensinamentos_da_tartaruga', 'Ensinamentos da Tartaruga'),
    tecnica('jan_ken', 'Punho Jan-Ken', '✊', 1, ['ensinamentos_da_tartaruga'], { dano: 14 }),
    passiva('zanzoken', 'Zanzoken', 8, ['ensinamentos_da_tartaruga'], { movCasas: 1 }),
    tecnica('kamehameha', 'Kamehameha', '🌊', 5, ['jan_ken'], { dano: 22, alcance: 5, recarga: 2 }),
    tecnica('kamehameha_concentrado', 'Kamehameha Concentrado', '🔷', 12, ['kamehameha'], { dano: 30, alcance: 6, recarga: 3 }),
    tecnica('onda_suprema', 'Onda Suprema', '🌌', 20, ['kamehameha_concentrado', 'zanzoken'], { dano: 40, alcance: 6, unico: true }),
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
    forma('super_saiyajin', 'Super Saiyajin', '💛', 20, ['instinto_de_luta', 'zenkai'], 35, 3, { danoPct: 30, movCasas: 1 }),
  ]),
  arvore({ id: 'alien', nome: 'Linhagem Alien', raca: 'alien' }, [
    raiz('fisiologia_estranha', 'Fisiologia Estranha'),
    passiva('carapaca', 'Carapaça', 3, ['fisiologia_estranha'], { reducaoPct: 8 }),
    passiva('vigor_alienigena', 'Vigor Alienígena', 3, ['fisiologia_estranha'], { vidaPct: 10 }),
    passiva('sentidos_agucados', 'Sentidos Aguçados', 8, ['carapaca'], { meteoroPp: 1 }),
    passiva('regeneracao', 'Regeneração', 8, ['vigor_alienigena'], { hpPorTurno: 4 }),
    forma('forma_gigante', 'Forma Gigante', '🟢', 20, ['sentidos_agucados', 'regeneracao'], 30, 3, { danoPct: 15, reducaoPct: 15 }),
  ]),
  arvore({ id: 'namekusejin', nome: 'Linhagem Namekusejin', raca: 'namekusejin' }, [
    raiz('sangue_de_namek', 'Sangue de Namek'),
    passiva('celulas_vivas', 'Células Vivas', 3, ['sangue_de_namek'], { hpPorTurno: 3 }),
    passiva('corpo_elastico', 'Corpo Elástico', 3, ['sangue_de_namek'], { vidaPct: 10 }),
    cura('regeneracao_namekusejin', 'Regeneração Namekusejin', '💚', 8, ['celulas_vivas'], 'C', 30, 30, 3),
    tecnica('bracos_esticados', 'Braços Esticados', '🫲', 8, ['corpo_elastico'], { dano: 14, alcance: 3, puxa: 2, recarga: 1 }),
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
];

export const REGISTRO = Object.fromEntries(ARVORES.map((a) => [a.id, a]));
/** Todos os nós por id (ids são únicos entre as árvores; um teste trava). */
export const NOS = Object.fromEntries(ARVORES.flatMap((a) => a.nos.map((n) => [n.id, { ...n, arvore: a.id }])));
/** Vai para o menu de técnicas do combate. */
export const ehAtiva = (n) => ['tecnica', 'forma', 'cura'].includes(n?.tipo);

const ROTULO = {
  danoPct: (v) => `+${v}% de dano`, vidaPct: (v) => `+${v}% de vida`, movCasas: (v) => `+${v} casa de movimento`, kiPorTurno: (v) => `+${v} de Ki por turno`,
  hpPorTurno: (v) => `+${v} de vida por turno`, descontoPct: (v) => `−${v}% no custo de Ki`, reducaoPct: (v) => `−${v}% de dano recebido`,
  meteoroPp: (v) => `+${v} pp de Golpe Meteoro`,
};
/** Texto de regras GERADO dos números. */
export function regrasDe(n) {
  const p = [];
  if (n.tipo === 'tecnica') {
    p.push(`dano ${n.dano}${n.area ? ' em área' : ''}`, `${n.custo} de Ki`, `alcance ${n.alcance}`);
    p.push(n.unico ? '1 uso por luta' : n.recarga ? `recarga ${n.recarga}` : 'sem recarga');
    if (n.empurra) p.push(`empurra ${n.empurra}`);
    if (n.puxa) p.push(`puxa ${n.puxa}`);
  }
  if (n.tipo === 'cura') p.push(`cura ${n.curaPct}% da vida máxima`, `${n.custo} de Ki`, `recarga ${n.recarga}`);
  if (n.tipo === 'forma') p.push(`transformação por ${n.turnos} turnos`, `${n.custo} de Ki`, '1 uso por luta');
  for (const [k, f] of Object.entries(ROTULO)) if (n.bonus?.[k]) p.push(f(n.bonus[k]));
  if (n.efeito) p.push(n.efeito);
  return p;
}
