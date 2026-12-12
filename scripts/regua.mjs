// `npm run regua`: tabela de todas as árvores e avisos.
import { ARVORES } from '../src/combat/arvores.js';
import { auditarArvore } from '../src/combat/regua.js';

for (const a of ARVORES) {
  console.log(`\n## ${a.nome} (${a.nos.reduce((s, n) => s + n.pontos, 0)} pontos)\n`);
  console.log('| Nó | Tipo | Rank | Nível | Pontos | Caminho | Ki | Dano |\n|---|---|---|---|---|---|---|---|');
  for (const n of a.nos) console.log(`| ${n.nome} | ${n.tipo} | ${n.rank ?? '—'} | ${n.nivel} | ${n.pontos} | ${n.requisito} | ${n.custo ?? '—'} | ${n.dano ?? '—'} |`);
  const avisos = auditarArvore(a);
  console.log(avisos.length ? avisos.map((t) => `⚠ ${t}`).join('\n') : 'ok');
}
