// Registro das árvores que o site mostra. O conteúdo vem de src/combat/arvores/*.js (a mesma fonte da régua e do combate).
import { ARVORE_CORAGEM } from '../combat/arvores/coragem.js';
import { ARVORE_ENERGIA } from '../combat/arvores/energia.js';
import { ARVORE_HANAMI } from '../combat/arvores/hanami.js';
import { ARVORE_JOGO } from '../combat/arvores/jogo.js';
import { ARVORE_KAMO } from '../combat/arvores/kamo.js';
import { ARVORE_NANAMI } from '../combat/arvores/nanami.js';
import { ARVORE_PUNHOS } from '../combat/arvores/punhos.js';
import { ARVORE_RATIO } from '../combat/arvores/ratio.js';
import { ARVORE_SANGUE } from '../combat/arvores/sangue.js';
import { ARVORE_SOMBRAS } from '../combat/arvores/sombras.js';
import { ARVORE_ZENIN } from '../combat/arvores/zenin.js';

/** Ordem de exibição: técnicas inatas / de clã primeiro, linhagens depois. */
export const ARVORES = [
  ARVORE_ENERGIA, ARVORE_PUNHOS, ARVORE_CORAGEM, ARVORE_SOMBRAS, ARVORE_ZENIN, ARVORE_SANGUE, ARVORE_KAMO, ARVORE_RATIO, ARVORE_NANAMI, ARVORE_JOGO, ARVORE_HANAMI,
];
export const REGISTRO = Object.fromEntries(ARVORES.map((a) => [a.id, a]));

/** Camada de cada nó = profundidade no caminho (a raiz é 0). O site desenha uma coluna por camada. */
export function camadas(arvore) {
  const porId = Object.fromEntries(arvore.nos.map((n) => [n.id, n]));
  const prof = (n) => (n.requer?.length ? 1 + Math.max(...n.requer.map((p) => prof(porId[p]))) : 0);
  return Object.fromEntries(arvore.nos.map((n) => [n.id, prof(n)]));
}

/**
 * Posição de cada nó no palco: `row` = camada (cada nó UMA linha abaixo do que exige, o mais fundo dos pais) e `col` pela árvore geradora
 * (pai primário = o pai mais fundo): folhas ocupam colunas seguidas, cada pai fica centrado sobre seus filhos. Nunca há dois nós na mesma casa.
 * O desenho dos galhos usa estas posições e a lista de `arestas`; o navegador não recalcula nada.
 */
export function layout(arvore) {
  const row = camadas(arvore);
  const filhos = new Map(arvore.nos.map((n) => [n.id, []]));
  const raizes = [];
  for (const n of arvore.nos) {
    if (!n.requer?.length) { raizes.push(n.id); continue; }
    const primario = [...n.requer].sort((a, b) => row[b] - row[a])[0];
    filhos.get(primario).push(n.id);
  }
  const col = {};
  let proxima = 0;
  const visitar = (id) => {
    const fs = filhos.get(id);
    if (!fs.length) { col[id] = proxima; proxima += 1; return; }
    fs.forEach(visitar);
    col[id] = (col[fs[0]] + col[fs.at(-1)]) / 2;
  };
  raizes.forEach(visitar);
  return Object.fromEntries(arvore.nos.map((n) => [n.id, { col: col[n.id], row: row[n.id] }]));
}

/** Galhos: um par [pai, filho] para cada pré-requisito. */
export const arestas = (arvore) => arvore.nos.flatMap((n) => (n.requer ?? []).map((p) => [p, n.id]));

const ROTULO = {
  vidaPct: (v) => `+${v}% de vida máxima`, descontoPct: (v) => `−${v}% do custo de EA`, danoPct: (v) => `+${v}% de dano`,
  reducaoPct: (v) => `−${v}% de dano recebido`, movCasas: (v) => `+${v} casa(s) de movimento`, esquivaPp: (v) => `+${v} pp de esquiva`,
  precisaoPp: (v) => `+${v} pp de precisão`, kokusenPp: (v) => `+${v} pp de chance de Kokusen`, eaMaxPct: (v) => `+${v}% de EA máxima`,
  eaPorRodada: (v) => `+${v} de EA por rodada`, eaViaVida: (v) => `paga até ${v} de EA com vida`, queimDanoExtra: (v) => `+${v} de dano por turno nas Queimaduras`,
  sangDanoExtra: (v) => `+${v} de dano por turno nos Sangramentos`,
};
const JANELA = { perm: '', cond: ' (com gatilho)', burst: ' (1 vez por combate)' };

/** "Efeitos e regras" do nó, GERADO dos números (o site nunca digita número à mão). */
export function regrasDoNo(no) {
  const partes = [];
  const r = no.regua;
  if (no.tipo === 'tecnica' || no.tipo === 'buff') {
    if (r?.dano) partes.push(`dano ${r.dano}${r.area ? ' por alvo, em área' : ''}`);
    if (no.custo) partes.push(`${no.custo} de EA`);
    if (no.recarga) partes.push(no.recarga >= 99 ? '1 uso por combate' : `recarga ${no.recarga}`);
    if (r?.alcance) partes.push(`alcance ${r.alcance}`);
  }
  for (const b of no.bonus ?? []) {
    for (const [campo, f] of Object.entries(ROTULO)) if (b[campo]) partes.push(`${f(b[campo])}${JANELA[b.janela] ?? ''}`);
  }
  return partes;
}
