// Configuração do site, lida do ambiente. O site só liga com SESSION_SECRET (>= 32 caracteres); sem ele o bot segue normal.
// OAuth do Discord é opcional (DISCORD_CLIENT_ID + DISCORD_CLIENT_SECRET): sem ele, o login é pelo link mágico do comando /site.
export function siteConfig(env = process.env) {
  const segredo = env.SESSION_SECRET ?? '';
  const porta = Number(env.SITE_PORT ?? 3000);
  const url = (env.SITE_URL ?? `http://localhost:${porta}`).replace(/\/+$/, '');
  return {
    ligado: segredo.length >= 32,
    segredo,
    porta,
    host: env.SITE_HOST ?? '127.0.0.1',
    url,
    https: url.startsWith('https://'),
    oauth: env.DISCORD_CLIENT_ID && env.DISCORD_CLIENT_SECRET ? { id: env.DISCORD_CLIENT_ID, segredo: env.DISCORD_CLIENT_SECRET } : null,
  };
}
