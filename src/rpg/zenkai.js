// Zenkai (Saiyajin): depois de um PvP, quem termina com pouca vida ganha parte dos pontos de um treino, com recarga.
// PvP e treinos ainda NÃO existem: quem implementar o PvP chama `aplicarZenkai` ao fim da luta, passando quanto um treino pagaria.
import { ZENKAI } from './balance.js';
import { getFicha, transacao } from './ficha-service.js';

const CHAVE = 'zenkai';

/** Pontos que o Zenkai paga (regra pura): 0 se a vida ficou em 15% ou mais, ou se ainda está em recarga. */
export function pontosDoZenkai({ vida, vidaMax, pontosDoTreino, ultimoUso = null, agora = Date.now() }) {
  if (!(vida * 100 < vidaMax * ZENKAI.vidaAbaixoPct)) return 0;
  if (ultimoUso !== null && agora - ultimoUso < ZENKAI.recargaMs) return 0;
  if (!(pontosDoTreino > 0)) return 0;
  return Math.max(1, Math.floor(pontosDoTreino * ZENKAI.fracaoDoTreino));
}

/** Paga o Zenkai a quem comprou a passiva: confere posse, vida e recarga, credita os pontos e marca o uso, tudo numa transação. */
export function aplicarZenkai(db, id, { vida, vidaMax, pontosDoTreino, agora = Date.now() }) {
  return transacao(db, () => {
    if (!getFicha(db, id) || !db.prepare("SELECT 1 FROM skill_owned WHERE discord_id = ? AND node_id = 'zenkai'").get(id)) return 0;
    const ultimoUso = db.prepare('SELECT at FROM recargas WHERE discord_id = ? AND chave = ?').get(id, CHAVE)?.at ?? null;
    const pontos = pontosDoZenkai({ vida, vidaMax, pontosDoTreino, ultimoUso, agora });
    if (!pontos) return 0;
    db.prepare('UPDATE characters SET pontos = pontos + ? WHERE discord_id = ?').run(pontos, id);
    db.prepare('INSERT INTO recargas (discord_id, chave, at) VALUES (?, ?, ?) ON CONFLICT (discord_id, chave) DO UPDATE SET at = excluded.at').run(id, CHAVE, agora);
    return pontos;
  });
}
