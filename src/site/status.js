// Painel de Status do perfil: cada número do combate com a conta aberta (de onde vem). Só leitura; o motor é a autoridade.
// As fontes de hoje são Atributos, Passivas (árvores) e Traço. Vestimenta e Relíquia entram aqui quando existirem.
import { NOS } from '../combat/arvores.js';
import { bonusDeAtributos } from '../combat/atributos.js';
import { ATRIBUTO_EFEITO, BLOQUEIO, FUGA, METEORO, MOV_BASE, MOV_MAX, FOLEGO_POR_TURNO, POOL_FOLEGO, POOL_KI, REGUA, VELOCIDADE_POR_CASA } from '../combat/balance.js';
import { somarBonus } from '../combat/motor.js';
import { TALENTOS } from '../rpg/dados.js';
import { VIDA_BASE, VIDA_POR_NIVEL, VIDA_POR_VITALIDADE } from '../rpg/balance.js';

const num = (v) => Number(v.toFixed(1)).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const FORMATOS = {
  '%': (v) => `${num(v)}%`,
  turno: (v) => `${num(v)} por turno`,
  casas: (v) => `${num(v)} casa(s)`,
  ponto: (v) => num(v),
};
const com = (formato, v) => (v > 0 ? '+' : v < 0 ? '−' : '') + FORMATOS[formato](Math.abs(v));

/** Fontes de um bônus: [rótulo, valor] só das que não são zero. */
const fontes = (chave, partes, formato) => partes.filter(([, b]) => (b[chave] ?? 0) !== 0).map(([nome, b]) => `${nome} ${com(formato, b[chave])}`);

export function statusDe(ficha, nosDoJogador) {
  const atributos = ficha.atributos ?? {};
  const doAtributo = bonusDeAtributos(atributos);
  const passivas = somarBonus(nosDoJogador.map((id) => (NOS[id]?.tipo === 'passiva' ? NOS[id].bonus : null)));
  const traco = TALENTOS[ficha.talento]?.bonus ?? {};
  const total = somarBonus([traco, doAtributo, ...nosDoJogador.map((id) => (NOS[id]?.tipo === 'passiva' ? NOS[id].bonus : null))]);
  const passivasETraco = somarBonus([passivas, traco]);
  const partes = [['Atributos', doAtributo], ['Passivas e Traço', passivasETraco]];
  const teto = (chave) => REGUA.tetos[chave] ?? null;

  /** Linha de bônus simples: valor = total (já com teto), fontes = atributos + passivas/traço. */
  const linha = (nome, chave, formato, { base = 0, baseNome = null, chaveTeto = chave, arredonda = false } = {}) => {
    const valor = base + (arredonda ? Math.floor(total[chave] ?? 0) : total[chave] ?? 0);
    const lista = fontes(chave, partes, formato);
    if (base && baseNome) lista.unshift(`${baseNome} ${com(formato, base)}`);
    const t = teto(chaveTeto);
    return { nome, valor: formato === '%' ? FORMATOS['%'](valor) : formato === 'turno' ? `+${num(valor)} por turno` : num(valor), fontes: lista, teto: t && (total[chave] ?? 0) >= t ? `Teto ${t}${formato === '%' ? '%' : ''}` : null };
  };

  const vidaBase = VIDA_BASE + (ficha.nivel - 1) * VIDA_POR_NIVEL + (atributos.vitalidade ?? 0) * VIDA_POR_VITALIDADE;
  const vidaFontes = [`Nível ${com('ponto', VIDA_BASE + (ficha.nivel - 1) * VIDA_POR_NIVEL)}`];
  if (atributos.vitalidade) vidaFontes.push(`Vitalidade ${com('ponto', atributos.vitalidade * VIDA_POR_VITALIDADE)}`);
  vidaFontes.push(...fontes('vidaPct', [['Passivas e Traço', passivasETraco]], '%'));

  const movimento = Math.min(MOV_MAX, MOV_BASE + Math.floor((atributos.velocidade ?? 0) / VELOCIDADE_POR_CASA) + (total.movCasas ?? 0));
  const movFontes = [`Base ${com('ponto', MOV_BASE)}`];
  if (Math.floor((atributos.velocidade ?? 0) / VELOCIDADE_POR_CASA)) movFontes.push(`Velocidade ${com('ponto', Math.floor(atributos.velocidade / VELOCIDADE_POR_CASA))}`);
  movFontes.push(...fontes('movCasas', [['Passivas e Traço', passivasETraco]], 'ponto'));

  const iniciativa = (atributos.velocidade ?? 0) + (total.iniciativa ?? 0);
  const iniFontes = [];
  if (atributos.velocidade) iniFontes.push(`Velocidade ${com('ponto', atributos.velocidade)}`);
  iniFontes.push(...fontes('iniciativa', [['Passivas e Traço', passivasETraco]], 'ponto'));

  const meteoro = Math.min(METEORO.chanceMax, METEORO.chanceBase + (total.meteoroPp ?? 0));
  const meteoroFontes = [`Base ${FORMATOS['%'](METEORO.chanceBase)}`, ...fontes('meteoroPp', partes, '%')];

  return [
    { grupo: 'Sobrevivência', linhas: [
      linha('Regeneração de Vida', 'hpPorTurno', 'turno', { arredonda: true }),
      linha('Redução de dano', 'reducaoPct', '%'),
      linha('Defesa no bloqueio', 'defesaBloqueioPct', '%', { base: BLOQUEIO.reducaoPct, baseNome: 'Base' }),
      linha('Resistência a efeitos', 'resistenciaPct', '%'),
      { nome: 'Vida máxima', valor: String(Math.round(vidaBase * (1 + (total.vidaPct ?? 0) / 100))), fontes: vidaFontes, teto: null },
    ] },
    { grupo: 'Mobilidade', linhas: [
      linha('Esquiva', 'esquivaPct', '%'),
      { nome: 'Iniciativa', valor: `+${num(iniciativa)}`, fontes: iniFontes, teto: null },
      linha('Chance de fuga', 'fugaPct', '%', { base: FUGA.base, baseNome: 'Base (contra Velocidade igual)' }),
      { nome: 'Movimento', valor: `${movimento} casas`, fontes: movFontes, teto: movimento >= MOV_MAX ? `Teto ${MOV_MAX}` : null },
    ] },
    { grupo: 'Recursos', linhas: [
      linha('Ki máximo', 'kiMax', 'ponto', { base: POOL_KI, baseNome: 'Base', arredonda: true }),
      linha('Regeneração de Ki', 'kiPorTurno', 'turno', { arredonda: true }),
      linha('Fôlego máximo', 'folegoMax', 'ponto', { base: POOL_FOLEGO, baseNome: 'Base', arredonda: true }),
      { ...linha('Regeneração de Fôlego', 'folegoPorTurno', 'turno', { base: FOLEGO_POR_TURNO, baseNome: 'Base', arredonda: true }) },
      linha('Desconto no custo de Ki', 'descontoPct', '%'),
      linha('Desconto no custo de Fôlego', 'descontoFolegoPct', '%'),
    ] },
    { grupo: 'Dano', linhas: [
      linha('Dano geral', 'danoPct', '%'),
      linha('Dano físico', 'fisicoPct', '%'),
      { nome: 'Chance de Golpe Meteoro', valor: FORMATOS['%'](meteoro), fontes: meteoroFontes, teto: meteoro >= METEORO.chanceMax ? `Teto ${METEORO.chanceMax}%` : null },
    ] },
  ];
}

/** Cada atributo: a sigla grande da tela e uma linha do que ele faz. */
export const ATRIBUTO_INFO = {
  forca: { sigla: 'FOR', resumo: 'Fôlego para golpes físicos e para bloquear' },
  velocidade: { sigla: 'VEL', resumo: 'Quem age primeiro, esquiva, movimento e fuga' },
  vitalidade: { sigla: 'VIT', resumo: 'Vida, defesa e regeneração' },
  reserva_ki: { sigla: 'RKI', resumo: 'Ki para as técnicas e a mente firme contra efeitos' },
  tecnica: { sigla: 'TEC', resumo: 'Chance de acertar o Golpe Meteoro' },
};
/**
 * As aptidões de cada atributo: [sigla, nome da linha do Status, o que faz]. A conta aberta de cada uma vem de `statusDe`.
 * O que não está aqui (dano, descontos de custo, regeneração de Fôlego) vem só de passivas e traços e fica em "Outros status".
 */
const APTIDOES = {
  forca: [['FOL', 'Fôlego máximo', 'A barra dos golpes físicos e do bloqueio. Acaba o Fôlego, acabam os golpes físicos.']],
  velocidade: [
    ['INI', 'Iniciativa', 'Quem age primeiro na ordem dos turnos. Cada ponto de Velocidade vale 1.'],
    ['ESQ', 'Esquiva', 'Chance de o golpe errar você. Vem antes do bloqueio: golpe esquivado nem chega a ser bloqueado.'],
    ['MOV', 'Movimento', 'Casas que você anda por turno: 3 de base, +1 a cada 3 pontos de Velocidade.'],
    ['FUG', 'Chance de fuga', 'Chance de sair da luta (ação comum). Sobe com a Velocidade acima da do inimigo e com a distância dele.'],
  ],
  vitalidade: [
    ['VID', 'Vida máxima', 'Quanta vida você tem. Cada ponto de Vitalidade dá +5; as passivas somam em %.'],
    ['RED', 'Redução de dano', 'Corta uma parte de todo dano que você recebe (a penetração do inimigo ignora parte disso).'],
    ['REG', 'Regeneração de Vida', 'Vida que volta no início de cada turno seu.'],
    ['BLO', 'Defesa no bloqueio', 'Quanto o bloqueio corta do dano. Bloquear é uma ação comum e gasta Fôlego; os 40% de base sempre valem.'],
  ],
  reserva_ki: [
    ['KIM', 'Ki máximo', 'A barra das técnicas de Ki.'],
    ['KIR', 'Regeneração de Ki', 'Ki que volta no início de cada turno seu.'],
    ['RES', 'Resistência a efeitos', 'Corta a chance de efeitos como o atordoamento, sem mexer no dano do golpe.'],
  ],
  tecnica: [['MET', 'Chance de Golpe Meteoro', 'Chance de o golpe simples virar um Meteoro (dano x2,5 e abre o Fluxo).']],
};

/** As aptidões de cada atributo, já com valor, fontes e teto; e os grupos de Status que sobram (sem atributo). */
export function aptidoesDe(grupos) {
  const porNome = new Map(grupos.flatMap((g) => g.linhas).map((l) => [l.nome, l]));
  const usadas = new Set();
  const aptidoes = Object.fromEntries(Object.entries(APTIDOES).map(([k, lista]) => [k, lista.map(([sigla, nome, ajuda]) => {
    const l = porNome.get(nome);
    usadas.add(nome);
    return { sigla, nome, valor: l.valor, fontes: l.fontes, teto: l.teto, ajuda };
  })]));
  const outros = grupos.map((g) => ({ grupo: g.grupo, linhas: g.linhas.filter((l) => !usadas.has(l.nome)) })).filter((g) => g.linhas.length);
  return { aptidoes, outros };
}

/** O que cada ponto de atributo dá, em texto, para o guia e para a aba Atributos. */
export const efeitoPorPonto = () => {
  const rotulos = {
    fisicoPct: (v) => `+${num(v)}% de dano físico`, folegoMax: (v) => `+${num(v)} de Fôlego máx.`, esquivaPct: (v) => `+${num(v)}% de esquiva`,
    reducaoPct: (v) => `−${num(v)}% de dano recebido`, hpPorTurno: (v) => `+${num(v)} de vida por turno`, kiMax: (v) => `+${num(v)} de Ki máx.`,
    kiPorTurno: (v) => `+${num(v)} de Ki por turno`, defesaBloqueioPct: (v) => `+${num(v)}% de defesa no bloqueio`,
    resistenciaPct: (v) => `+${num(v)}% de resistência a efeitos`, fugaPct: (v) => `+${num(v)}% de chance de fuga`, danoPct: (v) => `+${num(v)}% de dano`, meteoroPp: (v) => `+${num(v)} pp de Golpe Meteoro`,
  };
  const extras = { velocidade: ['+1 de iniciativa', '+1 casa de movimento a cada 3 pontos'], vitalidade: [`+${VIDA_POR_VITALIDADE} de vida máx.`] };
  return Object.fromEntries(Object.entries(ATRIBUTO_EFEITO).map(([k, efeitos]) => [k, [...(extras[k] ?? []), ...Object.entries(efeitos).map(([c, v]) => rotulos[c](v))]]));
};
