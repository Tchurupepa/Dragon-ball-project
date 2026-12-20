// Inventário do jogador: o que ele tem (item + quantidade). O CATÁLOGO descreve cada item; começa vazio de propósito:
// os itens do jogo serão definidos pelo dono. Item gravado sem entrada no catálogo aparece com o próprio id (nunca some).
import { transacao } from './ficha-service.js';

/** id -> { nome, descricao, tipo }. Exemplo de uma entrada: esfera_1: { nome: 'Esfera do Dragão de 1 estrela', descricao: '...', tipo: 'especial' } */
export const CATALOGO = {};

export class ErroDeInventario extends Error {}

export function listar(db, userId) {
  return db.prepare('SELECT item, quantidade FROM inventario WHERE discord_id = ? ORDER BY at, item').all(userId).map((l) => {
    const c = CATALOGO[l.item];
    return { id: l.item, nome: c?.nome ?? l.item, descricao: c?.descricao ?? null, tipo: c?.tipo ?? null, quantidade: l.quantidade };
  });
}

/** Dá `quantidade` do item. Só aceita item do catálogo (sem catálogo, ninguém ganha item por engano). */
export function conceder(db, userId, item, quantidade = 1) {
  if (!Object.hasOwn(CATALOGO, item)) throw new ErroDeInventario('Item desconhecido.');
  if (!Number.isInteger(quantidade) || quantidade < 1) throw new ErroDeInventario('Quantidade inválida.');
  return transacao(db, () => {
    db.prepare(`INSERT INTO inventario (discord_id, item, quantidade, at) VALUES (?, ?, ?, ?)
      ON CONFLICT (discord_id, item) DO UPDATE SET quantidade = quantidade + excluded.quantidade`).run(userId, item, quantidade, Date.now());
  });
}
