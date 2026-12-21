// Sessão de luta por canal (JSON) e recompensa. Síncrono: sem await entre ler e gravar.
import { TALENTOS } from '../rpg/dados.js';
import { derivados } from '../rpg/progressao.js';
import { ErroDeFicha, concederXp, getFicha, transacao } from '../rpg/ficha-service.js';
import { nosComprados } from '../site/service.js';
import { REGISTRO } from './arvores.js';
import { INIMIGOS, SESSION_VERSION } from './balance.js';
import { ErroDeCombate, aplicar, criarCombate } from './motor.js';

export { ErroDeCombate };

const ler = (row) => {
  if (!row) return null;
  const estado = JSON.parse(row.state);
  return estado.v === SESSION_VERSION ? { ...row, estado } : null;
};
export const getCombate = (db, canal) => ler(db.prepare('SELECT * FROM combats WHERE channel_id = ?').get(canal));
export const getCombateDoJogador = (db, dono) => ler(db.prepare('SELECT * FROM combats WHERE owner_id = ?').get(dono));
const gravar = (db, canal, dono, estado) => db.prepare(`INSERT INTO combats (channel_id, owner_id, state, updated_at) VALUES (?, ?, ?, ?)
  ON CONFLICT (channel_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at`).run(canal, dono, JSON.stringify(estado), Date.now());

/** `arvore` (teste) libera todos os nós daquela árvore; além disso valem os nós comprados no site. */
export function iniciarTreino(db, canal, dono, { nomeDiscord, arvore = null, inimigo = 'saibaman' } = {}) {
  if (arvore && !REGISTRO[arvore]) throw new ErroDeCombate('Árvore desconhecida.');
  const alvo = INIMIGOS[inimigo];
  if (!alvo) throw new ErroDeCombate('Inimigo desconhecido.');
  return transacao(db, () => {
    if (getCombate(db, canal)) throw new ErroDeCombate('Já existe uma luta neste canal.');
    if (getCombateDoJogador(db, dono)) throw new ErroDeCombate('Você já está em outra luta. Termine ou fuja dela primeiro.');
    const ficha = getFicha(db, dono);
    const nos = new Set(nosComprados(db, dono));
    if (arvore) for (const n of REGISTRO[arvore].nos) if (!n.raca || n.raca === ficha?.raca) nos.add(n.id); // nó de raça respeita a raça
    const estado = criarCombate({
      jogador: {
        id: dono, nome: ficha?.name ?? nomeDiscord ?? 'Lutador', emoji: '🥋', vidaMax: ficha ? derivados(ficha).vidaMax : 100,
        atributos: ficha?.atributos ?? {}, nos: [...nos], passivo: ficha ? TALENTOS[ficha.talento]?.bonus : {},
      },
      inimigo: alvo,
    });
    estado.inimigo = alvo.id;
    gravar(db, canal, dono, estado);
    return estado;
  });
}

function finalizar(db, canal, estado) {
  let recompensa = null;
  if (estado.fim.vencedor === 'jogador') {
    const dono = estado.participantes.find((p) => p.lado === 'jogador').id;
    try { recompensa = concederXp(db, dono, INIMIGOS[estado.inimigo].xp, 'combate', estado.id); } catch (e) { if (!(e instanceof ErroDeFicha)) throw e; }
  }
  // histórico do perfil: vitória, derrota ou fuga (a luta abandonada pela staff não conta). combate_id único = nunca registra duas vezes
  const jogador = estado.participantes.find((p) => p.lado === 'jogador');
  const resultado = estado.fim.vencedor === 'jogador' ? 'vitoria' : estado.fim.fugiu ? 'fuga' : 'derrota';
  db.prepare('INSERT OR IGNORE INTO combat_log (combate_id, discord_id, inimigo, resultado, xp, rodadas, at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(estado.id, jogador.id, estado.inimigo, resultado, recompensa && !recompensa.duplicate ? recompensa.pago : 0, estado.rodada ?? 0, Date.now());
  db.prepare('DELETE FROM combats WHERE channel_id = ?').run(canal);
  return recompensa;
}

export function agir(db, canal, dono, acao, seq) {
  const row = getCombate(db, canal);
  if (!row) throw new ErroDeCombate('Não há luta neste canal.');
  if (row.owner_id !== dono) throw new ErroDeCombate('Esta não é a sua luta.');
  if (row.estado.fim) return { estado: row.estado, desatualizado: false, recompensa: finalizar(db, canal, row.estado) };
  if (seq !== row.estado.seq) return { estado: row.estado, desatualizado: true, recompensa: null };
  const estado = aplicar(row.estado, acao);
  gravar(db, canal, dono, estado);
  return { estado, desatualizado: false, recompensa: estado.fim ? finalizar(db, canal, estado) : null };
}

/** Tenta fugir (ação do motor, com chance e custo da ação comum). Se der certo, `estado.fim.fugiu` é true e a luta já foi apagada. */
export function fugir(db, canal, dono, seq = null) {
  const row = getCombate(db, canal);
  if (!row || row.owner_id !== dono) throw new ErroDeCombate('Não há luta sua neste canal.');
  return agir(db, canal, dono, { tipo: 'fugir' }, seq ?? row.estado.seq);
}

/** Desiste da luta sem chance de falhar (sem XP). Para quando o jogador some ou a staff encerra. */
export function abandonar(db, canal, dono) {
  const row = getCombate(db, canal);
  if (!row || row.owner_id !== dono) throw new ErroDeCombate('Não há luta sua neste canal.');
  db.prepare('DELETE FROM combats WHERE channel_id = ?').run(canal);
  return row.estado;
}
