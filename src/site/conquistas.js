// Conquistas do perfil: tudo derivado de dados que o bot já guarda (nada é gravado). Cada uma tem meta e progresso para a barra do site.
import { ARVORES } from '../combat/arvores.js';
import { VARIANTES, varianteDe } from '../rpg/dados.js';

/** `valor(x)` devolve o progresso atual; a conquista está feita quando valor >= meta. */
export const CONQUISTAS = [
  { id: 'primeiro_sangue', nome: 'Primeiro sangue', descricao: 'Vença uma luta.', icone: 'RAIO', meta: 1, valor: (x) => x.vitorias },
  { id: 'veterano', nome: 'Veterano', descricao: 'Vença 10 lutas.', icone: 'ESCUDO', meta: 10, valor: (x) => x.vitorias },
  { id: 'lenda_do_ringue', nome: 'Lenda do ringue', descricao: 'Vença 50 lutas.', icone: 'ESTRELA', meta: 50, valor: (x) => x.vitorias },
  { id: 'quem_foge', nome: 'Quem foge, luta de novo', descricao: 'Fuja de uma luta.', icone: 'PORTA', meta: 1, valor: (x) => x.fugas },
  { id: 'primeiro_passo', nome: 'Primeiro passo', descricao: 'Compre a sua primeira habilidade.', icone: 'RAMO', meta: 1, valor: (x) => x.nos },
  { id: 'estudante', nome: 'Estudante aplicado', descricao: 'Tenha 10 habilidades.', icone: 'RAMO', meta: 10, valor: (x) => x.nos },
  { id: 'mestre_de_arvore', nome: 'Mestre de árvore', descricao: 'Complete uma árvore inteira.', icone: 'MAPA', meta: 1, valor: (x) => x.arvoresCompletas },
  { id: 'aprendiz', nome: 'Aprendiz', descricao: 'Chegue ao nível 5.', icone: 'ESTRELA', meta: 5, valor: (x) => x.nivel },
  { id: 'guerreiro', nome: 'Guerreiro de verdade', descricao: 'Chegue ao nível 10.', icone: 'ESCUDO', meta: 10, valor: (x) => x.nivel },
  { id: 'elite', nome: 'Elite', descricao: 'Chegue ao nível 25.', icone: 'ESTRELA', meta: 25, valor: (x) => x.nivel },
  { id: 'sorte_de_lenda', nome: 'Sorte de lenda', descricao: 'Tenha uma variante Épica ou Lendária.', icone: 'ESTRELA', meta: 1, valor: (x) => (x.variantePreciosa ? 1 : 0) },
  { id: 'traco_raro', nome: 'Traço de respeito', descricao: 'Tenha um traço acima de Comum.', icone: 'RAIO', meta: 1, valor: (x) => (x.tracoRaro ? 1 : 0) },
];

/** Conta o que as conquistas precisam. `nosDoJogador`: ids dos nós comprados; `contagem`: { vitorias, fugas } do histórico. */
export function medidas(ficha, nosDoJogador, contagem) {
  const posse = new Set(nosDoJogador);
  const raridadeVariante = VARIANTES[ficha.raca]?.[varianteDe(ficha)]?.raridade;
  return {
    vitorias: contagem.vitorias, fugas: contagem.fugas, nivel: ficha.nivel, nos: posse.size,
    arvoresCompletas: ARVORES.filter((a) => a.nos.length && a.nos.every((n) => posse.has(n.id))).length,
    variantePreciosa: raridadeVariante === 'epica' || raridadeVariante === 'lendaria',
    tracoRaro: !!ficha.talento_raridade && ficha.talento_raridade !== 'comum',
  };
}

export function conquistasDe(ficha, nosDoJogador, contagem) {
  const x = medidas(ficha, nosDoJogador, contagem);
  return CONQUISTAS.map((c) => {
    const atual = Math.min(c.meta, c.valor(x));
    return { id: c.id, nome: c.nome, descricao: c.descricao, icone: c.icone, meta: c.meta, atual, feita: atual >= c.meta };
  });
}