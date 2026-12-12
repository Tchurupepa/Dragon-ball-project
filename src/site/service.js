// Serviço do site: AUTORIDADE das compras, mesmo banco e mesmas regras do bot. Toda escrita é uma transação revalidada.
import { ARVORES, REGISTRO, regrasDe } from '../combat/arvores.js';
import { RACAS, ORIGENS } from '../rpg/dados.js';
import { getFicha, transacao } from '../rpg/ficha-service.js';
import { arestas, layout } from './arvores.js';

export class ErroDeSite extends Error {}

const lerPosse = (db, id) => {
  const linhas = db.prepare('SELECT tree_id, node_id, spent FROM skill_owned WHERE discord_id = ?').all(id);
  return { ids: new Set(linhas.map((l) => l.node_id)), gasto: linhas.reduce((s, l) => s + l.spent, 0) };
};
const motivoDaArvore = (ficha, a) => (a.raca && ficha.raca !== a.raca ? `Exclusiva da raça ${RACAS[a.raca].nome}` : null);

function faltas(ficha, a, no, posse) {
  const f = [];
  const arv = motivoDaArvore(ficha, a);
  if (arv) f.push(arv);
  if (ficha.nivel < no.nivel) f.push(`Nível ${no.nivel} (você está no ${ficha.nivel})`);
  for (const p of no.requer) if (!posse.ids.has(p)) f.push(`Requer ${a.nos.find((n) => n.id === p).nome}`);
  if (ficha.pontos < no.pontos) f.push(`Faltam ${no.pontos - ficha.pontos} ponto(s) (custa ${no.pontos}, você tem ${ficha.pontos})`);
  return f;
}

export function estado(db, userId) {
  const ficha = getFicha(db, userId);
  if (!ficha) return { authenticated: true, hasChar: false };
  const posse = lerPosse(db, userId);
  return {
    authenticated: true,
    hasChar: true,
    char: { nome: ficha.name, nivel: ficha.nivel, raca: RACAS[ficha.raca].nome, origem: ORIGENS[ficha.origem].nome, pontos: ficha.pontos, gasto: posse.gasto },
    trees: ARVORES.map((a) => {
      const pos = layout(a);
      const nos = a.nos.map((no) => {
        const dono = posse.ids.has(no.id);
        const motivos = dono ? [] : faltas(ficha, a, no, posse);
        return {
          id: no.id, nome: no.nome, tipo: no.tipo, rank: no.rank ?? null, col: pos[no.id].col, row: pos[no.id].row,
          pontos: no.pontos, nivel: no.nivel, requisito: no.requisito, requer: no.requer.map((p) => a.nos.find((n) => n.id === p).nome),
          status: dono ? 'OWNED' : motivos.length ? 'LOCKED' : 'BUYABLE', motivos, regras: regrasDe(no), descricao: no.descricao ?? null,
        };
      });
      return {
        id: a.id, nome: a.nome, aberta: !motivoDaArvore(ficha, a), motivo: motivoDaArvore(ficha, a),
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
    const r = db.prepare('UPDATE characters SET pontos = pontos - ? WHERE discord_id = ? AND pontos >= ?').run(no.pontos, userId, no.pontos);
    if (Number(r.changes) !== 1) throw new ErroDeSite('Saldo insuficiente.');
    db.prepare('INSERT INTO skill_owned (discord_id, tree_id, node_id, spent, at) VALUES (?, ?, ?, ?, ?)').run(userId, treeId, nodeId, no.pontos, Date.now());
    return { habilidade: no.nome, custo: no.pontos, saldo: ficha.pontos - no.pontos };
  });
}

/** Ids dos nós comprados (a ponte site → bot). */
export const nosComprados = (db, userId) => db.prepare('SELECT node_id FROM skill_owned WHERE discord_id = ?').all(userId).map((l) => l.node_id);
