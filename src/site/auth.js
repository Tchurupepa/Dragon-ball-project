// Autenticação do site, sem biblioteca: sessão assinada (cookie), link mágico de uso único e `state` do OAuth.
// A identidade vem SÓ do cookie assinado (o corpo de uma requisição nunca diz quem você é). Cada assinatura tem um "domínio" próprio,
// para que um token de um tipo nunca valha como outro.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const COOKIE = 'jjk_sessao';
export const SESSAO_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias
export const LINK_MS = 10 * 60 * 1000; // 10 minutos
const ID_VALIDO = /^\d{5,25}$/;

const assinar = (dominio, dado, segredo) => createHmac('sha256', segredo).update(`${dominio}:${dado}`).digest('base64url');
function iguais(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Sessão: `idDiscord.expiraEmMs.assinatura`. */
export function criarSessao(userId, segredo, agora = Date.now()) {
  const dado = `${userId}.${agora + SESSAO_MS}`;
  return `${dado}.${assinar('sessao', dado, segredo)}`;
}

/** Devolve o id do Discord se a sessão é autêntica e não expirou; senão null. */
export function lerSessao(token, segredo, agora = Date.now()) {
  const [id, expira, assinatura, sobra] = String(token ?? '').split('.');
  if (sobra !== undefined || !ID_VALIDO.test(id ?? '') || !(Number(expira) > agora)) return null;
  return iguais(assinatura, assinar('sessao', `${id}.${expira}`, segredo)) ? id : null;
}

/** Link mágico (gerado pelo /site no bot): `idDiscord.expira.nonce.assinatura`, uso único. */
export function criarLink(userId, segredo, agora = Date.now()) {
  const dado = `${userId}.${agora + LINK_MS}.${randomBytes(12).toString('base64url')}`;
  return `${dado}.${assinar('link', dado, segredo)}`;
}

/** Guarda os nonces já usados (em memória; o link vale 10 min, então o conjunto é podado sozinho). */
export function criarUsados() { return new Map(); }

/** Troca o link mágico pelo id do Discord. Uso único: o mesmo link falha na segunda vez. */
export function usarLink(token, segredo, usados, agora = Date.now()) {
  const [id, expira, nonce, assinatura, sobra] = String(token ?? '').split('.');
  if (sobra !== undefined || !ID_VALIDO.test(id ?? '') || !nonce || !(Number(expira) > agora)) return null;
  if (!iguais(assinatura, assinar('link', `${id}.${expira}.${nonce}`, segredo))) return null;
  for (const [n, ate] of usados) if (ate <= agora) usados.delete(n);
  if (usados.has(nonce)) return null;
  usados.set(nonce, Number(expira));
  return id;
}

/** `state` do OAuth: aleatório + assinatura, guardado num cookie curto e conferido na volta. */
export function criarState(segredo) {
  const dado = randomBytes(16).toString('base64url');
  return `${dado}.${assinar('state', dado, segredo)}`;
}
export function stateValido(state, segredo) {
  const [dado, assinatura, sobra] = String(state ?? '').split('.');
  return sobra === undefined && !!dado && iguais(assinatura, assinar('state', dado, segredo));
}

export function lerCookies(cabecalho) {
  const mapa = {};
  for (const parte of String(cabecalho ?? '').split(';')) {
    const i = parte.indexOf('=');
    if (i > 0) mapa[parte.slice(0, i).trim()] = decodeURIComponent(parte.slice(i + 1).trim());
  }
  return mapa;
}

/** Cookie de sessão: HttpOnly, SameSite Lax, 7 dias; `Secure` em https. */
export const cookieSessao = (valor, { https = false, maxAge = SESSAO_MS / 1000 } = {}) =>
  `${COOKIE}=${valor}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${https ? '; Secure' : ''}`;
