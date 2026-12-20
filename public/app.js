// Front do site, sem build: JS puro. O servidor monta a vista (posição de cada nó, galhos, status, motivos, custo); o cliente só desenha e pede.
// Todo texto entra como nó de texto (createTextNode), nunca como HTML: nome de ficha ou de nó não vira marcação.
// A posição dos nós usa element.style (permitido pela CSP); nunca o atributo style no HTML.
(() => {
  const $ = (id) => document.getElementById(id);
  const app = $('app');
  const SVG = 'http://www.w3.org/2000/svg';
  // medidas do palco (px): cartão e passo entre colunas/linhas
  const TILE = 72, LARG = 96, ALT = 106, PASSO_X = 120, PASSO_Y = 146;

  let estado = null;
  let arvoreAberta = null; // o hash decide a seção e a árvore (#arvores/punhos); dá para mandar o link
  let selecionado = {}; // árvore -> id do nó
  let assinatura = '';

  const el = (tag, props = {}, ...filhos) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') n.className = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
    }
    for (const f of filhos.flat()) if (f != null && f !== false) n.append(f.nodeType ? f : document.createTextNode(String(f)));
    return n;
  };
  const svg = (tag, attrs = {}) => {
    const n = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  };

  function toast(texto, tipo = 'ok') {
    const t = $('toast');
    t.textContent = texto;
    t.className = tipo;
    t.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');
    t.hidden = false;
    setTimeout(() => { t.hidden = true; }, 4000);
  }

  async function api(caminho, corpo) {
    const r = await fetch(caminho, corpo
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo), cache: 'no-store' }
      : { cache: 'no-store' });
    const dados = await r.json().catch(() => ({}));
    if (r.status === 401 && corpo) location.reload();
    return { status: r.status, ...dados };
  }

  // Ícones desenhados (traço único de 2px), nunca emoji ou glifo de texto.
  const TRACOS = {
    OWNED: [['path', { d: 'M3 8.5l3.3 3.3L13 5' }]],
    BUYABLE: [['circle', { cx: 8, cy: 8, r: 5 }], ['path', { d: 'M8 5.5v5M5.5 8h5' }]],
    LOCKED: [['rect', { x: 3.5, y: 7, width: 9, height: 6.5, rx: 1.5 }], ['path', { d: 'M5.5 7V5.5a2.5 2.5 0 015 0V7' }]],
    ERRO: [['path', { d: 'M4 4l8 8M12 4l-8 8' }]],
    SETA: [['path', { d: 'M4 6l4 4 4-4' }]],
    RAMO: [['path', { d: 'M4 2.5v11M4 6c0 3 8 1 8 5M4 6c0-1.5 5-1.5 5-4' }]],
    PESSOA: [['circle', { cx: 8, cy: 5.5, r: 2.5 }], ['path', { d: 'M3 13.5c0-3 2.2-4.5 5-4.5s5 1.5 5 4.5' }]],
    ESCUDO: [['path', { d: 'M8 2l5 2v4c0 3-2.2 5-5 6-2.8-1-5-3-5-6V4z' }]],
    CASA: [['path', { d: 'M2.5 8L8 3l5.5 5M4 7.5V13h8V7.5' }]],
    RAIO: [['path', { d: 'M9 2L4 9h3.5L7 14l5-7H8.5z' }]],
    LUPA: [['circle', { cx: 7, cy: 7, r: 4.5 }], ['path', { d: 'M10.5 10.5L14 14' }]],
    PORTA: [['path', { d: 'M6 2H3.5A1.5 1.5 0 0 0 2 3.5v9A1.5 1.5 0 0 0 3.5 14H6' }], ['path', { d: 'M10 5l3 3-3 3M13 8H6' }]],
    ZENI: [['path', { d: 'M4 3.5h8L4 12.5h8' }], ['path', { d: 'M3 8h7' }]],
    ESTRELA: [['path', { d: 'M8 2l1.8 3.7 4 .6-2.9 2.8.7 4L8 11.2 4.4 13.1l.7-4L2.2 6.3l4-.6z' }]],
  };
  const icone = (chave) => {
    const s = svg('svg', { viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
    for (const [tag, attrs] of TRACOS[chave]) s.append(svg(tag, attrs));
    return s;
  };
  const ESFERA = '/img/esfera.png';
  const ROTULO_STATUS = { OWNED: 'Comprado', BUYABLE: 'Disponível', LOCKED: 'Bloqueado' };
  const tipoDe = (no) => (no.rank ? `Rank ${no.rank}` : no.tipo === 'raiz' ? 'Raiz' : no.tipo === 'buff' ? 'Buff' : 'Passiva');
  // No cartão de detalhe o tipo vem por extenso (no palco o cartão é pequeno e mostra só o rank).
  const TIPOS = { chave: 'Ensinamento', reacao: 'Reação', sentir: 'Sentir', doar: 'Doar', carregar: 'Carregar', elevar: 'Elevar', cura: 'Cura', forma: 'Transformação', criacao: 'Fora de luta' };
  const tipoLongo = (no) => (TIPOS[no.tipo] ? `${TIPOS[no.tipo]} · ${tipoDe(no)}` : tipoDe(no));
  const posX = (no) => no.col * PASSO_X;
  const posY = (no) => no.row * PASSO_Y;

  /**
   * Os galhos: reto na mesma coluna; senão cotovelo ortogonal com a dobra meia linha acima do filho.
   * Galho que pula linhas e passaria POR BAIXO de um cartão sai de lado, pelo corredor entre as colunas (nunca atravessa um nó).
   */
  function galhos(arv, porId) {
    const g = svg('svg', { class: 'galhos', width: (arv.colunas - 1) * PASSO_X + LARG, height: (arv.linhas - 1) * PASSO_Y + ALT, 'aria-hidden': 'true' });
    const ponta = (id, cor) => {
      const m = svg('marker', { id, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto' });
      m.append(svg('path', { d: 'M0 0L10 5L0 10z', fill: cor }));
      return m;
    };
    const defs = svg('defs');
    defs.append(ponta(`seta-${arv.id}`, '#8aa4bd'), ponta(`seta-on-${arv.id}`, '#4fe0cf'));
    g.append(defs);
    const folga = (PASSO_Y - ALT) / 2;
    for (const [de, para] of arv.arestas) {
      const p = porId[de];
      const c = porId[para];
      const x1 = posX(p) + LARG / 2;
      const y1 = posY(p) + ALT;
      const x2 = posX(c) + LARG / 2;
      const y2 = posY(c);
      const meio = y2 - folga;
      const entre = arv.nos.filter((n) => n.row > p.row && n.row < c.row);
      const bate = (x) => entre.some((n) => Math.abs(posX(n) + LARG / 2 - x) < LARG / 2 + 2);
      let d = x1 === x2 ? `M ${x1} ${y1} V ${y2}` : `M ${x1} ${y1} V ${meio} H ${x2} V ${y2}`;
      if (c.row - p.row > 1 && bate(x1)) {
        const lado = x2 >= x1 ? 1 : -1;
        const corredor = [lado, -lado].map((s) => x1 + s * (LARG / 2 + (PASSO_X - LARG) / 2)).find((x) => !bate(x));
        if (corredor !== undefined) d = `M ${x1} ${y1} V ${y1 + folga} H ${corredor} V ${meio} H ${x2} V ${y2}`;
      }
      const on = p.status === 'OWNED' && c.status === 'OWNED';
      g.append(svg('path', { d, class: `galho${on ? ' on' : ''}`, 'marker-end': `url(#seta${on ? '-on' : ''}-${arv.id})` }));
    }
    return g;
  }

  /** Duas letras para o ícone do nó: iniciais das duas primeiras palavras que importam. */
  const sigla = (nome) => {
    const p = nome.replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter((w) => w.length > 2 || /^\d+$/.test(w));
    return ((p[0]?.[0] ?? nome[0]) + (p[1]?.[0] ?? p[0]?.[1] ?? '')).toUpperCase();
  };

  /** Nó como ícone quadrado (cor pelo tipo), contador "x/1" no canto e o nome embaixo; o detalhe completo abre ao clicar. */
  function noDoPalco(arv, no, escolhido) {
    const comprado = no.status === 'OWNED';
    const b = el('button', {
      type: 'button', class: `no t-${no.tipo} ${no.status.toLowerCase()}${no.id === escolhido ? ' escolhido' : ''}`, 'data-no': no.id,
      'aria-pressed': String(no.id === escolhido), 'aria-label': `${no.nome}, ${ROTULO_STATUS[no.status]}`, title: [no.nome, ...no.motivos].join(' · '),
      onclick: () => { selecionado[arv.id] = no.id; render(true); },
    },
    el('span', { class: 'ico' },
      el('span', { class: 'sigla' }, sigla(no.nome)),
      comprado ? null : el('span', { class: 'custo-no', title: `${no.pontos} ponto(s)` }, String(no.pontos)),
      el('span', { class: 'cont' }, el('b', {}, comprado ? '1' : '0'), el('i', {}, '1'))),
    el('span', { class: 'nome' }, no.nome));
    b.style.left = `${posX(no)}px`;
    b.style.top = `${posY(no)}px`;
    b.style.width = `${LARG}px`;
    b.style.height = `${ALT}px`;
    return b;
  }

  async function comprar(arvore, no, botao) {
    botao.disabled = true;
    const r = await api('/api/buy', { arvore, no: no.id });
    if (r.ok) { estado = r.state; toast(`${r.recibo.habilidade} comprada. Saldo: ${r.recibo.saldo} ponto(s).`); render(true); }
    else { toast(r.erro ?? 'Não foi possível comprar.', 'erro'); botao.disabled = false; await puxar(true); }
  }

  /** O cartão do nó escolhido: tudo que o jogador precisa saber, em um lugar só. */
  function detalhe(arv, no) {
    const filhos = [
      el('div', { class: 'topo' }, el('h2', {}, no.nome), el('span', { class: 'selo' }, tipoLongo(no))),
      el('div', { class: `situacao ${no.status.toLowerCase()}` }, icone(no.status), ROTULO_STATUS[no.status]),
      el('div', { class: 'meta' }, `${no.pontos} ponto(s) · nível ${no.nivel} · caminho de ${no.requisito} ponto(s)`),
    ];
    if (no.descricao) filhos.push(el('div', { class: 'requer' }, no.descricao));
    if (no.regras.length) filhos.push(el('div', { class: 'regras' }, no.regras.join(' · ')));
    if (no.requer.length) filhos.push(el('div', { class: 'requer' }, `Requer: ${no.requer.join(', ')}`));
    for (const m of no.motivos) filhos.push(el('div', { class: 'motivo' }, icone('ERRO'), m));
    if (no.status === 'BUYABLE') {
      filhos.push(el('button', { class: 'comprar', type: 'button', onclick: (e) => comprar(arv.id, no, e.currentTarget) }, `Comprar (${no.pontos} ponto${no.pontos > 1 ? 's' : ''})`));
    }
    return el('aside', { class: 'detalhe' }, ...filhos);
  }

  // ---- Seções do site (a barra principal) -------------------------------------------------------------------------
  const SECOES = [['inicio', 'Início'], ['perfil', 'Perfil'], ['inventario', 'Inventário'], ['arvores', 'Árvores'], ['guias', 'Guias'], ['historia', 'História'], ['recarga', 'Recarga'], ['simulador', 'Simulador']];
  let secao = 'inicio';
  /** #perfil, #arvores, #arvores/punhos ... e o link antigo #punhos (abre a árvore direto). */
  function lerHash() {
    const [a, b] = decodeURIComponent(location.hash.slice(1)).split('/');
    if (SECOES.some(([id]) => id === a)) { secao = a; if (a === 'arvores' && b) arvoreAberta = b; }
    else if (a) { secao = 'arvores'; arvoreAberta = a; }
  }
  const irSecao = (id) => {
    const novo = `#${id === 'arvores' && arvoreAberta ? `arvores/${arvoreAberta}` : id}`;
    if (location.hash === novo) { secao = id; render(true); } else location.hash = novo;
  };
  const estrela = () => el('span', { class: 'estrela', title: 'A sua' }, icone('ESTRELA'));

  /** Busca no topo: acha árvores e habilidades pelo nome (sem acento, sem maiúscula) e leva direto até o nó. */
  const normaliza = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  function busca() {
    const campo = el('input', { type: 'search', placeholder: 'Buscar', 'aria-label': 'Buscar árvore ou habilidade', autocomplete: 'off', maxlength: 40 });
    const lista = el('ul', { class: 'busca-lista', role: 'listbox' });
    lista.hidden = true;
    const ir = (arvore, no) => {
      arvoreAberta = arvore.id;
      if (no) selecionado[arvore.id] = no.id;
      secao = 'arvores';
      lista.hidden = true; campo.value = '';
      const novo = `#arvores/${arvore.id}`;
      if (location.hash === novo) render(true); else location.hash = novo;
    };
    const achar = (q) => {
      const t = normaliza(q.trim());
      if (!t) return [];
      const r = [];
      for (const arv of estado.trees) {
        if (normaliza(arv.nome).includes(t)) r.push({ arv, no: null, rotulo: arv.nome, sub: 'Árvore' });
        for (const no of arv.nos) if (normaliza(no.nome).includes(t)) r.push({ arv, no, rotulo: no.nome, sub: arv.nome });
      }
      return r.slice(0, 8);
    };
    campo.addEventListener('input', () => {
      const r = achar(campo.value);
      lista.replaceChildren(...(r.length ? r.map((x) => el('li', {}, el('button', { type: 'button', role: 'option', onclick: () => ir(x.arv, x.no) }, el('span', {}, x.rotulo), el('small', {}, x.sub))))
        : [el('li', { class: 'vazio' }, 'Nada encontrado.')]));
      lista.hidden = !campo.value.trim();
    });
    campo.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { campo.value = ''; lista.hidden = true; campo.blur(); }
      if (e.key === 'Enter') { const x = achar(campo.value)[0]; if (x) ir(x.arv, x.no); }
    });
    return el('div', { class: 'busca' }, icone('LUPA'), campo, el('kbd', { 'aria-hidden': 'true' }, '/'), lista);
  }

  function cabecalho(c) {
    return [
      el('header', { class: 'topo-site' },
        el('div', { class: 'marca' }, el('img', { src: ESFERA, alt: '', width: 48, height: 48 }),
          el('div', {}, el('span', { class: 'nome-site' }, 'Shenlong'), el('span', { class: 'servidor' }, 'Dragon Ball Project'))),
        busca(),
        el('div', { class: 'zeni', title: 'Zeni, a moeda do servidor (a economia ainda não existe)' }, icone('ZENI'), el('strong', {}, String(c.zeni))),
        el('img', { class: 'avatar', src: c.avatar, alt: `Foto de ${c.nome} no Discord`, title: c.nome, width: 44, height: 44, referrerpolicy: 'no-referrer' }),
        el('button', { class: 'porta', type: 'button', title: 'Sair', 'aria-label': 'Sair do site', onclick: async () => { await api('/auth/logout', {}); location.reload(); } }, icone('PORTA'))),
      el('nav', { class: 'secoes', 'aria-label': 'Seções do site' },
        SECOES.map(([id, nome]) => el('button', { type: 'button', class: `secao${id === secao ? ' ativa' : ''}`, 'aria-current': id === secao ? 'page' : false, onclick: () => irSecao(id) }, nome))),
    ];
  }

  function visaoInicio(c) {
    const pct = c.xpProximo ? Math.min(100, Math.round((c.xp / c.xpProximo) * 100)) : 0;
    const barra = el('span', { class: 'xp-cheia' });
    barra.style.width = `${pct}%`;
    const seta = svg('svg', { viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
    seta.append(svg('path', { d: 'M3 8h10M9 4l4 4-4 4' }));
    return el('section', { class: 'inicio' },
      el('div', { class: 'inicio-texto' },
        el('h1', {}, el('span', { class: 'branco' }, 'Dragon Ball'), el('span', { class: 'laranja' }, 'Project')),
        el('p', { class: 'inicio-frase' }, 'O RP de Dragon Ball que acontece no Discord. Aqui ficam a sua ficha, as árvores de habilidade e o simulador.'),
        el('div', { class: 'inicio-card' },
          el('div', { class: 'inicio-topo' },
            el('div', { class: 'nivel-caixa' }, el('small', {}, 'Nível'), el('strong', {}, String(c.nivel))),
            el('div', {}, el('h2', {}, c.nome), el('p', {}, `${c.raca}${c.variante ? ` · ${c.variante}` : ''}`))),
          el('div', { class: 'xp', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': c.xpProximo, 'aria-valuenow': c.xp, 'aria-label': 'Experiência' },
            el('span', { class: 'xp-barra' }, barra), el('span', { class: 'xp-texto' }, `${c.xp} / ${c.xpProximo} XP`)),
          el('p', { class: 'inicio-pontos' }, `${c.pontos} ponto(s) livre(s) para gastar nas árvores`),
          el('button', { class: 'botao-forte', type: 'button', onclick: () => irSecao('perfil') }, 'Abrir meu perfil', seta))));
  }

  let abaPerfil = 'resumo';
  const aptAbertas = new Set(); // atributos com a seta aberta (as aptidões à mostra)
  let aptAjuda = null; // "atributo:SIGLA" da aptidão cujo "?" está aberto
  const ABAS_PERFIL = [['resumo', 'Resumo'], ['atributos', 'Atributos'], ['progresso', 'Progresso'], ['aparencia', 'Aparência'], ['historia', 'História']];

  async function escolherTema(tema) {
    const r = await api('/api/theme', { tema });
    if (r.ok) { estado = r.state; toast('Aparência trocada.'); render(true); } else toast(r.erro ?? 'Não foi possível trocar a aparência.', 'erro');
  }
  function visaoAparencia(c) {
    return el('section', { class: 'cartao' },
      el('h2', { class: 'rotulo-caps grande' }, 'Aparência do site'),
      el('p', { class: 'suave aviso-tema' }, 'Escolha o visual do seu perfil e do site. Só você vê o seu tema, e ele fica salvo na sua ficha.'),
      el('ul', { class: 'temas' }, estado.temas.map((t) => el('li', {}, el('button', {
        type: 'button', class: `tema-card${t.id === c.tema ? ' ativo' : ''}`, 'aria-pressed': String(t.id === c.tema), onclick: () => { if (t.id !== c.tema) escolherTema(t.id); },
      },
      el('span', { class: 'previa', 'data-tema': t.id, 'aria-hidden': 'true' }, el('span', { class: 'faixa-previa' }, el('span', { class: 'p1' }), el('span', { class: 'p2' })), el('span', { class: 'bola-previa' })),
      el('strong', {}, t.nome, t.id === c.tema ? el('span', { class: 'selo' }, 'Em uso') : null),
      el('span', { class: 'suave' }, t.resumo))))));
  }

  /** Poder de luta: estimativa simples (nível, atributos e árvores valem 10 cada), mostrada com a conta aberta na aba Progresso. */
  function poderDe(c) {
    const partes = [['Nível', c.nivel * 10], ['Atributos', c.atributos.reduce((s, a) => s + a.valor, 0) * 10], ['Árvores', c.gasto * 10]];
    return { total: partes.reduce((s, [, v]) => s + v, 0), partes };
  }

  function visaoPerfil(c) {
    const faltam = Math.max(0, c.xpProximo - c.xp);
    const pct = c.xpProximo ? Math.min(100, Math.round((c.xp / c.xpProximo) * 100)) : 0;
    const barra = (cls = '') => { const cheia = el('span', { class: 'xp-cheia' }); cheia.style.width = `${pct}%`; return el('div', { class: `xp-barra grossa ${cls}`, role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': c.xpProximo, 'aria-valuenow': c.xp, 'aria-label': 'Experiência' }, cheia); };
    const poder = poderDe(c);
    const maiorParte = Math.max(1, ...poder.partes.map(([, v]) => v));
    const celula = (rotulo, valor, cls = '') => el('div', { class: `celula ${cls}` }, el('small', {}, rotulo), el('strong', {}, valor));
    const linha = (chave, rotulo, valor, extra = null) => el('li', { class: 'linha-info-icone' }, el('span', { class: 'icone-redondo' }, icone(chave)),
      el('div', {}, el('small', {}, rotulo), el('strong', {}, valor, extra)));

    const retrato = el('img', { src: `/img/racas/${c.racaId}.png`, alt: '', width: 150, height: 200 });
    const moldura = el('div', { class: 'moldura' }, el('img', { class: 'moldura-esfera', src: ESFERA, alt: '', width: 96, height: 96 }), retrato);
    retrato.addEventListener('error', () => retrato.remove());

    const banner = el('header', { class: 'perfil-banner' }, moldura,
      el('div', { class: 'banner-texto' },
        el('p', { class: 'grau' }, icone('ESTRELA'), c.grau),
        el('h1', {}, c.nome),
        el('p', { class: 'banner-linha' }, icone('PESSOA'), [c.raca, c.variante].filter(Boolean).join(' · ')),
        el('p', { class: 'banner-chips' }, el('span', { class: 'chip' }, c.grau), el('span', { class: 'chip' }, `${c.idade} anos`))),
      el('div', { class: 'banner-lado' },
        el('div', { class: 'banner-nivel' },
          el('div', { class: 'nivel-caixa grande' }, el('small', {}, 'Nível'), el('strong', {}, String(c.nivel))),
          el('div', { class: 'perfil-xp' },
            el('div', { class: 'linha-xp' }, el('span', { class: 'rotulo-caps' }, 'Experiência'), el('span', { class: 'xp-texto' }, `${c.xp} / ${c.xpProximo}`)),
            barra(), el('p', {}, `Faltam ${faltam} de XP para o nível ${c.nivel + 1}.`))),
        el('div', { class: 'banner-poder' }, icone('RAIO'), el('div', {}, el('small', {}, 'Poder de luta'), el('strong', {}, poder.total.toLocaleString('pt-BR'))))));

    const resumo = el('div', { class: 'duas-colunas' },
      el('section', { class: 'cartao' },
        el('ul', { class: 'lista-icones' },
          linha('PESSOA', 'Raça', c.raca), c.variante ? linha('RAMO', 'Variante', c.variante, c.varianteRaridade ? el('span', { class: 'selo' }, c.varianteRaridade) : null) : null, linha('ESCUDO', 'Grau', c.grau),
          c.talento ? linha('RAIO', 'Traço', c.talento.nome, el('span', { class: 'selo' }, c.talento.raridade)) : null)),
      el('div', { class: 'coluna' },
        el('section', { class: 'cartao' }, el('h2', { class: 'rotulo-caps grande' }, 'Traço'),
          c.talento ? [el('p', { class: 'talento-nome' }, c.talento.nome, el('span', { class: 'selo' }, c.talento.raridade)), el('p', { class: 'suave' }, c.talento.resumo)] : el('p', { class: 'suave' }, 'Sem traço.')),
        el('section', { class: 'cartao' }, el('h2', { class: 'rotulo-caps grande' }, 'Para fazer agora'),
          c.pontos > 0
            ? el('button', { class: 'aviso-acao', type: 'button', onclick: () => irSecao('arvores') }, el('strong', {}, `${c.pontos} ponto(s) livre(s)`), el('span', {}, 'Gaste nas árvores para ficar mais forte.'))
            : el('p', { class: 'suave' }, 'Nada pendente. Os pontos novos chegam quando você sobe de nível.'))));

    const maior = Math.max(10, ...c.atributos.map((a) => a.valor));
    const segmentos = (valor) => el('span', { class: 'segs', 'aria-hidden': 'true' }, Array.from({ length: maior }, (_, i) => el('span', { class: `seg${i < valor ? ' on' : ''}` })));
    const alternar = (id) => { if (aptAbertas.has(id)) { aptAbertas.delete(id); aptAjuda = null; } else aptAbertas.add(id); render(true); };
    const fontesDe = (l) => (l.fontes.length ? l.fontes.join(' · ') : 'sem bônus agora') + (l.teto ? ` · ${l.teto}` : '');
    const aptidao = (a, ap) => {
      const chave = `${a.id}:${ap.sigla}`;
      const aberta = aptAjuda === chave;
      return el('li', { class: 'apt' },
        el('span', { class: 'apt-sigla' }, ap.sigla), el('span', { class: 'apt-nome' }, ap.nome), el('strong', { class: 'apt-valor' }, ap.valor),
        el('button', { type: 'button', class: `apt-ajuda${aberta ? ' ativa' : ''}`, 'aria-expanded': String(aberta), 'aria-label': `O que é ${ap.nome}`, onclick: () => { aptAjuda = aberta ? null : chave; render(true); } }, '?'));
    };
    const detalhe = (a) => {
      const ap = a.aptidoes.find((x) => `${a.id}:${x.sigla}` === aptAjuda);
      return ap ? el('div', { class: 'apt-detalhe', role: 'note' },
        el('strong', {}, `${ap.nome}: ${ap.valor}`), el('p', {}, ap.ajuda),
        el('p', { class: 'suave' }, `De onde vem: ${fontesDe(ap)}.`),
        el('p', { class: 'suave' }, 'Vestimenta: ainda não existe. Quando chegar, soma aqui como mais uma fonte.')) : null;
    };
    const atributos = el('div', { class: 'coluna' },
      el('section', { class: 'cartao' }, el('h2', { class: 'rotulo-caps grande' }, 'Atributos'),
        el('ul', { class: 'lista-atributos' }, c.atributos.map((a) => {
          const aberto = aptAbertas.has(a.id);
          return el('li', { class: `atributo${aberto ? ' aberto' : ''}` },
            el('div', { class: 'atributo-topo' },
              el('span', { class: 'rotulo-caps' }, a.nome),
              segmentos(a.valor),
              el('strong', { class: 'atributo-valor' }, String(a.valor)),
              el('button', { type: 'button', class: 'seta-atributo', 'aria-expanded': String(aberto), 'aria-label': `${aberto ? 'Fechar' : 'Abrir'} as aptidões de ${a.nome}`, onclick: () => alternar(a.id) }, icone('SETA'))),
            aberto ? el('div', { class: 'aptidoes' },
              el('p', { class: 'suave pequeno' }, `${a.resumo}. Cada ponto: ${a.porPonto.join(' · ')}.`),
              el('ul', { class: 'apts' }, a.aptidoes.map((ap) => aptidao(a, ap))), detalhe(a)) : null);
        }))),
      el('section', { class: 'cartao' }, el('h2', { class: 'rotulo-caps grande' }, 'Outros status'),
        el('p', { class: 'suave pequeno' }, 'Não vêm dos atributos: só de passivas e traços (e de vestimentas, quando existirem). Cada número mostra a conta.'),
        c.outros.map((g) => el('div', { class: 'grupo-status' }, el('h3', { class: 'rotulo-caps' }, g.grupo),
          el('ul', { class: 'status' }, g.linhas.map((l) => el('li', {}, el('div', { class: 'status-topo' }, el('span', {}, l.nome), el('strong', {}, l.valor)),
            l.fontes.length ? el('small', { class: 'suave' }, l.fontes.join(' · ') + (l.teto ? ` · ${l.teto}` : '')) : (l.teto ? el('small', { class: 'suave' }, l.teto) : null))))))));

    const progresso = el('div', { class: 'duas-colunas' },
      el('section', { class: 'cartao' }, el('h2', { class: 'rotulo-caps grande' }, 'Experiência'), barra(), el('p', { class: 'suave' }, `${c.xp} de ${c.xpProximo} XP. Faltam ${faltam} para o nível ${c.nivel + 1}.`),
        el('p', { class: 'suave' }, `${c.pontos} ponto(s) livre(s) · ${c.gasto} gasto(s) nas árvores.`)),
      el('section', { class: 'cartao' }, el('div', { class: 'cartao-topo' }, el('h2', { class: 'rotulo-caps grande' }, 'Poder de luta'), el('strong', { class: 'poder-total' }, poder.total.toLocaleString('pt-BR'))),
        el('ul', { class: 'partes' }, poder.partes.map(([nome, v]) => { const f = el('span', { class: 'parte-cheia' }); f.style.width = `${Math.round((v / maiorParte) * 100)}%`; return el('li', {}, el('span', {}, nome), el('span', { class: 'parte-barra' }, f), el('strong', {}, String(v))); })),
        el('p', { class: 'suave pequeno' }, 'Estimativa: nível, atributos e pontos gastos valem 10 cada.')));

    const historia = el('section', { class: 'cartao' }, el('h2', { class: 'rotulo-caps grande' }, 'História'), el('p', { class: 'historia' }, c.historia || 'Sem história escrita.'));
    const painel = { resumo, atributos, progresso, aparencia: visaoAparencia(c), historia }[abaPerfil] ?? resumo;

    return el('section', { class: 'perfil' }, banner,
      el('div', { class: 'celulas' }, celula('Vida', String(c.vidaMax), 'vida'), celula('Ki', String(c.kiMax), 'ki'), celula('Fôlego', String(c.folegoMax), 'folego'), celula('Pontos livres', String(c.pontos), 'livres'), celula('Pontos gastos', String(c.gasto))),
      el('nav', { class: 'abas-perfil', 'aria-label': 'Partes do perfil' },
        ABAS_PERFIL.map(([id, nome]) => el('button', { type: 'button', class: id === abaPerfil ? 'ativa' : '', 'aria-current': id === abaPerfil ? 'true' : false, onclick: () => { abaPerfil = id; render(true); } }, nome))),
      painel);
  }

  function visaoInventario() {
    const itens = estado.inventario ?? [];
    return el('section', { class: 'inventario' },
      el('h1', {}, 'Inventário'),
      itens.length
        ? [el('p', { class: 'suave' }, `${itens.length} item(ns) diferente(s).`),
          el('ul', { class: 'itens' }, itens.map((i) => el('li', { class: 'item' },
            el('div', { class: 'item-topo' }, el('h2', {}, i.nome), el('span', { class: 'qtd', 'aria-label': `Quantidade ${i.quantidade}` }, `×${i.quantidade}`)),
            i.tipo ? el('span', { class: 'selo' }, i.tipo) : null,
            i.descricao ? el('p', { class: 'suave' }, i.descricao) : null)))]
        : el('p', { class: 'suave vazio' }, 'Sua mochila está vazia. Os itens que você ganhar no servidor aparecem aqui.'));
  }

  /** Guia "Traços": índice à esquerda (acompanha a rolagem) e, à direita, uma tabela Traço/Efeito por raridade. */
  let guiaObs = null;
  function visaoGuias() {
    guiaObs?.disconnect();
    const g = estado.guiaTracos;
    const rotulo = (r) => (r.chance ? `${r.nome} · ${r.chance}` : `${r.nome} · fora do sorteio`);
    const tabela = (r) => el('table', { class: 'tabela-tracos' },
      el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Traço'), el('th', { scope: 'col' }, 'Efeito'))),
      el('tbody', {}, r.tracos.map((t) => el('tr', {}, el('th', { scope: 'row' }, t.nome), el('td', {}, t.efeito)))));
    const blocos = [
      el('section', { class: 'guia-bloco', 'data-g': 'como-sai' }, el('h2', { class: 'titulo-dragao' }, 'Como sai'),
        el('p', { class: 'suave' }, `O traço é sorteado pela raridade. Na criação da ficha você tem 3 giros para sortear de novo. O pity da conta garante a raridade depois de uma sequência de sorteios sem ela (ou sem uma melhor): ${[['Épico', g.pity.epica], ['Lendário', g.pity.lendaria], ['Mítico', g.pity.mitica], ['Secreto', g.pity.secreta]].map(([n, v]) => `${n} em ${v}`).join(', ')}. Os traços Secretos aparecem aqui só pelo nome: o efeito você descobre ao tirar um.`)),
      ...g.raridades.map((r) => el('section', { class: `guia-bloco r-${r.id}`, 'data-g': r.id },
        el('h2', { class: 'titulo-dragao' }, r.chance ? `${r.nome} • ${r.chance}` : `${r.nome} • fora do sorteio`), tabela(r))),
    ];
    const itens = [['como-sai', 'Como sai'], ...g.raridades.map((r) => [r.id, rotulo(r)])];
    const botoes = itens.map(([id, nome], i) => el('button', {
      type: 'button', class: `guia-item r-${id}${i === 0 ? ' ativo' : ''}`, 'data-g': id,
      onclick: () => blocos[i].scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }),
    }, el('span', { class: 'ponto', 'aria-hidden': 'true' }), nome));
    setTimeout(() => {
      guiaObs = new IntersectionObserver((vistos) => {
        for (const v of vistos) if (v.isIntersecting) for (const b of botoes) b.classList.toggle('ativo', b.dataset.g === v.target.dataset.g);
      }, { rootMargin: '-15% 0px -75% 0px' });
      for (const b of blocos) guiaObs.observe(b);
    }, 0);
    return el('section', { class: 'guia' }, el('nav', { class: 'guia-indice', 'aria-label': 'Neste guia' }, botoes), el('div', { class: 'guia-corpo' }, el('h1', { class: 'guia-titulo' }, 'Guia · Traços'), blocos));
  }
  const visaoEmBreve =(titulo, texto) => el('section', { class: 'em-breve' }, el('h1', {}, titulo), el('p', {}, texto));

  // ---- Árvores ----------------------------------------------------------------------------------------------------
  let painel = null; // null | 'leque' | 'variantes': um painel aberto por vez, fecha ao clicar fora ou com Esc
  const ATIVAS = new Set(['tecnica', 'forma', 'cura', 'sentir', 'doar', 'carregar', 'elevar', 'reacao']);
  /** Nome curto de uma árvore: "Linhagem Humana" -> "Humana"; "Mestre Kame · Escola da Tartaruga" -> "Mestre Kame". */
  const curto = (t) => (t.raca && !t.variante ? t.nome.replace('Linhagem ', '') : t.nome.split(' · ')[0]);
  // Siglas provisórias do ícone (até existir arte em /img/arvores/<id>.png)
  const SIGLAS = { ki_control: 'KC', tartaruga: 'KM', karin: 'KR', popo: 'MP', kami_sama: 'KS', garca: 'EG', humano: 'H', saiyajin: 'S', namekusejin: 'N', arcosiano: 'A' };
  const siglaDe = (t) => SIGLAS[t.id] ?? curto(t).slice(0, 2).toUpperCase();
  /** Ícone redondo da árvore: usa /img/arvores/<id>.png se existir; senão a sigla, com a cor do grupo. */
  function iconeDeArvore(t, tamanho = '') {
    const c = el('span', { class: `iarv ${t.grupo}${tamanho ? ` ${tamanho}` : ''}`, 'aria-hidden': 'true' }, el('span', { class: 'sigla' }, siglaDe(t)));
    const img = el('img', { src: `/img/arvores/${t.id}.png`, alt: '', width: 64, height: 64 });
    img.addEventListener('load', () => c.classList.add('com-arte'));
    img.addEventListener('error', () => img.remove());
    c.append(img);
    return c;
  }
  const fecharPainel = () => { if (painel) { painel = null; render(true); } };

  function leque(baseDoGrupo, abrir) {
    const bases = estado.trees.filter((t) => !t.variante);
    const suas = bases.filter((t) => t.aberta);
    const so = (grupo) => bases.filter((t) => !t.aberta && t.grupo === grupo);
    const sessao = (rotulo, lista) => (lista.length ? el('section', { class: 'leque-sec' }, el('h3', {}, rotulo),
      el('ul', { class: 'leque-grade' }, lista.map((t) => el('li', {}, el('button', { type: 'button', class: 'leque-item', onclick: () => abrir(t) }, iconeDeArvore(t, 'p'), el('span', {}, curto(t))))))) : null);
    return el('div', { class: 'leque', role: 'dialog', 'aria-label': 'Todas as árvores' },
      el('section', { class: 'leque-sec' }, el('h3', {}, 'Suas árvores'),
        el('ul', { class: 'leque-suas' }, suas.map((t) => el('li', {}, el('button', { type: 'button', class: `leque-tile${t.id === baseDoGrupo.id ? ' ativa' : ''}`, onclick: () => abrir(t) },
          iconeDeArvore(t), el('strong', {}, curto(t)), el('small', {}, `${t.comprados} de ${t.nos.length}`)))))),
      sessao('Raças, só para ver', so('raca')), sessao('Mestres, só para ver', so('mestre')), sessao('Geral, só para ver', so('geral')));
  }

  function painelDeVariantes(base, arv, abrir) {
    const ORDEM = { Comum: 0, Rara: 1, 'Épica': 2, 'Lendária': 3 };
    const variantes = estado.trees.filter((t) => t.raca === base.raca && t.variante).sort((a, b) => (ORDEM[a.raridade] ?? 9) - (ORDEM[b.raridade] ?? 9));
    const minha = variantes.find((t) => t.sua);
    const resumo = (t) => {
      const ativas = t.nos.filter((n) => ATIVAS.has(n.tipo)).length;
      const passivas = t.nos.filter((n) => n.tipo === 'passiva').length;
      const criacoes = t.nos.filter((n) => n.tipo === 'criacao').length;
      return [`${ativas} ativa${ativas === 1 ? '' : 's'}`, `${passivas} passiva${passivas === 1 ? '' : 's'}`, criacoes ? `${criacoes} de criação` : null, `${t.nos.reduce((s, n) => s + n.pontos, 0)} pontos`].filter(Boolean).join(' · ');
    };
    const ranks = (t) => t.nos.filter((n) => n.rank).sort((a, b) => b.nivel - a.nivel).slice(0, 4);
    return el('div', { class: 'painel-variantes', role: 'dialog', 'aria-label': `Variantes de ${curto(base)}` },
      el('div', { class: 'pv-topo' }, el('h2', {}, `Variantes de ${curto(base)}`),
        el('button', { type: 'button', class: 'fechar', 'aria-label': 'Fechar', onclick: fecharPainel }, icone('ERRO'))),
      minha ? el('p', { class: 'pv-sua' }, 'Sua variante: ', el('strong', {}, minha.varianteNome)) : null,
      el('p', { class: 'suave' }, 'Cada variante é uma árvore a mais da sua raça. Você tem a que foi sorteada com a raça; as outras são só para ver. Clique numa para abri-la.'),
      el('ul', { class: 'pv-lista' }, variantes.map((t) => el('li', {}, el('button', { type: 'button', class: `pv-card${t.id === arv.id ? ' ativa' : ''}${t.sua ? ' sua' : ''}`, onclick: () => abrir(t) },
        el('span', { class: 'pv-ranks', 'aria-hidden': 'true' }, ranks(t).map((n) => el('span', { class: `rank r${n.rank}` }, n.rank))),
        el('span', { class: 'pv-corpo' },
          el('span', { class: 'pv-raridade' }, `Variante ${t.raridade?.toLowerCase() ?? ''}`, t.id === arv.id ? el('span', { class: 'na-arvore' }, icone('OWNED'), 'Na árvore') : null),
          el('strong', {}, t.varianteNome), t.resumo ? el('span', { class: 'suave' }, t.resumo) : null,
          el('small', {}, resumo(t), t.sua ? ' · a sua' : ' · só para ver')))))),
      el('p', { class: 'pv-rodape suave' }, 'A variante soma à árvore da raça, que continua inteira. Trocar de raça sorteia a variante de novo.'));
  }

  function visaoArvores() {
    arvoreAberta = estado.trees.some((t) => t.id === arvoreAberta) ? arvoreAberta : estado.trees.find((t) => t.aberta)?.id ?? estado.trees[0].id;
    const arv = estado.trees.find((t) => t.id === arvoreAberta);
    const porId = Object.fromEntries(arv.nos.map((n) => [n.id, n]));
    const escolhido = porId[selecionado[arv.id]] ? selecionado[arv.id]
      : (arv.nos.find((n) => n.status === 'BUYABLE') ?? arv.nos.find((n) => n.row === 0)).id;
    const baseDoGrupo = arv.variante ? estado.trees.find((t) => t.raca === arv.raca && !t.variante) : arv;
    const variantes = arv.raca ? estado.trees.filter((t) => t.raca === arv.raca && t.variante) : [];
    const abrir = (t) => { arvoreAberta = t.id; painel = null; const novo = `#arvores/${t.id}`; if (location.hash === novo) render(true); else location.hash = novo; };
    const alternar = (nome) => () => { painel = painel === nome ? null : nome; render(true); };

    // A faixa: uma bolinha por árvore (as suas coloridas e primeiro, as outras apagadas) e, na frente, a esfera que abre o leque
    const minhaRaca = estado.trees.find((t) => t.variante && t.sua)?.raca;
    const bases = estado.trees.filter((t) => !t.variante)
      .sort((a, b) => (Number(b.aberta) - Number(a.aberta)) || (Number(b.raca === minhaRaca) - Number(a.raca === minhaRaca)));
    const faixa = el('div', { class: 'faixa-wrap' },
      el('button', { type: 'button', class: 'leque-btn', 'aria-expanded': String(painel === 'leque'), 'aria-label': 'Todas as árvores: raças, mestres e geral', onclick: alternar('leque') },
        el('img', { src: ESFERA, alt: '', width: 56, height: 56 }), el('span', {}, 'Árvores')),
      el('nav', { class: 'faixa', 'aria-label': 'Árvores' }, bases.map((t) => el('button', {
        type: 'button', class: `ia${t.id === baseDoGrupo.id ? ' ativa' : ''}${t.aberta ? '' : ' fechada'}`, 'aria-current': t.id === baseDoGrupo.id ? 'true' : false, onclick: () => abrir(t),
      }, iconeDeArvore(t), el('span', { class: 'ia-nome' }, curto(t))))),
      painel === 'leque' ? leque(baseDoGrupo, abrir) : null);

    const palco = el('div', { class: 'palco' }, galhos(arv, porId), arv.nos.map((n) => noDoPalco(arv, n, escolhido)));
    palco.style.width = `${(arv.colunas - 1) * PASSO_X + LARG}px`;
    palco.style.height = `${(arv.linhas - 1) * PASSO_Y + ALT}px`;
    // O horizonte: a esfera avança na linha conforme os nós da árvore aberta são comprados
    const pct = arv.nos.length ? Math.round((arv.comprados / arv.nos.length) * 100) : 0;
    const sol = el('span', { class: 'sol' });
    const bola = el('img', { class: 'esfera', src: ESFERA, alt: '', width: 34, height: 34 });
    sol.style.width = `${pct}%`;
    bola.style.left = `calc(${pct}% - ${(pct * 0.34).toFixed(1)}px)`; // a esfera nunca passa das pontas da pista
    const horizonte = el('section', { class: 'horizonte', 'aria-label': `${arv.comprados} de ${arv.nos.length} nós comprados` },
      el('h1', {}, arv.variante ? `${arv.nome} · ${arv.varianteNome ?? ''}` : arv.nome),
      el('span', { class: 'conta' }, `${arv.comprados} de ${arv.nos.length} nós`),
      el('div', { class: 'pista', 'aria-hidden': 'true' }, el('span', { class: 'mar' }), sol, bola));
    const acoes = variantes.length ? el('div', { class: 'acoes' },
      el('button', { type: 'button', class: `variantes-btn${painel === 'variantes' ? ' aberto' : ''}`, 'aria-expanded': String(painel === 'variantes'), onclick: alternar('variantes') },
        icone('RAMO'), 'Variantes', el('span', { class: 'contagem' }, String(variantes.length))),
      painel === 'variantes' ? painelDeVariantes(baseDoGrupo, arv, abrir) : null) : null;
    return el('div', { class: 'arvores' },
      faixa,
      acoes,
      arv.aberta ? null : el('p', { class: 'fechada-aviso' }, `Só leitura: ${arv.motivo}.`),
      horizonte,
      el('div', { class: 'cena' }, el('div', { class: 'rolagem' }, palco), detalhe(arv, porId[escolhido])));
  }

  // ---- Simulador: marca nós de qualquer árvore e mede o dano contra um alvo (o cálculo é do servidor, igual ao da luta) ----
  const sim = { nos: new Set(), arvore: null, hp: 200, reducao: 0, esquiva: 0, forma: '', resultado: null, erro: null, espera: null };
  const ROTULO_BONUS = {
    danoPct: (v) => `+${v}% de dano`, fisicoPct: (v) => `+${v}% de dano físico`, vidaPct: (v) => `+${v}% de vida`, esquivaPct: (v) => `${v}% de esquiva`,
    reducaoPct: (v) => `−${v}% de dano recebido`, descontoPct: (v) => `−${v}% no custo de Ki`, movCasas: (v) => `+${v} casa de movimento`,
    kiPorTurno: (v) => `+${v} de Ki por turno`, hpPorTurno: (v) => `+${v} de vida por turno`, desesperoPct: (v) => `+${v}% de dano com a vida em 50% ou menos`,
  };

  function marcar(todos, id, ligado) {
    if (ligado) {
      const sobe = (i) => { if (sim.nos.has(i)) return; sim.nos.add(i); for (const p of todos[i].requerIds) sobe(p); };
      sobe(id);
    } else {
      const desce = (i) => { sim.nos.delete(i); for (const n of Object.values(todos)) if (sim.nos.has(n.id) && n.requerIds.includes(i)) desce(n.id); };
      desce(id);
    }
  }

  function pintarResultado(caixa) {
    const r = sim.resultado;
    if (sim.erro) return caixa.replaceChildren(el('p', { class: 'motivo' }, icone('ERRO'), sim.erro));
    if (!r) return caixa.replaceChildren(el('p', { class: 'suave' }, 'Calculando…'));
    const bonus = Object.entries(r.bonus).filter(([, v]) => v).map(([k, v]) => (ROTULO_BONUS[k] ? ROTULO_BONUS[k](v) : null)).filter(Boolean);
    const celula = (t, cls = '') => el('td', { class: cls }, t);
    caixa.replaceChildren(...[
      el('p', { class: 'resumo-sim' }, el('strong', {}, `${r.pontos} ponto(s)`), ` na build (você tem ${estado.char.pontos} livre(s)). Vida máxima ${r.vidaMax}.`),
      r.formas.length ? el('label', { class: 'campo' }, 'Transformação ativa',
        el('select', { onchange: (e) => { sim.forma = e.target.value; recalcular(0); } },
          el('option', { value: '' }, 'Nenhuma'), r.formas.map((f) => el('option', { value: f.id, selected: sim.forma === f.id }, f.nome)))) : null,
      bonus.length ? el('p', { class: 'bonus-sim' }, bonus.join(' · ')) : el('p', { class: 'suave' }, 'Nenhum bônus de passiva marcado.'),
      r.avisos.map((a) => el('p', { class: 'aviso-sim' }, icone('ERRO'), a)),
      el('table', { class: 'tabela' },
        el('thead', {}, el('tr', {}, ['Golpe', 'Tipo', 'Custo', 'Dano', 'Esperado', 'Golpes para derrubar'].map((h) => el('th', { scope: 'col' }, h)))),
        el('tbody', {}, r.golpes.map((g) => el('tr', {}, el('th', { scope: 'row' }, g.nome), celula(g.rotulo), celula(g.custo), celula(String(g.dano), 'num'), celula(String(g.esperado), 'num'), celula(g.golpes == null ? '—' : String(g.golpes), 'num'))))),
      el('p', { class: 'suave' }, 'Dano por acerto, sem contar críticos como Investida e Meteoro. "Esperado" já desconta a esquiva do alvo.'),
    ].flat().filter(Boolean));
  }

  function recalcular(atraso = 250) {
    clearTimeout(sim.espera);
    sim.espera = setTimeout(async () => {
      const r = await api('/api/simulate', { nos: [...sim.nos], forma: sim.forma || undefined, alvo: { hp: sim.hp, reducaoPct: sim.reducao, esquivaPct: sim.esquiva } });
      if (r.ok) { sim.resultado = r; sim.erro = null; if (sim.forma && !r.formas.some((f) => f.id === sim.forma)) sim.forma = ''; } else sim.erro = r.erro ?? 'Não foi possível simular.';
      const caixa = $('sim-res');
      if (caixa) pintarResultado(caixa);
    }, atraso);
  }

  function visaoSimulador() {
    const todos = Object.fromEntries(estado.trees.flatMap((t) => t.nos.map((n) => [n.id, { ...n, arvore: t.id }])));
    sim.arvore = estado.trees.some((t) => t.id === sim.arvore) ? sim.arvore : estado.trees.find((t) => t.sua && !t.variante)?.id ?? estado.trees[0].id;
    const arv = estado.trees.find((t) => t.id === sim.arvore);
    const campo = (rotulo, chave, min, max) => el('label', { class: 'campo' }, rotulo,
      el('input', { type: 'number', inputmode: 'numeric', min, max, value: String(sim[chave]), oninput: (e) => { const v = Math.trunc(Number(e.target.value)); if (Number.isFinite(v)) { sim[chave] = Math.min(max, Math.max(min, v)); recalcular(); } } }));
    const lista = [...arv.nos].sort((a, b) => a.row - b.row || a.col - b.col);
    const painelNos = el('div', { class: 'sim-nos' },
      el('label', { class: 'campo' }, 'Árvore',
        el('select', { onchange: (e) => { sim.arvore = e.target.value; render(true); } },
          estado.trees.map((t) => el('option', { value: t.id, selected: t.id === arv.id }, t.variante ? `${t.nome} · ${t.varianteNome}` : t.nome)))),
      arv.aberta ? null : el('p', { class: 'suave' }, `Fora do seu alcance hoje (${arv.motivo}), mas dá para simular.`),
      el('ul', { class: 'sim-lista' }, lista.map((n) => el('li', {}, el('label', { class: 'sim-no' },
        el('input', { type: 'checkbox', checked: sim.nos.has(n.id), onchange: (e) => { marcar(todos, n.id, e.target.checked); render(true); recalcular(0); } }),
        el('span', {}, n.nome, el('small', {}, ` ${tipoDe(n)} · ${n.pontos} pt${n.dano ? ` · dano ${n.dano}` : ''}`)))))),
      el('button', { class: 'sair', type: 'button', onclick: () => { sim.nos.clear(); sim.forma = ''; render(true); recalcular(0); } }, 'Limpar a build'));
    const caixa = el('div', { id: 'sim-res', 'aria-live': 'polite' });
    pintarResultado(caixa);
    recalcular(0);
    return el('section', { class: 'simulador' },
      el('h1', {}, 'Simulador'),
      el('p', { class: 'suave' }, 'Marque habilidades de qualquer árvore (o que falta de requisito é marcado junto), escolha um alvo e veja o dano. Nada aqui compra ou grava.'),
      el('div', { class: 'sim-grade' }, painelNos,
        el('div', { class: 'sim-painel' }, el('div', { class: 'sim-alvo' }, el('h2', {}, 'Alvo'), campo('Vida', 'hp', 1, 1000000), campo('Redução de dano (%)', 'reducao', 0, 90), campo('Esquiva (%)', 'esquiva', 0, 90)), caixa)));
  }

  function desenhar() {
    if (!estado?.authenticated) {
      return app.replaceChildren(el('section', { class: 'aviso-tela' },
        el('img', { src: ESFERA, alt: '', width: 96, height: 96 }),
        el('h1', {}, 'Shenlong'),
        el('p', {}, 'Para entrar, use o comando /site no Discord: ele manda um link de acesso só para você (vale 10 minutos).'),
        estado?.oauth ? el('p', {}, el('a', { class: 'botao', href: '/auth/login' }, 'Entrar com o Discord')) : null));
    }
    if (!estado.hasChar) {
      return app.replaceChildren(el('section', { class: 'aviso-tela' }, el('img', { src: ESFERA, alt: '', width: 96, height: 96 }), el('h1', {}, 'Você ainda não tem ficha'), el('p', {}, 'Crie uma com /ficha no Discord e volte aqui.')));
    }
    const c = estado.char;
    document.documentElement.dataset.tema = c.tema; // o tema escolhido vale para o site todo
    const conteudo = {
      inicio: () => visaoInicio(c),
      perfil: () => visaoPerfil(c),
      inventario: () => visaoInventario(),
      arvores: () => visaoArvores(),
      guias: () => visaoGuias(),
      historia: () => visaoEmBreve('História', 'A história do servidor vai aparecer aqui.'),
      recarga: () => visaoEmBreve('Recarga', 'A compra de pontos ainda não está disponível. Quando abrir, ela aparece aqui.'),
      simulador: () => visaoSimulador(),
    }[secao]();
    app.replaceChildren(...cabecalho(c), conteudo);
  }

  function render(forcar = false) {
    const nova = JSON.stringify([estado, secao, arvoreAberta, selecionado, painel, abaPerfil, [...aptAbertas], aptAjuda]);
    if (!forcar && nova === assinatura) return;
    assinatura = nova;
    desenhar();
  }

  async function puxar(forcar = false) {
    const r = await api('/api/state');
    estado = r;
    render(forcar);
  }

  // Sincroniza a cada 30 s, só com a aba visível (nunca 5 s: o bot e o site dividem a mesma máquina).
  const sync = () => { if (!document.hidden && estado?.authenticated) puxar().catch(() => {}); };
  setInterval(sync, 30000);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('focus', sync);

  document.addEventListener('click', (e) => { if (painel && !e.target.closest('.leque, .leque-btn, .painel-variantes, .variantes-btn')) fecharPainel(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') fecharPainel();
    if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '')) { const campo = document.querySelector('.busca input'); if (campo) { e.preventDefault(); campo.focus(); } }
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('.busca')) document.querySelectorAll('.busca-lista').forEach((l) => { l.hidden = true; }); });
  lerHash();
  window.addEventListener('hashchange', () => { lerHash(); render(true); });
  puxar(true).catch(() => {
    app.replaceChildren(el('section', { class: 'aviso-tela' }, el('h1', {}, 'Não consegui carregar'),
      el('button', { class: 'botao', type: 'button', onclick: () => location.reload() }, 'Tentar de novo')));
  });
})();
