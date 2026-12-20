// Telas do combate. customId: combate:<ação>:<dono>:<seq>[:<arg>]. As técnicas ficam num menu (cabem quantas o jogador tiver).
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder } from 'discord.js';
import { COR } from '../ui/cores.js';
import { item, lista, panel, progresso } from '../ui/panel.js';
import { NOS, regrasDe } from './arvores.js';
import { ATAQUE_BASICO, BLOQUEIO } from './balance.js';
import { distancia, eObstaculo } from './grid.js';
import { alcanceDe, aliadoDe, alvoDe, bonusDe, chanceDeFuga, custoDe, recursoDe } from './motor.js';

export function desenharMapa(e) {
  return Array.from({ length: e.grid.h }, (_, y) => Array.from({ length: e.grid.w }, (__, x) => {
    const p = e.participantes.find((q) => q.hp > 0 && q.pos.x === x && q.pos.y === y);
    return p ? p.emoji : eObstaculo(e.grid, { x, y }) ? '🟫' : '⬛';
  }).join('')).join('\n');
}
const estadoDe = (p) => [
  p.bloqueando ? '🛡️ Bloqueando' : null, p.atordoado ? '💫 Atordoado' : null,
  p.forma ? `✨ ${p.forma.nome} (${p.forma.turnos})` : null, p.fluxo ? '☄️ Fluxo' : null, p.sentindo ? `🔎 Sentindo o Ki (${p.sentindo.turnos})` : null, p.elevado ? `🔥 Ki elevado (${p.elevado.turnos})` : null,
  ...(p.reacoes ?? []).filter((r) => !(p.recargas[r] > 0)).map((r) => `${NOS[r].emoji} ${NOS[r].nome} disponível`),
].filter(Boolean).join(' · ');
/** O Ki de um inimigo só aparece (em %) para quem o está sentindo. */
const kiLido = (dono, p) => (p.lado !== dono.lado && dono.sentindo?.alvos.includes(p.id) ? ` · 🔎 Ki ${Math.round((p.ki / p.kiMax) * 100)}%` : '');
const botao = (id, rotulo, emoji, estilo = ButtonStyle.Secondary, desativado = false) => {
  const b = new ButtonBuilder().setCustomId(id).setEmoji(emoji).setStyle(estilo).setDisabled(desativado);
  return rotulo ? b.setLabel(rotulo) : b;
};

/** Um golpe está suspenso: o jogador escolhe usar a reação (Zanzoken) ou receber o golpe. */
function telaReacao(e, dono, id, note) {
  const n = NOS[e.pendente.reacao];
  const atacante = e.participantes.find((p) => p.id === e.pendente.atacante);
  return panel({
    color: COR.aviso,
    title: `⚠️ ${atacante.nome} vai te atacar!`,
    sub: `${n.emoji} ${n.nome} evita o golpe inteiro · custa ${custoDe(dono, n)} de Ki (você tem ${dono.ki}) · recarga ${n.recarga}`,
    note,
    blocks: [`### 🗺️ Mapa\n${desenharMapa(e)}`, `### 📜 Últimos lances\n${e.log.join('\n')}`],
    foot: 'Escolha agora: a luta só continua depois da sua resposta.',
    rows: [new ActionRowBuilder().addComponents(
      botao(id('reagir', 'sim'), `Usar ${n.nome}`, n.emoji, ButtonStyle.Success),
      botao(id('reagir', 'nao'), 'Receber o golpe', '🛡️', ButtonStyle.Secondary),
    )],
  });
}

export function telaCombate(e, { note = null } = {}) {
  const dono = e.participantes.find((p) => p.lado === 'jogador');
  const alvo = alvoDe(e, dono);
  const id = (acao, arg) => `combate:${acao}:${dono.id}:${e.seq}${arg ? `:${arg}` : ''}`;
  const dist = alvo ? distancia(dono.pos, alvo.pos) : 99;
  if (e.pendente) return telaReacao(e, dono, id, note);
  const setas = [['↖️', -1, -1], ['⬆️', 0, -1], ['↗️', 1, -1], ['⬅️', -1, 0], null, ['➡️', 1, 0], ['↙️', -1, 1], ['⬇️', 0, 1], ['↘️', 1, 1]];
  const dpad = setas.map((s) => (s
    ? botao(id('mover', `${s[1]},${s[2]}`), null, s[0], ButtonStyle.Secondary, dono.mov < (s[1] && s[2] ? 1.5 : 1))
    : botao(id('passar'), null, '⏭️', ButtonStyle.Primary)));
  const rows = [0, 3, 6].map((i) => new ActionRowBuilder().addComponents(dpad.slice(i, i + 3)));
  rows.push(new ActionRowBuilder().addComponents(
    botao(id('atacar'), 'Atacar', '⚔️', ButtonStyle.Danger, dono.usouComum || dist > ATAQUE_BASICO.alcance || dono.folego < ATAQUE_BASICO.custoFolego),
    botao(id('recuperar'), 'Concentrar Ki', '🔋', ButtonStyle.Secondary, dono.usouComum || dono.ki >= dono.kiMax),
    botao(id('folego'), 'Recuperar Fôlego', '💨', ButtonStyle.Secondary, dono.usouComum || dono.folego >= dono.folegoMax),
    botao(id('bloquear'), `Bloquear (−${Math.min(100, BLOQUEIO.reducaoPct + (bonusDe(dono).defesaBloqueioPct ?? 0))}%)`, '🛡️', ButtonStyle.Secondary,
      dono.usouComum || dono.folego < Math.round(BLOQUEIO.custoFolego * (1 - (bonusDe(dono).descontoFolegoPct ?? 0) / 100))),
    botao(id('fugir'), `Fugir (${chanceDeFuga(e, dono)}%)`, '🏳️', ButtonStyle.Secondary, dono.usouComum),
  ));
  if (dono.habilidades.length) {
    const opcoes = dono.habilidades.slice(0, 25).map((h) => {
      const n = NOS[h];
      const rec = dono.recargas[h] ?? 0;
      const trava = rec >= 99 ? 'usada' : rec ? `recarga ${rec}` : dono[recursoDe(n)] < custoDe(dono, n) ? (recursoDe(n) === 'folego' ? 'sem Fôlego' : 'sem Ki')
        : n.tipo !== 'elevar' && dono.usouComum ? 'ação comum usada'
          : n.tipo === 'tecnica' && dist > alcanceDe(dono, n) ? 'fora de alcance' : n.tipo === 'cura' && dono.hp >= dono.hpMax ? 'vida cheia'
            : n.tipo === 'carregar' && dono.ki >= dono.kiMax ? 'Ki cheio' : n.tipo === 'doar' && !aliadoDe(e, dono) ? 'sem aliado' : null;
      return { label: `${n.nome}${trava ? ` (${trava})` : ''}`.slice(0, 100), value: h, emoji: n.emoji, description: regrasDe(n).join(' · ').slice(0, 100) };
    });
    rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(id('hab')).setPlaceholder('✨ Usar uma técnica')
      .addOptions(opcoes).setDisabled(dono.usouComum && !dono.habilidades.some((h) => NOS[h].tipo === 'elevar' && !(dono.recargas[h] > 0)))));
  }
  return panel({
    color: COR.combate,
    title: `⚔️ Luta · Rodada ${e.rodada}`,
    sub: `movimento ${dono.mov}/${dono.movMax} · ação comum ${dono.usouComum ? 'usada' : 'livre'}`,
    note,
    blocks: [
      `### 🗺️ Mapa\n${desenharMapa(e)}`,
      `### ❤️ Estado\n${lista(e.participantes.map((p) => item(`${p.emoji} **${p.nome}**${p.hp <= 0 ? ' ☠️' : ''}`,
        `❤️ ${progresso(p.hp, p.hpMax)}${p.lado === 'jogador' ? ` · 🔷 Ki ${p.ki}/${p.kiMax} · 💨 Fôlego ${p.folego}/${p.folegoMax}` : ''}${kiLido(dono, p)}${estadoDe(p) ? ` · ${estadoDe(p)}` : ''}`)))}`,
      `### 📜 Últimos lances\n${e.log.join('\n')}`,
    ],
    foot: `⏭️ encerra o turno · golpes físicos gastam Fôlego, técnicas de Ki gastam Ki (o golpe simples custa ${ATAQUE_BASICO.custoFolego} de Fôlego) · andar 2 casas e golpear faz a Investida`,
    rows,
  });
}

export function telaFim(e, { recompensa = null, fugiu = !!e.fim?.fugiu } = {}) {
  const venceu = e.fim?.vencedor === 'jogador';
  const xp = recompensa && !recompensa.duplicate ? `\n✨ **+${recompensa.pago} XP**${recompensa.subiu ? ` · subiu ${recompensa.subiu} nível(is)` : ''}` : '';
  return panel({
    color: fugiu ? COR.neutro : venceu ? COR.sucesso : COR.erro,
    title: fugiu ? '🏳️ Você fugiu' : venceu ? '🏆 Vitória!' : '💀 Derrota',
    sub: `Luta encerrada na rodada ${e.rodada}.`,
    blocks: [`### 📜 Últimos lances\n${e.log.join('\n')}${xp}`],
    foot: 'Use /combate para lutar de novo.',
  });
}
