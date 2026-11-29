// Serviço do combate: carrega/grava a sessão (JSON por canal) e paga a recompensa. Síncrono: sem await entre ler e gravar.
import { derivados } from '../rpg/progressao.js';
import { ErroDeFicha, concederXp, getFicha, transacao } from '../rpg/ficha-service.js';
import { MALDICAO_GRAU4, POOL_STAMINA, PUNHOS, SESSION_VERSION } from './balance.js';
import { ErroDeCombate, aplicar, criarCombate } from './motor.js';
import { compradasParaCombate } from '../site/service.js';
import { ARVORES_DE_TESTE, habilidadesDe } from './tecnicas.js';

export { ErroDeCombate };

const ler = (row) => {
  if (!row) return null;
  const estado = JSON.parse(row.state);
  // Sessões gravadas antes da Stamina existir: enche o pool para não quebrar a luta em andamento.
  for (const p of estado.participantes ?? []) {
    if (p.stamina === undefined) { p.stamina = POOL_STAMINA; p.staminaMax = POOL_STAMINA; }
    p.passivas ??= [];
    p.temp ??= 0;
  }
  return estado.v === SESSION_VERSION ? { ...row, estado } : null;
};

export const getCombate = (db, canal) => ler(db.prepare('SELECT * FROM combats WHERE channel_id = ?').get(canal));
export const getCombateDoJogador = (db, dono) => ler(db.prepare('SELECT * FROM combats WHERE owner_id = ?').get(dono));

function gravar(db, canal, dono, estado) {
  db.prepare(`INSERT INTO combats (channel_id, owner_id, state, updated_at) VALUES (?, ?, ?, ?)
    ON CONFLICT (channel_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at`)
    .run(canal, dono, JSON.stringify(estado), Date.now());
}

/** Abre um treino contra uma Maldição de Grau 4. A ficha é "congelada" na montagem; sem ficha, usa atributos zerados. */
export function iniciarTreino(db, canal, dono, { nomeDiscord, modoTeste = false, arvore = null } = {}) {
  if (arvore && !ARVORES_DE_TESTE[arvore]) throw new ErroDeCombate('Árvore de teste desconhecida.');
  return transacao(db, () => {
    if (getCombate(db, canal)) throw new ErroDeCombate('Já existe uma luta neste canal.');
    if (getCombateDoJogador(db, dono)) throw new ErroDeCombate('Você já está em outra luta. Termine ou fuja dela primeiro.');
    const ficha = getFicha(db, dono);
    const atributos = ficha?.atributos ?? {};
    const habilidades = new Set(habilidadesDe(ficha?.tecnica));
    const teste = arvore ? ARVORES_DE_TESTE[arvore] : null;
    if (teste) for (const id of teste.habilidades) habilidades.add(id);
    else if (modoTeste) for (const id of ['azul', 'vermelho', 'punho_energia']) habilidades.add(id);
    // Ponte site → bot: o que o jogador COMPROU no site e o combate já sabe executar entra no kit (no modo de teste, a árvore inteira já entrou).
    const compradas = compradasParaCombate(db, dono);
    for (const id of compradas.habilidades) habilidades.add(id);
    const passivas = teste?.passivas ?? compradas.passivas;
    let vidaMax = ficha ? derivados(ficha).vidaMax : 100;
    if (passivas.includes('corpo_macico')) vidaMax = Math.round(vidaMax * (1 + PUNHOS.corpoMacico.vidaPct / 100));
    const estado = criarCombate({
      jogador: {
        id: dono, nome: ficha?.name ?? nomeDiscord ?? 'Feiticeiro', emoji: '🔷',
        vidaMax, atributos, habilidades: [...habilidades], passivas,
      },
      inimigo: { ...MALDICAO_GRAU4, ataque: MALDICAO_GRAU4.ataque },
    });
    gravar(db, canal, dono, estado);
    return estado;
  });
}

/** Quem paga é a mesma função que decide a vitória: o fim da sessão. Idempotente por (fonte, ref = id da sessão). */
function finalizar(db, canal, estado) {
  let recompensa = null;
  if (estado.fim.vencedor === 'jogador') {
    const dono = estado.participantes.find((p) => p.lado === 'jogador').id;
    try { recompensa = concederXp(db, dono, MALDICAO_GRAU4.xp, 'combate', estado.id); } catch (e) { if (!(e instanceof ErroDeFicha)) throw e; }
  }
  db.prepare('DELETE FROM combats WHERE channel_id = ?').run(canal);
  return recompensa;
}

/**
 * Aplica uma ação. `seq` é o do cartão clicado: botão de cartão velho não executa nada (devolve a tela atual).
 * @returns {{ estado, desatualizado: boolean, recompensa: object|null }}
 */
export function agir(db, canal, dono, acao, seq) {
  const row = getCombate(db, canal);
  if (!row) throw new ErroDeCombate('Não há luta neste canal.');
  if (row.owner_id !== dono) throw new ErroDeCombate('Esta não é a sua luta.');
  // Luta que um restart deixou gravada já terminada: termina o pagamento (idempotente) e fecha.
  if (row.estado.fim) return { estado: row.estado, desatualizado: false, recompensa: finalizar(db, canal, row.estado) };
  if (seq !== row.estado.seq) return { estado: row.estado, desatualizado: true, recompensa: null };
  const estado = aplicar(row.estado, acao);
  gravar(db, canal, dono, estado);
  const recompensa = estado.fim ? finalizar(db, canal, estado) : null;
  return { estado, desatualizado: false, recompensa };
}

/** Foge: encerra a luta sem recompensa. */
export function fugir(db, canal, dono) {
  const row = getCombate(db, canal);
  if (!row || row.owner_id !== dono) throw new ErroDeCombate('Não há luta sua neste canal.');
  db.prepare('DELETE FROM combats WHERE channel_id = ?').run(canal);
  return row.estado;
}
