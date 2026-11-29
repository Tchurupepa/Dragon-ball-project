// Serviço do site: AUTORIDADE das compras. Mesmas funções e mesmo banco do bot (nada de API HTTP entre site e bot).
// Regras vindas das árvores (src/combat/arvores) + a régua. Toda escrita é uma transação revalidada.
import { SITE } from '../rpg/balance.js';
import { CLAS, ORIGENS } from '../rpg/dados.js';
import { getFicha, transacao } from '../rpg/ficha-service.js';
import { ARVORES_DE_TESTE } from '../combat/tecnicas.js';
import { ARVORES, REGISTRO, arestas, layout, regrasDoNo } from './arvores.js';

/** Erro de regra com mensagem boa para mostrar no site (vira 400, nunca stack). */
export class ErroDeSite extends Error {}

const nomeCla = (id) => CLAS[id]?.nome ?? (id ? id[0].toUpperCase() + id.slice(1) : id);
const nomeOrigem = (id) => ORIGENS[id]?.nome ?? (id === 'maldicao' ? 'Maldição' : id);
const NOME_STATUS = { forca: 'Força', maestria_armas: 'Maestria em Armas', velocidade: 'Velocidade', vitalidade: 'Vitalidade', reserva_ce: 'Reserva CE' };

/** O status que paga e exige a árvore (hoje todos os pontos contam para ele; ver SITE em src/rpg/balance.js). */
const NOME_STAT_ARVORE = { tecnica_inata: 'Técnica Inata', reserva_ce: 'Energia' };
export const statDaArvore = (arvore) => NOME_STAT_ARVORE[arvore.stat] ?? 'Técnica Inata';

function lerPosse(db, id) {
  const linhas = db.prepare('SELECT tree_id, node_id, spent FROM skill_owned WHERE discord_id = ?').all(id);
  return { chaves: new Set(linhas.map((l) => `${l.tree_id}:${l.node_id}`)), gasto: linhas.reduce((s, l) => s + l.spent, 0) };
}

/** Por que a árvore inteira está fechada para essa ficha (null = aberta). Ver ≠ comprar: fechada ainda pode ser vista. */
function motivoDaArvore(ficha, arvore) {
  if (arvore.cla && ficha.cla !== arvore.cla) return `Exclusiva do clã ${nomeCla(arvore.cla)}`;
  if (arvore.origem && ficha.origem !== arvore.origem) return `Exige a origem ${nomeOrigem(arvore.origem)}${arvore.ouLiberacaoDaStaff ? ' (ou liberação da staff)' : ''}`;
  return null;
}

/** Lista do que falta para comprar o nó (vazia = comprável). */
function faltas(ficha, arvore, no, posse, investido) {
  const f = [];
  const arv = motivoDaArvore(ficha, arvore);
  if (arv) f.push(arv);
  if (ficha.nivel < no.nivel) f.push(`Nível ${no.nivel} (você está no ${ficha.nivel})`);
  for (const p of no.requer ?? []) {
    if (!posse.chaves.has(`${arvore.id}:${p}`)) f.push(`Requer ${arvore.nos.find((n) => n.id === p).nome}`);
  }
  if (investido < no.requisito) f.push(`${statDaArvore(arvore)} ${no.requisito} (você investiu ${investido})`);
  if (SITE.cobrarStatusSecundario) {
    for (const [stat, v] of Object.entries(no.exige ?? {})) {
      if ((ficha.atributos[stat] ?? 0) < v) f.push(`${NOME_STATUS[stat] ?? stat} ${v}`);
    }
  }
  if (ficha.pontos < no.pontos) f.push(`Faltam ${no.pontos - ficha.pontos} ponto(s) (custa ${no.pontos}, você tem ${ficha.pontos})`);
  return f;
}

/** O que o nó vira no combate hoje (só a árvore executável de teste, por enquanto). */
function viraCombate(arvore, no) {
  const t = ARVORES_DE_TESTE[arvore.id];
  return !!t && (t.habilidades.includes(no.id) || t.passivas.includes(no.id));
}

function visaoDoNo(ficha, arvore, no, posse, investido, camada) {
  const dono = posse.chaves.has(`${arvore.id}:${no.id}`);
  const motivos = dono ? [] : faltas(ficha, arvore, no, posse, investido);
  const secundarios = Object.entries(no.exige ?? {}).map(([s, v]) => `${NOME_STATUS[s] ?? s} ${v}`);
  return {
    id: no.id, nome: no.nome, tipo: no.tipo, rank: no.rank ?? null, col: camada.col, row: camada.row, pontos: no.pontos, nivel: no.nivel, requisito: no.requisito,
    requer: (no.requer ?? []).map((p) => arvore.nos.find((n) => n.id === p).nome),
    status: dono ? 'OWNED' : motivos.length === 0 ? 'BUYABLE' : 'LOCKED',
    motivos,
    // segundo requisito: só informativo enquanto o sistema de status não cobra
    avisos: SITE.cobrarStatusSecundario ? [] : secundarios.map((s) => `${s} (ainda não cobrado)`),
    regras: regrasDoNo(no),
    emCombate: viraCombate(arvore, no),
    proposta: arvore.proposta?.includes(no.id) ?? false,
    aguarda: no.aguarda ?? [],
  };
}

/** O estado que o site desenha: a ficha, o saldo e todas as árvores (as fechadas só em leitura). */
export function estado(db, userId) {
  const ficha = getFicha(db, userId);
  if (!ficha) return { authenticated: true, hasChar: false };
  const posse = lerPosse(db, userId);
  const investido = posse.gasto + ficha.pontos;
  return {
    authenticated: true,
    hasChar: true,
    char: {
      nome: ficha.name, nivel: ficha.nivel, cla: nomeCla(ficha.cla), origem: nomeOrigem(ficha.origem), pontos: ficha.pontos, gasto: posse.gasto, investido,
    },
    trees: ARVORES.map((arvore) => {
      const pos = layout(arvore);
      const nos = arvore.nos.map((no) => visaoDoNo(ficha, arvore, no, posse, investido, pos[no.id]));
      return {
        id: arvore.id, nome: arvore.nome, statNome: statDaArvore(arvore), base: arvore.base ?? false, aberta: motivoDaArvore(ficha, arvore) === null, motivo: motivoDaArvore(ficha, arvore),
        total: arvore.nos.reduce((s, n) => s + n.pontos, 0), comprados: nos.filter((n) => n.status === 'OWNED').length,
        colunas: Math.max(...nos.map((n) => n.col)) + 1, linhas: Math.max(...nos.map((n) => n.row)) + 1,
        arestas: arestas(arvore), nos,
      };
    }),
  };
}

/** Compra um nó. Tudo ou nada: revalida a ficha, a posse e o saldo dentro da transação; a chave primária barra o clique duplo. */
export function comprar(db, userId, treeId, nodeId) {
  return transacao(db, () => {
    const ficha = getFicha(db, userId);
    if (!ficha) throw new ErroDeSite('Você ainda não tem ficha. Crie uma com /ficha no Discord.');
    const arvore = REGISTRO[treeId];
    const no = arvore?.nos.find((n) => n.id === nodeId);
    if (!no) throw new ErroDeSite('Habilidade inexistente.');
    const posse = lerPosse(db, userId);
    if (posse.chaves.has(`${treeId}:${nodeId}`)) throw new ErroDeSite('Você já tem essa habilidade.');
    const motivos = faltas(ficha, arvore, no, posse, posse.gasto + ficha.pontos);
    if (motivos.length) throw new ErroDeSite(`Requisitos: ${motivos.join('; ')}.`);
    const r = db.prepare('UPDATE characters SET pontos = pontos - ? WHERE discord_id = ? AND pontos >= ?').run(no.pontos, userId, no.pontos);
    if (r.changes !== 1) throw new ErroDeSite('Saldo insuficiente.');
    db.prepare('INSERT INTO skill_owned (discord_id, tree_id, node_id, spent, at) VALUES (?, ?, ?, ?, ?)').run(userId, treeId, nodeId, no.pontos, Date.now());
    return { arvore: arvore.nome, habilidade: no.nome, custo: no.pontos, saldo: ficha.pontos - no.pontos };
  });
}

/** Habilidades e passivas COMPRADAS que o combate já sabe executar (a ponte site → bot). */
export function compradasParaCombate(db, userId) {
  const habilidades = [];
  const passivas = [];
  const linhas = db.prepare('SELECT tree_id, node_id FROM skill_owned WHERE discord_id = ?').all(userId);
  for (const { tree_id: arvore, node_id: no } of linhas) {
    const t = ARVORES_DE_TESTE[arvore];
    if (t?.habilidades.includes(no)) habilidades.push(no);
    if (t?.passivas.includes(no)) passivas.push(no);
  }
  return { habilidades, passivas };
}
