// Posição de cada nó no palco do site. `row` = profundidade (uma linha abaixo do pai mais fundo); `col` pela árvore geradora:
// folhas em colunas seguidas, cada pai centrado sobre os filhos.
export function camadas(arvore) {
  const porId = Object.fromEntries(arvore.nos.map((n) => [n.id, n]));
  const prof = (n) => (n.requer.length ? 1 + Math.max(...n.requer.map((p) => prof(porId[p]))) : 0);
  return Object.fromEntries(arvore.nos.map((n) => [n.id, prof(n)]));
}

export function layout(arvore) {
  const row = camadas(arvore);
  const filhos = new Map(arvore.nos.map((n) => [n.id, []]));
  const raizes = [];
  for (const n of arvore.nos) {
    if (!n.requer.length) raizes.push(n.id);
    else filhos.get([...n.requer].sort((a, b) => row[b] - row[a])[0]).push(n.id);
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

/** Galhos: um par [pai, filho] por pré-requisito. */
export const arestas = (arvore) => arvore.nos.flatMap((n) => n.requer.map((p) => [p, n.id]));
