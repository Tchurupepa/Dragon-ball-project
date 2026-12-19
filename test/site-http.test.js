import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { migrate } from '../src/db/migrations.js';
import { confirmarFicha, iniciarRascunho } from '../src/rpg/ficha-service.js';
import { COOKIE, criarLink, criarSessao, criarUsados, lerSessao, usarLink } from '../src/site/auth.js';
import { siteConfig } from '../src/site/config.js';
import { createWebServer } from '../src/site/server.js';

const SEGREDO = 'segredo-de-teste-com-mais-de-trinta-e-dois-caracteres';
const ID = '123456789012345678';
const banco = () => {
  const db = new DatabaseSync(':memory:');
  migrate(db);
  iniciarRascunho(db, ID, { nome: 'Kairo', idade: 18, historia: 'Um lutador vindo das montanhas do leste.' }, () => 0);
  confirmarFicha(db, ID);
  return db;
};
async function subir(db) {
  const s = createWebServer({ db, env: { SESSION_SECRET: SEGREDO, SITE_URL: 'http://localhost' } });
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
  return { base: `http://127.0.0.1:${s.address().port}`, fechar: () => new Promise((ok) => s.close(ok)) };
}
const post = (base, caminho, corpo, h = {}) => fetch(base + caminho, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify(corpo) });

test('sessão e link mágico: assinados, com validade, uso único e sem trocar um pelo outro', () => {
  const t = criarSessao(ID, SEGREDO, 1000);
  assert.equal(lerSessao(t, SEGREDO, 2000), ID);
  assert.equal(lerSessao(`${t}x`, SEGREDO, 2000), null);
  const usados = criarUsados();
  const link = criarLink(ID, SEGREDO, 1000);
  assert.equal(lerSessao(link, SEGREDO, 2000), null);
  assert.equal(usarLink(link, SEGREDO, usados, 2000), ID);
  assert.equal(usarLink(link, SEGREDO, usados, 3000), null);
  assert.equal(siteConfig({ SESSION_SECRET: 'curto' }).ligado, false);
  assert.equal(siteConfig({}).porta, 3000);
});

test('HTTP: página de verdade, cabeçalhos, 401 sem sessão, 403 de outra origem, 404 fora de public', async () => {
  const { base, fechar } = await subir(banco());
  try {
    const p = await fetch(`${base}/`);
    assert.match(p.headers.get('content-type'), /^text\/html/);
    assert.ok((await p.text()).startsWith('<!doctype html>'));
    assert.equal(p.headers.get('cache-control'), 'no-store');
    assert.match(p.headers.get('content-security-policy'), /script-src 'self'/);
    assert.equal((await post(base, '/api/buy', { arvore: 'tartaruga', no: 'ensinamentos_da_tartaruga' })).status, 401);
    assert.equal((await post(base, '/api/buy', {}, { Origin: 'http://evil.example' })).status, 403);
    assert.equal((await fetch(`${base}/package.json`)).status, 404);
  } finally { await fechar(); }
});

test('HTTP: link do /site → cookie → compra → saldo', async () => {
  const { base, fechar } = await subir(banco());
  try {
    const r = await fetch(`${base}/auth/enter?t=${criarLink(ID, SEGREDO)}`, { redirect: 'manual' });
    const cookie = r.headers.get('set-cookie').split(';')[0];
    assert.ok(cookie.startsWith(`${COOKIE}=`));
    const e = await (await fetch(`${base}/api/state`, { headers: { Cookie: cookie } })).json();
    assert.equal(e.char.pontos, 4);
    const c = await (await post(base, '/api/buy', { arvore: 'tartaruga', no: 'ensinamentos_da_tartaruga' }, { Cookie: cookie })).json();
    assert.equal(c.state.char.pontos, 3);
  } finally { await fechar(); }
});

test('front: sem HTML montado como texto nem atributo style (CSP)', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.ok(!/innerHTML|insertAdjacentHTML|cssText|setAttribute\(\s*['"]style/.test(app.replace(/\/\/.*$/gm, '')));
});
