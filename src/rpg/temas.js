// Aparência do site: cada jogador escolhe um tema, que muda as cores e o fundo do perfil dele. Só DADOS e uma gravação.
// As cores de cada tema moram em public/theme.css ([data-tema="id"]); o fundo do perfil em public/img/temas/<id>.png (opcional).

export const TEMA_PADRAO = 'kame';
export const TEMAS = {
  kame: { nome: 'Kame House', resumo: 'Entardecer na ilha: azul-marinho, mar turquesa e areia.' },
  namek: { nome: 'Namekusei', resumo: 'O planeta de céu verde: tons de floresta e água clara.' },
  espaco: { nome: 'Espaço', resumo: 'O vazio entre os planetas: preto profundo salpicado de estrelas.' },
};

export class ErroDeTema extends Error {}

export const temaDe = (ficha) => (Object.hasOwn(TEMAS, ficha?.tema) ? ficha.tema : TEMA_PADRAO);

export function trocarTema(db, userId, tema) {
  if (typeof tema !== 'string' || !Object.hasOwn(TEMAS, tema)) throw new ErroDeTema('Tema desconhecido.');
  const r = db.prepare('UPDATE characters SET tema = ? WHERE discord_id = ?').run(tema, userId);
  if (Number(r.changes) !== 1) throw new ErroDeTema('Você ainda não tem ficha. Crie uma com /ficha no Discord.');
  return tema;
}
