// Serviço do site: AUTORIDADE das compras, mesmo banco e mesmas regras do bot. Toda escrita é uma transação revalidada.
import { ARVORES, NOS, REGISTRO, regrasDe } from '../combat/arvores.js';
import { INIMIGOS } from '../combat/balance.js';
import { ATRIBUTOS, GRAUS, NOME_RARIDADE, RACAS, RARIDADES, TALENTOS, VARIANTES, nomeDoGrau, varianteDe } from '../rpg/dados.js';
import { PESO_TALENTO, PITY } from '../rpg/balance.js';
import { getFicha, pityDaConta, transacao } from '../rpg/ficha-service.js';
import { avatarUrl } from '../rpg/avatar.js';
import { listar } from '../rpg/inventario.js';
import { TEMAS, temaDe } from '../rpg/temas.js';
import { derivados, xpParaSubir } from '../rpg/progressao.js';
import { arestas, layout } from './arvores.js';
import { conquistasDe } from './conquistas.js';
import { ATRIBUTO_INFO, aptidoesDe, efeitoPorPonto, statusDe } from './status.js';

export class ErroDeSite extends Error {}

/** Guia "Traços": todos os talentos por raridade, com a chance do sorteio (a Secreta fica fora dele). Só leitura dos dados do jogo. */
const pct = (n) => `${(n / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
const guiaDeTracos = () => ({
  pity: PITY,
  raridades: RARIDADES.map((id) => {
    const lista = Object.entries(TALENTOS).filter(([, t]) => t.raridade === id);
    return {
      id, nome: NOME_RARIDADE[id], chance: PESO_TALENTO[id] > 0 ? pct(PESO_TALENTO[id]) : null,
      // cada traço da raridade sai com a mesma chance (a raridade é sorteada primeiro, depois o traço dentro dela)
      // o efeito de um traço Secreto nunca sai do servidor: o guia mostra só o nome
      tracos: lista.map(([tid, t]) => ({ id: tid, nome: t.nome, efeito: id === 'secreta' ? '???' : t.resumo, chance: PESO_TALENTO[id] > 0 ? pct(PESO_TALENTO[id] / lista.length) : null })),
    };
  }),
});

/** Zeni (a moeda): ainda não há economia, então todo mundo mostra 0. Quando existir, é só trocar aqui por uma leitura do banco. */
const ZENI_POR_ENQUANTO = 0;


/** Onde a árvore mora no site: raças (a base e as variantes), mestres, ou geral (o que não é de raça nem de mestre). */
const GERAIS = new Set(['ki_control']);
const grupoDe = (a) => (a.raca ? 'raca' : GERAIS.has(a.id) ? 'geral' : 'mestre');

const lerPosse = (db, id) => {
  const linhas = db.prepare('SELECT tree_id, node_id, spent, via_atributo FROM skill_owned WHERE discord_id = ?').all(id);
  // gasto por atributo: só os nós pagos com o saldo dos atributos (os comprados antes dessa regra saíram dos pontos livres e não contam)
  const viaAtributo = {};
  for (const l of linhas) if (l.via_atributo) { const k = REGISTRO[l.tree_id]?.atributo; if (k) viaAtributo[k] = (viaAtributo[k] ?? 0) + l.spent; }
  return { ids: new Set(linhas.map((l) => l.node_id)), gasto: linhas.reduce((s, l) => s + l.spent, 0), viaAtributo };
};
/** Saldo para gastar nas árvores de um atributo: pontos postos nele menos o que já comprou nas árvores dele. */
const saldoDe = (ficha, posse, atributo) => Math.max(0, (ficha.atrPontos?.[atributo] ?? 0) - (posse.viaAtributo[atributo] ?? 0));
/** Por que a árvore está fechada: raça errada, ou falta o ensinamento (nó `chave`) que a libera. */
function motivoDaArvore(ficha, a, posse) {
  if (a.raca && ficha.raca !== a.raca) return `Exclusiva da raça ${RACAS[a.raca].nome}`;
  if (a.variante && varianteDe(ficha) !== a.variante) return `Exclusiva da variante ${VARIANTES[a.raca][a.variante].nome} (a sua é ${VARIANTES[a.raca][varianteDe(ficha)].nome})`;
  const chaves = Object.values(NOS).filter((n) => n.tipo === 'chave' && n.desbloqueia === a.id);
  if (chaves.length && !chaves.some((k) => posse.ids.has(k.id))) {
    return `Só abre com o ensinamento ${chaves[0].nome} de ${chaves.map((k) => REGISTRO[k.arvore].nome.split(' · ')[0]).join(', ')}`;
  }
  return null;
}

function faltas(ficha, a, no, posse) {
  const f = [];
  const arv = motivoDaArvore(ficha, a, posse);
  if (arv) f.push(arv);
  if (no.raca && ficha.raca !== no.raca) f.push(`Exclusiva da raça ${RACAS[no.raca].nome}`);
  if (ficha.nivel < no.nivel) f.push(`Nível ${no.nivel} (você está no ${ficha.nivel})`);
  for (const p of no.requer) if (!posse.ids.has(p)) f.push(`Requer ${a.nos.find((n) => n.id === p).nome}`);
  const saldo = saldoDe(ficha, posse, a.atributo);
  if (saldo < no.pontos) f.push(`Faltam ${no.pontos - saldo} ponto(s) de ${ATRIBUTOS[a.atributo]} (custa ${no.pontos}, sobram ${saldo}); ponha pontos em ${ATRIBUTOS[a.atributo]} na aba Atributos`);
  return f;
}

/** Histórico do perfil: contagem por resultado e as últimas lutas (quem lutou, como terminou, XP). Só leitura do `combat_log`. */
function historicoDe(db, id) {
  const c = db.prepare("SELECT SUM(resultado = 'vitoria') AS v, SUM(resultado = 'derrota') AS d, SUM(resultado = 'fuga') AS f FROM combat_log WHERE discord_id = ?").get(id);
  const ultimas = db.prepare('SELECT inimigo, resultado, xp, rodadas, at FROM combat_log WHERE discord_id = ? ORDER BY at DESC, id DESC LIMIT 8').all(id);
  return {
    contagem: { vitorias: c.v ?? 0, derrotas: c.d ?? 0, fugas: c.f ?? 0 },
    ultimas: ultimas.map((l) => ({ inimigo: INIMIGOS[l.inimigo]?.nome ?? 'Inimigo', emoji: INIMIGOS[l.inimigo]?.emoji ?? '⚔️', resultado: l.resultado, xp: l.xp, rodadas: l.rodadas, em: l.at })),
  };
}
const proximoGrauDe = (ficha) => { const g = GRAUS[GRAUS.findIndex((x) => x.id === ficha.grau) + 1]; return g ? { nome: g.nome, nivel: g.nivelMin, auto: g.auto } : null; };

export function estado(db, userId) {
  const ficha = getFicha(db, userId);
  if (!ficha) return { authenticated: true, hasChar: false };
  const posse = lerPosse(db, userId);
  const efeitos = efeitoPorPonto();
  const apt = aptidoesDe(statusDe(ficha, [...posse.ids]));
  const historico = historicoDe(db, userId);
  return {
    authenticated: true,
    hasChar: true,
    char: {
      nome: ficha.name, nivel: ficha.nivel, xp: ficha.xp, xpProximo: xpParaSubir(ficha.nivel), raca: RACAS[ficha.raca].nome, racaId: ficha.raca,
      variante: VARIANTES[ficha.raca]?.[varianteDe(ficha)]?.nome ?? null, varianteRaridade: NOME_RARIDADE[VARIANTES[ficha.raca]?.[varianteDe(ficha)]?.raridade] ?? null,
      tema: temaDe(ficha), avatar: avatarUrl(userId, ficha.avatar), zeni: ZENI_POR_ENQUANTO, pontos: ficha.pontos, gasto: posse.gasto, idade: ficha.age, historia: ficha.story, grau: nomeDoGrau(ficha.grau),
      vidaMax: derivados(ficha).vidaMax, kiMax: derivados(ficha).kiMax, folegoMax: derivados(ficha).folegoMax,
      atributos: Object.entries(ATRIBUTOS).map(([k, nome]) => ({
        id: k, nome, valor: ficha.atributos?.[k] ?? 0, saldoArvore: saldoDe(ficha, posse, k), investido: ficha.atrPontos?.[k] ?? 0, sigla: ATRIBUTO_INFO[k].sigla, resumo: ATRIBUTO_INFO[k].resumo, porPonto: efeitos[k] ?? [], aptidoes: apt.aptidoes[k] ?? [],
      })),
      outros: apt.outros, proximoGrau: proximoGrauDe(ficha), lutas: historico.contagem, historico: historico.ultimas, conquistas: conquistasDe(ficha, [...posse.ids], historico.contagem),
      talento: TALENTOS[ficha.talento]
        ? { nome: TALENTOS[ficha.talento].nome, raridade: NOME_RARIDADE[ficha.talento_raridade] ?? NOME_RARIDADE[TALENTOS[ficha.talento].raridade], resumo: TALENTOS[ficha.talento].resumo }
        : null,
    },
    inventario: listar(db, userId),
    guiaTracos: { ...guiaDeTracos(), meu: { id: ficha.talento, raridade: ficha.talento_raridade ?? TALENTOS[ficha.talento]?.raridade ?? null, pity: pityDaConta(db, userId) } },
    temas: Object.entries(TEMAS).map(([id, t]) => ({ id, nome: t.nome, resumo: t.resumo })),
    trees: ARVORES.map((a) => {
      const pos = layout(a);
      const nos = a.nos.map((no) => {
        const dono = posse.ids.has(no.id);
        const motivos = dono ? [] : faltas(ficha, a, no, posse);
        return {
          id: no.id, nome: no.nome, tipo: no.tipo, rank: no.rank ?? null, col: pos[no.id].col, row: pos[no.id].row,
          pontos: no.pontos, nivel: no.nivel, requisito: no.requisito, requer: no.requer.map((p) => a.nos.find((n) => n.id === p).nome), requerIds: [...no.requer],
          dano: no.tipo === 'tecnica' ? no.dano ?? null : null, custo: no.custo ?? null,
          status: dono ? 'OWNED' : motivos.length ? 'LOCKED' : 'BUYABLE', motivos, regras: regrasDe(no), descricao: no.descricao ?? null,
        };
      });
      return {
        id: a.id, nome: a.nome, grupo: grupoDe(a), raca: a.raca ?? null, atributo: a.atributo, atributoNome: ATRIBUTOS[a.atributo],
        resumo: a.variante ? VARIANTES[a.raca][a.variante].resumo ?? null : null, raridade: a.variante ? NOME_RARIDADE[VARIANTES[a.raca][a.variante].raridade] : null, variante: a.variante ?? null, varianteNome: a.variante ? VARIANTES[a.raca][a.variante].nome : null,
        sua: a.variante ? varianteDe(ficha) === a.variante : a.raca === ficha.raca, aberta: !motivoDaArvore(ficha, a, posse), motivo: motivoDaArvore(ficha, a, posse),
        comprados: nos.filter((n) => n.status === 'OWNED').length,
        colunas: Math.max(...nos.map((n) => n.col)) + 1, linhas: Math.max(...nos.map((n) => n.row)) + 1, arestas: arestas(a), nos,
      };
    }),
  };
}

export function comprar(db, userId, treeId, nodeId) {
  return transacao(db, () => {
    const ficha = getFicha(db, userId);
    if (!ficha) throw new ErroDeSite('Você ainda não tem ficha. Crie uma com /ficha no Discord.');
    const a = Object.hasOwn(REGISTRO, treeId) ? REGISTRO[treeId] : null;
    const no = a?.nos.find((n) => n.id === nodeId);
    if (!no) throw new ErroDeSite('Habilidade inexistente.');
    const posse = lerPosse(db, userId);
    if (posse.ids.has(nodeId)) throw new ErroDeSite('Você já tem essa habilidade.');
    const motivos = faltas(ficha, a, no, posse);
    if (motivos.length) throw new ErroDeSite(`Requisitos: ${motivos.join('; ')}.`);
    // o saldo foi conferido em altas dentro desta mesma transação: o nó é pago com os pontos do atributo da árvore, não com os livres
    db.prepare('INSERT INTO skill_owned (discord_id, tree_id, node_id, spent, at, via_atributo) VALUES (?, ?, ?, ?, ?, 1)').run(userId, treeId, nodeId, no.pontos, Date.now());
    return { habilidade: no.nome, custo: no.pontos, atributo: ATRIBUTOS[a.atributo], saldo: saldoDe(ficha, posse, a.atributo) - no.pontos };
  });
}

/** Gasta 1 ponto livre num atributo: o valor sobe 1 (buff na luta) e o saldo das árvores daquele atributo sobe 1. */
export function subirAtributo(db, userId, atributo) {
  return transacao(db, () => {
    const ficha = getFicha(db, userId);
    if (!ficha) throw new ErroDeSite('Você ainda não tem ficha. Crie uma com /ficha no Discord.');
    if (!Object.hasOwn(ATRIBUTOS, atributo) || !ATRIBUTO_INFO[atributo]) throw new ErroDeSite('Atributo inexistente.');
    const r = db.prepare('UPDATE characters SET pontos = pontos - 1 WHERE discord_id = ? AND pontos >= 1').run(userId);
    if (Number(r.changes) !== 1) throw new ErroDeSite('Você não tem ponto livre para gastar.');
    const atributos = { ...ficha.atributos, [atributo]: (ficha.atributos[atributo] ?? 0) + 1 };
    const atrPontos = { ...ficha.atrPontos, [atributo]: (ficha.atrPontos?.[atributo] ?? 0) + 1 };
    db.prepare('UPDATE characters SET atributos = ?, atr_pontos = ? WHERE discord_id = ?').run(JSON.stringify(atributos), JSON.stringify(atrPontos), userId);
    return { atributo: ATRIBUTOS[atributo], valor: atributos[atributo], livres: ficha.pontos - 1 };
  });
}

/** Ids dos nós comprados (a ponte site → bot). */
export const nosComprados = (db, userId) => db.prepare('SELECT node_id FROM skill_owned WHERE discord_id = ?').all(userId).map((l) => l.node_id);
