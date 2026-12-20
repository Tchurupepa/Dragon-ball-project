// A régua: calcula custo e rank a partir do efeito, e audita árvores. Pura.
import { ATORDOAMENTO, POOL_KI, REGUA } from './balance.js';

export function custoSugerido({ dano = 0, empurra = 0, puxa = 0, area = false, unico = false, atordoaPct = 0 }) {
  const C = REGUA.custo;
  let de = 0;
  let sub = 0;
  for (const [ate, taxa] of C.faixas) { const n = Math.min(dano, ate) - de; if (n > 0) sub += n * taxa; de = ate; }
  sub += (empurra + puxa) * C.porCasa + atordoaPct * REGUA.porAtordoa;
  if (area) sub *= C.area;
  if (unico) sub *= 1 - C.descontoUnico;
  return Math.round(sub + C.base);
}
export const rankDe = (dano, area = false) => REGUA.rank.find(([, ate]) => dano * (area ? REGUA.custo.area : 1) <= ate)[0];
export const vidaDeReferencia = (nivel) => REGUA.vidaBase + REGUA.vidaPorNivel * Math.min(nivel, 50);

/** Lista de avisos de uma árvore (vazia = passou). */
export function auditarArvore(arvore) {
  const avisos = [];
  const porId = Object.fromEntries(arvore.nos.map((n) => [n.id, n]));
  const exigidos = new Set(arvore.nos.flatMap((n) => n.requer));
  const finais = arvore.nos.filter((n) => !exigidos.has(n.id));
  if (finais.length !== 1) avisos.push(`${arvore.id}: termina em ${finais.length} nós; tem de culminar em um topo`);
  for (const n of arvore.nos) {
    const a = (t) => avisos.push(`${arvore.id}.${n.id}: ${t}`);
    for (const p of n.requer) {
      if (!porId[p]) a(`requer ${p}, que não existe`);
      else if (porId[p].nivel > n.nivel) a('nível menor que o do pré-requisito');
    }
    if (n.tipo === 'tecnica') {
      const pico = (n.dano / vidaDeReferencia(n.nivel)) * 100;
      const max = REGUA.picoPorRecarga.find(([ate]) => (n.unico ? Infinity : n.recarga) <= ate)[1];
      if (pico > max) a(`pico ${pico.toFixed(0)}% passa de ${max}%`);
      if ((n.atordoaPct ?? 0) > ATORDOAMENTO.chanceMax) a(`atordoa ${n.atordoaPct}%; máximo ${ATORDOAMENTO.chanceMax}%`);
      if (n.dano > REGUA.apice) a(`dano ${n.dano} passa do ápice ${REGUA.apice}`);
      const pct = (n.custo / POOL_KI) * 100;
      if (pct > (n.unico ? REGUA.custoPctPool.maxUnico : REGUA.custoPctPool.max)) a(`custo ${pct}% do pool`);
      if (n.dano / n.custo < REGUA.danoPorKiMin) a(`dano por Ki ${(n.dano / n.custo).toFixed(2)} abaixo de ${REGUA.danoPorKiMin}`);
    }
    if (n.tipo === 'cura') {
      if (n.curaPct > REGUA.cura.pctMax) a(`cura ${n.curaPct}% passa de ${REGUA.cura.pctMax}%`);
      if (n.recarga < REGUA.cura.recargaMin) a('cura com recarga curta demais');
      if ((n.custo / POOL_KI) * 100 > REGUA.custoPctPool.max) a('cura cara demais');
    }
    if (n.tipo === 'reacao') {
      if (n.recarga < REGUA.reacao.recargaMin) a('reação com recarga curta demais');
      if ((n.custo / POOL_KI) * 100 > REGUA.custoPctPool.max) a('reação cara demais');
    }
    if (n.tipo === 'sentir') {
      const S = REGUA.sentir;
      if (n.alvos > S.alvosMax) a(`sente ${n.alvos} alvos; máximo ${S.alvosMax}`);
      if (n.turnos > S.turnosMax) a(`dura ${n.turnos} turnos; máximo ${S.turnosMax}`);
      if ((n.bonus?.esquivaPct ?? 0) > S.esquivaMax) a(`esquiva ${n.bonus.esquivaPct} passa de ${S.esquivaMax}`);
      if (n.recarga < S.recargaMin) a('recarga curta demais');
      if ((n.custo / POOL_KI) * 100 > REGUA.custoPctPool.max) a('custo alto demais');
    }
    if (n.tipo === 'carregar') {
      if (n.ki > REGUA.carregar.kiMax) a(`recupera ${n.ki} de Ki; máximo ${REGUA.carregar.kiMax}`);
      if (n.recarga < REGUA.carregar.recargaMin) a('carregar com recarga curta demais');
    }
    if (n.tipo === 'doar' && n.pct > REGUA.doar.pctMax) a(`doa ${n.pct}% do Ki; máximo ${REGUA.doar.pctMax}%`);
    if (n.tipo === 'elevar') {
      if ((n.bonus.danoPct ?? 0) > REGUA.elevar.danoMax) a(`elevar com ${n.bonus.danoPct}% de dano; máximo ${REGUA.elevar.danoMax}%`);
      if (n.turnos > REGUA.elevar.turnosMax) a(`elevar dura ${n.turnos} turnos; máximo ${REGUA.elevar.turnosMax}`);
      if ((n.custo / POOL_KI) * 100 > REGUA.custoPctPool.max) a('elevar caro demais');
    }
    if (n.tipo === 'forma' && n.descontrole > REGUA.ozaru.descontroleMax) a(`descontrole ${n.descontrole}% passa de ${REGUA.ozaru.descontroleMax}%`);
    if (n.tipo === 'forma' && n.evolucao && !(n.evolucao >= 1)) a('evolução inválida');
    if (n.tipo === 'forma' && (n.bonus.danoPct ?? 0) > REGUA.formaDanoMax) a('transformação com dano acima do máximo');
  }
  return avisos;
}
