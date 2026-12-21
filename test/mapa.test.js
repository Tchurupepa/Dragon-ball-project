import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { ARVORES } from '../src/combat/arvores.js';

const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
const arte = new URL('../public/img/mapa.jpg', import.meta.url);

test('mapa do mundo: toda árvore base tem um lugar (e nenhum lugar aponta para árvore que não existe)', () => {
  const [, w, h] = app.match(/const MAPA = \{ w: (\d+), h: (\d+) \}/) ?? [];
  assert.ok(w && h, 'MAPA define o tamanho do desenho');
  const lugares = [...app.matchAll(/\{ id: '([a-z_]+)', lugar: '[^']+', x: (\d+), y: (\d+) \}/g)].map((m) => ({ id: m[1], x: Number(m[2]), y: Number(m[3]) }));
  const bases = ARVORES.filter((a) => !a.variante).map((a) => a.id).sort();
  assert.deepEqual(lugares.map((l) => l.id).sort(), bases, 'árvore nova precisa de um lugar em LUGARES (public/app.js)');
  for (const l of lugares) assert.ok(l.x >= 0 && l.x <= Number(w) && l.y >= 0 && l.y <= Number(h), `${l.id} fora do desenho`);
  const caminhos = [...app.matchAll(/\['([a-z_]+)', '([a-z_]+)'\]/g)].filter(([, a, b]) => bases.includes(a) || bases.includes(b));
  for (const [, a, b] of caminhos) assert.ok(bases.includes(a) && bases.includes(b), `caminho ${a} -> ${b} aponta para árvore que não existe`);
});

test('mapa do mundo: a arte existe, é JPEG e tem o tamanho que o código espera (1586x992)', () => {
  const bytes = readFileSync(arte);
  assert.deepEqual([...bytes.subarray(0, 3)], [0xff, 0xd8, 0xff], 'não é um JPEG');
  assert.ok(statSync(arte).size < 1_500_000, 'arte pesada demais para abrir rápido');
  // procura o marcador SOF do JPEG e lê altura e largura
  let i = 2; let dim = null;
  while (i < bytes.length - 9) {
    if (bytes[i] !== 0xff) { i += 1; continue; }
    const marcador = bytes[i + 1];
    if (marcador >= 0xc0 && marcador <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marcador)) { dim = [bytes.readUInt16BE(i + 7), bytes.readUInt16BE(i + 5)]; break; }
    i += 2 + bytes.readUInt16BE(i + 2);
  }
  assert.deepEqual(dim, [1586, 992]);
  const [, w, h] = app.match(/const MAPA = \{ w: (\d+), h: (\d+) \}/);
  assert.deepEqual([Number(w), Number(h)], dim, 'MAPA em public/app.js tem de bater com a arte');
});