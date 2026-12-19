// Telas da ficha (Components V2). Toda tela é um panel(); respostas curtas são notice().
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle } from 'discord.js';
import { COR, corDeGrau } from '../ui/cores.js';
import { cortar } from '../ui/limites.js';
import { item, lista, panel, progresso } from '../ui/panel.js';
import { HISTORIA, IDADE, NOME } from './balance.js';
import { ATRIBUTOS, RACAS, NOME_RARIDADE, ORIGENS, TALENTOS, VARIANTES, nomeDoGrau, varianteDe } from './dados.js';
import { derivados, xpParaSubir } from './progressao.js';

const botao = (id, rotulo, emoji, estilo = ButtonStyle.Secondary, desativado = false) =>
  new ButtonBuilder().setCustomId(id).setLabel(rotulo).setEmoji(emoji).setStyle(estilo).setDisabled(desativado);

const blocoTalento = (talentoId, raridade) => {
  const t = TALENTOS[talentoId];
  return `### ⚡ Talento\n${item(`**${t.nome}** · ${NOME_RARIDADE[raridade]}`, t.resumo)}`;
};

export function telaIntro(id) {
  return panel({
    color: COR.personagem,
    title: '🧾 Criar ficha',
    sub: 'Seu lutador nasce de três sorteios: origem, raça e talento.',
    blocks: [
      `### 🎲 Como funciona\n**1.** Você escolhe nome, idade e história.\n**2.** O destino sorteia origem, raça e talento.\n**3.** Se não gostar, gasta um giro (3 por eixo) e sorteia de novo.\n-# O pity vale para a sua conta: giros ruins seguidos garantem um talento melhor.`,
    ],
    rows: [new ActionRowBuilder().addComponents(botao(`ficha:criar:${id}`, 'Criar ficha', '🧾', ButtonStyle.Primary))],
    ephemeral: true,
  });
}

export function modalCriar(id) {
  const campo = (customId, rotulo, estilo, min, max, placeholder) =>
    new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId(customId).setLabel(rotulo).setStyle(estilo).setMinLength(min).setMaxLength(max)
        .setPlaceholder(placeholder).setRequired(true),
    );
  return new ModalBuilder().setCustomId(`ficha:modal:${id}`).setTitle('Criar ficha').addComponents(
    campo('nome', 'Nome do personagem', TextInputStyle.Short, NOME.min, NOME.max, 'Ex.: Kairo'),
    campo('idade', `Idade (${IDADE.min} a ${IDADE.max})`, TextInputStyle.Short, 2, 3, 'Ex.: 18'),
    campo('historia', 'História', TextInputStyle.Paragraph, HISTORIA.min, HISTORIA.max, 'Quem é você antes da primeira batalha?'),
  );
}

/** Linha da variante (vazia se a raça não tiver variantes). */
function blocoVariante(f) {
  const v = VARIANTES[f.raca]?.[varianteDe(f)];
  return v ? `\n${item(`${v.emoji} Variante **${v.nome}**`, v.resumo)}` : '';
}

/** Resumo do sorteio atual com os botões de giro e de confirmação. */
export function telaRascunho(r, { note = null } = {}) {
  const o = ORIGENS[r.origem];
  const c = RACAS[r.raca];
  return panel({
    color: COR.personagem,
    title: `🎲 ${r.name}`,
    sub: 'Rascunho da ficha: confira o sorteio e confirme quando estiver bom.',
    note,
    blocks: [
      `### ${o.emoji} Origem\n${item(`**${o.nome}** · ${NOME_RARIDADE[o.raridade]}`)}`,
      `### ${c.emoji} Raça\n${item(`**${c.nome}** · ${NOME_RARIDADE[c.raridade]}`, c.resumo)}${blocoVariante(r)}`,
      blocoTalento(r.talento, r.talento_raridade),
    ],
    foot: `Giros restantes: origem ${r.giros_origem} · raça ${r.giros_raca} · talento ${r.giros_talento}`,
    rows: [
      new ActionRowBuilder().addComponents(
        botao(`ficha:girar:${r.discord_id}:origem`, `Origem (${r.giros_origem})`, '🎲', ButtonStyle.Secondary, r.giros_origem < 1),
        botao(`ficha:girar:${r.discord_id}:raca`, `Raça (${r.giros_raca})`, '🎲', ButtonStyle.Secondary, r.giros_raca < 1),
        botao(`ficha:girar:${r.discord_id}:talento`, `Talento (${r.giros_talento})`, '🎲', ButtonStyle.Secondary, r.giros_talento < 1),
        botao(`ficha:ok:${r.discord_id}`, 'Confirmar', '✅', ButtonStyle.Success),
        botao(`ficha:cancelar:${r.discord_id}`, 'Cancelar', '✖️', ButtonStyle.Danger),
      ),
    ],
    ephemeral: true,
  });
}

/** Ficha pronta (/ficha e /perfil). */
export function telaFicha(f, { note = null, ephemeral = false } = {}) {
  const o = ORIGENS[f.origem];
  const c = RACAS[f.raca];
  const d = derivados(f);
  const atributos = Object.entries(ATRIBUTOS).map(([k, nome]) => `**${nome}** ${f.atributos[k] ?? 0}`).join(' · ');
  return panel({
    color: corDeGrau(f.grau, COR.personagem),
    title: `🥋 ${f.name}`,
    sub: `${o.nome} · ${c.nome}${VARIANTES[f.raca]?.[varianteDe(f)] ? ` (${VARIANTES[f.raca][varianteDe(f)].nome})` : ''} · ${nomeDoGrau(f.grau)}`,
    note,
    blocks: [
      blocoTalento(f.talento, f.talento_raridade),
      `### 📈 Progressão\n${lista([
        item(`**Nível ${f.nivel}**`, `XP ${progresso(f.xp, xpParaSubir(f.nivel))}`),
        item(`**${nomeDoGrau(f.grau)}**`, `${f.pontos} ponto(s) para gastar no site (/site)`),
      ])}`,
      `### 📊 Atributos\n${atributos}\n-# Vida máx. ${d.vidaMax} · Ki máx. ${d.kiMax}`,
      `### 📖 História\n${cortar(f.story, 1200)}\n-# ${f.age} anos`,
    ],
    ephemeral,
  });
}
