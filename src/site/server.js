// Servidor HTTP do site: node:http puro, no MESMO processo do bot (mesmo banco, mesmas funções de regra).
// createWebServer() monta sem escutar (os testes sobem em porta 0); startWebServer() escuta. Sem SESSION_SECRET o site não sobe e o bot segue.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  COOKIE, cookieSessao, criarSessao, criarState, criarUsados, lerCookies, lerSessao, stateValido, usarLink,
} from './auth.js';
import { siteConfig } from './config.js';
import { ErroDeSite, comprar, estado, subirAtributo } from './service.js';
import { simular } from './simulador.js';
import { ErroDeTema, trocarTema } from '../rpg/temas.js';
import { guardarAvatar } from '../rpg/avatar.js';

const PUBLIC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'public');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp4': 'video/mp4' };
const LIMITE_CORPO = 4096;

// Cabeçalhos de TODA resposta: nada em cache, sem sniffing, sem iframe, scripts só do próprio site (sem inline).
const SEGURANCA = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https:; frame-ancestors 'none'",
};

function responder(res, status, corpo, tipo = 'application/json; charset=utf-8', extra = {}) {
  res.writeHead(status, { ...SEGURANCA, 'Content-Type': tipo, ...extra });
  // texto e arquivos (Buffer) saem como estão; só objeto vira JSON (um Buffer virava {"type":"Buffer","data":[...]})
  res.end(typeof corpo === 'string' || Buffer.isBuffer(corpo) ? corpo : JSON.stringify(corpo));
}
const json = (res, status, corpo, extra) => responder(res, status, corpo, 'application/json; charset=utf-8', extra);
const redirecionar = (res, para, extra = {}) => { res.writeHead(302, { ...SEGURANCA, Location: para, ...extra }); res.end(); };

async function lerCorpo(req) {
  const partes = [];
  let total = 0;
  for await (const p of req) {
    total += p.length;
    if (total > LIMITE_CORPO) throw new ErroDeSite('Corpo grande demais.');
    partes.push(p);
  }
  try { return JSON.parse(Buffer.concat(partes).toString('utf8') || '{}'); } catch { throw new ErroDeSite('JSON inválido.'); }
}

export function createWebServer({ db, env = process.env, fetchImpl = fetch, agora = Date.now } = {}) {
  const cfg = siteConfig(env);
  const usados = criarUsados();
  const sessaoDe = (req) => lerSessao(lerCookies(req.headers.cookie)[COOKIE], cfg.segredo, agora());

  async function estatico(req, res, caminho) {
    const rel = caminho === '/' ? '/index.html' : caminho;
    const arquivo = path.resolve(PUBLIC_DIR, `.${rel}`);
    if (!arquivo.startsWith(PUBLIC_DIR + path.sep) || !TIPOS[path.extname(arquivo)]) return json(res, 404, { erro: 'Não encontrado.' });
    let dados;
    try { dados = await readFile(arquivo); } catch { return json(res, 404, { erro: 'Não encontrado.' }); }
    const tipo = TIPOS[path.extname(arquivo)];
    // Vídeo precisa de Range (o navegador pede pedaços e volta ao início no loop); o resto sai inteiro como antes
    const faixa = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
    if (faixa && tipo.startsWith('video/')) {
      const total = dados.length;
      const ini = faixa[1] === '' ? Math.max(0, total - Number(faixa[2])) : Number(faixa[1]);
      const fim = faixa[1] === '' || faixa[2] === '' ? total - 1 : Math.min(Number(faixa[2]), total - 1);
      if (!(ini <= fim) || ini >= total) return responder(res, 416, '', tipo, { 'Content-Range': `bytes */${total}` });
      return responder(res, 206, dados.subarray(ini, fim + 1), tipo, { 'Content-Range': `bytes ${ini}-${fim}/${total}`, 'Accept-Ranges': 'bytes' });
    }
    return responder(res, 200, dados, tipo, tipo.startsWith('video/') ? { 'Accept-Ranges': 'bytes' } : {});
  }

  async function oauthCallback(req, res, url) {
    const cookies = lerCookies(req.headers.cookie);
    const falha = (motivo) => { console.warn(`[site] login falhou: ${motivo}`); return redirecionar(res, '/?erro=login'); };
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    if (!code) return falha('sem_code');
    if (!cookies.dbz_state) return falha('sem_cookie');
    if (!stateValido(state, cfg.segredo)) return falha('state_invalido');
    if (cookies.dbz_state !== state) return falha('state_diferente');
    const troca = await fetchImpl('https://discord.com/api/oauth2/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: cfg.oauth.id, client_secret: cfg.oauth.segredo, grant_type: 'authorization_code', code, redirect_uri: `${cfg.url}/auth/callback`,
      }),
    });
    if (!troca.ok) return falha('troca_recusada');
    const { access_token: token } = await troca.json();
    const eu = await fetchImpl('https://discord.com/api/users/@me', { headers: { Authorization: `Bearer ${token}` } });
    if (!eu.ok) return falha('usuario_recusado');
    const { id, avatar } = await eu.json(); // o token do OAuth é descartado aqui: só o id e o hash da foto importam
    if (!/^\d{5,25}$/.test(String(id))) return falha('id_invalido');
    guardarAvatar(db, String(id), avatar);
    return redirecionar(res, '/', { 'Set-Cookie': [cookieSessao(criarSessao(id, cfg.segredo, agora()), { https: cfg.https }), `dbz_state=; Path=/auth; Max-Age=0`] });
  }

  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const { pathname } = url;

      if (pathname === '/auth/enter' && req.method === 'GET') { // link mágico do /site
        const id = usarLink(url.searchParams.get('t'), cfg.segredo, usados, agora());
        if (!id) return redirecionar(res, '/?erro=link');
        return redirecionar(res, '/', { 'Set-Cookie': cookieSessao(criarSessao(id, cfg.segredo, agora()), { https: cfg.https }) });
      }
      if (pathname === '/auth/login' && req.method === 'GET' && cfg.oauth) {
        const state = criarState(cfg.segredo);
        // O cookie do state precisa sobreviver à volta do Discord (cross-site): SameSite None + Secure em https; em http de dev, Lax.
        const cookie = `dbz_state=${state}; Path=/auth; HttpOnly; Max-Age=600; SameSite=${cfg.https ? 'None; Secure' : 'Lax'}`;
        const q = new URLSearchParams({ client_id: cfg.oauth.id, redirect_uri: `${cfg.url}/auth/callback`, response_type: 'code', scope: 'identify', state, prompt: 'none' });
        return redirecionar(res, `https://discord.com/oauth2/authorize?${q}`, { 'Set-Cookie': cookie });
      }
      if (pathname === '/auth/callback' && req.method === 'GET' && cfg.oauth) return await oauthCallback(req, res, url);

      if (pathname === '/api/state' && req.method === 'GET') {
        const id = sessaoDe(req);
        return json(res, 200, id ? estado(db, id) : { authenticated: false, oauth: !!cfg.oauth });
      }

      if (req.method === 'POST') {
        // Toda escrita: Origin igual ao Host (403), JSON (415), corpo pequeno (400), sessão (401).
        const origem = req.headers.origin;
        if (origem && new URL(origem).host !== req.headers.host) return json(res, 403, { ok: false, erro: 'Origem não permitida.' });
        if (!String(req.headers['content-type'] ?? '').startsWith('application/json')) return json(res, 415, { ok: false, erro: 'Use JSON.' });
        if (pathname === '/auth/logout') return json(res, 200, { ok: true }, { 'Set-Cookie': cookieSessao('', { https: cfg.https, maxAge: 0 }) });
        if (pathname === '/api/buy') {
          const id = sessaoDe(req);
          if (!id) return json(res, 401, { ok: false, erro: 'Entre pelo Discord primeiro.' });
          try {
            const { arvore, no } = await lerCorpo(req);
            const recibo = comprar(db, id, String(arvore), String(no));
            return json(res, 200, { ok: true, recibo, state: estado(db, id) });
          } catch (e) {
            if (e instanceof ErroDeSite) return json(res, 400, { ok: false, erro: e.message });
            throw e;
          }
        }
        if (pathname === '/api/attr') {
          const id = sessaoDe(req);
          if (!id) return json(res, 401, { ok: false, erro: 'Entre pelo Discord primeiro.' });
          try {
            const { atributo } = await lerCorpo(req);
            const recibo = subirAtributo(db, id, String(atributo));
            return json(res, 200, { ok: true, recibo, state: estado(db, id) });
          } catch (e) {
            if (e instanceof ErroDeSite) return json(res, 400, { ok: false, erro: e.message });
            throw e;
          }
        }
        if (pathname === '/api/theme') {
          const id = sessaoDe(req);
          if (!id) return json(res, 401, { ok: false, erro: 'Entre pelo Discord primeiro.' });
          try {
            const { tema } = await lerCorpo(req);
            trocarTema(db, id, tema);
            return json(res, 200, { ok: true, state: estado(db, id) });
          } catch (e) {
            if (e instanceof ErroDeTema) return json(res, 400, { ok: false, erro: e.message });
            throw e;
          }
        }
        if (pathname === '/api/simulate') {
          const id = sessaoDe(req);
          if (!id) return json(res, 401, { ok: false, erro: 'Entre pelo Discord primeiro.' });
          try {
            return json(res, 200, { ok: true, ...simular(db, id, await lerCorpo(req)) });
          } catch (e) {
            if (e instanceof ErroDeSite) return json(res, 400, { ok: false, erro: e.message });
            throw e;
          }
        }
        return json(res, 404, { ok: false, erro: 'Não encontrado.' });
      }

      if (req.method === 'GET') return await estatico(req, res, pathname);
      return json(res, 405, { erro: 'Método não permitido.' });
    } catch (e) {
      console.error('[site]', e); // nunca vaze stack para o navegador
      json(res, 500, { ok: false, erro: 'Erro interno.' });
    }
  });
}

/** Escuta. Só sobe com SESSION_SECRET; qualquer falha é logada e o bot continua. */
export function startWebServer(db, env = process.env) {
  const cfg = siteConfig(env);
  if (!cfg.ligado) { console.log('[site] desligado (defina SESSION_SECRET com 32+ caracteres no .env para ligar).'); return null; }
  const servidor = createWebServer({ db, env });
  servidor.on('error', (e) => console.error('[site] não subiu:', e.message));
  servidor.listen(cfg.porta, cfg.host, () => console.log(`[site] no ar em ${cfg.url} (escutando ${cfg.host}:${cfg.porta})`));
  return servidor;
}
