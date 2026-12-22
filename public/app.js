// Front do site, sem build: JS puro. O servidor monta a vista (posição de cada nó, galhos, status, motivos, custo); o cliente só desenha e pede.
// Todo texto entra como nó de texto (createTextNode), nunca como HTML: nome de ficha ou de nó não vira marcação.
// A posição dos nós usa element.style (permitido pela CSP); nunca o atributo style no HTML.
(() => {
  const $ = (id) => document.getElementById(id);
  const app = $('app');
  const SVG = 'http://www.w3.org/2000/svg';
  // medidas do palco (px): recalculadas a cada desenho por medir(arvore), para os nós crescerem e as colunas ocuparem a largura da tela
  const M = { tile: 88, larg: 118, alt: 134, passoX: 150, passoY: 192, gut: 64, padTop: 14, offX: 0, largura: 0, altura: 0 };
  function medir(arv) {
    const disp = Math.max(300, Math.min(1208, window.innerWidth - 48) - (window.innerWidth > 900 ? 336 : 0) - 44);
    const cols = arv.colunas;
    M.passoY = M.alt + 58;
    M.passoX = cols > 1 ? Math.min(300, Math.max(M.larg + 24, (disp - M.gut - M.larg) / (cols - 1))) : M.larg + 24;
    const natural = M.gut + (cols - 1) * M.passoX + M.larg;
    M.largura = Math.max(natural, disp);
    M.offX = (M.largura - natural) / 2;
    M.altura = M.padTop * 2 + (arv.linhas - 1) * M.passoY + M.alt;
  }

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
    MAPA: [['path', { d: 'M2 4l4-1.5 4 1.5 4-1.5v9.5l-4 1.5-4-1.5-4 1.5z' }], ['path', { d: 'M6 2.5V12M10 4v9.5' }]],
    RAMO: [['path', { d: 'M4 2.5v11M4 6c0 3 8 1 8 5M4 6c0-1.5 5-1.5 5-4' }]],
    PESSOA: [['circle', { cx: 8, cy: 5.5, r: 2.5 }], ['path', { d: 'M3 13.5c0-3 2.2-4.5 5-4.5s5 1.5 5 4.5' }]],
    ESCUDO: [['path', { d: 'M8 2l5 2v4c0 3-2.2 5-5 6-2.8-1-5-3-5-6V4z' }]],
    CASA: [['path', { d: 'M2.5 8L8 3l5.5 5M4 7.5V13h8V7.5' }]],
    RAIO: [['path', { d: 'M9 2L4 9h3.5L7 14l5-7H8.5z' }]],
    LUPA: [['circle', { cx: 7, cy: 7, r: 4.5 }], ['path', { d: 'M10.5 10.5L14 14' }]],
    PORTA: [['path', { d: 'M6 2H3.5A1.5 1.5 0 0 0 2 3.5v9A1.5 1.5 0 0 0 3.5 14H6' }], ['path', { d: 'M10 5l3 3-3 3M13 8H6' }]],
    ZENI: [['path', { d: 'M4 3.5h8L4 12.5h8' }], ['path', { d: 'M3 8h7' }]],
    PUNHO: [['path', { d: 'M4 7V5a1 1 0 012 0v1M6 6V4.5a1 1 0 012 0V6M8 6V4.8a1 1 0 012 0V7M10 6.5a1 1 0 012 0V10c0 2.2-1.6 3.5-4 3.5S4 12.2 4 10V7' }]],
    CORACAO: [['path', { d: 'M8 13.5S2.5 10.2 2.5 6.3A2.9 2.9 0 018 5a2.9 2.9 0 015.5 1.3C13.5 10.2 8 13.5 8 13.5z' }]],
    CHAMA: [['path', { d: 'M8 14c-2.6 0-4-1.7-4-3.8 0-2 1.4-3 2.2-4.7C6.8 4.3 7.4 3 7.2 2c2.4 1.2 4.8 3.7 4.8 8.2 0 2-1.4 3.8-4 3.8z' }], ['path', { d: 'M8 14c-1.1 0-1.8-.8-1.8-1.8 0-1.2 1-1.7 1.8-3 .8 1.3 1.8 1.8 1.8 3 0 1-.7 1.8-1.8 1.8z' }]],
    OLHO: [['path', { d: 'M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z' }], ['circle', { cx: 8, cy: 8, r: 2.2 }]],
    CAMISA: [['path', { d: 'M5.5 2.5L2 5l1.8 2.4L5 6.6V13.5h6V6.6l1.2.8L14 5l-3.5-2.5C10 3.4 9.1 4 8 4s-2-.6-2.5-1.5z' }]],
    CALCA: [['path', { d: 'M4.5 2h7l.8 12h-3.3L8 7.5 7 14H3.7z' }]],
    BOTA: [['path', { d: 'M5.5 2.5H9V8l4.5 1.8V13H3V9.5z' }]],
    ANEL: [['circle', { cx: 8, cy: 10, r: 3.5 }], ['path', { d: 'M6.3 4.3L8 2.3l1.7 2' }]],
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
  const posX = (no) => M.gut + M.offX + no.col * M.passoX;
  const posY = (no) => M.padTop + no.row * M.passoY;

  /**
   * Os galhos: reto na mesma coluna; senão cotovelo ortogonal com a dobra meia linha acima do filho.
   * Galho que pula linhas e passaria POR BAIXO de um cartão sai de lado, pelo corredor entre as colunas (nunca atravessa um nó).
   * Estados: `on` (os dois lados comprados: laranja aceso), `prox` (pai comprado e filho disponível: tracejado correndo) e o resto apagado.
   */
  function galhos(arv, porId) {
    const g = svg('svg', { class: 'galhos', width: M.largura, height: M.altura, 'aria-hidden': 'true' });
    const ponta = (id, cor) => {
      const m = svg('marker', { id, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto' });
      m.append(svg('path', { d: 'M0 0L10 5L0 10z', fill: cor }));
      return m;
    };
    const defs = svg('defs');
    defs.append(ponta(`seta-${arv.id}`, '#8aa4bd'), ponta(`seta-on-${arv.id}`, '#ffa63a'), ponta(`seta-prox-${arv.id}`, '#4fe0cf'));
    g.append(defs);
    const folga = (M.passoY - M.alt) / 2;
    for (const [de, para] of arv.arestas) {
      const p = porId[de];
      const c = porId[para];
      const x1 = posX(p) + M.larg / 2;
      const y1 = posY(p) + M.alt;
      const x2 = posX(c) + M.larg / 2;
      const y2 = posY(c);
      const meio = y2 - folga;
      const entre = arv.nos.filter((n) => n.row > p.row && n.row < c.row);
      const bate = (x) => entre.some((n) => Math.abs(posX(n) + M.larg / 2 - x) < M.larg / 2 + 2);
      let d = x1 === x2 ? `M ${x1} ${y1} V ${y2}` : `M ${x1} ${y1} V ${meio} H ${x2} V ${y2}`;
      if (c.row - p.row > 1 && bate(x1)) {
        const lado = x2 >= x1 ? 1 : -1;
        const corredor = [lado, -lado].map((s) => x1 + s * (M.larg / 2 + (M.passoX - M.larg) / 2)).find((x) => !bate(x));
        if (corredor !== undefined) d = `M ${x1} ${y1} V ${y1 + folga} H ${corredor} V ${meio} H ${x2} V ${y2}`;
      }
      const estado = p.status === 'OWNED' && c.status === 'OWNED' ? 'on' : p.status === 'OWNED' && c.status === 'BUYABLE' ? 'prox' : '';
      g.append(svg('path', { d, class: `galho${estado ? ` ${estado}` : ''}`, 'marker-end': `url(#seta${estado ? `-${estado}` : ''}-${arv.id})` }));
    }
    return g;
  }

  // Símbolos dos nós (viewBox 24, só traço): um por tipo, até existir arte própria em /img/nos/<id>.png
  const GLIFOS = {
    tecnica: [['circle', { cx: 12, cy: 12, r: 4 }], ['path', { d: 'M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3' }]],
    passiva: [['path', { d: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z' }]],
    buff: [['path', { d: 'M12 19V6M6 11l6-6 6 6M7 21h10' }]],
    raiz: [['circle', { cx: 12, cy: 12, r: 8.5 }], ['path', { d: 'M12 7.5l1.3 3 3.2.3-2.4 2.1.7 3.1-2.8-1.7-2.8 1.7.7-3.1-2.4-2.1 3.2-.3z' }]],
    chave: [['circle', { cx: 8, cy: 8, r: 3.5 }], ['path', { d: 'M10.5 10.5L20 20M16.5 16.5l2-2M19 19l2-2' }]],
    reacao: [['path', { d: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z' }], ['path', { d: 'M13 7l-3.5 6h3L11 17l4-6h-3z' }]],
    sentir: [['path', { d: 'M2 12c3-6 7-7 10-7s7 1 10 7c-3 6-7 7-10 7s-7-1-10-7z' }], ['circle', { cx: 12, cy: 12, r: 3 }]],
    doar: [['circle', { cx: 8, cy: 12, r: 5 }], ['path', { d: 'M14 12h7M18 9l3 3-3 3' }]],
    carregar: [['path', { d: 'M13 2L5 14h6l-1 8 9-13h-6z' }]],
    elevar: [['path', { d: 'M6 12l6-6 6 6M6 19l6-6 6 6' }]],
    cura: [['path', { d: 'M12 21l-7-8C2 9 5 4 9 5c1.5.4 2.5 1.4 3 2.5C12.500 6.400 13.500 5.400 15 5c4-1 7 4 4 8z' }]],
    forma: [['path', { d: 'M12 3c1 4 6 6 6 11 0 4-3 7-6 7s-6-3-6-7c0-3 2-4.500 3-7 1 1 2 1 2-1 0-1 .500-2 1-3z' }]],
    criacao: [['path', { d: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6' }]],
  };
  function glifo(tipo) {
    const s = svg('svg', { class: 'glifo', viewBox: '0 0 24 24', 'aria-hidden': 'true' });
    for (const [tag, attrs] of GLIFOS[tipo] ?? GLIFOS.tecnica) s.append(svg(tag, attrs));
    return s;
  }
  // Arte própria do nó: /img/nos/<id>.png, se existir (lembra quem não tem para não pedir de novo a cada desenho)
  const comArteNo = new Set(), semArteNo = new Set();
  function arteDoNo(ico, id) {
    if (semArteNo.has(id)) return;
    const img = el('img', { class: 'arte-no', src: `/img/nos/${id}.png`, alt: '', width: M.tile, height: M.tile });
    if (comArteNo.has(id)) ico.classList.add('com-arte');
    img.addEventListener('load', () => { comArteNo.add(id); ico.classList.add('com-arte'); });
    img.addEventListener('error', () => { semArteNo.add(id); img.remove(); });
    ico.append(img);
  }

  /** Nó como ícone quadrado (cor pelo tipo, símbolo ou arte dentro), contador "x/1" no canto e o nome embaixo; o detalhe completo abre ao clicar. */
  function noDoPalco(arv, no, escolhido) {
    const comprado = no.status === 'OWNED';
    const ico = el('span', { class: 'ico' },
      glifo(no.tipo),
      comprado ? null : el('span', { class: 'custo-no', title: `${no.pontos} ponto(s)` }, String(no.pontos)),
      el('span', { class: 'cont' }, el('b', {}, comprado ? '1' : '0'), el('i', {}, '1')));
    arteDoNo(ico, no.id);
    const b = el('button', {
      type: 'button', class: `no t-${no.tipo} ${no.status.toLowerCase()}${no.id === escolhido ? ' escolhido' : ''}`, 'data-no': no.id,
      'aria-pressed': String(no.id === escolhido), 'aria-label': `${no.nome}, ${ROTULO_STATUS[no.status]}`, title: [no.nome, ...no.motivos].join(' · '),
      onclick: () => { selecionado[arv.id] = no.id; render(true); },
    }, ico, el('span', { class: 'nome' }, no.nome));
    b.style.left = `${posX(no)}px`;
    b.style.top = `${posY(no)}px`;
    b.style.width = `${M.larg}px`;
    b.style.height = `${M.alt}px`;
    b.style.setProperty('--tile', `${M.tile}px`);
    return b;
  }
  async function comprar(arvore, no, botao) {
    botao.disabled = true;
    const r = await api('/api/buy', { arvore, no: no.id });
    if (r.ok) { estado = r.state; toast(`${r.recibo.habilidade} comprada. Sobram ${r.recibo.saldo} ponto(s) de ${r.recibo.atributo}.`); render(true); }
    else { toast(r.erro ?? 'Não foi possível comprar.', 'erro'); botao.disabled = false; await puxar(true); }
  }

  /** O cartão do nó escolhido: tudo que o jogador precisa saber, em um lugar só. */
  function detalhe(arv, no) {
    const filhos = [
      el('div', { class: 'topo' }, el('h2', {}, no.nome), el('span', { class: 'selo' }, tipoLongo(no))),
      el('div', { class: `situacao ${no.status.toLowerCase()}` }, icone(no.status), ROTULO_STATUS[no.status]),
      el('div', { class: 'meta' }, `${no.pontos} ponto(s) · nível ${no.nivel} · caminho de ${no.requisito} ponto(s)`),
      el('div', { class: 'meta paga-com' }, `Paga com ${arv.atributoNome}: você tem ${estado.char.atributos.find((a) => a.id === arv.atributo)?.saldoArvore ?? 0} ponto(s)`),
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
  let vendoMapa = false; // #arvores (sem árvore no hash) mostra o mapa do mundo; #arvores/<id> abre a árvore
  /** #perfil, #arvores, #arvores/punhos ... e o link antigo #punhos (abre a árvore direto). */
  function lerHash() {
    const [a, b] = decodeURIComponent(location.hash.slice(1)).split('/');
    if (SECOES.some(([id]) => id === a)) { secao = a; if (a === 'arvores') { vendoMapa = !b; if (b) arvoreAberta = b; } }
    else if (a) { secao = 'arvores'; arvoreAberta = a; vendoMapa = false; }
  }
  const irSecao = (id) => {
    const novo = `#${id}`;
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
      vendoMapa = false;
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
        ...SECOES.map(([id, nome]) => el('button', { type: 'button', class: `secao${id === secao ? ' ativa' : ''}`, 'aria-current': id === secao ? 'page' : false, onclick: () => irSecao(id) }, nome)),
        el('span', { class: 'secoes-marca', 'aria-hidden': 'true' })),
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
          el('p', { class: 'inicio-pontos' }, `${c.pontos} ponto(s) livre(s) para distribuir nos atributos`),
          el('button', { class: 'botao-forte', type: 'button', onclick: () => irSecao('perfil') }, 'Abrir meu perfil', seta))));
  }

  let abaPerfil = 'carta';
  let scanFeito = false; // o scouter conta os números só na primeira vez que a aba Atributos abre
  const attrAnteriores = new Map(); // valor de cada atributo na última vez que a aba foi vista: se subiu, a célula nova acende
  let cartaVirada = false; // a carta do perfil está mostrando o verso
  const aptAbertas = new Set(); // atributos com a seta aberta (as aptidões à mostra)
  let aptAjuda = null; // "atributo:SIGLA" da aptidão cujo "?" está aberto
  const ABAS_PERFIL = [['carta', 'Carta'], ['atributos', 'Atributos'], ['conquistas', 'Conquistas'], ['aparencia', 'Aparência']];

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

  /** Poder de luta: estimativa simples (nível, atributos e árvores valem 10 cada), mostrado no banner do perfil e no pé da carta. */
  function poderDe(c) {
    const partes = [['Nível', c.nivel * 10], ['Atributos', c.atributos.reduce((s, a) => s + a.valor, 0) * 10], ['Árvores', c.gasto * 10]];
    return { total: partes.reduce((s, [, v]) => s + v, 0), partes };
  }
  /** A conta do poder de luta, para a dica ao passar o mouse: "Estimativa: Nível 70 + Atributos 20 + Árvores 30 = 120". */
  const dicaDoPoder = (poder) => `Estimativa: ${poder.partes.map(([nome, v]) => `${nome} ${v}`).join(' + ')} = ${poder.total} (nível, atributos e pontos gastos nas árvores valem 10 cada)`;

  /** Radar de poder: a caixa e a tela do Radar do Dragão com o pentágono dos 5 atributos dentro.
   *  Escala: o raio vai de RAIO_ZERO (valor 0) a 1 (o maior entre 5 e o maior atributo), assim os pontos baixos não se amontoam no centro. */
  function radarDe(atributos) {
    const N = atributos.length, CX = 150, CY = 190, TELA = 104, R = 83, RAIO_ZERO = 0.3, escala = Math.max(5, ...atributos.map((a) => a.valor));
    const fracao = (v) => RAIO_ZERO + (1 - RAIO_ZERO) * (v / escala);
    const ponto = (i, f, raio = R) => { const ang = -Math.PI / 2 + (i * 2 * Math.PI) / N; return [CX + Math.cos(ang) * raio * f, CY + Math.sin(ang) * raio * f]; };
    const poligono = (f) => atributos.map((_, i) => ponto(i, typeof f === 'function' ? f(i) : f).map((n) => n.toFixed(1)).join(',')).join(' ');
    const s = svg('svg', { class: 'radar', viewBox: '-70 -34 440 384', role: 'img', 'aria-label': `Radar de atributos: ${atributos.map((a) => `${a.nome} ${a.valor}`).join(', ')}` });
    const defs = svg('defs');
    const prata = svg('linearGradient', { id: 'radar-prata', x1: 0, y1: 0, x2: 1, y2: 1 });
    for (const [o, c] of [[0, '#f4f6f8'], [0.55, '#b9c0c7'], [1, '#8b939b']]) prata.append(svg('stop', { offset: o, 'stop-color': c }));
    const tela = svg('radialGradient', { id: 'radar-tela', cx: '50%', cy: '45%', r: '60%' });
    for (const [o, c] of [[0, '#2fd45f'], [1, '#0f8d34']]) tela.append(svg('stop', { offset: o, 'stop-color': c }));
    const recorte = svg('clipPath', { id: 'radar-recorte' }); recorte.append(svg('circle', { cx: CX, cy: CY, r: TELA }));
    defs.append(prata, tela, recorte); s.append(defs);
    // moldura: botão, pescoço e a caixa prateada
    s.append(svg('rect', { class: 'radar-aco', x: 137, y: 40, width: 26, height: 30 }));
    s.append(svg('rect', { class: 'radar-aco', x: 122, y: 8, width: 56, height: 38, rx: 18 }));
    s.append(svg('circle', { class: 'radar-aco', cx: CX, cy: CY, r: 132 }));
    s.append(svg('circle', { class: 'radar-aro', cx: CX, cy: CY, r: 112 }));
    s.append(svg('path', { class: 'radar-brilho', d: 'M58 150 A100 100 0 0 1 120 82' }));
    // tela verde com a grade preta
    s.append(svg('circle', { class: 'radar-tela', cx: CX, cy: CY, r: TELA }));
    const grade = svg('g', { 'clip-path': 'url(#radar-recorte)' });
    for (let d = -100; d <= 100; d += 22) { grade.append(svg('line', { class: 'radar-grade', x1: CX + d, y1: CY - TELA - 2, x2: CX + d, y2: CY + TELA + 2 })); grade.append(svg('line', { class: 'radar-grade', x1: CX - TELA - 2, y1: CY + d, x2: CX + TELA + 2, y2: CY + d })); }
    s.append(grade, svg('circle', { class: 'radar-borda', cx: CX, cy: CY, r: TELA }));
    // pentágono: o primeiro anel é o "zero", os outros dividem o resto em quatro
    for (const k of [0, 0.25, 0.5, 0.75, 1]) s.append(svg('polygon', { class: `radar-anel${k === 0 ? ' zero' : ''}`, points: poligono(RAIO_ZERO + (1 - RAIO_ZERO) * k) }));
    atributos.forEach((_, i) => { const [x, y] = ponto(i, 1); s.append(svg('line', { class: 'radar-eixo', x1: CX, y1: CY, x2: x.toFixed(1), y2: y.toFixed(1) })); });
    s.append(svg('polygon', { class: 'radar-area', points: poligono((i) => fracao(atributos[i].valor)) }));
    atributos.forEach((a, i) => {
      const [px, py] = ponto(i, fracao(a.valor));
      s.append(svg('circle', { class: 'radar-esfera', cx: px.toFixed(1), cy: py.toFixed(1), r: 5.5 }));
      // nome e valor ficam fora da moldura, em volta; o de cima vai acima do botão
      const [x, y] = i === 0 ? [CX, -2] : ponto(i, 1, 146);
      const ancora = i === 0 || Math.abs(x - CX) < 6 ? 'middle' : x > CX ? 'start' : 'end';
      const nome = svg('text', { class: 'radar-nome', x: x.toFixed(1), y: (i === 0 ? y - 22 : y - 3).toFixed(1), 'text-anchor': ancora }); nome.textContent = a.nome;
      const val = svg('text', { class: 'radar-valor', x: x.toFixed(1), y: (i === 0 ? y - 2 : y + 17).toFixed(1), 'text-anchor': ancora }); val.textContent = String(a.valor);
      s.append(nome, val);
    });
    return s;
  }
  // [nome, rgb vivo (brilho), piso da soma, cor escura (borda da chama), cor viva (meio), quase branco (miolo)]
  const AURAS = [['branca', '235 245 255', 0, '#5d6f93', '#dfeaff', '#ffffff'], ['azul', '77 179 255', 12, '#0f2f7a', '#4db3ff', '#eaf8ff'], ['dourada', '255 200 60', 32, '#8a4a00', '#ffc83c', '#fffbe0'], ['rubra', '255 90 70', 50, '#6b0f12', '#ff5a46', '#ffe9e3']];
  /** A aura de ki (SVG animado) pela soma dos atributos: cor e tamanho crescem com ela. Usada atrás da carta do perfil e na aba Atributos. */
  function auraDe(soma) {
    const nivelAura = AURAS.reduce((n, a, i) => (soma >= a[2] ? i : n), 0);
    const [nomeAura, rgb, piso, corEscura, corViva, corMiolo] = AURAS[nivelAura], proxima = AURAS[nivelAura + 1] ?? null;
    const k = 0.6 + Math.min(soma, 60) / 60 * 0.6; // intensidade: sobe com a soma dos atributos
  // Aura de ki em SVG, desenhada por código: 12 chamas em forma de gota/língua (cada uma com tamanho, inclinação e curva próprios), cada uma em 3 camadas chapadas
    // (escura por fora, viva no meio, quase branca por dentro) e 4 quadros que se alternam a ~12 fps; mais raios, linhas de vento e partículas subindo.
    // As coordenadas seguem a carta num quadro fixo de 400 x 695 (o SVG estica junto com a coluna).
    let semente = 11; const alea = () => { semente = (semente * 9301 + 49297) % 233280; return semente / 233280; };
    const gota = (w, h, lean) => { const bw = w / 2; return `M${-bw} 0C${-bw} ${-h * 0.34} ${-bw * 0.3 + lean * 0.3} ${-h * 0.64} ${lean} ${-h}C${bw * 0.3 + lean * 0.6} ${-h * 0.58} ${bw} ${-h * 0.32} ${bw} 0Q0 ${w * 0.26} ${-bw} 0Z`; };
    const FORMAS = [[1, 1, 0], [1.16, 0.93, 9], [0.9, 1.07, -8], [1.07, 0.97, 5]]; // [altura, largura, desvio da ponta] de cada quadro
    // x, y da base, giro, largura, altura, curvatura: grandes em cima e nos ombros, médias nos lados, uma pequena embaixo
    const CHAMAS = [[84, 142, -9, 46, 112, -10], [150, 140, -3, 56, 150, 12], [214, 138, 2, 64, 184, -6], [281, 141, 5, 54, 136, 14], [340, 143, 11, 44, 100, -12],
      [34, 150, -42, 48, 124, 30], [366, 150, 44, 50, 118, -28], [24, 270, -66, 40, 84, 24], [24, 430, -76, 34, 62, 18], [376, 290, 68, 38, 88, -22], [376, 450, 79, 32, 58, -16], [58, 628, -84, 26, 34, 12]];
    const chamas = svg('g', { class: 'fx-chamas' });
    CHAMAS.forEach(([x, y, rot, w, h, lean], i) => {
      const g = svg('g', { class: 'fx-chama', transform: `translate(${x} ${y}) rotate(${rot})` });
      g.style.setProperty('--atr', `${-(((i * 0.137) + alea() * 0.1) % 0.333).toFixed(3)}s`);
      for (let q = 0; q < 4; q++) {
        const [fh, fw, fl] = FORMAS[(q + i) % 4], H = h * k * fh, W = w * (0.8 + k * 0.3) * fw, L = lean + fl * Math.sign(lean || 1);
        const quadro = svg('g', { class: `fx-q q${q}` });
        quadro.append(svg('path', { d: gota(W, H, L), fill: corEscura }), svg('path', { d: gota(W * 0.66, H * 0.74, L * 0.78), fill: corViva }), svg('path', { d: gota(W * 0.34, H * 0.46, L * 0.46), fill: corMiolo }));
        g.append(quadro);
      }
      chamas.append(g);
    });
    const efeitos = svg('svg', { class: 'fx-aura', viewBox: '0 0 400 695', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
    efeitos.append(chamas);
    // linhas de vento: traços finos e brancos que sobem rápido em volta da carta
    const vento = svg('g', { class: 'fx-vento' });
    for (let i = 0; i < 10; i++) {
      const x = i % 2 ? 8 + alea() * 26 : 366 + alea() * 26, y = 330 + alea() * 330, len = 46 + alea() * 60;
      const l = svg('path', { d: `M${x.toFixed(1)} ${y.toFixed(1)}v${-len.toFixed(0)}` });
      l.style.setProperty('--dur', `${(0.85 + alea() * 0.7).toFixed(2)}s`); l.style.setProperty('--atr', `${(-alea()).toFixed(2)}s`); vento.append(l);
    }
    // partículas: pontinhos de luz e pedrinhas subindo do chão
    const particulas = svg('g', { class: 'fx-part' });
    for (let i = 0; i < 14; i++) {
      const x = 16 + alea() * 368, y = 640 + alea() * 40, pedra = i % 3 === 0;
      const s = pedra ? svg('path', { d: `M${x.toFixed(1)} ${y.toFixed(1)}l${(2 + alea() * 2).toFixed(1)} -2.5l2.6 1.6l-1.4 3z`, fill: corEscura, stroke: corViva, 'stroke-width': 0.8 }) : svg('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: (1.2 + alea() * 1.6).toFixed(1), fill: corMiolo });
      s.style.setProperty('--sobe', `${Math.round(240 + alea() * 260)}px`); s.style.setProperty('--dur', `${(2.4 + alea() * 2.8).toFixed(1)}s`); s.style.setProperty('--atr', `${(-alea() * 5).toFixed(2)}s`); particulas.append(s);
    }
    // raios: 2 arcos finos, brancos com contorno azul, que estalam por poucos quadros
    const raios = svg('g', { class: 'fx-raios' });
    for (let i = 0; i < 2; i++) {
      let x = i ? 384 : 16, y = 230 + alea() * 200; const pts = [`${x},${y.toFixed(0)}`];
      for (let s = 0; s < 7; s++) { x += (i ? 1 : -1) * (5 + alea() * 9); y += (alea() - 0.5) * 34; pts.push(`${x.toFixed(0)},${y.toFixed(0)}`); }
      const arco = svg('g', { class: 'fx-raio' }); arco.append(svg('polyline', { points: pts.join(' '), class: 'raio-fora' }), svg('polyline', { points: pts.join(' '), class: 'raio-dentro' }));
      arco.style.setProperty('--dur', `${(3.2 + i * 1.7).toFixed(1)}s`); arco.style.setProperty('--atr', `${(-i * 1.6).toFixed(1)}s`); raios.append(arco);
    }
    efeitos.append(vento, particulas, raios);
    return { nomeAura, rgb, piso, proxima, efeitos };
  }

  // ---- Componentes do estilo único (Inventário + aba Atributos): painel de vidro de cantos cortados, cabeçalho laranja inclinado, abas inclinadas, botão inclinado e barras em células ----
  /** Painel de vidro escuro (cores do tema), cantos cortados na diagonal; com `titulo`, ganha o cabeçalho laranja inclinado (e `lado`, um chip à direita). */
  const vdPainel = (titulo, filhos, { classe = '', lado = null } = {}) => el('section', { class: `vd-painel ${classe}`.trim() },
    titulo ? el('div', { class: 'vd-cabeca' }, el('h2', {}, titulo), lado) : null, el('div', { class: 'vd-corpo' }, filhos));
  /** Abas inclinadas, iguais às do Inventário. `lista` = [[id, nome], ...]. */
  const vdAbas = (lista, ativa, aoEscolher, rotulo) => el('nav', { class: 'vd-abas', 'aria-label': rotulo },
    lista.map(([id, nome]) => el('button', { type: 'button', class: id === ativa ? 'ativa' : '', 'aria-current': id === ativa ? 'true' : false, onclick: () => aoEscolher(id) }, nome)));
  /** Botão inclinado do site. */
  const vdBotao = (texto, aoClicar, classe = '') => el('button', { type: 'button', class: `vd-botao ${classe}`.trim(), onclick: aoClicar }, el('span', {}, texto));
  /** Barra de progresso em células inclinadas (como a dos atributos). A cor vem de `--cor` (ou o laranja do site). */
  const vdCelulas = (valor, maximo, { n = 12, cor = null, rotulo = '' } = {}) => {
    const acesas = maximo > 0 ? Math.max(valor > 0 ? 1 : 0, Math.round((Math.min(valor, maximo) / maximo) * n)) : 0;
    const s = el('span', { class: 'vd-celulas', role: 'img', 'aria-label': rotulo || `${valor} de ${maximo}` }, Array.from({ length: n }, (_, i) => el('span', { class: `vd-cel${i < acesas ? ' on' : ''}` })));
    if (cor) s.style.setProperty('--cor', cor);
    return s;
  };
  /** Ícone "?" redondo com a explicação numa dica (passa o mouse ou foca com o teclado). */
  const vdAjuda = (texto) => el('button', { type: 'button', class: 'vd-ajuda', 'aria-label': texto, 'data-dica': texto }, '?');

  const ICONE_ATRIBUTO = { forca: 'PUNHO', velocidade: 'RAIO', vitalidade: 'CORACAO', reserva_ki: 'CHAMA', tecnica: 'OLHO' };

  /** Carta colecionável: a foto da ficha ocupa a carta toda, com moldura grossa na cor da raridade, aura de ki atrás, brilho holográfico e inclinação 3D que acompanham o ponteiro. */
  function visaoCarta(c, poder) {
    const rar = (c.varianteRaridade ?? 'Comum').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const classe = ['comum', 'rara', 'epica', 'lendaria'].includes(rar) ? rar : 'comum';
    const forca = { comum: 6, rara: 9, epica: 12, lendaria: 16 }[classe]; // a inclinação cresce com a raridade
    const soma = c.atributos.reduce((s, a) => s + a.valor, 0);
    const { nomeAura, rgb, efeitos } = auraDe(soma);
    const foto = el('img', { class: 'cx-foto', src: (c.avatar ?? '').replace('size=96', 'size=512') || ESFERA, alt: `Foto de ${c.nome}`, referrerpolicy: 'no-referrer' });
    foto.addEventListener('error', () => { if (!foto.src.endsWith(ESFERA)) foto.src = ESFERA; }, { once: true });
    const cantos = () => ['c1', 'c2', 'c3', 'c4'].map((k) => el('i', { class: `cx-canto ${k}`, 'aria-hidden': 'true' }));
    const raridadeTxt = c.varianteRaridade ?? 'Comum';
    const barra = (rotulo, valor, cor) => el('li', { class: 'cx-barra' }, el('small', {}, rotulo), vdCelulas(valor, valor, { n: 14, cor, rotulo: `${rotulo} máxima ${valor}` }), el('strong', {}, String(valor)));
    const frente = el('article', { class: `cx cx-frente r-${classe}`, 'aria-label': `Carta de ${c.nome}` },
      el('div', { class: 'cx-miolo' }, foto, el('div', { class: 'cx-holo', 'aria-hidden': 'true' }), ...cantos(),
        el('header', { class: 'cx-topo' },
          el('div', {}, el('h2', {}, c.nome), el('span', { class: 'cx-rar' }, raridadeTxt)),
          el('span', { class: 'cx-nivel' }, el('small', {}, 'NV'), el('strong', {}, String(c.nivel)))),
        el('div', { class: 'cx-faixa' },
          el('p', { class: 'cx-quem' }, el('strong', {}, [c.raca, c.variante].filter(Boolean).join(' · ')), el('small', {}, `${c.grau} · ${c.idade} anos`)),
          el('ul', { class: 'cx-attrs' }, c.atributos.map((a) => el('li', { class: `a-${a.id}`, title: `${a.nome}: ${a.valor}` }, ICONE_ATRIBUTO[a.id] ? icone(ICONE_ATRIBUTO[a.id]) : null, el('small', {}, a.sigla), el('strong', {}, String(a.valor))))),
          el('ul', { class: 'cx-barras' }, barra('Vida', c.vidaMax, '#4fd66f'), barra('Ki', c.kiMax, '#4db3ff'), barra('Fôlego', c.folegoMax, '#ffd23f')),
          el('p', { class: 'cx-pe' },
            el('span', { class: 'cx-traco' }, icone('ESTRELA'), c.talento ? c.talento.nome : 'Sem traço'),
            el('span', { class: 'cx-poder', title: dicaDoPoder(poder), tabindex: 0 }, icone('RAIO'), poder.total.toLocaleString('pt-BR'))))));
    const verso = el('article', { class: `cx cx-verso r-${classe}`, 'aria-label': `Verso da carta de ${c.nome}` },
      el('div', { class: 'cx-miolo' }, ...cantos(),
        el('header', { class: 'cx-topo' }, el('div', {}, el('h2', {}, c.nome), el('span', { class: 'cx-rar' }, raridadeTxt))),
        el('div', { class: 'cx-historia' }, el('h3', {}, 'História'), el('p', {}, c.historia || 'Sem história escrita.')),
        el('footer', { class: 'cx-selo' }, el('img', { src: ESFERA, alt: '', width: 36, height: 36 }), el('span', {}, `${c.raca} · ${c.grau}`))));
    const par = el('div', { class: `cx-par${cartaVirada ? ' virada' : ''}` }, frente, verso);
    const botao = vdBotao(cartaVirada ? 'Ver a frente' : 'Ver o verso', () => virar());
    const virar = () => { cartaVirada = !cartaVirada; par.classList.toggle('virada', cartaVirada); botao.firstChild.textContent = cartaVirada ? 'Ver a frente' : 'Ver o verso'; };
    par.addEventListener('dblclick', virar);
    par.addEventListener('pointermove', (e) => {
      const r = par.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width; const y = (e.clientY - r.top) / r.height;
      par.style.setProperty('--ry', `${((x - 0.5) * forca).toFixed(1)}deg`); par.style.setProperty('--rx', `${((0.5 - y) * forca).toFixed(1)}deg`);
      par.style.setProperty('--mx', `${(x * 100).toFixed(0)}%`); par.style.setProperty('--my', `${(y * 100).toFixed(0)}%`);
    });
    par.addEventListener('pointerleave', () => { for (const v of ['--rx', '--ry']) par.style.setProperty(v, '0deg'); });
    const palco = el('div', { class: `heroi-palco carta-cena aura-${nomeAura}` }, el('div', { class: 'aura' }), efeitos, el('div', { class: 'cx-cena' }, par));
    palco.style.setProperty('--aura-rgb', rgb);
    return vdPainel('Carta', [palco,
      el('div', { class: 'cx-controles' }, botao, vdAjuda('A moldura segue a raridade da sua variante: Comum, Rara, Épica ou Lendária. Passe o mouse (ou o dedo) para inclinar e o brilho acompanha; dê dois cliques ou use o botão para virar.'))],
    { classe: 'vd-carta', lado: el('span', { class: `vd-chip r-${classe}` }, raridadeTxt) });
  }
  const tempoRel = (ms) => { const m = Math.max(0, Math.round((Date.now() - ms) / 60000)); return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : `há ${Math.round(m / 1440)} d`; };
  const meta = (titulo, texto, pct) => { const cheia = el('span', { class: 'meta-cheia' }); cheia.style.width = `${Math.max(0, Math.min(100, pct))}%`; return el('li', { class: 'meta' }, el('div', { class: 'meta-topo' }, el('strong', {}, titulo), el('span', { class: 'suave' }, texto)), el('span', { class: 'meta-barra' }, cheia)); };

  /** Linha de metas: o que falta para o próximo nível, o próximo grau e a conquista mais perto de sair. */
  function visaoMetas(c) {
    const nivel = c.xpProximo ? [`Nível ${c.nivel + 1}`, `faltam ${Math.max(0, c.xpProximo - c.xp)} XP`, (c.xp / c.xpProximo) * 100] : ['Nível máximo', 'você chegou lá', 100];
    const g = c.proximoGrau;
    const grau = g ? [`Grau ${g.nome}`, g.auto ? `nível ${g.nivel} (faltam ${Math.max(0, g.nivel - c.nivel)})` : `nível ${g.nivel} + aprovação da staff`, Math.min(100, (c.nivel / g.nivel) * 100)] : ['Último grau', 'você está no topo', 100];
    const falta = c.conquistas.filter((x) => !x.feita).sort((a, b) => b.atual / b.meta - a.atual / a.meta)[0];
    const conq = falta ? [falta.nome, `${falta.atual}/${falta.meta}`, (falta.atual / falta.meta) * 100] : ['Todas as conquistas', 'completas', 100];
    return el('section', { class: 'cartao' }, el('h2', { class: 'rotulo-caps grande' }, 'Próximas metas'),
      el('ul', { class: 'metas' }, meta('Próximo nível: ' + nivel[0], nivel[1], nivel[2]), meta('Próximo grau: ' + grau[0].replace('Grau ', ''), grau[1], grau[2]), meta('Conquista mais perto: ' + conq[0], conq[1], conq[2])));
  }

  // ---- Conquistas: a estante de troféus ----
  const CONQ_CHAVE = 'dbz.conquistasVistas';
  /** Quais conquistas feitas o jogador já viu (só neste navegador). Na primeira visita tudo conta como visto; depois, o que sair novo ganha o selo "Nova". */
  function conquistasVistas(c) {
    const feitas = c.conquistas.filter((x) => x.feita).map((x) => x.id);
    try {
      const bruto = localStorage.getItem(CONQ_CHAVE);
      if (bruto === null) { localStorage.setItem(CONQ_CHAVE, JSON.stringify(feitas)); return new Set(feitas); }
      return new Set(JSON.parse(bruto));
    } catch { return new Set(feitas); }
  }
  function marcarVista(id) {
    try { const v = new Set(JSON.parse(localStorage.getItem(CONQ_CHAVE) ?? '[]')); v.add(id); localStorage.setItem(CONQ_CHAVE, JSON.stringify([...v])); } catch { /* sem armazenamento: o selo some só na tela */ }
  }
  // Material (para o selo do painel) e a imagem de cada conquista, recortada da folha de itens em public/img/trofeus/<arquivo>.png
  const MATERIAIS = {
    bronze: { nome: 'Bronze' }, prata: { nome: 'Prata' }, ouro: { nome: 'Ouro' }, diamante: { nome: 'Diamante' },
  };
  const TROFEUS = {
    primeiro_sangue: ['luva', 'bronze'], veterano: ['cinturao', 'prata'], lenda_do_ringue: ['taca', 'ouro'], quem_foge: ['tenis', 'bronze'],
    primeiro_passo: ['pergaminho', 'bronze'], estudante: ['livro', 'prata'], mestre_de_arvore: ['mapa', 'ouro'],
    aprendiz: ['bronze', 'bronze'], guerreiro: ['prata', 'prata'], elite: ['ouro', 'ouro'],
    sorte_de_lenda: ['cristal', 'diamante'], traco_raro: ['moeda', 'ouro'], esfera_dragao: ['esfera', 'ouro'],
  };
  /** O objeto da conquista. Bloqueada (ou nova, ainda não revelada): a mesma imagem como silhueta escura (CSS .bloqueado). */
  function figuraDe(x, pre = false) {
    if (x.id === 'esfera_dragao') return el('div', { class: 'figura' }, esferaDe('lendaria'));
    const arquivo = (TROFEUS[x.id] ?? ['moeda'])[0];
    return el('div', { class: 'figura' }, el('img', { class: `obj${x.feita && !pre ? '' : ' bloqueado'}`, src: `/img/trofeus/${arquivo}.png`, alt: '', draggable: 'false' }));
  }
  /** O reflexo que passa de tempos em tempos pelo objeto (a máscara é a própria imagem, então o brilho tem o formato dele). */
  function brilhoDe(x) {
    const arquivo = (TROFEUS[x.id] ?? ['moeda'])[0];
    const b = el('span', { class: 'brilho', 'aria-hidden': 'true' });
    b.style.webkitMaskImage = b.style.maskImage = `url(/img/trofeus/${arquivo}.png)`;
    return b;
  }
  /** As conquistas mais difíceis (meta maior) ficam um pouco maiores. */
  const escalaDe = (meta) => 0.8 + 0.55 * (Math.log10(Math.max(1, meta)) / Math.log10(50));
  const materialDe = (x) => MATERIAIS[(TROFEUS[x.id] ?? ['', 'bronze'])[1]];  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const CACOS = ['0 0, 55% 0, 40% 45%, 0 38%', '55% 0, 100% 0, 100% 30%, 40% 45%', '0 38%, 40% 45%, 30% 100%, 0 100%', '40% 45%, 100% 30%, 100% 75%, 62% 70%', '40% 45%, 62% 70%, 55% 100%, 30% 100%', '62% 70%, 100% 75%, 100% 100%, 55% 100%'];
  const particulas = (alvo, n, raio) => { // faíscas douradas saindo do centro
    for (let k = 0; k < n; k++) {
      const f = el('span', { class: 'faisca', 'aria-hidden': 'true' }); alvo.append(f);
      const ang = (k / n) * Math.PI * 2 + Math.random(), d = raio * (0.6 + Math.random() * 0.7);
      f.animate([{ transform: 'translate(-50%, -50%) scale(1)', opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(ang) * d}px), calc(-50% + ${Math.sin(ang) * d}px)) scale(.2)`, opacity: 0 }], { duration: 800 + Math.random() * 400, easing: 'cubic-bezier(.2,.7,.3,1)' }).finished.then(() => f.remove(), () => f.remove());
    }
  };
  /** A animação de desbloqueio: raio de luz, o vidro quebra, faíscas douradas e o troféu girando. */
  async function tocarDesbloqueio(botao, x) {
    const palco = botao.querySelector('.palco'); const vidro = palco.querySelector('.vidro'); // (a cena da casa não usa vidro; a quebra só toca se existir)
    const img = palco.querySelector('.obj'); const fig = palco.querySelector('.figura');
    const fim = () => {
      botao.classList.remove('nova', 'pre'); botao.querySelector('.nova-selo')?.remove(); marcarVista(x.id);
      botao.querySelector('.palco').append(brilhoDe(x));
      const prat = botao.closest('.prateleira');
      if (prat && !prat.querySelector('.trofeu:not(.feita), .trofeu.pre')) prat.classList.add('completa');
    };
    if (reduzMovimento()) { img.classList.remove('bloqueado'); vidro?.remove(); fim(); return; }
    const raio = el('span', { class: 'raio', 'aria-hidden': 'true' }); palco.append(raio);
    raio.animate([{ opacity: 0, transform: 'scaleX(.2)' }, { opacity: 1, transform: 'scaleX(1)', offset: 0.35 }, { opacity: 0, transform: 'scaleX(1.7)' }], { duration: 950, easing: 'ease-out' }).finished.then(() => raio.remove(), () => raio.remove());
    await esperar(380);
    if (vidro) vidro.classList.add('quebrando');
    for (const poly of (vidro ? CACOS : [])) {
      const c = el('span', { class: 'caco' }); c.style.clipPath = `polygon(${poly})`; vidro.append(c);
      const dx = (Math.random() - 0.5) * 120, dy = 40 + Math.random() * 90, rot = (Math.random() - 0.5) * 200;
      c.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) rotate(${rot}deg)`, opacity: 0 }], { duration: 900, easing: 'cubic-bezier(.4,0,.8,.6)', fill: 'forwards' });
    }
    particulas(palco, 18, 80);
    img.classList.remove('bloqueado');
    img.animate([{ filter: 'brightness(.15) saturate(0)', opacity: 0.75 }, { filter: 'none', opacity: 1 }], { duration: 800, easing: 'ease-out' });
    fig.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(360deg)' }], { duration: 1100, easing: 'cubic-bezier(.3,.7,.3,1)' });
    await esperar(950);
    vidro?.remove(); fim();
  }
  /** Números que sobem até o valor final (o scouter). */
  function contar(no, alvo, digitos, sufixo = '') {
    const fmt = (v) => String(v).padStart(digitos, '0') + sufixo;
    if (reduzMovimento() || alvo === 0) { no.textContent = fmt(alvo); return; }
    const ini = performance.now();
    const passo = (agora) => { const k = Math.min(1, (agora - ini) / 1300); no.textContent = fmt(Math.round(alvo * (1 - (1 - k) ** 3))); if (k < 1) requestAnimationFrame(passo); };
    requestAnimationFrame(passo);
  }
  function scouter(feitas, total) {
    const num = el('b', { class: 'sc-num' }, '00'), pct = el('span', { class: 'sc-pct' }, '0%');
    contar(num, feitas, 2); contar(pct, Math.round((feitas / total) * 100), 1, '%');
    return el('div', { class: 'scouter', role: 'img', 'aria-label': `${feitas} de ${total} conquistas` }, el('span', { class: 'sc-haste', 'aria-hidden': 'true' }),
      el('div', { class: 'sc-lente', 'aria-hidden': 'true' }, el('small', {}, 'Conquistas'), el('div', { class: 'sc-linha' }, num, el('span', { class: 'sc-total' }, `/${String(total).padStart(2, '0')}`), pct)));
  }

  // A estante da imagem (public/img/sala.jpg, 16:9): onde cada conquista fica. [x do centro em %, y do tampo da prateleira em %, tamanho: 'nicho' para os dois nichos]
  const SALA = {
    primeiro_sangue: [41, 26.8], veterano: [50, 26.8], quem_foge: [59, 26.8], // 1ª prateleira: Combate, distribuído na largura
    primeiro_passo: [41, 36.8], estudante: [50, 36.8], mestre_de_arvore: [59, 36.8], // 2ª: Habilidades
    aprendiz: [39.5, 46.6], sorte_de_lenda: [60.5, 46.6], // 3ª: Nível à esquerda, Sorte à direita (a redoma tapa o meio)
    guerreiro: [39.5, 56.8], traco_raro: [60.5, 56.8], // 4ª: igual
    lenda_do_ringue: [26.3, 38.5, 'nicho'], elite: [74.3, 38.5, 'nicho'], // os dois nichos iluminados: as duas conquistas mais difíceis
  };
  // Um nome por categoria, numa plaquinha de metal escovado na borda da prateleira: [nome, lado, y do tampo]
  const PLACAS_SALA = [['Combate', 'e', 26.8], ['Habilidades', 'e', 36.8], ['Nível', 'e', 46.6], ['Sorte', 'd', 46.6]];
  const REDOMA = { x: 50.3, y: 52.9 }; // centro da esfera dentro da redoma do pedestal
  /** A peça central: a esfera do dragão de 4 estrelas dentro da redoma. Enche de brilho de baixo para cima com o total de conquistas; a 100% brilha forte com partículas. */
  function esferaDaRedoma(feitas, total, aoClicar) {
    const pct = total ? Math.round((feitas / total) * 100) : 0;
    const viva = el('span', { class: 'redoma-viva' }, esferaDe('lendaria'));
    viva.style.clipPath = `inset(${100 - pct}% 0 0 0)`;
    const halo = el('span', { class: 'redoma-halo', 'aria-hidden': 'true' }); halo.style.opacity = String((0.12 + 0.88 * (pct / 100)).toFixed(2));
    const b = el('button', { type: 'button', class: `redoma${pct === 100 ? ' cheia' : ''}`, onclick: (e) => aoClicar(e.currentTarget), 'aria-label': `Esfera do Dragão de 4 Estrelas: ${feitas} de ${total} conquistas (${pct}%). Abrir detalhes`, 'data-nome': `Esfera do Dragão · ${pct}%` },
      halo, el('span', { class: 'redoma-apagada' }, esferaDe('lendaria')), viva);
    if (pct === 100) for (let k = 0; k < 12; k++) {
      const f = el('span', { class: 'redoma-faisca', 'aria-hidden': 'true' });
      f.style.setProperty('--fx', `${(Math.random() - 0.5) * 110}%`); f.style.setProperty('--fy', `${-30 - Math.random() * 90}%`);
      f.style.animationDelay = `${-Math.random() * 3}s`; f.style.animationDuration = `${2 + Math.random() * 1.8}s`; b.append(f);
    }
    b.style.left = `${REDOMA.x}%`; b.style.top = `${REDOMA.y}%`;
    return b;
  }

  // Luzes de LED sob cada prateleira (y em % da imagem); nas duas de baixo a redoma tapa o meio, então a faixa é partida.
  const LEDS = [[20.1, false], [29.8, false], [39.3, true], [48.8, true]];

  function visaoConquistas(c) {
    const feitas = c.conquistas.filter((x) => x.feita).length;
    const vistas = conquistasVistas(c);
    const novas = [];
    const dadosDe = new Map(); // botão -> conquista (para o zoom)
    const trofeu = (x) => {
      const nova = x.feita && !vistas.has(x.id);
      const b = el('button', {
        type: 'button', class: `trofeu${x.feita ? ' feita' : ''}${nova ? ' nova pre' : ''}`, onclick: (e) => zoomPara(e.currentTarget), 'data-nome': x.nome,
        'aria-label': `${x.nome}, ${materialDe(x).nome}: ${x.feita ? 'conquistada' : `${x.atual} de ${x.meta}`}. Aproximar a câmera`,
      }, el('div', { class: 'palco' }, figuraDe(x, nova), x.feita && !nova ? brilhoDe(x) : null), el('span', { class: 'sombra-chao', 'aria-hidden': 'true' }),
      x.feita ? null : el('span', { class: 'prog-tag' }, `${x.atual}/${x.meta}`), nova ? el('span', { class: 'nova-selo' }, 'Nova') : null);
      const rank = (escalaDe(x.meta) - 0.8) / 0.55; // 0 (meta pequena) a 1 (meta grande)
      b.style.setProperty('--s', (3.3 * (0.92 + 0.16 * rank)).toFixed(2));
      b.style.setProperty('--atraso', `${(Math.random() * 7).toFixed(1)}s`);
      dadosDe.set(b, x);
      if (nova) novas.push([b, x]);
      return b;
    };
    const naEstante = [], extras = [];
    for (const x of c.conquistas) {
      const t = trofeu(x); const lugar = SALA[x.id];
      if (lugar) { t.style.left = `${lugar[0]}%`; t.style.top = `${lugar[1]}%`; if (lugar[2] === 'nicho') { t.style.setProperty('--s', '4.8'); t.style.setProperty('--larg', '1'); } naEstante.push(t); } else { t.classList.add('solto'); extras.push(t); }
    }
    const placas = PLACAS_SALA.map(([nome, lado, y]) => {
      const p = el('span', { class: `placa-escovada ${lado}` }, nome); p.style.top = `calc(${y}% + .18cqw)`; return p;
    });
    const total = c.conquistas.length;
    const redoma = esferaDaRedoma(feitas, total, (origem) => zoomPara(origem));
    dadosDe.set(redoma, { id: 'esfera_dragao', nome: 'Esfera do Dragão de 4 Estrelas', descricao: 'Fica na redoma do pedestal e se enche de brilho conforme você completa as conquistas. A 100%, ela brilha forte com partículas douradas.', atual: feitas, meta: total, feita: feitas === total });
    // Ambiente: LEDs pulsando sob as prateleiras e poeira flutuando na luz da janela (no fundo)
    const leds = LEDS.flatMap(([y, partida], i) => (partida ? [[33.4, 12.4], [54.9, 11.5]] : [[33.4, 33]]).map(([x, l]) => {
      const n = el('span', { class: 'led', 'aria-hidden': 'true' }); n.style.left = `${x}%`; n.style.width = `${l}%`; n.style.top = `${y}%`; n.style.animationDelay = `${-i * 0.9}s`; return n;
    }));
    const poeira = Array.from({ length: 26 }, () => {
      const p = el('span', { class: 'po', 'aria-hidden': 'true' });
      p.style.left = `${2 + Math.random() * 38}%`; p.style.top = `${12 + Math.random() * 62}%`;
      const s = 0.18 + Math.random() * 0.3; p.style.width = p.style.height = `${s}cqw`;
      p.style.setProperty('--dx', `${(Math.random() - 0.5) * 3}cqw`); p.style.setProperty('--dy', `${-1 - Math.random() * 3}cqw`);
      p.style.animationDuration = `${9 + Math.random() * 11}s`; p.style.animationDelay = `${-Math.random() * 18}s`;
      return p;
    });
    const foco = el('span', { class: 'foco', 'aria-hidden': 'true' });
    const fundo = el('div', { class: 'fundo', 'aria-hidden': 'true' }, leds, poeira);
    const frente = el('div', { class: 'frente' }, placas, naEstante, redoma, foco);
    const cena = el('div', { class: 'sala-cena' }, fundo, frente);
    const painel = el('aside', { class: 'painel-zoom', 'aria-live': 'polite' });
    const voltar = el('button', { type: 'button', class: 'zoom-voltar', onclick: () => sairDoZoom() }, '‹ Voltar à sala');
    const janela = el('div', { class: 'sala-janela' }, cena, el('span', { class: 'zoom-vinheta', 'aria-hidden': 'true' }), painel, voltar);

    // ---- Zoom de câmera: a cena inteira (fundo e troféus juntos) recebe scale + translate até o troféu ficar no centro ----
    let alvo = null, painelTimer = null;
    const mostrarPainel = (x, demora) => {
      clearTimeout(painelTimer); painel.classList.remove('on');
      painelTimer = setTimeout(() => {
        const cheia = el('span', { class: 'meta-cheia' }); cheia.style.width = `${x.feita ? 100 : Math.round((x.atual / x.meta) * 100)}%`;
        painel.replaceChildren(el('span', { class: 'selo' }, `${materialDe(x).nome} · ${x.feita ? 'Conquistada' : 'Em andamento'}`), el('h3', {}, x.nome), el('p', {}, x.descricao),
          el('div', { class: 'conq-prog' }, el('span', { class: 'meta-barra' }, cheia), el('small', {}, x.feita ? `${x.meta} de ${x.meta} · missão cumprida!` : `${x.atual} de ${x.meta} · faltam ${x.meta - x.atual}`)));
        painel.classList.add('on');
      }, demora);
    };
    const enquadrar = (botao) => { // calcula o translate/scale que põe o troféu no centro do quadro
      const W = cena.clientWidth, H = cena.clientHeight;
      const ehRedoma = botao.classList.contains('redoma');
      const cx = (parseFloat(botao.style.left) / 100) * W;
      const cy = (parseFloat(botao.style.top) / 100) * H - (ehRedoma ? 0 : botao.offsetHeight / 2);
      const k = Math.min(3, Math.max(2.5, 240 / Math.max(1, botao.offsetHeight)));
      const tx = Math.min(0, Math.max(W - W * k, W / 2 - cx * k)), ty = Math.min(0, Math.max(H - H * k, H / 2 - cy * k));
      cena.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${k.toFixed(3)})`;
      foco.style.left = `${botao.style.left}`; foco.style.top = `${botao.style.top}`;
      foco.style.setProperty('--fh', ehRedoma ? '0' : '1');
    };
    const teclas = (e) => { if (!janela.isConnected) { document.removeEventListener('keydown', teclas); return; } if (e.key === 'Escape' && alvo) sairDoZoom(); };
    function zoomPara(botao) {
      const x = dadosDe.get(botao); if (!x) return;
      const primeiro = !alvo;
      alvo?.classList.remove('alvo'); alvo = botao; botao.classList.add('alvo');
      if (primeiro) { janela.classList.add('zoom'); document.addEventListener('keydown', teclas); janela.scrollIntoView({ behavior: reduzMovimento() ? 'auto' : 'smooth', block: 'center' }) }
      enquadrar(botao); mostrarPainel(x, reduzMovimento() ? 0 : 950); // o painel aparece quando a câmera termina de chegar
      if (primeiro) voltar.focus({ preventScroll: true });
    }
    function sairDoZoom() {
      if (!alvo) return;
      clearTimeout(painelTimer); painel.classList.remove('on');
      alvo.classList.remove('alvo'); alvo = null; janela.classList.remove('zoom'); cena.style.transform = '';
      document.removeEventListener('keydown', teclas);
    }
    janela.addEventListener('click', (e) => { if (alvo && !e.target.closest('.trofeu, .redoma, .painel-zoom, .zoom-voltar')) sairDoZoom(); });
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (alvo) enquadrar(alvo); }).observe(janela);

    if (novas.length) { // a animação de desbloqueio toca quando o troféu novo aparece na tela
      const obs = new IntersectionObserver((itens) => {
        for (const i of itens) {
          if (!i.isIntersecting) continue;
          const par = novas.find(([b]) => b === i.target); if (!par) continue;
          obs.unobserve(i.target); setTimeout(() => tocarDesbloqueio(par[0], par[1]), 500 + novas.indexOf(par) * 1600);
        }
      }, { threshold: 0.7 });
      novas.forEach(([b]) => obs.observe(b));
    }
    return el('section', { class: 'cartao' }, el('div', { class: 'cartao-topo' }, el('h2', { class: 'rotulo-caps grande' }, 'Sala de troféus'), scouter(feitas, total)),
      janela, extras.length ? el('div', { class: 'sala-extras' }, extras) : null);
  }
  const RESULTADO = { vitoria: ['Vitória', 'ganhou'], derrota: ['Derrota', 'perdeu'], fuga: ['Fuga', 'fugiu'] };
  function visaoHistorico(c) {
    const { vitorias, derrotas, fugas } = c.lutas;
    return el('section', { class: 'cartao' }, el('h2', { class: 'rotulo-caps grande' }, 'Últimas lutas'),
      el('p', { class: 'suave pequeno' }, `${vitorias} vitória(s) · ${derrotas} derrota(s) · ${fugas} fuga(s)`),
      c.historico.length
        ? el('ul', { class: 'historico' }, c.historico.map((l) => el('li', { class: `luta ${RESULTADO[l.resultado][1]}` },
          el('span', { class: 'luta-emoji', 'aria-hidden': 'true' }, l.emoji),
          el('div', {}, el('strong', {}, `${RESULTADO[l.resultado][0]} contra ${l.inimigo}`), el('small', { class: 'suave' }, `${l.rodadas} rodada(s) · ${tempoRel(l.em)}`)),
          el('span', { class: 'luta-xp' }, l.xp ? `+${l.xp} XP` : '—'))))
        : el('p', { class: 'suave' }, 'Nenhuma luta registrada ainda. As próximas aparecem aqui.'));
  }
  function visaoPerfil(c) {
    const faltam = Math.max(0, c.xpProximo - c.xp);
    const pct = c.xpProximo ? Math.min(100, Math.round((c.xp / c.xpProximo) * 100)) : 0;
    const barra = (cls = '') => { const cheia = el('span', { class: 'xp-cheia' }); cheia.style.width = `${pct}%`; return el('div', { class: `xp-barra grossa ${cls}`, role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': c.xpProximo, 'aria-valuenow': c.xp, 'aria-label': 'Experiência' }, cheia); };
    const poder = poderDe(c);
    const linha = (chave, rotulo, valor, extra = null) => el('li', { class: 'linha-info-icone' }, el('span', { class: 'icone-redondo' }, icone(chave)),
      el('div', {}, el('small', {}, rotulo), el('strong', {}, valor, extra)));

    // Cabeçalho enxuto: quem é (patente, nome, raça), o nível com a barra de XP e dois selos (poder de luta e pontos livres).
    // Vida, Ki e Fôlego ficam na carta; os pontos livres só aparecem aqui quando há ponto para gastar.
    const banner = el('header', { class: 'perfil-banner' },
      el('div', { class: 'banner-texto' },
        el('p', { class: 'grau' }, icone('ESTRELA'), c.grau),
        el('h1', {}, c.nome),
        el('p', { class: 'banner-linha' }, icone('PESSOA'), [c.raca, c.variante].filter(Boolean).join(' · '), el('span', { class: 'banner-idade' }, `${c.idade} anos`))),
      el('div', { class: 'banner-lado' },
        el('div', { class: 'banner-nivel' },
          el('div', { class: 'nivel-caixa grande' }, el('small', {}, 'Nível'), el('strong', {}, String(c.nivel))),
          el('div', { class: 'perfil-xp' },
            el('div', { class: 'linha-xp' }, el('span', { class: 'rotulo-caps' }, 'Experiência'), el('span', { class: 'xp-texto' }, `${c.xp} / ${c.xpProximo}`)),
            barra(), el('p', {}, `Faltam ${faltam} de XP para o nível ${c.nivel + 1}.`))),
        el('div', { class: 'banner-selos' },
          el('div', { class: 'banner-poder', title: dicaDoPoder(poder), tabindex: 0 }, icone('RAIO'), el('div', {}, el('small', {}, 'Poder de luta'), el('strong', {}, poder.total.toLocaleString('pt-BR')))),
          c.pontos > 0 ? el('button', { type: 'button', class: 'banner-pontos', onclick: () => { abaPerfil = 'atributos'; scanFeito = false; render(true); } }, el('strong', {}, String(c.pontos)), el('span', {}, c.pontos === 1 ? 'ponto livre' : 'pontos livres'), el('small', {}, 'Distribuir nos atributos')) : null)));
    const cartaAba = el('div', { class: 'carta-aba' },
      el('div', { class: 'duas-colunas' }, visaoCarta(c, poder),
        el('div', { class: 'coluna' }, visaoMetas(c),
          el('section', { class: 'cartao' }, el('h2', { class: 'rotulo-caps grande' }, 'Para fazer agora'),
            c.pontos > 0
              ? el('button', { class: 'aviso-acao', type: 'button', onclick: () => { abaPerfil = 'atributos'; scanFeito = false; render(true); } }, el('strong', {}, `${c.pontos} ponto(s) livre(s)`), el('span', {}, 'Ponha nos atributos: eles ficam mais fortes e rendem pontos para as árvores.'))
              : el('p', { class: 'suave' }, 'Nada pendente. Os pontos novos chegam quando você sobe de nível.')),
          visaoHistorico(c))));
    const maior = Math.max(10, ...c.atributos.map((a) => a.valor));
    // Cada atributo tem cor e ícone próprios (classe a-<id> define --cor-a); as células acesas brilham e a última solta faíscas.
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
    // Aba Atributos: à esquerda o herói com aura (cor e tamanho pelo total) e o radar; à direita as barras; embaixo o scouter.
    const naAba = abaPerfil === 'atributos';
    const soma = c.atributos.reduce((s, a) => s + a.valor, 0);
    const subiram = naAba ? c.atributos.filter((a) => attrAnteriores.has(a.id) && a.valor > attrAnteriores.get(a.id)) : [];
    const novasDe = (a) => (subiram.includes(a) ? [attrAnteriores.get(a.id), a.valor] : null);
    const escanear = naAba && !scanFeito; if (escanear) scanFeito = true;
    const reduzido = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Conta de 0 até o número do texto (ex.: "+5 por turno", "12%", "300"); `atraso` espera antes de começar (o scan liga tudo em sequência).
    const contar = (strong, texto, atraso = 0) => {
      const m = /-?\d+(?:[.,]\d+)?/.exec(texto); if (!m || reduzido) return;
      const dec = (m[0].split(/[.,]/)[1] ?? '').length, alvo = parseFloat(m[0].replace(',', '.')), sep = m[0].includes(',') ? ',' : '.';
      const zero = texto.replace(m[0], (0).toFixed(dec).replace('.', sep)); strong.textContent = zero;
      setTimeout(() => {
        const ini = performance.now(), dur = 700 + Math.random() * 300;
        const passo = (agora) => {
          const f = Math.min(1, (agora - ini) / dur);
          strong.textContent = texto.replace(m[0], (alvo * (1 - (1 - f) ** 3)).toFixed(dec).replace('.', sep)); if (f < 1) requestAnimationFrame(passo);
        };
        requestAnimationFrame(passo);
      }, atraso);
    };
    // Coluna do personagem: a foto da ficha (avatar do Discord, ou a padrão) numa carta reta, aura de ki em chamas pelos quatro lados e, na abertura da aba, o scouter escaneando.
    const heroi = (() => {
      const { nomeAura, rgb, piso, proxima, efeitos } = auraDe(soma);
      const palco = el('div', { class: `heroi-palco aura-${nomeAura}${subiram.length ? ' aura-pisca' : ''}` });
      palco.style.setProperty('--aura-rgb', rgb);
      const foto = el('img', { class: 'carta-foto', src: (c.avatar ?? '').replace('size=96', 'size=512') || ESFERA, alt: `Foto de ${c.nome}`, referrerpolicy: 'no-referrer' });
      foto.addEventListener('error', () => { if (!foto.src.endsWith(ESFERA)) foto.src = ESFERA; }, { once: true });
      const moldura = el('div', { class: 'carta-moldura' }, foto);
      const poderTotal = poder.total.toLocaleString('pt-BR');
      const leitura = el('div', { class: `scan-poder${escanear && !reduzido ? ' entra' : ''}` }, el('small', {}, 'PODER DE LUTA'), el('strong', {}, poderTotal));
      if (escanear) contar(leitura.querySelector('strong'), poderTotal, 2500);
      moldura.append(leitura);
      if (escanear && !reduzido) moldura.append(el('div', { class: 'scan-mira', 'aria-hidden': 'true' },
        el('i', { class: 'scan-linha' }), el('i', { class: 'canto c1' }), el('i', { class: 'canto c2' }), el('i', { class: 'canto c3' }), el('i', { class: 'canto c4' }),
        el('span', { class: 'scan-txt t1' }, 'ANALISANDO ▮'), el('span', { class: 'scan-txt t2' }, 'KI LOCK 00:03'), el('span', { class: 'scan-txt t3' }, 'ID ' + String(c.nome).toUpperCase().slice(0, 10))));
      palco.append(el('div', { class: 'aura' }), efeitos,
        el('div', { class: 'carta-heroi' }, moldura,
          el('div', { class: 'carta-nome' }, el('strong', {}, c.nome), el('small', {}, [c.raca, c.variante].filter(Boolean).join(' · ') + ` · NV ${c.nivel}`))));
      const faltaTxt = proxima ? `Aura ${nomeAura} · ${soma} / ${proxima[2]} para a ${proxima[0]}` : `Aura ${nomeAura} · ${soma} · intensidade máxima`;
      const pctAura = proxima ? Math.round(((soma - piso) / (proxima[2] - piso)) * 100) : 100;
      const enche = el('span', { class: 'aura-cheia' }); enche.style.width = `${pctAura}%`;
      const secao = el('section', { class: 'painel-corte heroi' },
        el('div', { class: 'attr-cabeca' }, el('h2', {}, 'Presença de ki')),
        palco,
        el('div', { class: 'aura-info' }, el('p', {}, faltaTxt), el('div', { class: 'aura-barra', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': pctAura, 'aria-label': 'Progresso para a próxima aura' }, enche)),
        el('div', { class: 'radar-faixa' }, el('span', {}, 'Radar de poder'), el('span', { class: 'deco' }, 'SCAN 05/05')),
        el('div', { class: 'heroi-radar' }, radarDe(c.atributos)));
      secao.style.setProperty('--aura-rgb', rgb);
      return secao;
    })();
    const segmentosNovos = (a) => {
      const nova = novasDe(a);
      return el('span', { class: 'segs', 'aria-hidden': 'true' }, Array.from({ length: maior }, (_, i) => {
        const ehNova = nova && i >= nova[0] && i < nova[1];
        const s = el('span', { class: `seg${i < a.valor ? ' on' : ''}${i === a.valor - 1 ? ' ponta' : ''}${ehNova ? ' nova' : ''}` });
        if (ehNova && !reduzido) for (let k = 0; k < 9; k++) {
          const f = el('i', { class: 'fagulha' }); const ang = (k / 9) * Math.PI * 2 + Math.random() * 0.5, d = 14 + Math.random() * 14;
          f.style.setProperty('--dx', `${(Math.cos(ang) * d).toFixed(1)}px`); f.style.setProperty('--dy', `${(Math.sin(ang) * d - 4).toFixed(1)}px`); s.append(f);
        }
        return s;
      }));
    };
    const subir = async (a, botao) => {
      botao.disabled = true;
      const r = await api('/api/attr', { atributo: a.id });
      if (r.ok) { estado = r.state; render(true); } else { toast(r.erro ?? 'Não foi possível subir o atributo.', 'erro'); botao.disabled = false; await puxar(true); }
    };
    // Faixas inclinadas: ícone, nome, número grande, rank em letra, células, o que o atributo faz agora e o que o próximo ponto dá.
    // Ao passar o mouse (ou focar) a faixa abre: descrição e as árvores que bebem desse atributo. Tudo vem dos dados que o servidor já manda.
    const rankDe = (v) => (v >= 11 ? 'S' : v >= 9 ? 'A' : v >= 7 ? 'B' : v >= 5 ? 'C' : v >= 3 ? 'D' : v >= 1 ? 'E' : 'F');
    const arvoresDe = (a) => (estado.trees ?? []).filter((t) => t.atributo === a.id).map((t) => t.nome.split(' · ').at(-1));
    const faixa = (a, i) => {
      const aberto = aptAbertas.has(a.id);
      const usam = arvoresDe(a);
      const valorEl = el('strong', { class: `atributo-valor${subiram.includes(a) ? ' pop' : ''}` }, String(a.valor));
      const li = el('li', { class: `atributo faixa a-${a.id}${aberto ? ' aberto' : ''}${escanear && !reduzido ? ' scan-entra' : ''}`, 'data-sigla': a.sigla },
        el('div', { class: 'faixa-corpo', 'data-sigla': a.sigla },
          el('div', { class: 'faixa-id' }, ICONE_ATRIBUTO[a.id] ? icone(ICONE_ATRIBUTO[a.id]) : null,
            el('div', {}, el('span', { class: 'faixa-nome' }, a.nome), el('small', { class: 'saldo-arv', title: 'Pontos para gastar nas árvores deste atributo' }, `árvores: ${a.saldoArvore} pt`))),
          el('div', { class: 'faixa-num' },
            valorEl,
            el('span', { class: `faixa-rank rk-${rankDe(a.valor)}`, title: 'Rank do atributo: F, E, D, C, B, A, S' }, rankDe(a.valor))),
          el('div', { class: 'faixa-meio' }, segmentosNovos(a),
            el('p', { class: 'faixa-agora', title: a.aptidoes.map((ap) => `${ap.nome} ${ap.valor}`).join(' · ') }, el('b', {}, 'Agora'), a.aptidoes.slice(0, 2).map((ap) => `${ap.nome} ${ap.valor}`).join(' · '))),
          el('div', { class: 'faixa-botoes' },
            el('button', { type: 'button', class: 'mais-atributo', disabled: c.pontos < 1, 'aria-label': `Pôr 1 ponto em ${a.nome}`, title: c.pontos < 1 ? 'Sem pontos livres' : `Pôr 1 ponto em ${a.nome}`, onclick: (e) => subir(a, e.currentTarget) }, '+'),
            el('button', { type: 'button', class: 'seta-atributo', 'aria-expanded': String(aberto), 'aria-label': `${aberto ? 'Fechar' : 'Abrir'} as aptidões de ${a.nome}`, onclick: () => alternar(a.id) }, icone('SETA')))),
        el('div', { class: 'faixa-hover' }, el('div', {},
          el('p', { class: 'faixa-prox' }, el('b', {}, 'Próximo ponto'), a.porPonto.join(' · ')),
          el('p', {}, el('b', {}, a.sigla), ` ${a.resumo}.`),
          usam.length ? el('p', {}, el('b', {}, 'Árvores que usam'), usam.slice(0, 5).join(' · ') + (usam.length > 5 ? ` · +${usam.length - 5}` : '')) : null)),
        aberto ? el('div', { class: 'aptidoes' },
          el('p', { class: 'suave pequeno' }, `${a.resumo}. Cada ponto: ${a.porPonto.join(' · ')}.`),
          el('ul', { class: 'apts' }, a.aptidoes.map((ap) => aptidao(a, ap))), detalhe(a)) : null);
      if (escanear && !reduzido) { li.style.setProperty('--atraso', `${0.55 + i * 0.4}s`); contar(valorEl, String(a.valor), (0.55 + i * 0.4) * 1000 + 150); }
      return li;
    };
    const cartaoAtributos = el('section', { class: 'attr-painel' },
      el('div', { class: 'attr-cabeca' }, el('h2', {}, 'Atributos'),
        el('span', { class: `chip-livres${c.pontos > 0 ? ' tem' : ''}` }, c.pontos > 0 ? `Pontos livres: ${c.pontos}` : 'Sem pontos livres')),
      el('p', { class: 'attr-regra' }, 'Cada ponto sobe o atributo (e o que ele dá na luta) e rende 1 ponto para gastar nas árvores dele.'),
      el('ul', { class: 'lista-atributos' }, c.atributos.map(faixa)));
    if (naAba) c.atributos.forEach((a) => attrAnteriores.set(a.id, a.valor));
    // Scouter: painel verde translúcido com leitura digital; cada número é "escaneado" (conta rápido até o valor) na primeira abertura.
    const iconeStatus = (nome) => (/vida/i.test(nome) ? 'CORACAO' : /ki|f[oô]lego/i.test(nome) ? 'CHAMA' : /iniciativa|movimento/i.test(nome) ? 'RAIO' : /dano|golpe|cr[ií]t|ataque/i.test(nome) ? 'PUNHO' : /defesa|resist|esquiva/i.test(nome) ? 'ESCUDO' : /chance|precis|meteoro|alcance/i.test(nome) ? 'OLHO' : 'ESTRELA');
    const linhaStatus = (l) => {
      const num = parseFloat(((/-?\d+(?:[.,]\d+)?/.exec(l.valor) ?? ['x'])[0]).replace(',', '.'));
      const apagado = num === 0 && !l.fontes.length;
      const valor = el('strong', {}, l.valor); if (escanear) contar(valor, l.valor, 2300);
      return el('li', { class: `sc-linha${apagado ? ' apagado' : ''}${l.fontes.length ? ' bonus' : ''}` },
        el('span', { class: 'sc-icone' }, icone(iconeStatus(l.nome))),
        el('span', { class: 'sc-nome' }, l.nome, l.fontes.length || l.teto ? el('small', {}, [l.fontes.join(' · '), l.teto].filter(Boolean).join(' · ')) : null),
        valor);
    };
    const scouter = el('section', { class: 'sc-painel' },
      el('div', { class: 'attr-cabeca verde' }, el('h2', {}, 'Scouter'), el('span', { class: 'chip-livres tem' }, 'Scan completo')),
      el('p', { class: 'sc-aviso' }, 'Não vêm dos atributos: só de passivas e traços (e de vestimentas, quando existirem). Cada número mostra a conta.'),
      c.outros.map((g) => el('div', { class: 'sc-grupo' }, el('h3', {}, g.grupo), el('ul', { class: 'sc-lista' }, g.linhas.map(linhaStatus)))),
      el('p', { class: 'sc-deco', 'aria-hidden': 'true' }, 'SCAN COMPLETE · UNIT 05 · ID 0xDB-Z'));
    const atributos = el('div', { class: 'aba-atributos' }, el('div', { class: 'attr-layout' }, heroi, el('div', { class: 'coluna' }, cartaoAtributos, scouter)));

    const painel = abaPerfil === 'conquistas' ? el('div', { class: 'carta-aba' }, visaoConquistas(c)) : ({ carta: cartaAba, atributos, aparencia: visaoAparencia(c) }[abaPerfil] ?? cartaAba);

    return el('section', { class: 'perfil' }, banner,
      vdAbas(ABAS_PERFIL, abaPerfil, (id) => { if (id !== abaPerfil) scanFeito = false; abaPerfil = id; render(true); }, 'Partes do perfil'),
      painel);
  }

  // ---- Inventário no estilo da tela Customize/Equip do Xenoverse 2: céu azul, painel de slots, painel de bônus e o personagem flutuando ----
  const SLOTS = [['cima', 'Parte de cima', 'CAMISA'], ['baixo', 'Parte de baixo', 'CALCA'], ['maos', 'Mãos', 'PUNHO'], ['pes', 'Pés', 'BOTA'], ['acessorio', 'Acessório', 'ANEL'], ['traco', 'Traço', 'ESTRELA']];
  const ABAS_INV = [['equipar', 'Equipar'], ['itens', 'Itens'], ['cores', 'Cores']];
  let abaInv = 'equipar', slotSel = 0, filtroInv = null, linhasInv = [], pintarBonus = () => {};
  function selecionarSlot(i, porMouse = false) {
    slotSel = (i + SLOTS.length) % SLOTS.length;
    linhasInv.forEach((l, k) => { l.classList.toggle('sel', k === slotSel); l.setAttribute('aria-selected', String(k === slotSel)); });
    if (!porMouse) pintarBonus(slotSel);
  }
  // Setas ↑ ↓ andam pelos slots e Esc volta ao perfil, só enquanto a aba Inventário está aberta e a pessoa não está digitando.
  document.addEventListener('keydown', (e) => {
    if (secao !== 'inventario' || abaInv !== 'equipar' || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '')) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); selecionarSlot(slotSel + (e.key === 'ArrowDown' ? 1 : -1)); }
    else if (e.key === 'Escape') irSecao('perfil');
  });
  const numeroDe = (txt) => parseFloat(((/-?\d+(?:[.,]\d+)?/.exec(String(txt)) ?? ['0'])[0]).replace(',', '.')) || 0;
  function visaoInventario() {
    const c = estado.char;
    const itens = estado.inventario ?? [];
    // O que está equipado em cada slot: por enquanto só o Traço é real (o talento da ficha); o resto fica vazio até existirem itens.
    const equipado = { traco: c.talento ? { nome: c.talento.nome, resumo: c.talento.resumo } : null };
    const quantos = (id) => (id === 'traco' ? (c.talento ? 1 : 0) : itens.filter((i) => i.tipo === id).reduce((s, i) => s + i.quantidade, 0));
    const foto = el('img', { class: 'xeno-foto', src: (c.avatar ?? '').replace('size=96', 'size=512') || ESFERA, alt: `Foto de ${c.nome}`, referrerpolicy: 'no-referrer' });
    foto.addEventListener('error', () => { if (!foto.src.endsWith(ESFERA)) foto.src = ESFERA; }, { once: true });

    // esfera de 4 estrelas ao lado do título: flutua e o brilho laranja pulsa (CSS)
    const esfera = el('img', { class: 'xeno-esfera', src: '/img/esfera-4-estrelas.png', alt: '', 'aria-hidden': 'true' });

    // fundo vivo: bolinhas de bokeh e partículas de luz flutuando devagar
    const bokeh = el('div', { class: 'xeno-bokeh', 'aria-hidden': 'true' });
    for (let i = 0; i < 22; i++) {
      const b = el('span', { class: i % 3 === 0 ? 'luz' : 'bola' });
      b.style.setProperty('--x', `${(i * 37) % 100}%`); b.style.setProperty('--y', `${(i * 53 + 11) % 100}%`); b.style.setProperty('--s', `${i % 3 === 0 ? 3 + (i % 4) : 18 + ((i * 7) % 46)}px`);
      b.style.setProperty('--dur', `${9 + (i % 7) * 2.5}s`); b.style.setProperty('--atr', `${-((i * 1.7) % 12).toFixed(1)}s`); bokeh.append(b);
    }

    // dica fora da linha: caixinha ao lado do painel, com setinha apontando para o slot
    const dicaSlot = el('div', { class: 'xeno-tip', role: 'status' });
    const mostrarDica = (texto, li) => {
      dicaSlot.classList.toggle('on', !!texto);
      if (!texto) return;
      dicaSlot.textContent = texto;
      dicaSlot.style.top = `${li.offsetTop + li.offsetHeight / 2 + li.offsetParent.offsetTop}px`;
    };
    const linhas = [];
    const linhaSlot = ([id, nome, ic], i) => {
      const item = equipado[id], n = quantos(id);
      const li = el('li', { class: `xeno-linha${i === slotSel ? ' sel' : ''}${item ? '' : ' sem'}`, role: 'option', 'aria-selected': String(i === slotSel), tabindex: 0,
        onmouseenter: () => { selecionarSlot(i, true); pintarBonus(i); mostrarDica(item ? null : 'Nenhum item. Clique para ver os disponíveis.', li); }, onmouseleave: () => mostrarDica(null), onfocus: () => selecionarSlot(i), onclick: () => { filtroInv = id; abaInv = 'itens'; render(true); } },
        el('span', { class: 'xeno-slot' }, nome),
        el('span', { class: 'xeno-item' }, el('span', { class: 'xeno-ic' }, icone(ic)), el('span', { class: 'xeno-nome-item' }, item ? item.nome : 'Vazio'), el('span', { class: 'xeno-qtd', title: `Itens deste tipo que você tem: ${n}` }, `×${n}`)));
      linhas.push(li); return li;
    };

    // painel de bônus: soma de tudo que está equipado (hoje, as passivas e traços do "Outros status"); ao passar num slot, só o dele
    const bonusLista = el('ul', { class: 'bonus-lista' }), bonusTitulo = el('h2', {}, 'Bônus do equipamento'), bonusNota = el('p', { class: 'bonus-nota' });
    const todasLinhas = c.outros.flatMap((g) => g.linhas);
    bonusLista.replaceChildren(...todasLinhas.map((l) => el('li', { class: numeroDe(l.valor) > 0 ? 'pos' : 'zero' }, el('span', {}, l.nome), el('strong', {}, l.valor))));
    // a lista é sempre a soma de tudo; passar o mouse num slot só destaca o que aquele item dá
    pintarBonus = (i) => {
      const slot = i == null ? null : SLOTS[i], item = slot ? equipado[slot[0]] : null;
      bonusTitulo.textContent = slot ? `Bônus · ${slot[1]}` : 'Bônus do equipamento';
      bonusLista.classList.toggle('foco', !!slot);
      [...bonusLista.children].forEach((li) => li.classList.toggle('dest', !!item && li.classList.contains('pos')));
      bonusNota.textContent = !slot ? 'Soma de tudo que está equipado.' : item ? `Destacado: o que ${item.nome} dá.` : 'Slot vazio: nenhum bônus.';
    };
    pintarBonus(null);

    let conteudo;
    if (abaInv === 'equipar') conteudo = el('ul', { class: 'xeno-lista', role: 'listbox', 'aria-label': 'Equipamento', onmouseleave: () => pintarBonus(null) }, SLOTS.map(linhaSlot));
    else if (abaInv === 'itens') {
      const mostrados = filtroInv ? itens.filter((i) => i.tipo === filtroInv) : itens;
      conteudo = mostrados.length
        ? el('ul', { class: 'xeno-lista' }, mostrados.map((i) => el('li', { class: 'xeno-linha' }, el('span', { class: 'xeno-slot' }, i.tipo ?? 'Item'), el('span', { class: 'xeno-item' }, el('span', { class: 'xeno-ic' }, icone('ESTRELA')), el('span', { class: 'xeno-nome-item' }, i.nome), el('span', { class: 'xeno-qtd' }, `×${i.quantidade}`)))))
        : el('p', { class: 'xeno-vazio' }, filtroInv ? `Você não tem itens de ${SLOTS.find((s) => s[0] === filtroInv)?.[1] ?? 'este tipo'} ainda.` : 'Sua mochila está vazia. Os itens que você ganhar no servidor aparecem aqui.');
    } else conteudo = el('p', { class: 'xeno-vazio' }, 'As cores da roupa ainda não existem. Quando houver vestimentas, você as pinta aqui.');
    linhasInv = linhas;

    return el('section', { class: 'xeno' }, bokeh,
      el('header', { class: 'xeno-topo' }, esfera, el('div', {}, el('h1', {}, 'Inventário'), el('p', {}, 'Equipar'))),
      el('div', { class: 'xeno-corpo' },
        el('div', { class: 'xeno-esq' },
          el('div', { class: 'xeno-painel' },
            el('div', { class: 'xeno-abas', role: 'tablist' }, ABAS_INV.map(([id, nome]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(id === abaInv), class: id === abaInv ? 'ativa' : '', onclick: () => { if (id !== abaInv || id === 'itens') filtroInv = null; abaInv = id; render(true); } }, nome))),
            conteudo),
          el('div', { class: 'xeno-painel bonus' }, bonusTitulo, bonusLista, bonusNota), dicaSlot),
        el('div', { class: 'xeno-palco' }, el('div', { class: 'xeno-flutua' }, el('div', { class: 'xeno-moldura' }, foto)), el('div', { class: 'xeno-chao', 'aria-hidden': 'true' }, el('i', { class: 'anel a1' }), el('i', { class: 'anel a2' }), el('i', { class: 'luz-chao' })), el('p', { class: 'xeno-nome' }, c.nome))));
  }
  // ---- Guia "Traços": cada raridade é uma esfera do dragão (1 estrela = Comum ... 6 = Secreta) e cada traço uma cartinha ----
  const ESTRELAS_DE = { comum: 1, rara: 2, epica: 3, lendaria: 4, mitica: 5, secreta: 6 };
  const POS_ESTRELAS = { 1: [[24, 24]], 2: [[16, 24], [32, 24]], 3: [[24, 15], [16, 31], [32, 31]], 4: [[16, 16], [32, 16], [16, 32], [32, 32]], 5: [[16, 15], [32, 15], [24, 24], [16, 33], [32, 33]], 6: [[16, 14], [32, 14], [16, 24], [32, 24], [16, 34], [32, 34]] };
  const estrelaPath = (cx, cy, R) => Array.from({ length: 10 }, (_, i) => {
    const ang = -Math.PI / 2 + (i * Math.PI) / 5; const rad = i % 2 ? R * 0.45 : R;
    return `${i ? 'L' : 'M'}${(cx + Math.cos(ang) * rad).toFixed(1)} ${(cy + Math.sin(ang) * rad).toFixed(1)}`;
  }).join('') + 'Z';
  /** A esfera do dragão com tantas estrelas quanto a raridade; o aro leva a cor da raridade. */
  function esferaDe(rar, tamanho = '') {
    const n = ESTRELAS_DE[rar] ?? 1;
    const s = svg('svg', { class: `esfera-traco r-${rar}${tamanho ? ` ${tamanho}` : ''}`, viewBox: '0 0 48 48', 'aria-hidden': 'true' });
    s.append(svg('circle', { class: 'et-aro', cx: 24, cy: 24, r: 23 }), svg('circle', { class: 'et-bola', cx: 24, cy: 24, r: 20 }), svg('ellipse', { class: 'et-brilho', cx: 16, cy: 13, rx: 7, ry: 3.6 }));
    for (const [x, y] of POS_ESTRELAS[n]) s.append(svg('path', { class: 'et-estrela', d: estrelaPath(x, y, n === 1 ? 8.5 : n <= 3 ? 5.6 : 4.4) }));
    return s;
  }
  let abaTraco = null; // capítulo (raridade) aberto no álbum; null = o do seu traço
  let albumOcupado = false; // uma folha virando ou uma carta levantada: o álbum não aceita outro clique
  const PITY_CAMPO = { epica: 'semEpica', lendaria: 'semLendaria', mitica: 'semMitica', secreta: 'semSecreta' };
  const C_ANEL = 2 * Math.PI * 46;
  const PAGINA_TAMANHO = 6; // figurinhas por página (3 x 2)
  const HOLO = { comum: 0.12, rara: 0.2, epica: 0.32, lendaria: 0.42, mitica: 0.52, secreta: 0.4 }; // força do brilho da carta levantada, por raridade
  /** O anel de pity em volta da esfera: enche conforme os sorteios seguidos sem a raridade (ou uma melhor). */
  function anelDePity(sem, meta) {
    const s = svg('svg', { class: 'anel-pity', viewBox: '0 0 100 100', 'aria-hidden': 'true' });
    s.append(svg('circle', { class: 'ap-fundo', cx: 50, cy: 50, r: 46 }));
    if (sem > 0) s.append(svg('circle', { class: 'ap-feito', cx: 50, cy: 50, r: 46, 'stroke-dasharray': `${(C_ANEL * Math.min(1, sem / meta)).toFixed(1)} ${C_ANEL.toFixed(1)}` }));
    return s;
  }
  /** Inclina a carta com o ponteiro e leva o brilho junto (as mesmas variáveis da carta do perfil). */
  function inclinavel(no) {
    no.addEventListener('pointermove', (e) => {
      const r = no.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width; const y = (e.clientY - r.top) / r.height;
      no.style.setProperty('--ry', `${((x - 0.5) * 16).toFixed(1)}deg`); no.style.setProperty('--rx', `${((0.5 - y) * 16).toFixed(1)}deg`);
      no.style.setProperty('--mx', `${(x * 100).toFixed(0)}%`); no.style.setProperty('--my', `${(y * 100).toFixed(0)}%`);
    });
    no.addEventListener('pointerleave', () => { no.style.setProperty('--rx', '0deg'); no.style.setProperty('--ry', '0deg'); });
    return no;
  }
  const reduzMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const travarRolagem = (travar) => {
    const h = document.documentElement;
    h.style.setProperty('--sb', `${window.innerWidth - h.clientWidth}px`);
    h.classList.toggle('travado', travar);
  };

  /**
   * O álbum de figurinhas: um livro de duas páginas. Cada raridade é um capítulo (uma dupla de páginas).
   * As abas e as setas viram a folha em 3D pela lombada; clicar numa figurinha deita o álbum e levanta a carta no centro da tela.
   */
  function visaoGuias() {
    const g = estado.guiaTracos;
    const rars = g.raridades;
    const n = rars.length;
    const idxMeu = rars.findIndex((r) => r.id === g.meu.raridade);
    const pityDe = (id) => (PITY_CAMPO[id] ? { sem: g.meu.pity[PITY_CAMPO[id]] ?? 0, meta: g.pity[id] } : null);
    const base = {}; let acumulado = 0;
    for (const r of rars) { base[r.id] = acumulado; acumulado += r.tracos.length; } // numeração do álbum inteiro: Nº 01 ... Nº 45
    const estreito = () => window.innerWidth < 900;
    let atual = Math.max(0, rars.findIndex((r) => r.id === (abaTraco ?? g.meu.raridade)));

    // A carta inteira de um traço (a que levanta do álbum). Secreta vem virada (o efeito só sai do servidor para quem tirou).
    const cartaDeTraco = (r, x, destaque = false) => {
      const meu = x.id === g.meu.id;
      const virada = r.id === 'secreta' && !meu;
      const efeito = meu && estado.char.talento ? estado.char.talento.resumo : x.efeito;
      return inclinavel(el('article', { class: `traco-carta r-${r.id}${meu ? ' meu' : ''}${virada ? ' virada' : ''}${destaque ? ' destaque' : ''}`, 'aria-label': `${x.nome}, traço ${r.nome}` },
        el('div', { class: 'tc-brilho', 'aria-hidden': 'true' }),
        el('header', { class: 'tc-topo' }, el('span', { class: 'tc-rar' }, r.nome), meu ? el('span', { class: 'selo tc-meu' }, 'Seu traço') : null),
        el('div', { class: 'tc-arte' }, virada ? el('span', { class: 'tc-interroga', 'aria-hidden': 'true' }, '?') : esferaDe(r.id, 'gg')),
        el('h3', { class: 'tc-nome' }, x.nome),
        el('p', { class: 'tc-efeito' }, virada ? '???' : efeito),
        el('footer', { class: 'tc-pe' }, x.chance ? el('small', {}, `${x.chance} por sorteio`) : null)));
    };

    // ---- A carta levantada: o álbum deita, a carta sobe do lugar dela até o centro e fica de frente para o jogador ----
    let levantada = null;
    function levantar(origem, r, x) {
      if (albumOcupado) return;
      albumOcupado = true;
      const rect = origem.getBoundingClientRect();
      const W = Math.min(300, window.innerWidth * 0.8), H = Math.min(W * 1.5, window.innerHeight * 0.78), Wf = H / 1.5 < W ? H / 1.5 : W;
      const voo = el('div', { class: 'carta-voo' }, cartaDeTraco(r, x, true));
      voo.style.width = `${Wf}px`; voo.style.height = `${H}px`; voo.style.setProperty('--holo', String(HOLO[r.id] ?? 0.3));
      const escuro = el('div', { class: 'lift-escuro' });
      const voltar = el('button', { type: 'button', class: 'lift-voltar' }, 'Voltar ao álbum');
      document.body.append(escuro, voo, voltar);
      travarRolagem(true);
      const area = document.querySelector('.livro-area');
      area?.classList.add('deitado');
      origem.classList.add('descolada');
      requestAnimationFrame(() => escuro.classList.add('on'));
      const tx = (window.innerWidth - Wf) / 2, ty = (window.innerHeight - H) / 2;
      const ini = `translate(${rect.left}px, ${rect.top}px) scale(${rect.width / Wf}, ${rect.height / H})`;
      const dur = reduzMovimento() ? 1 : 800;
      const sobe = voo.animate([
        { transform: ini, offset: 0 },
        { transform: `translate(${(rect.left + tx) / 2}px, ${ty - 70}px) scale(1.12)`, offset: 0.62 },
        { transform: `translate(${tx}px, ${ty}px) scale(1)`, offset: 1 },
      ], { duration: dur, easing: 'cubic-bezier(.25,.8,.3,1)', fill: 'forwards' });
      let fechando = false;
      const fechar = async () => {
        if (fechando) return; fechando = true;
        document.removeEventListener('keydown', teclas);
        escuro.classList.remove('on'); area?.classList.remove('deitado');
        voltar.classList.add('some');
        const vai = voo.animate([{ transform: `translate(${tx}px, ${ty}px) scale(1)` }, { transform: ini }], { duration: reduzMovimento() ? 1 : 650, easing: 'cubic-bezier(.5,0,.25,1)', fill: 'forwards' });
        await vai.finished.catch(() => {});
        origem.classList.remove('descolada');
        escuro.remove(); voo.remove(); voltar.remove();
        travarRolagem(false);
        levantada = null; albumOcupado = false;
      };
      const teclas = (e) => { if (e.key === 'Escape') fechar(); };
      document.addEventListener('keydown', teclas);
      escuro.addEventListener('click', fechar); voltar.addEventListener('click', fechar);
      levantada = { fechar, sobe };
    }

    // ---- As páginas ----
    const slotDe = (r, x, i) => {
      const meu = x.id === g.meu.id;
      const num = String(base[r.id] + i + 1).padStart(2, '0');
      const b = el('button', {
        type: 'button', class: `slot r-${r.id} ${meu ? 'tem' : 'falta'}`,
        'aria-label': meu ? `Abrir a carta ${x.nome}` : `Figurinha ${num} que falta: ${x.nome}. Abrir a carta`,
        onclick: (e) => levantar(e.currentTarget, r, x),
      },
      meu ? el('span', { class: 'figurinha' }, esferaDe(r.id, 'f'), el('b', {}, x.nome))
        : el('span', { class: 'vazio' }, el('span', { class: 'vazio-num' }, `Nº ${num}`), el('span', { class: 'vazio-interroga', 'aria-hidden': 'true' }, '?')),
      meu ? el('span', { class: 'slot-nome' }, `Nº ${num}`) : el('span', { class: 'slot-nome' }, x.nome));
      return b;
    };
    const cabecalho = (r, ri) => el('header', { class: 'cap-topo' }, esferaDe(r.id, 'f'),
      el('div', {}, el('span', { class: 'cap-num' }, `Capítulo ${['I', 'II', 'III', 'IV', 'V', 'VI'][ri] ?? ri + 1}`), el('h2', { class: 'cap-titulo' }, r.nome),
        el('span', { class: 'cap-sub' }, `${r.chance ? `${r.chance} dos sorteios` : 'fora do sorteio'} · ${r.tracos.length} traços`)));
    const grade = (r, de, ate) => el('div', { class: 'slots' }, r.tracos.slice(de, ate).map((x, k) => slotDe(r, x, de + k)));
    const sobre = (r) => {
      const pit = pityDe(r.id);
      const falta = pit ? Math.max(1, pit.meta - pit.sem) : null;
      return el('div', { class: 'sobre' }, el('div', { class: 'sobre-esfera' }, pit ? anelDePity(pit.sem, pit.meta) : null, esferaDe(r.id, 'gg')),
        el('h3', {}, r.nome), el('p', {}, r.chance ? `Sai em ${r.chance} dos sorteios.` : 'Fora do sorteio.'),
        el('p', { class: 'sobre-pity' }, pit ? (falta === 1 ? 'Pity: o próximo sorteio já sai com ela.' : `Pity: garantida em ${falta} sorteios.`) : 'Sem pity: só sai por sorte.'),
        rars.indexOf(r) === idxMeu ? el('span', { class: 'selo atual-selo' }, 'Você está aqui') : null);
    };
    const paginaEsq = (r, ri) => el('section', { class: `pagina esq r-${r.id}` }, cabecalho(r, ri), grade(r, 0, PAGINA_TAMANHO), el('footer', { class: 'pg-num' }, String(ri * 2 + 1)));
    const paginaDir = (r, ri) => el('section', { class: `pagina dir r-${r.id}` },
      r.tracos.length > PAGINA_TAMANHO ? grade(r, PAGINA_TAMANHO, PAGINA_TAMANHO * 2) : sobre(r), el('footer', { class: 'pg-num' }, String(ri * 2 + 2)));

    let esqAtual = paginaEsq(rars[atual], atual);
    let dirAtual = paginaDir(rars[atual], atual);
    const paginas = el('div', { class: 'paginas' }, esqAtual, dirAtual, el('div', { class: 'lombada', 'aria-hidden': 'true' }));

    // ---- Virar a folha: gira em 3D pela lombada, com a frente e o verso aparecendo e a sombra andando pela página ----
    function virarFolha(de, para, dir, dur) {
      const frente = dir > 0 ? paginaDir(rars[de], de) : paginaEsq(rars[de], de);
      const verso = dir > 0 ? paginaEsq(rars[para], para) : paginaDir(rars[para], para);
      const sFrente = el('div', { class: 'folha-sombra' }), sVerso = el('div', { class: 'folha-sombra' });
      const folha = el('div', { class: `folha ${dir > 0 ? 'avante' : 'volta'}`, 'aria-hidden': 'true' },
        el('div', { class: 'folha-face frente' }, frente, sFrente), el('div', { class: 'folha-face verso' }, verso, sVerso));
      // a página que a folha descobre já recebe o conteúdo novo; a outra só troca quando a folha pousar
      const sombraBase = el('div', { class: `sombra-base ${dir > 0 ? 'dir' : 'esq'}` });
      const descoberta = dir > 0 ? paginaDir(rars[para], para) : paginaEsq(rars[para], para);
      descoberta.append(sombraBase);
      if (dir > 0) { paginas.replaceChild(descoberta, dirAtual); dirAtual = descoberta; } else { paginas.replaceChild(descoberta, esqAtual); esqAtual = descoberta; }
      paginas.append(folha);
      const opts = { duration: dur, easing: 'cubic-bezier(.55,.08,.3,1)', fill: 'forwards' };
      sFrente.animate([{ opacity: 0 }, { opacity: 0.75 }], opts);
      sVerso.animate([{ opacity: 0.75 }, { opacity: 0 }], opts);
      sombraBase.animate([{ opacity: 0.7, transform: 'translateX(0)' }, { opacity: 0, transform: `translateX(${dir > 0 ? 90 : -90}%)` }], opts);
      const gira = folha.animate([{ transform: 'rotateY(0deg)' }, { transform: `rotateY(${dir > 0 ? -180 : 180}deg)` }], opts);
      return gira.finished.then(() => {
        const novaOutra = dir > 0 ? paginaEsq(rars[para], para) : paginaDir(rars[para], para);
        if (dir > 0) { paginas.replaceChild(novaOutra, esqAtual); esqAtual = novaOutra; } else { paginas.replaceChild(novaOutra, dirAtual); dirAtual = novaOutra; }
        folha.remove(); sombraBase.remove();
      });
    }
    /** Vai para um capítulo: vira de 1 a 3 folhas seguidas (mais depressa quando são várias). */
    async function irCapitulo(dest) {
      if (albumOcupado || dest === atual || dest < 0 || dest >= n) return;
      if (estreito() || reduzMovimento()) { abaTraco = rars[dest].id; render(true); return; }
      albumOcupado = true;
      const dir = dest > atual ? 1 : -1;
      const voltas = Math.min(3, Math.abs(dest - atual));
      let de = atual;
      for (let k = 1; k <= voltas; k++) {
        const para = k === voltas ? dest : atual + dir * k;
        await virarFolha(de, para, dir, voltas > 1 ? 430 : 720);
        de = para;
      }
      abaTraco = rars[dest].id; albumOcupado = false; render(true);
    }

    // ---- O painel da esquerda: marcadores de página saindo da lateral do livro, com o pity ----
    const marcadores = el('ul', { class: 'marcadores', 'aria-label': 'Capítulos do álbum' }, rars.map((r, i) => {
      const pit = pityDe(r.id);
      const falta = pit ? Math.max(1, pit.meta - pit.sem) : null;
      const pityTxt = pit ? (falta === 1 ? 'pity: garantido no próximo' : `pity: garantido em ${falta}`) : 'sem pity';
      const chance = `${r.chance ?? ''} · ${r.tracos.length} traços`;
      return el('li', {}, el('button', {
        type: 'button', class: `marcador r-${r.id}${i === atual ? ' ativa' : ''}${i === idxMeu ? ' atual' : ''}`, 'aria-pressed': String(i === atual),
        'aria-label': `${r.nome}, ${chance}, ${pityTxt}${i === idxMeu ? ', seu traço está aqui' : ''}`, onclick: () => irCapitulo(i),
      },
      el('span', { class: 'aba-esfera' }, esferaDe(r.id, 'm')),
      el('span', { class: 'aba-dica', role: 'tooltip' }, el('strong', {}, r.nome), el('small', {}, chance), el('small', {}, pityTxt))));
    }));    const meuR = rars[idxMeu];
    const meuX = meuR?.tracos.find((x) => x.id === g.meu.id);
    const meuBotao = meuR && meuX ? el('button', { type: 'button', class: 'slot-meu', 'aria-label': `Abrir a carta ${meuX.nome}`, onclick: (e) => levantar(e.currentTarget, meuR, meuX) }, cartaDeTraco(meuR, meuX, true)) : null;
    const lateral = el('div', { class: 'album-lateral' }, marcadores);
    const meuTraco = meuBotao ? el('div', { class: 'album-meu' }, el('h2', { class: 'rotulo-caps' }, 'Seu traço'), meuBotao) : null;

    const setas = el('div', { class: 'livro-setas' },
      el('button', { type: 'button', class: 'seta-arv', 'aria-label': 'Capítulo anterior', disabled: atual === 0, onclick: () => irCapitulo(atual - 1) }, '‹'),
      el('span', {}, `Capítulo ${atual + 1} de ${n} · ${rars[atual].nome}`),
      el('button', { type: 'button', class: 'seta-arv', 'aria-label': 'Próximo capítulo', disabled: atual >= n - 1, onclick: () => irCapitulo(atual + 1) }, '›'));
    const livro = el('div', { class: 'livro-area' }, el('div', { class: 'livro' }, el('div', { class: 'livro-capa' }, paginas)), setas);

    const regra = el('details', { class: 'traco-regra' }, el('summary', {}, 'Como o sorteio funciona'),
      el('p', { class: 'suave' }, `O traço é sorteado pela raridade e depois entre os traços dela. Na criação da ficha você tem 3 giros para sortear de novo. O anel em volta da esfera mostra o pity da conta: os sorteios seguidos sem aquela raridade (ou uma melhor). Cheio, o próximo sorteio já sai com ela. O pity sobrevive a recriar a ficha: ${[['Épico', g.pity.epica], ['Lendário', g.pity.lendaria], ['Mítico', g.pity.mitica], ['Secreto', g.pity.secreta]].map(([nome, v]) => `${nome} em ${v}`).join(', ')}. Os espaços vazios são as figurinhas que você não tirou; clique num para ver a carta. Os traços Secretos aparecem aqui só pelo nome: o efeito você descobre ao tirar um.`));
    return el('section', { class: 'guia' }, el('h1', { class: 'guia-titulo' }, 'Guia · Traços'), el('div', { class: 'album-guia' }, lateral, livro, meuTraco), regra);
  }
  const visaoEmBreve =(titulo, texto) => el('section', { class: 'em-breve' }, el('h1', {}, titulo), el('p', {}, texto));

  // ---- Árvores ----------------------------------------------------------------------------------------------------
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
  // ---- Mapa do mundo: cada árvore é um lugar (a Terra embaixo, o céu no meio, o espaço em cima) ---------------------
  // x e y vivem no espaço do desenho /img/mapa.jpg (1586x992); o botão vai para x/1586 e y/992 do palco.
  const MAPA = { w: 1586, h: 992 };
  const LUGARES = [
    { id: 'namekusejin', lugar: 'Planeta Namek', x: 237, y: 150 }, { id: 'saiyajin', lugar: 'Planeta Vegeta', x: 797, y: 155 }, { id: 'arcosiano', lugar: 'Planeta Arcosia', x: 1372, y: 160 },
    { id: 'ki_control', lugar: 'Fonte do Ki', x: 505, y: 310 }, { id: 'kami_sama', lugar: 'Templo Sagrado', x: 700, y: 395 }, { id: 'popo', lugar: 'Pátio do Templo', x: 890, y: 400 },
    { id: 'karin', lugar: 'Torre Sagrada', x: 795, y: 610 }, { id: 'garca', lugar: 'Montanha da Garça', x: 185, y: 600 },
    { id: 'humano', lugar: 'Cidade dos Humanos', x: 560, y: 760 }, { id: 'tartaruga', lugar: 'Ilha da Kame House', x: 1395, y: 790 },
  ];
  const CAMINHOS = [['humano', 'tartaruga'], ['humano', 'garca'], ['humano', 'karin'], ['karin', 'ki_control'], ['karin', 'kami_sama'], ['kami_sama', 'popo'],
    ['kami_sama', 'ki_control'], ['ki_control', 'namekusejin'], ['ki_control', 'saiyajin'], ['ki_control', 'arcosiano']];
  const abrirArvore = (t) => { arvoreAberta = t.id; vendoMapa = false; location.hash = `#arvores/${t.id}`; };

  function visaoMapa() {
    const porId = Object.fromEntries(estado.trees.map((t) => [t.id, t]));
    const pos = Object.fromEntries(LUGARES.map((l) => [l.id, l]));
    const minhaRaca = estado.trees.find((t) => t.variante && t.sua)?.raca;
    // Os caminhos: acesos entre duas árvores que você pode abrir; tracejados quando uma delas está fechada
    const caminhos = svg('svg', { class: 'mapa-caminhos', viewBox: `0 0 ${MAPA.w} ${MAPA.h}`, preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' });
    for (const [a, b] of CAMINHOS) {
      if (!porId[a] || !porId[b]) continue;
      const A = pos[a], B = pos[b];
      caminhos.append(svg('path', { class: `caminho${porId[a].aberta && porId[b].aberta ? ' acesa' : ''}`, d: `M${A.x} ${A.y} Q${(A.x + B.x) / 2} ${(A.y + B.y) / 2 - 40} ${B.x} ${B.y}` }));
    }
    const C = 2 * Math.PI * 38;
    const lugares = LUGARES.filter((l) => porId[l.id]).map((l) => {
      const t = porId[l.id];
      const feito = t.nos.length ? t.comprados / t.nos.length : 0;
      const anel = svg('svg', { class: 'anel', viewBox: '0 0 80 80', 'aria-hidden': 'true' });
      anel.append(svg('circle', { class: 'anel-fundo', cx: 40, cy: 40, r: 38 }));
      if (feito > 0) anel.append(svg('circle', { class: 'anel-feito', cx: 40, cy: 40, r: 38, 'stroke-dasharray': `${(C * feito).toFixed(1)} ${C.toFixed(1)}` })); // sem nós comprados, sem anel (a ponta redonda viraria um pontinho)
      const sua = !!t.raca && t.raca === minhaRaca;
      const variantes = t.raca ? estado.trees.filter((v) => v.raca === t.raca && v.variante) : [];
      const b = el('button', {
        type: 'button', class: `lugar${t.aberta ? '' : ' fechada'}${sua ? ' sua' : ''}`, title: t.aberta ? null : t.motivo,
        'aria-label': `${l.lugar}: ${curto(t)}, ${t.comprados} de ${t.nos.length} nós${t.aberta ? '' : `, fechada: ${t.motivo}`}`, onclick: () => abrirArvore(t),
      },
      el('span', { class: 'lugar-ico' }, anel, iconeDeArvore(t)),
      el('span', { class: 'lugar-rotulo' }, el('strong', {}, l.lugar), el('small', {}, `${curto(t)} · ${t.comprados}/${t.nos.length}`),
        sua ? el('span', { class: 'lugar-nota sua' }, icone('ESTRELA'), 'Sua raça') : null,
        t.aberta ? null : el('span', { class: 'lugar-nota' }, icone('LOCKED'), 'Fechada'),
        variantes.length ? el('span', { class: 'lugar-variantes', 'aria-hidden': 'true' }, variantes.map((v) => el('span', { class: `vdot${v.sua ? ' sua' : ''}`, title: v.varianteNome }))) : null));
      b.style.left = `${((l.x / MAPA.w) * 100).toFixed(2)}%`;
      b.style.top = `${((l.y / MAPA.h) * 100).toFixed(2)}%`;
      return b;
    });
    return el('div', { class: 'mapa' },
      el('header', { class: 'mapa-topo' }, el('h1', { class: 'titulo-dragao' }, 'Mapa do mundo'),
        el('p', { class: 'suave' }, 'Cada lugar guarda uma árvore: a Terra embaixo, o céu no meio e o espaço em cima. Escolha um para abrir.')),
      el('div', { class: 'mapa-cena' }, el('img', { class: 'fundo', src: '/img/mapa.jpg', alt: '', width: MAPA.w, height: MAPA.h }), caminhos, lugares),
      el('ul', { class: 'mapa-legenda' },
        el('li', {}, el('span', { class: 'leg-anel', 'aria-hidden': 'true' }), 'O anel laranja mostra quantos nós da árvore você comprou.'),
        el('li', {}, el('span', { class: 'leg-linha', 'aria-hidden': 'true' }), 'Linha acesa liga duas árvores que você pode abrir; tracejada, uma delas está fechada.'),
        el('li', {}, icone('LOCKED'), 'Cadeado: árvore fechada. Dá para ver, mas só abre com a raça ou o ensinamento certo.'),
        el('li', {}, el('span', { class: 'vdot sua', 'aria-hidden': 'true' }), 'Os três pontinhos de uma raça são as variantes; o cheio é o da sua ficha.')));
  }
  function visaoArvores() {
    if (vendoMapa) return visaoMapa();
    arvoreAberta = estado.trees.some((t) => t.id === arvoreAberta) ? arvoreAberta : estado.trees.find((t) => t.aberta)?.id ?? estado.trees[0].id;
    const arv = estado.trees.find((t) => t.id === arvoreAberta);
    medir(arv);
    const porId = Object.fromEntries(arv.nos.map((n) => [n.id, n]));
    const escolhido = porId[selecionado[arv.id]] ? selecionado[arv.id]
      : (arv.nos.find((n) => n.status === 'BUYABLE') ?? arv.nos.find((n) => n.row === 0)).id;
    const baseDoGrupo = arv.variante ? estado.trees.find((t) => t.raca === arv.raca && !t.variante) : arv;
    const abrir = (t) => { arvoreAberta = t.id; vendoMapa = false; const novo = `#arvores/${t.id}`; if (location.hash === novo) render(true); else location.hash = novo; };
    const lugar = LUGARES.find((l) => l.id === baseDoGrupo.id);

    // A barra de caminho: onde você está e as setas para a árvore anterior e a próxima (as suas primeiro, depois as outras)
    const minhaRaca = estado.trees.find((t) => t.variante && t.sua)?.raca;
    const bases = estado.trees.filter((t) => !t.variante)
      .sort((a, b) => (Number(b.aberta) - Number(a.aberta)) || (Number(b.raca === minhaRaca) - Number(a.raca === minhaRaca)));
    const pos = bases.findIndex((t) => t.id === baseDoGrupo.id);
    const vizinha = (d) => bases[(pos + d + bases.length) % bases.length];
    const seta = (d, rotulo, sinal) => el('button', { type: 'button', class: 'seta-arv', title: `${rotulo}: ${curto(vizinha(d))}`, 'aria-label': `${rotulo}: ${curto(vizinha(d))}`, onclick: () => abrir(vizinha(d)) }, sinal);
    const caminho = el('nav', { class: 'caminho-arv', 'aria-label': 'Onde você está' },
      el('button', { type: 'button', class: 'mapa-btn', 'aria-label': 'Voltar ao mapa do mundo', onclick: () => { location.hash = '#arvores'; } }, icone('MAPA'), el('span', {}, 'Mapa')),
      el('span', { class: 'sep', 'aria-hidden': 'true' }, '›'),
      lugar ? [el('span', { class: 'caminho-lugar' }, lugar.lugar), el('span', { class: 'sep', 'aria-hidden': 'true' }, '›')] : null,
      el('strong', { 'aria-current': 'page' }, arv.variante ? `${curto(baseDoGrupo)} · ${arv.varianteNome ?? ''}` : curto(arv)),
      el('span', { class: 'caminho-setas' }, seta(-1, 'Árvore anterior', '‹'), seta(1, 'Próxima árvore', '›')));

    // As variantes da raça viram etiquetas no banner: a árvore base e as três variantes, com a sua marcada
    const ORDEM = { Comum: 0, Rara: 1, 'Épica': 2, 'Lendária': 3 };
    const raridadeClasse = (t) => (t.raridade ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    const irmas = arv.raca ? [baseDoGrupo, ...estado.trees.filter((t) => t.raca === arv.raca && t.variante).sort((a, b) => (ORDEM[a.raridade] ?? 9) - (ORDEM[b.raridade] ?? 9))] : [];
    const etiquetas = irmas.length > 1 ? el('div', { class: 'etiquetas', role: 'group', 'aria-label': 'Variantes da raça' },
      irmas.map((t) => el('button', {
        type: 'button', class: `etiqueta ${t.variante ? `e-${raridadeClasse(t)}` : 'e-base'}${t.id === arv.id ? ' ativa' : ''}${t.sua ? ' sua' : ''}`, 'aria-pressed': String(t.id === arv.id),
        title: t.variante ? `${t.resumo ?? ''}${t.sua ? ' (a sua)' : ' (só para ver)'}`.trim() : 'A árvore da raça: todo mundo da raça tem', onclick: () => abrir(t),
      }, t.sua ? icone('ESTRELA') : null, t.variante ? t.varianteNome : 'Raça', t.variante ? el('small', {}, t.raridade) : null))) : null;

    // O minimapa: o mundo em miniatura, um ponto por lugar; o da árvore aberta fica aceso
    const minimapa = el('nav', { class: 'minimapa', 'aria-label': 'Ir para outra árvore' }, el('img', { src: '/img/mapa.jpg', alt: '', width: MAPA.w, height: MAPA.h }),
      LUGARES.filter((l) => bases.some((t) => t.id === l.id)).map((l) => {
        const t = bases.find((x) => x.id === l.id);
        const b = el('button', { type: 'button', class: `ponto${l.id === baseDoGrupo.id ? ' atual' : ''}${t.aberta ? '' : ' fechada'}`, title: `${l.lugar}: ${curto(t)}`, 'aria-label': `${l.lugar}: ${curto(t)}`, 'aria-current': l.id === baseDoGrupo.id ? 'true' : false, onclick: () => abrir(t) });
        b.style.left = `${((l.x / MAPA.w) * 100).toFixed(2)}%`;
        b.style.top = `${((l.y / MAPA.h) * 100).toFixed(2)}%`;
        return b;
      }));

    // Faixas por nível: cada linha da árvore ganha uma faixa com o nível que ela pede (os nós de uma linha são do mesmo degrau)
    const faixas = Array.from({ length: arv.linhas }, (_, r) => {
      const niveis = arv.nos.filter((n) => n.row === r).map((n) => n.nivel);
      if (!niveis.length) return null;
      const [de, ate] = [Math.min(...niveis), Math.max(...niveis)];
      const f = el('div', { class: `faixa-nivel${r % 2 ? ' par' : ''}` }, el('span', {}, de === ate ? `Nível ${de}` : `Nível ${de}–${ate}`));
      f.style.top = `${M.padTop + r * M.passoY - 12}px`;
      f.style.height = `${M.alt + 24}px`;
      return f;
    });
    const palco = el('div', { class: 'palco' }, faixas, galhos(arv, porId), arv.nos.map((n) => noDoPalco(arv, n, escolhido)));
    palco.style.width = `${M.largura}px`;
    palco.style.height = `${M.altura}px`;
    // O cenário: o recorte do mapa do mundo no lugar desta árvore (as variantes usam o lugar da raça)
    const larguraCena = Math.min(1208, window.innerWidth - 48) - (window.innerWidth > 900 ? 336 : 0);
    const rolagem = el('div', { class: 'rolagem' }, palco);
    const banner = el('header', { class: 'arv-banner' }, el('div', { class: 'arv-banner-texto' },
      lugar ? el('span', { class: 'arv-lugar' }, lugar.lugar) : null,
      el('h1', {}, arv.variante ? `${arv.nome} · ${arv.varianteNome ?? ''}` : arv.nome),
      el('span', { class: 'conta' }, `${arv.comprados} de ${arv.nos.length} nós`), etiquetas), minimapa);
    if (lugar) {
      const ZOOM = 2.2;
      const largura = Math.min(1208, window.innerWidth - 48);
      const centro = (c, total, vis) => Math.min(100, Math.max(0, ((c - vis / 2) / (total - vis)) * 100));
      const imgW = largura * ZOOM, imgH = imgW * (MAPA.h / MAPA.w), altBanner = Math.min(270, Math.max(220, window.innerWidth * 0.22));
      banner.style.backgroundImage = 'linear-gradient(180deg, rgb(0 0 0 / .08), rgb(0 0 0 / .72)), url(/img/mapa.jpg)';
      banner.style.backgroundSize = `100% 100%, ${(ZOOM * 100).toFixed(0)}% auto`;
      banner.style.backgroundPosition = `0 0, ${centro(lugar.x, MAPA.w, MAPA.w / ZOOM).toFixed(1)}% ${centro(lugar.y * (imgH / MAPA.h), imgH, altBanner).toFixed(1)}%`;
      rolagem.style.backgroundImage = 'linear-gradient(rgb(var(--noite-rgb) / .9), rgb(var(--noite-rgb) / .84)), url(/img/mapa.jpg)';
      const ZC = 1.6, sc = larguraCena * ZC / MAPA.w, imgHC = MAPA.h * sc, altC = Math.min(M.altura + 40, window.innerHeight * 0.76);
      rolagem.style.backgroundSize = `auto, ${(ZC * 100).toFixed(0)}% auto`;
      rolagem.style.backgroundPosition = `0 0, ${centro(lugar.x, MAPA.w, MAPA.w / ZC).toFixed(1)}% ${centro(lugar.y * sc, imgHC, altC).toFixed(1)}%`;
    }
    // O horizonte: a esfera avança na linha conforme os nós da árvore aberta são comprados
    const pct = arv.nos.length ? Math.round((arv.comprados / arv.nos.length) * 100) : 0;
    const sol = el('span', { class: 'sol' });
    const bola = el('img', { class: 'esfera', src: ESFERA, alt: '', width: 34, height: 34 });
    sol.style.width = `${pct}%`;
    bola.style.left = `calc(${pct}% - ${(pct * 0.34).toFixed(1)}px)`; // a esfera nunca passa das pontas da pista
    const horizonte = el('section', { class: 'horizonte', 'aria-label': `${arv.comprados} de ${arv.nos.length} nós comprados` },
      el('div', { class: 'pista', 'aria-hidden': 'true' }, el('span', { class: 'mar' }), sol, bola));
    return el('div', { class: 'arvores' },
      caminho,
      arv.aberta ? null : el('p', { class: 'fechada-aviso' }, `Só leitura: ${arv.motivo}.`),
      banner,
      horizonte,
      el('div', { class: 'cena' }, rolagem, detalhe(arv, porId[escolhido])));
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
      el('p', { class: 'resumo-sim' }, el('strong', {}, `${r.pontos} ponto(s)`), ` na build (cada árvore paga com os pontos do seu atributo). Vida máxima ${r.vidaMax}.`),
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

  // ---- Transição entre seções ------------------------------------------------------------------------------------------
  // Saída (0,2 s) → troca → entrada (0,3 s) com faixa de ki e linhas de velocidade; os blocos da aba nova entram em fila (60 ms).
  // Só CSS + JS, sem View Transitions (o redesenho é total e a barra do topo precisa ficar viva para a marca laranja deslizar).
  let secaoDesenhada = null, trans = null, animaProxima = null, marcaPos = null;
  const indiceSecao = (id) => SECOES.findIndex(([x]) => x === id);
  const reduzidoSistema = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function posicionarMarca(noLugar = false) {
    const nav = app.querySelector('.secoes'), marca = nav?.querySelector('.secoes-marca'), ativa = nav?.querySelector('.secao.ativa');
    if (!marca || !ativa) return;
    const novo = { x: ativa.offsetLeft, w: ativa.offsetWidth };
    const poe = (q) => { marca.style.width = `${q.w}px`; marca.style.translate = `${q.x}px 0`; };
    if (marcaPos && !noLugar) { poe(marcaPos); void marca.offsetWidth; } // a barra foi refeita: começa de onde a marca estava
    poe(novo); marcaPos = novo;
  }
  function fimTransicao() {
    if (!trans) return;
    trans.timers.forEach(clearTimeout); trans.faixa?.remove();
    document.documentElement.classList.remove('trocando'); app.style.minHeight = ''; trans = null;
  }
  function faixaKi(dir) {
    const f = el('div', { class: 'ki-faixa', 'aria-hidden': 'true' }, el('i', { class: 'ki-raio' }));
    f.style.setProperty('--dir', String(dir));
    for (let i = 0; i < 10; i++) {
      const l = el('i', { class: 'ki-linha' });
      l.style.setProperty('--y', `${6 + ((i * 37) % 88)}%`); l.style.setProperty('--w', `${16 + ((i * 13) % 26)}vw`); l.style.setProperty('--d', `${((i * 41) % 18) / 100}s`);
      f.append(l);
    }
    document.body.append(f); return f;
  }
  function entrarConteudo(conteudo, dir) {
    if (!trans) return;
    if (dir === 0 || reduzidoSistema()) { conteudo.classList.add('entra-fade'); trans.timers.push(setTimeout(fimTransicao, 220)); return; }
    conteudo.style.setProperty('--dir', String(dir)); conteudo.classList.add('entra');
    const ok = (n) => { if (n.getAttribute('aria-hidden') === 'true') return false; const s = getComputedStyle(n); return s.position !== 'absolute' && s.animationName === 'none'; };
    let blocos = [...conteudo.children].filter(ok);
    if (blocos.length < 3) blocos = blocos.flatMap((b) => [...b.children].filter(ok));
    blocos.slice(0, 10).forEach((b, i) => { b.style.setProperty('--i', String(i)); b.classList.add('ent-item'); });
    trans.faixa = faixaKi(dir);
    trans.timers.push(setTimeout(fimTransicao, 450 + Math.min(blocos.length, 10) * 60 + 300));
  }
  /** Chamada pelo hashchange quando a seção mudou. Um clique no meio da transição cancela a anterior e vai direto para a última. */
  function trocarSecao() {
    const interrompida = !!trans;
    const dir = indiceSecao(secao) >= indiceSecao(secaoDesenhada) ? 1 : -1;
    fimTransicao();
    window.scrollTo({ top: 0, behavior: reduzidoSistema() ? 'auto' : 'smooth' });
    const velho = app.lastElementChild;
    trans = { timers: [], faixa: null };
    document.documentElement.classList.add('trocando');
    app.style.minHeight = `${app.offsetHeight}px`; // a página não treme de altura
    // a marca laranja já começa a deslizar até a aba nova
    [...app.querySelectorAll('.secao')].forEach((b, i) => { const a = SECOES[i][0] === secao; b.classList.toggle('ativa', a); b.setAttribute('aria-current', a ? 'page' : 'false'); });
    posicionarMarca(true);
    const entrar = () => { animaProxima = reduzidoSistema() ? 0 : dir; render(true); };
    if (interrompida || reduzidoSistema() || !velho) { entrar(); return; }
    velho.style.setProperty('--dir', String(dir)); velho.classList.add('sai');
    trans.timers.push(setTimeout(entrar, 200));
  }

  function desenhar() {    if (!estado?.authenticated) {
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
    secaoDesenhada = secao;
    app.replaceChildren(...cabecalho(c), conteudo);
    posicionarMarca();
    if (animaProxima !== null) { const d = animaProxima; animaProxima = null; entrarConteudo(conteudo, d); }
  }

  function render(forcar = false) {
    if (trans && !forcar) return; // sem redesenhar no meio da transição (o sync de 30 s espera)
    const nova = JSON.stringify([estado, secao, arvoreAberta, selecionado, abaPerfil, [...aptAbertas], aptAjuda, vendoMapa]);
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

  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '')) { const campo = document.querySelector('.busca input'); if (campo) { e.preventDefault(); campo.focus(); } }
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('.busca')) document.querySelectorAll('.busca-lista').forEach((l) => { l.hidden = true; }); });
  // Vida sutil no fundo dos temas: estrelas piscando e brilho no mar (Kame); partículas verdes subindo devagar (Namek).
  (() => {
    const kame = document.querySelector('.f-kame'), namek = document.querySelector('.f-namek');
    if (!kame || !namek) return;
    const v = (e, o) => { for (const [k, x] of Object.entries(o)) e.style.setProperty(`--${k}`, x); return e; };
    for (let i = 0; i < 30; i++) kame.append(v(el('i', { class: 'est' }), { x: `${(i * 37 + 11) % 100}%`, y: `${(i * 53 + 7) % 62}%`, s: `${1.5 + (i % 3) * 0.8}px`, dur: `${3 + (i % 5) * 1.3}s`, atr: `${-((i * 0.9) % 7).toFixed(1)}s` }));
    kame.append(el('b', { class: 'mar-brilho' }));
    for (let i = 0; i < 16; i++) namek.append(v(el('i', { class: 'luz-n' }), { x: `${(i * 29 + 5) % 100}%`, s: `${3 + (i % 3) * 2}px`, dur: `${14 + (i % 6) * 3}s`, atr: `${-((i * 2.3) % 18).toFixed(1)}s`, dx: `${(i % 2 ? 1 : -1) * (20 + (i % 4) * 15)}px` }));
  })();  lerHash();
  window.addEventListener('hashchange', () => {
    lerHash();
    if (secaoDesenhada && secao !== secaoDesenhada && estado?.authenticated && estado.hasChar) trocarSecao();
    else { fimTransicao(); render(true); }
  });
  puxar(true).catch(() => {
    app.replaceChildren(el('section', { class: 'aviso-tela' }, el('h1', {}, 'Não consegui carregar'),
      el('button', { class: 'botao', type: 'button', onclick: () => location.reload() }, 'Tentar de novo')));
  });
})();