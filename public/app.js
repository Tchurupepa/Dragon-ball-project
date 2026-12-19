// Front do site, sem build: JS puro. O servidor monta a vista (posição de cada nó, galhos, status, motivos, custo); o cliente só desenha e pede.
// Todo texto entra como nó de texto (createTextNode), nunca como HTML: nome de ficha ou de nó não vira marcação.
// A posição dos nós usa element.style (permitido pela CSP); nunca o atributo style no HTML.
(() => {
  const $ = (id) => document.getElementById(id);
  const app = $('app');
  const SVG = 'http://www.w3.org/2000/svg';
  // medidas do palco (px): cartão e passo entre colunas/linhas
  const LARG = 150, ALT = 78, PASSO_X = 176, PASSO_Y = 118;

  let estado = null;
  let arvoreAberta = decodeURIComponent(location.hash.slice(1)) || null; // #punhos abre direto na árvore (e dá para mandar o link)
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

  const ICONE = { OWNED: '✓', BUYABLE: '●', LOCKED: '🔒' };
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
      g.append(svg('path', { d, class: `galho${p.status === 'OWNED' && c.status === 'OWNED' ? ' on' : ''}` }));
    }
    return g;
  }

  function noDoPalco(arv, no, escolhido) {
    const b = el('button', {
      type: 'button', class: `no ${no.status.toLowerCase()}${no.id === escolhido ? ' escolhido' : ''}`, 'data-no': no.id,
      'aria-pressed': String(no.id === escolhido), title: no.motivos.join(' · '),
      onclick: () => { selecionado[arv.id] = no.id; render(true); },
    },
    el('span', { class: 'nome' }, no.nome),
    el('span', { class: 'mini' }, `${ICONE[no.status]} ${tipoDe(no)} · ${no.pontos} pt`));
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
      el('div', { class: `situacao ${no.status.toLowerCase()}` }, `${ICONE[no.status]} ${ROTULO_STATUS[no.status]}`),
      el('div', { class: 'meta' }, `${no.pontos} ponto(s) · nível ${no.nivel} · caminho de ${no.requisito} ponto(s)`),
    ];
    if (no.descricao) filhos.push(el('div', { class: 'requer' }, no.descricao));
    if (no.regras.length) filhos.push(el('div', { class: 'regras' }, no.regras.join(' · ')));
    if (no.requer.length) filhos.push(el('div', { class: 'requer' }, `Requer: ${no.requer.join(', ')}`));
    for (const m of no.motivos) filhos.push(el('div', { class: 'motivo' }, `✗ ${m}`));
    if (no.status === 'BUYABLE') {
      filhos.push(el('button', { class: 'comprar', type: 'button', onclick: (e) => comprar(arv.id, no, e.currentTarget) }, `Comprar (${no.pontos} ponto${no.pontos > 1 ? 's' : ''})`));
    }
    return el('aside', { class: 'detalhe' }, ...filhos);
  }

  function desenhar() {
    if (!estado?.authenticated) {
      return app.replaceChildren(el('section', { class: 'aviso-tela' },
        el('h1', {}, '🐉 Dragon Ball RPG · Árvores'),
        el('p', {}, 'Para entrar, use o comando /site no Discord: ele manda um link de acesso só para você (vale 10 minutos).'),
        estado?.oauth ? el('p', {}, el('a', { class: 'botao', href: '/auth/login' }, 'Entrar com o Discord')) : null));
    }
    if (!estado.hasChar) {
      return app.replaceChildren(el('section', { class: 'aviso-tela' }, el('h1', {}, 'Você ainda não tem ficha'), el('p', {}, 'Crie uma com /ficha no Discord e volte aqui.')));
    }
    const c = estado.char;
    arvoreAberta = estado.trees.some((t) => t.id === arvoreAberta) ? arvoreAberta : estado.trees.find((t) => t.aberta)?.id ?? estado.trees[0].id;
    const arv = estado.trees.find((t) => t.id === arvoreAberta);
    const porId = Object.fromEntries(arv.nos.map((n) => [n.id, n]));
    const escolhido = porId[selecionado[arv.id]] ? selecionado[arv.id]
      : (arv.nos.find((n) => n.status === 'BUYABLE') ?? arv.nos.find((n) => n.row === 0)).id;
    // Mini abas: a árvore da raça (base) + uma por variante; a variante da pessoa leva ★ (as outras são só leitura)
    const baseDoGrupo = arv.variante ? estado.trees.find((t) => t.raca === arv.raca && !t.variante) : arv;
    const variantes = arv.raca ? estado.trees.filter((t) => t.raca === arv.raca && t.variante) : [];
    const miniAbas = variantes.length ? el('nav', { class: 'mini-abas', role: 'tablist', 'aria-label': 'Variantes da raça' },
      [baseDoGrupo, ...variantes].map((t) => el('button', {
        type: 'button', role: 'tab', class: `mini-aba${t.id === arv.id ? ' ativa' : ''}${t.variante && t.sua ? ' sua' : ''}`,
        'aria-selected': String(t.id === arv.id), onclick: () => { arvoreAberta = t.id; location.hash = t.id; render(true); },
      }, t.variante ? t.varianteNome : 'Raça', t.variante && t.sua ? ' ★' : '', el('small', {}, ` ${t.comprados}/${t.nos.length}`)))) : null;
    const palco = el('div', { class: 'palco' }, galhos(arv, porId), arv.nos.map((n) => noDoPalco(arv, n, escolhido)));
    palco.style.width = `${(arv.colunas - 1) * PASSO_X + LARG}px`;
    palco.style.height = `${(arv.linhas - 1) * PASSO_Y + ALT}px`;
    app.replaceChildren(...[
      el('header', {},
        el('div', {}, el('h1', {}, c.nome), el('p', { class: 'sub' }, `Nível ${c.nivel} · ${c.raca}${c.variante ? ` (${c.variante})` : ''} · ${c.origem}`)),
        el('div', { class: 'saldo' }, el('strong', {}, String(c.pontos)), ' ponto(s) livre(s)', el('small', {}, `${c.gasto} gastos`)),
        el('button', { class: 'sair', type: 'button', onclick: async () => { await api('/auth/logout', {}); location.reload(); } }, 'Sair')),
      el('nav', { class: 'abas', role: 'tablist' },
        // as variantes não têm aba própria: aparecem como mini abas dentro da raça
        estado.trees.filter((t) => !t.variante).map((t) => el('button', {
          type: 'button', role: 'tab', class: `aba${t.id === baseDoGrupo.id ? ' ativa' : ''}${t.aberta ? '' : ' fechada'}`,
          'aria-selected': String(t.id === baseDoGrupo.id), onclick: () => { arvoreAberta = t.id; location.hash = t.id; render(true); },
        }, t.nome, el('small', {}, ` ${t.comprados}/${t.nos.length}`)))),
      miniAbas,
      arv.aberta ? null : el('p', { class: 'fechada-aviso' }, `Só leitura: ${arv.motivo}.`),
      el('div', { class: 'cena' }, el('div', { class: 'rolagem' }, palco), detalhe(arv, porId[escolhido])),
    ].filter(Boolean));
  }

  function render(forcar = false) {
    const nova = JSON.stringify([estado, arvoreAberta, selecionado]);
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

  puxar(true).catch(() => {
    app.replaceChildren(el('section', { class: 'aviso-tela' }, el('h1', {}, 'Não consegui carregar'),
      el('button', { class: 'botao', type: 'button', onclick: () => location.reload() }, 'Tentar de novo')));
  });
})();
