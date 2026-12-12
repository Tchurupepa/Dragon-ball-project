// /combate: treino em grid. Uma luta por canal e por jogador.
import { SlashCommandBuilder } from 'discord.js';
import { ARVORES } from '../combat/arvores.js';
import { INIMIGOS } from '../combat/balance.js';
import { ErroDeCombate, agir, fugir, getCombate, iniciarTreino } from '../combat/combate-service.js';
import { telaCombate, telaFim } from '../combat/combate-ui.js';
import { COR } from '../ui/cores.js';
import { asEdit, notice } from '../ui/panel.js';

export const data = new SlashCommandBuilder().setName('combate').setDescription('Treina em combate tático.')
  .addStringOption((o) => o.setName('inimigo').setDescription('Quem você quer enfrentar')
    .addChoices(...Object.values(INIMIGOS).map((i) => ({ name: i.nome, value: i.id }))))
  .addStringOption((o) => o.setName('arvore').setDescription('Teste: libera uma árvore inteira nesta luta')
    .addChoices(...ARVORES.map((a) => ({ name: a.nome, value: a.id }))));

const erro = (e) => notice(COR.erro, '❌ Não deu', e instanceof ErroDeCombate ? e.message : 'Algo deu errado. Tente de novo em instantes.');

export async function execute(i) {
  const db = i.client.db;
  const existente = getCombate(db, i.channelId);
  if (existente) {
    if (existente.owner_id !== i.user.id) return i.reply(notice(COR.aviso, '⚔️ Canal ocupado', 'Já há uma luta em andamento neste canal.'));
    return i.reply(telaCombate(existente.estado, { note: 'Sua luta continua aqui.' }));
  }
  try {
    return await i.reply(telaCombate(iniciarTreino(db, i.channelId, i.user.id, {
      nomeDiscord: i.member?.displayName ?? i.user.username,
      arvore: i.options.getString('arvore'), inimigo: i.options.getString('inimigo') ?? 'saibaman',
    })));
  } catch (e) {
    if (!(e instanceof ErroDeCombate)) console.error(e);
    return i.reply(erro(e));
  }
}

async function tratar(i, escolha) {
  const [, acao, dono, seqTxt, arg] = i.customId.split(':');
  if (i.user.id !== dono) return i.reply(notice(COR.erro, '🚫 Não é a sua luta', 'Use /combate para treinar.'));
  const db = i.client.db;
  try {
    if (acao === 'fugir') return await i.update(asEdit(telaFim(fugir(db, i.channelId, dono), { fugiu: true })));
    const acoes = {
      mover: () => { const [dx, dy] = arg.split(',').map(Number); return { tipo: 'mover', dx, dy }; },
      atacar: () => ({ tipo: 'atacar' }), hab: () => ({ tipo: 'habilidade', id: escolha }),
      recuperar: () => ({ tipo: 'recuperar' }), stamina: () => ({ tipo: 'recuperar_stamina' }), passar: () => ({ tipo: 'passar' }),
    };
    if (!acoes[acao]) return;
    const r = agir(db, i.channelId, dono, acoes[acao](), Number(seqTxt));
    if (r.desatualizado) return await i.update(asEdit(telaCombate(r.estado, { note: '🔄 Esse cartão estava velho; este é o atual.' })));
    return await i.update(asEdit(r.estado.fim ? telaFim(r.estado, { recompensa: r.recompensa }) : telaCombate(r.estado)));
  } catch (e) {
    if (!(e instanceof ErroDeCombate)) console.error(e);
    return i.reply(erro(e));
  }
}
export const button = (i) => tratar(i);
export const select = (i) => tratar(i, i.values[0]);
