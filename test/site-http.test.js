import test from 'node:test';
import assert from 'node:assert/strict';
import { TALENTOS } from '../src/rpg/dados.js';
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
    const mapa = await fetch(`${base}/img/mapa.jpg`);
    assert.equal(mapa.status, 200);
    assert.equal(mapa.headers.get('content-type'), 'image/jpeg', 'o mapa do mundo precisa do tipo certo');
    assert.equal((await fetch(`${base}/intro.js`)).status, 200, 'a abertura do site precisa ser servida');
    assert.equal((await fetch(`${base}/intro.css`)).status, 200);
    const video = await fetch(`${base}/video/cristal-laranja.mp4`, { headers: { Range: 'bytes=0-99' } });
    assert.equal(video.status, 206, 'o vídeo da abertura precisa aceitar Range');
    assert.equal(video.headers.get('content-type'), 'video/mp4');
    assert.equal((await video.arrayBuffer()).byteLength, 100);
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
    assert.deepEqual([...new Set(e.trees.map((t) => t.grupo))].sort(), ['geral', 'mestre', 'raca']);
    assert.equal(e.char.atributos.length, 5);
    assert.ok(e.char.talento.nome && e.char.grau && e.char.vidaMax >= 1 && e.char.kiMax >= 100 && e.char.folegoMax >= 100 && e.char.xpProximo > e.char.xp);
    // status com a conta aberta, e o efeito de cada ponto de atributo
    assert.ok(e.char.atributos.every((a) => a.id && a.sigla.length === 3 && a.resumo && a.porPonto.length > 0 && a.aptidoes.length > 0));
    const linhas = [...e.char.atributos.flatMap((a) => a.aptidoes), ...e.char.outros.flatMap((g) => g.linhas)];
    assert.ok(linhas.every((l) => l.nome && typeof l.valor === 'string' && Array.isArray(l.fontes)));
    assert.equal(new Set(linhas.map((l) => l.nome)).size, linhas.length, 'cada status aparece uma vez só');
    assert.ok(e.char.atributos.flatMap((a) => a.aptidoes).every((a) => a.sigla.length === 3 && a.ajuda));
    assert.ok(e.trees.filter((t) => t.variante).every((t) => t.raridade && t.resumo), 'toda variante traz raridade e resumo');
    // sem ponto no atributo da árvore (Kame bebe de Reserva de Ki) a compra é recusada; o ponto livre não paga nó
    const recusa = await post(base, '/api/buy', { arvore: 'tartaruga', no: 'ensinamentos_da_tartaruga' }, { Cookie: cookie });
    assert.equal(recusa.status, 400);
    assert.match((await recusa.json()).erro, /Reserva de Ki/);
    // atributo: exige sessão, recusa o desconhecido, gasta 1 livre, sobe o valor e rende saldo para a árvore dele
    assert.equal((await post(base, '/api/attr', { atributo: 'reserva_ki' })).status, 401);
    assert.equal((await post(base, '/api/attr', { atributo: 'nao_existe' }, { Cookie: cookie })).status, 400);
    const sobe = await (await post(base, '/api/attr', { atributo: 'reserva_ki' }, { Cookie: cookie })).json();
    assert.equal(sobe.state.char.pontos, 3);
    const rki = sobe.state.char.atributos.find((a) => a.id === 'reserva_ki');
    assert.equal(rki.valor, e.char.atributos.find((a) => a.id === 'reserva_ki').valor + 1);
    assert.equal(rki.saldoArvore, 1);
    assert.equal(sobe.state.trees.find((t) => t.id === 'tartaruga').atributo, 'reserva_ki');
    const c = await (await post(base, '/api/buy', { arvore: 'tartaruga', no: 'ensinamentos_da_tartaruga' }, { Cookie: cookie })).json();
    assert.equal(c.state.char.pontos, 3, 'a compra gasta o saldo do atributo, não os livres');
    assert.equal(c.state.char.atributos.find((a) => a.id === 'reserva_ki').saldoArvore, 0);
    // guia de traços: todas as raridades, com chance (a Secreta sem chance) e ao menos um traço cada
    assert.deepEqual(e.guiaTracos.raridades.map((r) => r.nome), ['Comum', 'Rara', 'Épica', 'Lendária', 'Mítica', 'Secreta']);
    assert.equal(e.guiaTracos.raridades[0].chance, '47,4%');
    assert.equal(e.guiaTracos.raridades.at(-1).chance, '0,1%');
    assert.ok(e.guiaTracos.raridades.at(-1).tracos.every((x) => x.efeito === '???'), 'o efeito dos Secretos não sai do servidor');
    for (const x of Object.values(TALENTOS).filter((x) => x.raridade === 'secreta')) assert.ok(!JSON.stringify(e.guiaTracos).includes(x.resumo), `${x.nome}: o efeito vazou`);
    assert.ok(e.guiaTracos.raridades.every((r) => r.tracos.length && r.tracos.every((x) => x.nome && x.efeito)));
    // aparência: exige sessão, grava o tema e recusa o desconhecido
    assert.equal((await post(base, '/api/theme', { tema: 'namek' })).status, 401);
    assert.equal((await post(base, '/api/theme', { tema: 'nao_existe' }, { Cookie: cookie })).status, 400);
    assert.equal((await (await post(base, '/api/theme', { tema: 'namek' }, { Cookie: cookie })).json()).state.char.tema, 'namek');
    // simulador: exige sessão, calcula sem gastar nada e recusa nó inexistente
    assert.equal((await post(base, '/api/simulate', {})).status, 401);
    const s = await (await post(base, '/api/simulate', { nos: ['ensinamentos_da_tartaruga'], alvo: { hp: 300 } }, { Cookie: cookie })).json();
    assert.equal(s.ok, true);
    assert.ok(s.golpes.length >= 1 && s.pontos >= 1);
    assert.equal((await post(base, '/api/simulate', { nos: ['nao_existe'] }, { Cookie: cookie })).status, 400);
    assert.equal((await (await fetch(`${base}/api/state`, { headers: { Cookie: cookie } })).json()).char.pontos, 3, 'simular não gasta ponto');
  } finally { await fechar(); }
});

test('front: sem HTML montado como texto nem atributo style (CSP)', () => {
  for (const arquivo of ['app.js', 'intro.js']) {
    const app = readFileSync(new URL(`../public/${arquivo}`, import.meta.url), 'utf8');
    assert.ok(!/innerHTML|insertAdjacentHTML|cssText|setAttribute\(\s*['"]style/.test(app.replace(/\/\/.*$/gm, '')), arquivo);
  }
});
