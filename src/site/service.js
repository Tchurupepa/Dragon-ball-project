// Serviço do site: AUTORIDADE das compras, mesmo banco e mesmas regras do bot. Toda escrita é uma transação revalidada.
import { ARVORES, NOS, REGISTRO, regrasDe } from '../combat/arvores.js';
import { RACAS, ORIGENS, VARIANTES, varianteDe } from '../rpg/dados.js';
import { getFicha, transacao } from '../rpg/ficha-service.js';
import { arestas, layout } from './arvores.js';

export class ErroDeSite extends Error {}

const lerPosse = (db, id) => {
  const linhas = db.prepare('SELECT tree_id, node_id, spent FROM skill_owned WHERE discord_id = ?').all(id);
  return { ids: new Set(linhas.map((l) => l.node_id)), gasto: linhas.reduce((s, l) => s + l.spent, 0) };
};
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
    char: { nome: ficha.name, nivel: ficha.nivel, raca: RACAS[ficha.raca].nome, variante: VARIANTES[ficha.raca]?.[varianteDe(ficha)]?.nome ?? null, origem: ORIGENS[ficha.origem].nome, pontos: ficha.pontos, gasto: posse.gasto },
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
        id: a.id, nome: a.nome, raca: a.raca ?? null, variante: a.variante ?? null, varianteNome: a.variante ? VARIANTES[a.raca][a.variante].nome : null,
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
    const r = db.prepare('UPDATE characters SET pontos = pontos - ? WHERE discord_id = ? AND pontos >= ?').run(no.pontos, userId, no.pontos);
    if (Number(r.changes) !== 1) throw new ErroDeSite('Saldo insuficiente.');
    db.prepare('INSERT INTO skill_owned (discord_id, tree_id, node_id, spent, at) VALUES (?, ?, ?, ?, ?)').run(userId, treeId, nodeId, no.pontos, Date.now());
    return { habilidade: no.nome, custo: no.pontos, saldo: ficha.pontos - no.pontos };
  });
}

/** Ids dos nós comprados (a ponte site → bot). */
export const nosComprados = (db, userId) => db.prepare('SELECT node_id FROM skill_owned WHERE discord_id = ?').all(userId).map((l) => l.node_id);
