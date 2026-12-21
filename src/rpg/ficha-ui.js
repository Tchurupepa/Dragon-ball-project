// Telas da ficha (Components V2). Toda tela é um panel(); respostas curtas são notice().
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle } from 'discord.js';
import { COR, corDeGrau } from '../ui/cores.js';
import { cortar } from '../ui/limites.js';
import { item, lista, panel, progresso } from '../ui/panel.js';
import { HISTORIA, IDADE, NOME, PITY } from './balance.js';
import { ATRIBUTOS, RACAS, NOME_RARIDADE, TALENTOS, VARIANTES, nomeDoGrau, varianteDe } from './dados.js';
import { derivados, xpParaSubir } from './progressao.js';

const botao = (id, rotulo, emoji, estilo = ButtonStyle.Secondary, desativado = false) =>
  new ButtonBuilder().setCustomId(id).setLabel(rotulo).setEmoji(emoji).setStyle(estilo).setDisabled(desativado);

const blocoTalento = (talentoId, raridade) => {
  const t = TALENTOS[talentoId];
  return `### ⚡ Talento\n${item(`**${t.nome}** · ${NOME_RARIDADE[raridade]}`, t.resumo)}`;
};

/** Barra de pity: "Épico · ▰▰▱▱▱▱▱▱▱▱ 2/10" (sorteios seguidos sem a raridade ou uma melhor). */
const barraPity = (rotulo, atual, max) => {
  const cheios = Math.min(10, Math.floor((Math.min(atual, max) / max) * 10));
  return `**${rotulo}** · ${'▰'.repeat(cheios)}${'▱'.repeat(10 - cheios)} ${Math.min(atual, max)}/${max}`;
};
const blocoPity = (p = {}) => `### 🎯 Pity do talento\n${[['Épico', p.semEpica, PITY.epica], ['Lendário', p.semLendaria, PITY.lendaria], ['Mítico', p.semMitica, PITY.mitica], ['Secreto', p.semSecreta, PITY.secreta]]
  .map(([r, atual, max]) => barraPity(r, atual ?? 0, max)).join('\n')}\n-# Ao chegar no máximo, o próximo sorteio já garante a raridade.`;

export function telaIntro(id) {
  return panel({
    color: COR.personagem,
    title: '🧾 Criar ficha',
    sub: 'Seu lutador nasce de três sorteios: raça, variante e talento.',
    blocks: [
      `### 🎲 Como funciona\n**1.** Você escolhe nome, idade e história.\n**2.** O destino sorteia raça, variante e talento.\n**3.** Se não gostar, gasta um giro (3 por eixo) e sorteia de novo.\n-# O pity vale para a sua conta: giros ruins seguidos garantem um talento melhor.`,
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

/** Bloco da variante (vazio se a raça não tiver variantes): nome, raridade e o que ela faz. */
function blocoVariante(f) {
  const v = VARIANTES[f.raca]?.[varianteDe(f)];
  return v ? `### ${v.emoji} Variante\n${item(`**${v.nome}** · ${NOME_RARIDADE[v.raridade]}`, v.resumo)}` : null;
}

/** Resumo do sorteio atual com os botões de giro e de confirmação. */
export function telaRascunho(r, { note = null, pity = null } = {}) {
  const c = RACAS[r.raca];
  return panel({
    color: COR.personagem,
    title: `🎲 ${r.name}`,
    sub: 'Rascunho da ficha: confira o sorteio e confirme quando estiver bom.',
    note,
    blocks: [
      `### ${c.emoji} Raça\n${item(`**${c.nome}** · ${NOME_RARIDADE[c.raridade]}`, c.resumo)}`,
      ...[blocoVariante(r)].filter(Boolean),
      blocoTalento(r.talento, r.talento_raridade),
      ...(pity ? [blocoPity(pity)] : []),
    ],
    foot: `Giros restantes: raça ${r.giros_raca} · variante ${r.giros_variante} · talento ${r.giros_talento}`,
    rows: [
      new ActionRowBuilder().addComponents(
        botao(`ficha:girar:${r.discord_id}:raca`, `Raça (${r.giros_raca})`, '🎲', ButtonStyle.Secondary, r.giros_raca < 1),
        botao(`ficha:girar:${r.discord_id}:variante`, `Variante (${r.giros_variante})`, '🎲', ButtonStyle.Secondary, r.giros_variante < 1 || !VARIANTES[r.raca]),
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
  const c = RACAS[f.raca];
  const d = derivados(f);
  const atributos = Object.entries(ATRIBUTOS).map(([k, nome]) => `**${nome}** ${f.atributos[k] ?? 0}`).join(' · ');
  return panel({
    color: corDeGrau(f.grau, COR.personagem),
    title: `🥋 ${f.name}`,
    sub: `${c.nome}${VARIANTES[f.raca]?.[varianteDe(f)] ? ` (${VARIANTES[f.raca][varianteDe(f)].nome})` : ''} · ${nomeDoGrau(f.grau)}`,
    note,
    blocks: [
      blocoTalento(f.talento, f.talento_raridade),
      `### 📈 Progressão\n${lista([
        item(`**Nível ${f.nivel}**`, `XP ${progresso(f.xp, xpParaSubir(f.nivel))}`),
        item(`**${nomeDoGrau(f.grau)}**`, `${f.pontos} ponto(s) livre(s) para pôr nos atributos no site (/site)`),
      ])}`,
      `### 📊 Atributos\n${atributos}\n-# Vida máx. ${d.vidaMax} · Ki máx. ${d.kiMax}`,
      `### 📖 História\n${cortar(f.story, 1200)}\n-# ${f.age} anos`,
    ],
    ephemeral,
  });
}
