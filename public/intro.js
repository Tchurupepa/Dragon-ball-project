// Abertura do site: a esfera do dragão de 4 estrelas surge no escuro, brilha e explode num flash que revela a primeira página.
// A esfera é o vídeo do cristal laranja (public/video/cristal-laranja.mp4); enquanto ele não carrega, ou se falhar, aparece uma esfera desenhada em SVG.
// Aparece só na primeira vez da sessão (sessionStorage). Sem biblioteca. Clicar em qualquer lugar pula para o flash final.
(() => {
  const CHAVE = 'dbz.intro';
  try { if (sessionStorage.getItem(CHAVE)) return; } catch { /* sem sessionStorage: a intro aparece, mas só uma vez por carregamento */ }
  const lembrar = () => { try { sessionStorage.setItem(CHAVE, '1'); } catch { /* ok */ } };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { lembrar(); return; }

  const NS = 'http://www.w3.org/2000/svg';
  const no = (tag, attrs = {}, ...filhos) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); n.append(...filhos); return n; };
  const sv = (tag, attrs = {}, ...filhos) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); n.append(...filhos); return n; };
  const estrela = (cx, cy, r) => { // estrela de 5 pontas
    const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.42 : r; p.push(`${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`); }
    return `M${p.join('L')}Z`;
  };

  // A esfera: gradiente radial laranja, quatro estrelas vermelhas e o reflexo branco no canto de cima
  const esfera = sv('svg', { class: 'intro-bola', viewBox: '0 0 100 100', 'aria-hidden': 'true' },
    sv('defs', {},
      sv('radialGradient', { id: 'intro-grad', cx: '38%', cy: '30%', r: '75%' },
        sv('stop', { offset: '0%', 'stop-color': '#ffe3a0' }), sv('stop', { offset: '28%', 'stop-color': '#ffb23a' }),
        sv('stop', { offset: '70%', 'stop-color': '#f07a10' }), sv('stop', { offset: '100%', 'stop-color': '#a84400' }))),
    sv('circle', { cx: 50, cy: 50, r: 46, fill: 'url(#intro-grad)', stroke: '#7a3300', 'stroke-width': 1.6 }),
    ...[[40, 40], [60, 40], [40, 60], [60, 60]].map(([x, y]) => sv('path', { d: estrela(x, y, 8.2), fill: '#d61a22', stroke: '#8e0c12', 'stroke-width': 0.7, 'stroke-linejoin': 'round' })),
    sv('ellipse', { cx: 33, cy: 24, rx: 15, ry: 7, fill: '#fff', opacity: 0.78, transform: 'rotate(-30 33 24)' }),
    sv('circle', { cx: 24, cy: 41, r: 2.6, fill: '#fff', opacity: 0.6 }));

  // O vídeo: a esfera de 4 estrelas flutuando no espaço. Fundo preto (o CSS usa mix-blend-mode: screen para os raios aparecerem por trás); tocando, esconde a esfera em SVG.
  const video = no('video', { class: 'intro-video', muted: '', loop: '', playsinline: '', preload: 'auto', 'aria-hidden': 'true', tabindex: '-1', src: '/video/cristal-laranja.mp4' });
  video.muted = true;
  video.addEventListener('playing', () => raiz.classList.add('tem-video'), { once: true });
  video.addEventListener('error', () => video.remove());

  const estrelas = Array.from({ length: 70 }, () => {
    const e = no('span', { class: 'intro-estrela' }); const t = 1 + Math.random() * 2.2;
    e.style.left = `${Math.random() * 100}%`; e.style.top = `${Math.random() * 100}%`; e.style.width = e.style.height = `${t}px`;
    e.style.animationDelay = `${Math.random() * 1.6}s`; return e;
  });
  const particulas = Array.from({ length: 26 }, () => {
    const p = no('span', { class: 'intro-particula' }); const t = 2 + Math.random() * 4;
    p.style.left = `${38 + Math.random() * 24}%`; p.style.width = p.style.height = `${t}px`;
    p.style.setProperty('--dx', `${(Math.random() - 0.5) * 120}px`); p.style.animationDuration = `${1.8 + Math.random() * 1.6}s`; p.style.animationDelay = `${Math.random() * 2}s`; return p;
  });
  const flash = no('div', { class: 'intro-flash' });
  const dica = no('p', { class: 'intro-pular' }, 'clique para pular');
  const palco = no('div', { class: 'intro-palco' }, no('div', { class: 'intro-raios' }), no('div', { class: 'intro-aura' }), no('div', { class: 'intro-flutua' }, esfera, video), no('div', { class: 'intro-particulas' }, ...particulas));
  const raiz = no('div', { class: 'intro', role: 'presentation' }, ...estrelas, palco, flash, dica);
  document.documentElement.classList.add('intro-ativa');
  document.documentElement.append(raiz);
  video.play?.().catch(() => { /* sem autoplay: a esfera em SVG continua valendo */ });

  const timers = [];
  const agenda = (ms, fn) => timers.push(setTimeout(fn, ms));
  const fase = (nome) => { raiz.classList.remove('f-esfera', 'f-brilho', 'f-explosao', 'f-saida'); raiz.classList.add(nome); };
  let acabou = false, explodiu = false;
  const terminar = () => {
    if (acabou) return; acabou = true; timers.forEach(clearTimeout);
    document.removeEventListener('keydown', teclas, true); raiz.removeEventListener('pointerdown', pular);
    raiz.remove(); document.documentElement.classList.remove('intro-ativa'); lembrar();
  };
  const explosao = (rapido) => { // o brilho cresce até o flash branco cobrir a tela, que então se desfaz e revela a página
    if (explodiu) return; explodiu = true; timers.forEach(clearTimeout); timers.length = 0;
    raiz.classList.toggle('rapido', rapido); fase('f-explosao');
    agenda(rapido ? 320 : 500, () => { fase('f-saida'); agenda(rapido ? 350 : 500, terminar); });
  };
  const pular = () => { if (!explodiu) explosao(true); };
  const teclas = (e) => { // enquanto a intro está na tela a página de trás não recebe teclado; Enter, espaço ou Esc pulam
    e.preventDefault(); e.stopPropagation(); if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') pular();
  };
  raiz.addEventListener('pointerdown', pular);
  document.addEventListener('keydown', teclas, true);

  // Linha do tempo: escuro (0–0,5 s) → a esfera nasce (0,5–1,5 s) → brilho, aura, raios e partículas (1,5–2,5 s) → explosão (2,5–3 s) → o flash se desfaz (3–3,5 s)
  agenda(500, () => fase('f-esfera'));
  agenda(1500, () => fase('f-brilho'));
  agenda(2500, () => explosao(false));
  agenda(7000, terminar); // rede de segurança: a intro nunca fica presa na tela
})();