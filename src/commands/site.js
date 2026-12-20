// /site: manda um link de acesso ao site das árvores, só para quem pediu (efêmero, 10 minutos, uso único).
import { SlashCommandBuilder } from 'discord.js';
import { COR } from '../ui/cores.js';
import { notice, panel } from '../ui/panel.js';
import { guardarAvatar } from '../rpg/avatar.js';
import { criarLink } from '../site/auth.js';
import { siteConfig } from '../site/config.js';

export const data = new SlashCommandBuilder().setName('site').setDescription('Link de acesso ao site das árvores de habilidades.');

export async function execute(i) {
  const cfg = siteConfig();
  if (!cfg.ligado) return i.reply(notice(COR.aviso, '🌐 Site desligado', 'O site ainda não foi ligado. A staff precisa definir SESSION_SECRET no .env.'));
  guardarAvatar(i.client.db, i.user.id, i.user.avatar); // a foto aparece no topo do site
  const link =`${cfg.url}/auth/enter?t=${criarLink(i.user.id, cfg.segredo)}`;
  return i.reply(panel({
    color: COR.servidor, title: '🌐 Site das árvores', sub: 'Compre habilidades e receba no bot', ephemeral: true,
    blocks: [`### 🔑 Seu acesso\n[Abrir o site](${link})\n-# O link é só seu, vale 10 minutos e funciona uma vez.`],
    foot: 'As habilidades compradas ficam salvas na sua ficha.',
  }));
}
