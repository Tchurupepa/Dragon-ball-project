import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { iniciarTreino } from '../src/combat/combate-service.js';
import { porId } from '../src/combat/motor.js';
import { migrate } from '../src/db/migrations.js';
import { GRAUS } from '../src/rpg/dados.js';
import {
  COOKIE, criarLink, criarSessao, criarState, criarUsados, lerCookies, lerSessao, stateValido, usarLink,
} from '../src/site/auth.js';
import { ARVORES, REGISTRO, arestas, layout } from '../src/site/arvores.js';
import { createWebServer } from '../src/site/server.js';
import { ErroDeSite, compradasParaCombate, comprar, estado } from '../src/site/service.js';
import { siteConfig } from '../src/site/config.js';

const SEGREDO = 'segredo-de-teste-com-mais-de-trinta-e-dois-caracteres';
const ID = '123456789012345678';
const banco = () => { const db = new DatabaseSync(':memory:'); migrate(db); return db; };
function criarFicha(db, id = ID, extra = {}) {
  const f = { nivel: 1, pontos: 0, cla: 'zenin', origem: 'feiticeiro', ...extra };
  db.prepare(`INSERT INTO characters (discord_id, name, age, story, origem, cla, tecnica, tecnica_raridade, grau, nivel, xp, pontos, atributos, created_at)
    VALUES (?, 'Teste', 20, 'historia de teste', ?, ?, NULL, NULL, ?, ?, 0, ?, '{}', ?)`).run(id, f.origem, f.cla, GRAUS[0].id, f.nivel, f.pontos, Date.now());
}
const arvore = (e, id) => e.trees.find((t) => t.id === id);
const no = (e, arv, id) => arvore(e, arv).nos.find((n) => n.id === id);

// ---------- autenticação ----------
test('sessão: assinada, com validade; id, assinatura ou segredo trocados invalidam', () => {
  const agora = 1_000_000;
  const t = criarSessao(ID, SEGREDO, agora);
  assert.equal(lerSessao(t, SEGREDO, agora + 1000), ID);
  assert.equal(lerSessao(t, SEGREDO, agora + 8 * 24 * 3600 * 1000), null, 'expirada');
  assert.equal(lerSessao(t, 'outro-segredo-com-trinta-e-dois-caracteres-ok', agora), null);
  const [, expira, assinatura] = t.split('.');
  assert.equal(lerSessao(`999999999999999999.${expira}.${assinatura}`, SEGREDO, agora), null, 'id trocado');
  assert.equal(lerSessao(`${ID}.${expira}.${assinatura}x`, SEGREDO, agora), null);
  assert.equal(lerSessao('lixo', SEGREDO, agora), null);
  assert.equal(lerSessao(undefined, SEGREDO, agora), null);
});

test('link mágico: uso único, 10 minutos, e um token de link nunca vale como sessão (nem o contrário)', () => {
  const agora = 5_000_000;
  const usados = criarUsados();
  const link = criarLink(ID, SEGREDO, agora);
  assert.equal(usarLink(link, SEGREDO, usados, agora + 1000), ID);
  assert.equal(usarLink(link, SEGREDO, usados, agora + 2000), null, 'segundo uso');
  assert.equal(usarLink(criarLink(ID, SEGREDO, agora), SEGREDO, usados, agora + 11 * 60 * 1000), null, 'expirado');
  assert.equal(lerSessao(link, SEGREDO, agora), null);
  assert.equal(usarLink(criarSessao(ID, SEGREDO, agora), SEGREDO, usados, agora), null);
});

test('state do OAuth: só vale o que o servidor assinou', () => {
  const s = criarState(SEGREDO);
  assert.ok(stateValido(s, SEGREDO));
  assert.ok(!stateValido(`${s}x`, SEGREDO));
  assert.ok(!stateValido('qualquer', SEGREDO));
  assert.deepEqual(lerCookies('a=1; jjk_sessao=abc%2Edef'), { a: '1', jjk_sessao: 'abc.def' });
});

test('config: o site só liga com SESSION_SECRET de 32+ caracteres; OAuth é opcional', () => {
  assert.equal(siteConfig({}).ligado, false);
  assert.equal(siteConfig({ SESSION_SECRET: 'curto' }).ligado, false);
  const c = siteConfig({ SESSION_SECRET: SEGREDO, SITE_URL: 'https://jjk.exemplo.com/', DISCORD_CLIENT_ID: '1', DISCORD_CLIENT_SECRET: 's' });
  assert.equal(c.ligado, true);
  assert.equal(c.url, 'https://jjk.exemplo.com');
  assert.equal(c.https, true);
  assert.ok(c.oauth);
  assert.equal(siteConfig({ SESSION_SECRET: SEGREDO }).oauth, null);
});

// ---------- compra ----------
test('estado: sem ficha pede /ficha; com ficha mostra as 9 árvores, clã fechado em leitura e a raiz comprável', () => {
  const db = banco();
  assert.deepEqual(estado(db, ID), { authenticated: true, hasChar: false });
  criarFicha(db, ID, { pontos: 4 });
  const e = estado(db, ID);
  assert.equal(e.trees.length, ARVORES.length);
  assert.equal(arvore(e, 'punhos').aberta, true, 'Zenin vê e compra a Punhos Mísseis');
  assert.equal(arvore(e, 'ratio').aberta, false, 'Ratio é do clã Nanami');
  assert.match(arvore(e, 'ratio').motivo, /Exclusiva do clã Nanami/);
  assert.match(arvore(e, 'jogo').motivo, /origem Maldição/);
  assert.equal(no(e, 'punhos', 'punho_espelhado').status, 'BUYABLE');
  assert.equal(no(e, 'punhos', 'soco_acompanhado').status, 'LOCKED');
  assert.ok(no(e, 'punhos', 'soco_acompanhado').motivos.some((m) => m.startsWith('Requer Punho Espelhado')));
  assert.ok(no(e, 'punhos', 'chuva_de_punhos').motivos.some((m) => m.startsWith('Nível 20')));
  assert.equal(e.char.pontos, 4);
});

test('árvore base (Energia Amaldiçoada): aberta a qualquer clã, o requisito aparece como Energia e o ramo só abre depois do Bloqueio', () => {
  const db = banco();
  criarFicha(db, ID, { cla: 'sem_cla', pontos: 12, nivel: 10 });
  const e = estado(db, ID);
  const t = arvore(e, 'energia');
  assert.equal(t.aberta, true);
  assert.equal(t.statNome, 'Energia');
  assert.equal(t.base, true);
  assert.equal(e.trees[0].id, 'energia', 'a base vem primeiro');
  assert.equal(no(e, 'energia', 'despertar_de_energia').status, 'BUYABLE');
  assert.ok(no(e, 'energia', 'reforco_de_energia_1').motivos.some((m) => m.startsWith('Requer Despertar de Energia')));
  for (const id of ['despertar_de_energia', 'reforco_de_energia_1', 'bloqueio_de_energia_1']) comprar(db, ID, 'energia', id);
  const depois = estado(db, ID);
  assert.equal(no(depois, 'energia', 'controle_de_energia_1').status, 'BUYABLE', 'o ramo do Controle abre');
  assert.equal(no(depois, 'energia', 'canalizacao_amaldicoada').status, 'BUYABLE', 'o ramo do Output abre');
  assert.ok(no(depois, 'energia', 'reforco_de_energia_2').motivos.some((m) => m.startsWith('Energia 16')), 'o requisito do dono: Energia 16');
});

test('compra: debita o saldo, grava a posse, barra compra dupla, exige pré-requisito, nível, clã e saldo', () => {
  const db = banco();
  criarFicha(db, ID, { pontos: 3 });
  assert.throws(() => comprar(db, ID, 'punhos', 'soco_acompanhado'), /Requer Punho Espelhado/);
  const r = comprar(db, ID, 'punhos', 'punho_espelhado');
  assert.deepEqual([r.custo, r.saldo], [1, 2]);
  assert.equal(db.prepare('SELECT pontos FROM characters WHERE discord_id = ?').get(ID).pontos, 2);
  assert.throws(() => comprar(db, ID, 'punhos', 'punho_espelhado'), /já tem/);
  comprar(db, ID, 'punhos', 'soco_acompanhado');
  assert.throws(() => comprar(db, ID, 'punhos', 'corpo_macico'), /Nível 3/);
  assert.throws(() => comprar(db, ID, 'kamo', 'sangue_antigo'), /Exclusiva do clã Kamo/);
  assert.throws(() => comprar(db, ID, 'punhos', 'nao_existe'), /Habilidade inexistente/);
  assert.throws(() => comprar(db, ID, 'arvore_secreta', 'x'), /Habilidade inexistente/);
  assert.throws(() => comprar(db, ID, 'punhos', 'punho_espelhado', 'extra'), ErroDeSite, 'argumento a mais não muda nada') ;
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM skill_owned').get().n, 2);
  assert.equal(estado(db, ID).char.pontos, 1);
});

test('compra: sem saldo recusa sem cobrar, sem ficha recusa, e a Técnica Inata investida conta pontos gastos + livres', () => {
  const db = banco();
  assert.throws(() => comprar(db, ID, 'punhos', 'punho_espelhado'), /ainda não tem ficha/);
  criarFicha(db, ID, { pontos: 0 });
  assert.throws(() => comprar(db, ID, 'punhos', 'punho_espelhado'), /Faltam 1 ponto/);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM skill_owned').get().n, 0, 'recusado não grava');
  db.prepare('UPDATE characters SET pontos = 3 WHERE discord_id = ?').run(ID);
  comprar(db, ID, 'punhos', 'punho_espelhado');
  assert.equal(estado(db, ID).char.investido, 3, '1 gasto + 2 livres');
});

test('requisito de Técnica Inata: nó com requisito acima do investido fica bloqueado mesmo com o caminho comprado', () => {
  const db = banco();
  criarFicha(db, ID, { pontos: 4, nivel: 30 });
  const e = estado(db, ID);
  assert.ok(no(e, 'punhos', 'sete_punhos').motivos.some((m) => m.startsWith('Técnica Inata 21')), 'investido 4 < 21');
  assert.equal(no(e, 'punhos', 'sete_punhos').status, 'LOCKED');
});

test('segundo requisito (Força, Maestria) aparece como aviso e não bloqueia enquanto o sistema de status não existe', () => {
  const db = banco();
  criarFicha(db, ID, { pontos: 4 });
  const n = no(estado(db, ID), 'punhos', 'punho_espelhado');
  assert.deepEqual(n.avisos, []);
  comprar(db, ID, 'punhos', 'punho_espelhado');
  const soco = no(estado(db, ID), 'punhos', 'soco_acompanhado');
  assert.equal(soco.status, 'BUYABLE');
  assert.deepEqual(soco.avisos, ['Força 1 (ainda não cobrado)']);
});

test('as regras do nó vêm dos números do jogo (nunca digitadas)', () => {
  const db = banco();
  criarFicha(db, ID, { pontos: 4 });
  const soco = no(estado(db, ID), 'punhos', 'soco_acompanhado');
  assert.deepEqual(soco.regras, ['dano 15', '15 de EA']);
  assert.equal(no(estado(db, ID), 'punhos', 'corpo_macico').regras[0], '+10% de vida máxima');
  assert.equal(soco.emCombate, true);
  assert.equal(no(estado(db, ID), 'punhos', 'enxame_de_punhos').emCombate, false, 'ainda sem efeito no combate');
});

// ---------- ponte site → bot ----------
test('ponte: o que foi comprado no site aparece no /combate (habilidades e passivas), sem modo de teste', () => {
  const db = banco();
  criarFicha(db, ID, { pontos: 10, nivel: 5 });
  assert.deepEqual(compradasParaCombate(db, ID), { habilidades: [], passivas: [] });
  for (const id of ['punho_espelhado', 'soco_acompanhado', 'corpo_macico']) comprar(db, ID, 'punhos', id);
  assert.deepEqual(compradasParaCombate(db, ID), { habilidades: ['soco_acompanhado'], passivas: ['corpo_macico'] });
  const luta = iniciarTreino(db, 'canal1', ID, { nomeDiscord: 'Teste' });
  const j = porId(luta, ID);
  assert.deepEqual(j.habilidades, ['soco_acompanhado']);
  assert.deepEqual(j.passivas, ['corpo_macico']);
  assert.equal(j.hpMax, 154, 'vida do nível 5 (140) + 10% do Corpo Maciço');
  const outro = '987654321098765432';
  criarFicha(db, outro, { pontos: 5 });
  assert.deepEqual(porId(iniciarTreino(db, 'canal2', outro, { nomeDiscord: 'Outro' }), outro).habilidades, [], 'quem não comprou não recebe');
});

// ---------- HTTP ----------
async function subir(db, extra = {}, fetchImpl) {
  const servidor = createWebServer({ db, env: { SESSION_SECRET: SEGREDO, SITE_URL: 'http://localhost', ...extra }, fetchImpl });
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  return { servidor, base: `http://127.0.0.1:${servidor.address().port}`, fechar: () => new Promise((ok) => servidor.close(ok)) };
}
const cookieDe = (r) => [r.headers.get('set-cookie')].flat().filter(Boolean).map((c) => c.split(';')[0]).find((c) => c.startsWith(`${COOKIE}=`));
const post = (base, caminho, corpo, cabecalhos = {}) => fetch(base + caminho, { method: 'POST', headers: { 'Content-Type': 'application/json', ...cabecalhos }, body: JSON.stringify(corpo) });

test('HTTP: sem sessão é authenticated:false e a compra dá 401; todo response sai com no-store, nosniff e CSP', async () => {
  const db = banco();
  const { base, fechar } = await subir(db);
  try {
    const s = await fetch(`${base}/api/state`);
    assert.deepEqual(await s.json(), { authenticated: false, oauth: false });
    assert.equal(s.headers.get('cache-control'), 'no-store');
    assert.equal(s.headers.get('x-content-type-options'), 'nosniff');
    assert.match(s.headers.get('content-security-policy'), /script-src 'self'/);
    assert.match(s.headers.get('content-security-policy'), /frame-ancestors 'none'/);
    assert.equal((await post(base, '/api/buy', { arvore: 'punhos', no: 'punho_espelhado' })).status, 401);
  } finally { await fechar(); }
});

test('HTTP: a página e os arquivos estáticos saem como HTML, JS e CSS de verdade (não como JSON de Buffer)', async () => {
  const db = banco();
  const { base, fechar } = await subir(db);
  try {
    const pagina = await fetch(`${base}/`);
    assert.equal(pagina.status, 200);
    assert.match(pagina.headers.get('content-type'), /^text\/html/);
    const html = await pagina.text();
    assert.ok(html.startsWith('<!doctype html>'), html.slice(0, 40));
    assert.equal(html, readFileSync(new URL('../public/index.html', import.meta.url), 'utf8'));
    const js = await fetch(`${base}/app.js?v=1`);
    assert.match(js.headers.get('content-type'), /^text\/javascript/);
    assert.equal(await js.text(), readFileSync(new URL('../public/app.js', import.meta.url), 'utf8'));
    const css = await fetch(`${base}/theme.css?v=1`);
    assert.match(css.headers.get('content-type'), /^text\/css/);
    assert.ok((await css.text()).includes('--destaque'));
    assert.equal((await fetch(`${base}/inexistente.js`)).status, 404);
  } finally { await fechar(); }
});

test('HTTP: Origin diferente 403, corpo que não é JSON 415, corpo grande 400, path traversal 404, método estranho 405', async () => {
  const db = banco();
  const { base, fechar } = await subir(db);
  try {
    assert.equal((await post(base, '/api/buy', {}, { Origin: 'http://evil.example' })).status, 403);
    assert.equal((await fetch(`${base}/api/buy`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: 'x' })).status, 415);
    assert.equal((await fetch(`${base}/api/buy`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' })).status, 401, 'sem sessão nem lê o corpo');
    assert.equal((await fetch(`${base}/../src/index.js`)).status, 404);
    assert.equal((await fetch(`${base}/%2e%2e/src/index.js`)).status, 404);
    assert.equal((await fetch(`${base}/package.json`)).status, 404);
    assert.equal((await fetch(`${base}/api/state`, { method: 'DELETE' })).status, 405);
  } finally { await fechar(); }
});

test('HTTP: fluxo completo — link mágico (uso único) → cookie → estado → compra → saldo; logout limpa o cookie', async () => {
  const db = banco();
  criarFicha(db, ID, { pontos: 2 });
  const { base, fechar } = await subir(db);
  try {
    const link = criarLink(ID, SEGREDO);
    const entrada = await fetch(`${base}/auth/enter?t=${link}`, { redirect: 'manual' });
    assert.equal(entrada.status, 302);
    const cookie = cookieDe(entrada);
    assert.ok(cookie, 'cookie de sessão');
    assert.match(entrada.headers.get('set-cookie'), /HttpOnly/);
    assert.match(entrada.headers.get('set-cookie'), /SameSite=Lax/);
    const reuso = await fetch(`${base}/auth/enter?t=${link}`, { redirect: 'manual' });
    assert.equal(reuso.headers.get('location'), '/?erro=link');
    assert.equal(cookieDe(reuso), undefined, 'link usado não dá cookie');

    const e = await (await fetch(`${base}/api/state`, { headers: { Cookie: cookie } })).json();
    assert.equal(e.hasChar, true);
    assert.equal(e.char.pontos, 2);
    const ok = await (await post(base, '/api/buy', { arvore: 'punhos', no: 'punho_espelhado' }, { Cookie: cookie })).json();
    assert.equal(ok.ok, true);
    assert.equal(ok.state.char.pontos, 1);
    const dupla = await post(base, '/api/buy', { arvore: 'punhos', no: 'punho_espelhado' }, { Cookie: cookie });
    assert.equal(dupla.status, 400);
    assert.match((await dupla.json()).erro, /já tem/);
    const falso = `${COOKIE}=${ID}.9999999999999.assinatura-falsa`;
    assert.equal((await post(base, '/api/buy', { arvore: 'punhos', no: 'soco_acompanhado' }, { Cookie: falso })).status, 401);
    const sai = await post(base, '/auth/logout', {}, { Cookie: cookie });
    assert.match(sai.headers.get('set-cookie'), /Max-Age=0/);
  } finally { await fechar(); }
});

test('HTTP: a identidade vem só do cookie; o corpo não escolhe de quem é a compra', async () => {
  const db = banco();
  criarFicha(db, ID, { pontos: 5 });
  criarFicha(db, '555555555555555555', { pontos: 5 });
  const { base, fechar } = await subir(db);
  try {
    const cookie = `${COOKIE}=${criarSessao(ID, SEGREDO)}`;
    await post(base, '/api/buy', { arvore: 'punhos', no: 'punho_espelhado', discord_id: '555555555555555555', userId: '555555555555555555' }, { Cookie: cookie });
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM skill_owned WHERE discord_id = ?').get('555555555555555555').n, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM skill_owned WHERE discord_id = ?').get(ID).n, 1);
  } finally { await fechar(); }
});

test('OAuth: callback confere code, cookie e state; usa só o id e descarta o token', async () => {
  const db = banco();
  const chamadas = [];
  const fake = async (url, opts) => {
    chamadas.push(String(url));
    if (String(url).endsWith('/oauth2/token')) return { ok: true, json: async () => ({ access_token: 'tok' }) };
    return { ok: true, json: async () => ({ id: ID, username: 'qualquer', email: 'nao-deve-ser-usado@x.com' }) };
  };
  const { base, fechar } = await subir(db, { DISCORD_CLIENT_ID: '111', DISCORD_CLIENT_SECRET: 's3' }, fake);
  try {
    const login = await fetch(`${base}/auth/login`, { redirect: 'manual' });
    assert.equal(login.status, 302);
    assert.match(login.headers.get('location'), /scope=identify/);
    const state = new URL(login.headers.get('location')).searchParams.get('state');
    const cookieState = login.headers.get('set-cookie').split(';')[0];
    const bom = await fetch(`${base}/auth/callback?code=abc&state=${state}`, { redirect: 'manual', headers: { Cookie: cookieState } });
    assert.equal(bom.headers.get('location'), '/');
    assert.ok(cookieDe(bom), 'sessão criada');
    assert.equal(lerSessao(cookieDe(bom).split('=')[1], SEGREDO), ID);
    for (const [nome, url, cookie] of [
      ['sem code', `${base}/auth/callback?state=${state}`, cookieState],
      ['sem cookie', `${base}/auth/callback?code=abc&state=${state}`, ''],
      ['state falso', `${base}/auth/callback?code=abc&state=falso`, 'jjk_state=falso'],
      ['state de outro', `${base}/auth/callback?code=abc&state=${criarState(SEGREDO)}`, cookieState],
    ]) {
      const r = await fetch(url, { redirect: 'manual', headers: cookie ? { Cookie: cookie } : {} });
      assert.equal(r.headers.get('location'), '/?erro=login', nome);
      assert.equal(cookieDe(r), undefined, nome);
    }
    assert.ok(chamadas.every((c) => c.startsWith('https://discord.com/api/')), 'só fala com o Discord');
  } finally { await fechar(); }
});

// ---------- front sem build ----------
const ler = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('front: sem script inline, scripts e css locais com ?v=, nada de innerHTML, polling de 30 s só com a aba visível, sem [data-tree=', () => {
  const html = ler('public/index.html');
  assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/.test(html), 'script inline derrubaria a CSP');
  for (const m of html.matchAll(/(?:src|href)="(\/[^"]+\.(?:js|css))(\?[^"]*)?"/g)) assert.ok(m[2]?.startsWith('?v='), `${m[1]} sem cache-buster`);
  const app = ler('public/app.js');
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(app), 'texto entra por textContent');
  assert.match(app, /setInterval\(sync, 30000\)/);
  assert.match(app, /!document\.hidden/);
  assert.ok(!/\[data-tree=/.test(ler('public/theme.css')), 'árvore não tem visual próprio');
});

test('palco: cada nó uma linha abaixo do que exige, nunca dois nós na mesma casa, um galho por pré-requisito', () => {
  for (const a of ARVORES) {
    const pos = layout(a);
    const casas = new Set();
    for (const n of a.nos) {
      const { col, row } = pos[n.id];
      assert.ok(col >= 0 && row >= 0, `${a.id}.${n.id}`);
      const chave = `${col},${row}`;
      assert.ok(!casas.has(chave), `${a.id}: dois nós na casa ${chave}`);
      casas.add(chave);
      if (!n.requer.length) assert.equal(row, 0, `${a.id}: a raiz fica na linha 0`);
      else assert.equal(row, 1 + Math.max(...n.requer.map((p) => pos[p].row)), `${a.id}.${n.id} tem de ficar uma linha abaixo do pai mais fundo`);
    }
    // cartões na mesma linha nunca se sobrepõem: pelo menos 1 coluna de distância (o cartão cabe em menos de uma coluna)
    for (let r = 0; r < 12; r += 1) {
      const cols = a.nos.filter((n) => pos[n.id].row === r).map((n) => pos[n.id].col).sort((x, y) => x - y);
      for (let k = 1; k < cols.length; k += 1) assert.ok(cols[k] - cols[k - 1] >= 1, `${a.id} linha ${r}: cartões a ${cols[k] - cols[k - 1]} coluna(s)`);
    }
    assert.equal(arestas(a).length, a.nos.reduce((s, n) => s + n.requer.length, 0), `${a.id}: um galho por pré-requisito`);
    assert.equal(a.nos.filter((n) => !n.requer.length).length, 1, `${a.id}: uma raiz só`);
  }
});

test('palco: a árvore da Punhos Mísseis segue o caminho do dono (raiz → soco → rajada → punho gigante → chuva → sete punhos, e os ramos laterais)', () => {
  const pos = layout(REGISTRO.punhos);
  const linha = ['punho_espelhado', 'soco_acompanhado', 'rajada_de_punhos', 'punho_gigante', 'chuva_de_punhos', 'sete_punhos'].map((id) => pos[id].row);
  assert.deepEqual(linha, [0, 1, 2, 3, 4, 5], 'o caminho dos golpes desce uma linha por nó');
  assert.deepEqual(['corpo_macico', 'temperamento_explosivo', 'enxame_de_punhos'].map((id) => pos[id].row), [1, 2, 3], 'o ramo do corpo');
  assert.equal(pos.impacto_devastador.row, 4, 'o impacto sai do Punho Gigante');
  const e = estado(((db) => { criarFicha(db, ID, { pontos: 4 }); return db; })(banco()), ID);
  const t = arvore(e, 'punhos');
  assert.equal(t.arestas.length, 9);
  assert.deepEqual([t.colunas, t.linhas], [Math.max(...t.nos.map((n) => n.col)) + 1, 6]);
  assert.ok(t.nos.every((n) => Number.isFinite(n.col) && Number.isFinite(n.row)));
});

test('front: a posição dos nós vai por element.style (CSP), nunca pelo atributo style, e os galhos são SVG', () => {
  const html = ler('public/index.html');
  const app = ler('public/app.js');
  assert.ok(!/\sstyle=/.test(html), 'atributo style no HTML');
  assert.ok(!/setAttribute\(\s*['"]style['"]/.test(app) && !/cssText/.test(app), 'style por atributo ou cssText viola a CSP');
  assert.match(app, /createElementNS/);
  assert.match(app, /\.style\.left/);
});

test('conteúdo: todo nó das árvores do site tem id único por árvore, pré-requisitos existentes e custo positivo', () => {
  for (const a of ARVORES) {
    const ids = a.nos.map((n) => n.id);
    assert.equal(new Set(ids).size, ids.length, a.id);
    for (const n of a.nos) {
      assert.ok(n.pontos > 0, `${a.id}.${n.id}`);
      for (const p of n.requer ?? []) assert.ok(ids.includes(p), `${a.id}.${n.id} requer ${p}`);
    }
  }
});
