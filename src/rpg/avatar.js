// Foto do Discord do jogador para o topo do site. Guardamos só o HASH do avatar (o bot o vê no /site e o OAuth o devolve);
// a URL é montada aqui, sempre no CDN do Discord, então um valor estranho no banco nunca vira link arbitrário.

const HASH = /^(a_)?[0-9a-f]{32}$/;
const ID = /^\d{5,25}$/;

/** Grava o hash do avatar (ou null, para quem usa a foto padrão) na ficha. Sem ficha, não faz nada. */
export function guardarAvatar(db, userId, hash) {
  const valor = typeof hash === 'string' && HASH.test(hash) ? hash : null;
  db.prepare('UPDATE characters SET avatar = ? WHERE discord_id = ?').run(valor, userId);
  return valor;
}

/** URL da foto: o avatar guardado, ou a foto padrão do Discord (que depende do id). */
export function avatarUrl(userId, hash) {
  if (typeof hash === 'string' && HASH.test(hash) && ID.test(String(userId))) return `https://cdn.discordapp.com/avatars/${userId}/${hash}.png?size=96`;
  const indice = ID.test(String(userId)) ? Number((BigInt(userId) >> 22n) % 6n) : 0;
  return `https://cdn.discordapp.com/embed/avatars/${indice}.png`;
}
