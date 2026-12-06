/*
 * Better Sinef — monta uma interface nova em volta do SINEF.
 *
 * Princípio: nada é reimplementado. Os elementos originais (forms, selects,
 * botões, links javascript:) são MOVIDOS para dentro do layout novo, então
 * continuam com os mesmos handlers e o servidor nem percebe a diferença.
 * A página antiga fica escondida em .bs-legacy (não é apagada, porque os
 * scripts do SINEF ainda procuram elementos lá dentro).
 *
 * Elementos criados pela extensão usam classes "bs-*".
 * Elementos originais marcados pela extensão usam atributos data-bs*.
 */
(() => {
  'use strict';

  if (window.top !== window) return;
  const H = document.documentElement;
  if (H.dataset.bsInit || document.getElementById('bs-app')) return;
  H.dataset.bsInit = '1';
  const OFF_KEY = 'bs-off';
  const THEME_KEY = 'bs-theme';

  // ---------- tema (auto → claro → escuro) ----------
  const THEMES = [
    { id: '', label: 'Tema: automático (segue o sistema)' },
    { id: 'light', label: 'Tema: claro' },
    { id: 'dark', label: 'Tema: escuro' },
  ];
  const getTheme = () => THEMES.find((t) => t.id === (localStorage.getItem(THEME_KEY) || '')) || THEMES[0];
  const darkMQ = matchMedia('(prefers-color-scheme: dark)');
  const authSmMQ = matchMedia('(max-width: 860px)');
  const syncThemeColor = () => {
    const tc = document.querySelector('meta[name="theme-color"][data-bs-meta]');
    if (!tc) return;
    const id = H.dataset.bsTheme;
    const dark = id === 'dark' || (!id && darkMQ.matches);
    if (document.querySelector('.bs-auth')) {
      tc.content = authSmMQ.matches ? '#002746' : (dark ? '#0B141C' : '#F5F8FA');
      return;
    }
    tc.content = dark ? '#111D28' : '#FFFFFF';
  };
  const clearMeta = () => document.querySelectorAll('[data-bs-meta]').forEach((n) => n.remove());
  const applyTheme = (t) => {
    if (t.id) { H.dataset.bsTheme = t.id; localStorage.setItem(THEME_KEY, t.id); }
    else { delete H.dataset.bsTheme; localStorage.removeItem(THEME_KEY); }
    syncThemeColor();
  };
  darkMQ.addEventListener('change', syncThemeColor);
  authSmMQ.addEventListener('change', syncThemeColor);

  // ---------- utilidades ----------
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const txt = (n) => (n ? n.textContent : '').replace(/\s+/g, ' ').trim();
  const norm = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const num = (s) => {
    const v = parseFloat(String(s).replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(v) ? v : null;
  };
  const fmt = (v) => (v == null ? '–' : v.toLocaleString('pt-BR', { maximumFractionDigits: 2 }));

  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat(Infinity)) if (k != null && k !== false) e.append(k);
    return e;
  }

  const SMALL_WORDS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'na', 'no', 'a', 'o', 'para', 'por']);
  const titleCase = (s) =>
    s.toLowerCase().split(' ').map((w, i) =>
      i && SMALL_WORDS.has(w) ? w : w.replace(/\p{L}/u, (c) => c.toUpperCase())
    ).join(' ').replace(/\((\p{L})/gu, (m, c) => '(' + c.toUpperCase());

  const decodeHtml = (s) => (s ? txt(new DOMParser().parseFromString(s, 'text/html').body) : '');

  const samePath = (url) => {
    try {
      const u = new URL(url, location.href);
      return u.pathname === location.pathname;
    } catch { return false; }
  };

  // ---------- leitura do menu (var G0 = [...] do JSCookMenu) ----------
  function parseMenu() {
    // O nome da variável muda a cada página (G0, C0, R0...): descobre pelo cmDraw('id', VAR, ...).
    const scripts = $$('script:not([src])').map((s) => s.textContent);
    const draw = scripts.map((t) => /cmDraw\s*\(\s*['"][^'"]*['"]\s*,\s*([\w$]+)/.exec(t)).find(Boolean);
    const name = draw ? draw[1] : 'G0';
    const decl = new RegExp('var\\s+' + name.replace(/\$/g, '\\$') + '\\s*=');
    const src = scripts.find((t) => decl.test(t));
    if (!src) return [];
    let i = src.indexOf('[', src.search(decl));
    const ws = () => {
      while (i < src.length) {
        if (/\s/.test(src[i])) i++;
        else if (src.startsWith('//', i)) { const j = src.indexOf('\n', i); i = j < 0 ? src.length : j; }
        else if (src.startsWith('/*', i)) { const j = src.indexOf('*/', i); i = j < 0 ? src.length : j + 2; }
        else break;
      }
    };
    const val = () => {
      ws();
      if (i >= src.length) throw new Error('menu: fim inesperado');
      const c = src[i];
      if (c === '[') {
        i++;
        const arr = [];
        ws();
        while (src[i] !== ']') {
          arr.push(val());
          ws();
          if (src[i] === ',') { i++; ws(); }
          if (i >= src.length) throw new Error('menu: array sem fim');
        }
        i++;
        return arr;
      }
      if (c === "'" || c === '"') {
        i++;
        let s = '';
        while (src[i] !== c) {
          if (i >= src.length) throw new Error('menu: string sem fim');
          if (src[i] === '\\') i++;
          s += src[i++];
        }
        i++;
        return s;
      }
      const m = /^[\w$.]+/.exec(src.slice(i, i + 64)); // _cmSplit, null, números...
      i += m ? m[0].length : 1;
      return null;
    };
    const conv = (a) => ({
      label: decodeHtml(a[1]),
      url: a[2] || '',
      target: a[3] || '',
      children: a.slice(5).filter(Array.isArray).map(conv).filter((c) => c.label),
    });
    try {
      return val().filter(Array.isArray).map(conv).filter((c) => c.label);
    } catch (e) {
      console.warn('[Better Sinef] não consegui ler o menu', e);
      return [];
    }
  }

  // ---------- usuário ----------
  function findUser() {
    let name = '';
    const m = /OL[\u00C1A],\s+([A-Z\u00C0-\u00DD][A-Z\u00C0-\u00DD ]+[A-Z\u00C0-\u00DD])/.exec(document.body.textContent);
    if (m) name = m[1];
    if (!name) {
      const f = $('table.listagem > tbody > tr:first-child font');
      if (f) name = txt(f);
    }
    if (name) localStorage.setItem('bs-user', name);
    else name = localStorage.getItem('bs-user') || '';
    return titleCase(name.trim());
  }

  // ---------- ícones (Lucide, ver icons.js) ----------
  const ICON_CACHE = new Map();
  const SVG_PARSER = new DOMParser();
  const icon = (name, cls) => {
    const key = Object.hasOwn(BS_ICONS, name) ? name : 'link';
    let base = ICON_CACHE.get(key);
    if (!base) {
      base = document.importNode(SVG_PARSER.parseFromString(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
        'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + BS_ICONS[key] + '</svg>',
        'image/svg+xml').documentElement, true);
      ICON_CACHE.set(key, base);
    }
    const svg = base.cloneNode(true);
    svg.setAttribute('class', 'bs-i' + (cls ? ' ' + cls : ''));
    return svg;
  };

  // Ícone de cada tela, por palavra-chave do nome.
  const SCREEN_ICONS = [
    [/^principal$|^inicio$/, 'house'],
    [/apoio academ/, 'graduation-cap'],
    [/didatic/, 'book-open'],
    [/portaria|resoluc|norma/, 'scale'],
    [/boleto|quitac|mensalid/, 'credit-card'],
    [/financ|cheque|imposto|taxa/, 'wallet'],
    [/prova/, 'clipboard-list'],
    [/nota|falta|frequenc/, 'chart-column'],
    [/historic/, 'history'],
    [/horario atual|horario$/, 'clock'],
    [/professor/, 'presentation'],
    [/cronograma|data/, 'calendar-days'],
    [/plano de ensino|pedagog/, 'notebook-text'],
    [/oferta|emprego|estagio/, 'briefcase'],
    [/material/, 'library'],
    [/aviso/, 'megaphone'],
    [/entrega|trabalho/, 'upload'],
    [/inscric|evento|certificado/, 'ticket'],
    [/curriculo/, 'user'],
    [/requerimento/, 'file-text'],
    [/documento|diploma|declarac|contrato|procurac/, 'folder'],
    [/rematricula|matricula/, 'refresh-cw'],
    [/avaliac/, 'star'],
    [/monitoria/, 'users'],
    [/livro|biblioteca/, 'book-marked'],
  ];
  const iconNameFor = (label) => {
    const n = norm(label);
    for (const [re, ic] of SCREEN_ICONS) if (re.test(n)) return ic;
    return 'link';
  };

  // ---------- botão de tema (auto → claro → escuro) ----------
  function themeButton(cls) {
    const ICON = { '': 'sun-moon', light: 'sun', dark: 'moon' };
    const NAME = { '': 'Automático', light: 'Claro', dark: 'Escuro' };
    const b = el('button', { class: cls, type: 'button' });
    const paint = () => {
      const t = getTheme();
      b.replaceChildren(icon(ICON[t.id]), el('span', {}, NAME[t.id]));
      b.title = t.label + ' (clique para trocar)';
    };
    b.addEventListener('click', () => { applyTheme(THEMES[(THEMES.indexOf(getTheme()) + 1) % THEMES.length]); paint(); });
    window.addEventListener('pageshow', (e) => { if (e.persisted) paint(); });
    paint();
    return b;
  }

  // ---------- botão para voltar à UI nova quando desligada ----------
  function addReenableButton() {
    document.body.append(el('button', {
      style: 'position:fixed;right:14px;bottom:14px;z-index:99999;padding:10px 18px;border-radius:999px;border:0;' +
        'background:#00629E;color:#fff;font:600 13px system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.25);cursor:pointer',
      onclick() { localStorage.removeItem(OFF_KEY); location.href = location.href; },
    }, 'Usar o Better Sinef'));
  }

  // =====================================================================
  //  SHELL: cabeçalho em duas faixas (como o site da FUMEC) + busca (Ctrl+K)
  // =====================================================================
  function buildShell(ctx) {
    const { menu, modules, user } = ctx;
    const containsCurrent = (it) => (it.url && samePath(it.url)) || it.children.some(containsCurrent);
    const label = (it) => (/^principal$/i.test(it.label) ? 'Início' : it.label);
    const link = (it, cls) => el('a', {
      href: it.url, target: it.target || null,
      class: [cls, samePath(it.url) ? 'bs-current' : null].filter(Boolean).join(' ') || null,
    }, label(it));

    // --- lista de telas (todas as folhas, com o caminho) para a busca ---
    const flat = [];
    const walk = (items, trail) => items.forEach((it) => {
      if (it.children.length) walk(it.children, [...trail, label(it)]);
      else if (it.url) flat.push({ ...it, label: label(it), trail: trail.join(' › '), key: norm(trail.join(' ') + ' ' + it.label) });
    });
    walk(menu, []);

    // --- conteúdo de um painel de categoria: itens soltos + subgrupos com título ---
    const panelBody = (it) => {
      const loose = it.children.filter((c) => !c.children.length && c.url);
      const groups = it.children.filter((c) => c.children.length);
      return [
        loose.length ? el('ul', { class: 'bs-panel-list' }, loose.map((c) => el('li', {}, link(c)))) : null,
        ...groups.map((g) => el('div', { class: 'bs-panel-group' },
          el('h4', {}, g.label),
          el('ul', { class: 'bs-panel-list' }, g.children.filter((c) => c.url).map((c) => el('li', {}, link(c)))))),
      ];
    };

    // --- navegação principal (desktop) ---
    let openItem = null;
    let closeTimer = 0;
    const closeAll = () => {
      if (openItem) {
        openItem.classList.remove('bs-open');
        $('button', openItem).setAttribute('aria-expanded', 'false');
        const panel = $('.bs-panel', openItem);
        if (panel) panel.style.removeProperty('--bs-panel-x');
      }
      openItem = null;
    };
    const open = (li) => {
      clearTimeout(closeTimer);
      if (openItem === li) return;
      closeAll();
      openItem = li;
      li.classList.add('bs-open');
      $('button', li).setAttribute('aria-expanded', 'true');
      const panel = $('.bs-panel', li);
      if (panel) {
        panel.style.setProperty('--bs-panel-x', '0px');
        const r = panel.getBoundingClientRect();
        const pad = 16;
        if (r.right > innerWidth - pad) {
          const shift = Math.max(-(r.left - pad), innerWidth - pad - r.right);
          panel.style.setProperty('--bs-panel-x', `${Math.round(shift)}px`);
        }
      }
    };
    const fine = matchMedia('(hover: hover) and (pointer: fine)');

    const nav = el('nav', { class: 'bs-nav', 'aria-label': 'Menu do SINEF' }, el('ul', {}, menu.map((it) => {
      if (!it.children.length) {
        return it.url ? el('li', { class: containsCurrent(it) ? 'bs-on' : null }, link(it, 'bs-nav-link')) : null;
      }
      const big = it.children.length + it.children.reduce((n, c) => n + c.children.length, 0) > 10;
      const li = el('li', { class: containsCurrent(it) ? 'bs-on' : null },
        el('button', {
          class: 'bs-nav-link', 'aria-expanded': 'false', 'aria-haspopup': 'true',
          onclick(e) { e.stopPropagation(); if (openItem === li) closeAll(); else open(li); },
        }, it.label, icon('chevron-down', 'bs-caret')),
        el('div', { class: 'bs-panel' + (big ? ' bs-panel-wide' : '') },
          el('div', { class: 'bs-panel-head' }, icon(iconNameFor(it.label)), it.label),
          el('div', { class: 'bs-panel-cols' }, panelBody(it))));
      li.addEventListener('mouseenter', () => { if (fine.matches) open(li); });
      li.addEventListener('mouseleave', () => { if (fine.matches) closeTimer = setTimeout(closeAll, 180); });
      return li;
    })));
    // pointerdown funciona no iPadOS/iOS Safari onde click em áreas vazias não borbulha até document.
    document.addEventListener('pointerdown', (e) => { if (openItem && !openItem.contains(e.target)) closeAll(); });
    window.addEventListener('resize', closeAll);

    // --- gaveta (celular): mesma árvore em acordeão ---
    const drawerTree = el('div', { class: 'bs-drawer-tree' }, menu.map((it) => {
      if (!it.children.length) {
        if (!it.url) return null;
        const a = link(it, 'bs-drawer-link');
        a.prepend(icon(iconNameFor(it.label)));
        return a;
      }
      const d = el('details', {}, el('summary', {}, icon(iconNameFor(it.label)), it.label, icon('chevron-down', 'bs-caret')),
        el('div', { class: 'bs-drawer-body' }, panelBody(it)));
      if (containsCurrent(it)) d.open = true;
      return d;
    }));
    const moduleLinks = (cls) => el('nav', { class: cls }, modules.filter((m) => !/sair/i.test(m.label)).map((m) =>
      el('a', { href: m.href, class: m.selected ? 'bs-on' : null }, m.label)));
    const logout = modules.find((m) => /sair/i.test(m.label));
    let drawerFocus = null;
    const toggleDrawer = (force) => {
      const wasOpen = H.classList.contains('bs-drawer-open');
      const isOpen = H.classList.toggle('bs-drawer-open', force);
      if (!wasOpen && isOpen) drawerFocus = document.activeElement;
      else if (wasOpen && !isOpen) {
        if (drawerFocus?.isConnected && typeof drawerFocus.focus === 'function') drawerFocus.focus();
        drawerFocus = null;
      }
    };
    const drawer = el('aside', { class: 'bs-drawer', 'aria-label': 'Menu' },
      el('div', { class: 'bs-drawer-top' },
        el('span', { class: 'bs-brand' }, el('b', {}, 'better'), 'sinef'),
        el('button', { class: 'bs-iconbtn', 'aria-label': 'Fechar menu', onclick: () => toggleDrawer(false) }, icon('x'))),
      moduleLinks('bs-drawer-modules'),
      drawerTree);

    // --- busca (paleta de comandos) ---
    let active = 0;
    let shown = [];
    const input = el('input', { class: 'bs-palette-input', type: 'search', placeholder: 'Buscar tela do SINEF…', autocomplete: 'off', spellcheck: 'false' });
    const list = el('ul', { class: 'bs-palette-list', role: 'listbox' });
    const palette = el('div', { class: 'bs-palette', hidden: true, onclick(e) { if (e.target === palette) closePalette(); } },
      el('div', { class: 'bs-palette-box', role: 'dialog', 'aria-label': 'Buscar tela' },
        el('div', { class: 'bs-palette-field' }, icon('search'), input, el('kbd', {}, 'Esc')),
        list));
    const setActive = (idx, scroll = true) => {
      if (!shown.length) { active = 0; return; }
      active = Math.max(0, Math.min(idx, shown.length - 1));
      Array.from(list.children).forEach((li, i) => {
        const on = i === active;
        li.setAttribute('aria-selected', String(on));
        const a = li.firstElementChild;
        if (a) a.classList.toggle('bs-active', on);
      });
      if (scroll) {
        const a = list.querySelector('.bs-active');
        if (a) a.scrollIntoView({ block: 'nearest' });
      }
    };
    const render = () => {
      const words = norm(input.value).trim().split(/\s+/).filter(Boolean);
      shown = flat.filter((f) => words.every((w) => f.key.includes(w)));
      active = Math.min(active, Math.max(0, shown.length - 1));
      list.replaceChildren(...(shown.length ? shown.map((f, i) => el('li', { role: 'option', 'aria-selected': String(i === active) },
        el('a', {
          href: f.url, target: f.target || null, class: i === active ? 'bs-active' : null,
          onmousemove() { if (fine.matches && active !== i) setActive(i, false); },
        }, el('span', { class: 'bs-palette-ico' }, icon(iconNameFor(f.label))),
        el('span', { class: 'bs-palette-text' }, el('span', {}, f.label), f.trail ? el('small', {}, f.trail) : null)))) :
        [el('li', { class: 'bs-palette-empty' }, 'Nenhuma tela encontrada')]));
      const a = list.querySelector('.bs-active');
      if (a) a.scrollIntoView({ block: 'nearest' });
    };
    input.addEventListener('input', () => { active = 0; render(); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
      else if (e.key === 'Enter') { const a = list.querySelector('.bs-active'); if (a) a.click(); }
      else if (e.key === 'Escape') closePalette();
    });
    let paletteFocus = null;
    function openPalette() {
      paletteFocus = document.activeElement;
      closeAll(); toggleDrawer(false);
      palette.hidden = false; H.classList.add('bs-palette-open');
      input.value = ''; active = 0; render(); input.focus();
    }
    function closePalette() {
      if (palette.hidden) return;
      palette.hidden = true; H.classList.remove('bs-palette-open');
      if (paletteFocus?.isConnected && typeof paletteFocus.focus === 'function') paletteFocus.focus();
      paletteFocus = null;
    }
    window.addEventListener('pageshow', (e) => { if (e.persisted) { closeAll(); toggleDrawer(false); closePalette(); } });

    document.addEventListener('keydown', (e) => {
      const typing = /^(input|textarea|select)$/i.test(e.target.tagName) || e.target.isContentEditable;
      if ((e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) {
        e.preventDefault();
        if (palette.hidden) openPalette(); else closePalette();
      } else if (e.key === 'Escape') { closeAll(); toggleDrawer(false); }
    });

    const themeBtn = themeButton('bs-strip-btn');

    const initials = user ? user.split(' ').filter((w) => w.length > 2).slice(0, 2).map((w) => w[0]).join('') : '?';

    const header = el('header', { class: 'bs-header' },
      el('div', { class: 'bs-strip' }, el('div', { class: 'bs-wrap' },
        moduleLinks('bs-strip-modules'),
        el('div', { class: 'bs-spacer' }),
        themeBtn,
        el('button', {
          class: 'bs-strip-btn bs-hide-sm', title: 'Voltar para a interface antiga do SINEF',
          onclick() { localStorage.setItem(OFF_KEY, '1'); location.href = location.href; },
        }, 'UI antiga'),
        el('span', { class: 'bs-user', title: user }, el('span', { class: 'bs-avatar' }, initials),
          el('span', { class: 'bs-hide-sm' }, user.split(' ')[0] || '')),
        logout ? el('a', { class: 'bs-strip-btn', href: logout.href }, icon('log-out'), el('span', { class: 'bs-hide-sm' }, 'Sair')) : null)),
      el('div', { class: 'bs-navbar' }, el('div', { class: 'bs-wrap' },
        el('button', { class: 'bs-iconbtn bs-burger', 'aria-label': 'Abrir menu', onclick: () => toggleDrawer(true) }, icon('menu')),
        el('a', { class: 'bs-brand', href: '/sinef/aluno/index.html' }, el('b', {}, 'better'), 'sinef'),
        nav,
        el('div', { class: 'bs-spacer' }),
        el('button', { class: 'bs-searchbtn', onclick: openPalette, 'aria-label': 'Buscar tela' },
          icon('search'), el('span', {}, 'Buscar'), el('kbd', {}, /Mac/i.test(navigator.userAgentData?.platform || navigator.userAgent) ? '\u2318K' : 'Ctrl K')))));

    const main = el('main', { class: 'bs-main', id: 'bs-main' });
    const app = el('div', { id: 'bs-app' },
      header,
      main,
      drawer,
      el('div', { class: 'bs-scrim', onclick: () => toggleDrawer(false) }),
      palette);

    return { app, main };
  }

  // =====================================================================
  //  MELHORIAS GENÉRICAS (valem para todas as telas do framework)
  // =====================================================================
  function enhance(root) {
    // Linha cinza com o nome do aluno e barra de título: o shell já mostra isso.
    $$('table.listagem > tbody > tr', root).forEach((tr) => {
      const st = tr.cells[0] && tr.cells[0].getAttribute('style') || '';
      if (/menubar\.gif/.test(st)) tr.dataset.bsHide = '';
    });
    const titles = $$('td.barraTituloListagem', root).filter((td) => !td.closest('#divhelp'));
    if (titles[0]) titles[0].closest('tr').dataset.bsHide = '';

    // Tabelas de layout viram blocos; tabelas de dados ganham rolagem horizontal.
    $$('table', root).forEach((t) => {
      if (t.closest('.bs-keep')) return;
      const ownRows = Array.from(t.rows);
      const isData = t.classList.contains('dataGrid') ||
        ownRows.some((r) => r.classList.contains('listagemHeader') || r.querySelector(':scope > th'));
      if (isData) {
        if (!t.parentElement.classList.contains('bs-scroll')) {
          const w = el('div', { class: 'bs-scroll' });
          t.before(w);
          w.append(t);
        }
      } else {
        t.dataset.bs = 'flat';
      }
    });

    // Linhas "rótulo + campo" viram linhas de formulário de verdade.
    $$('label[for]', root).forEach((l) => {
      const tr = l.closest('tr');
      if (!tr) return;
      // Vários rótulos na mesma linha (ex.: Data Inicial / Data Final) → linha corrida.
      if ($$('label[for]', tr).length > 1) { tr.dataset.bs = 'multi'; return; }
      tr.dataset.bs = 'row';
      const req = $('.requiredMark', tr);
      if (req && !l.contains(req)) l.append(req); // asterisco junto do rótulo
    });

    // Grids de listagem: rótulos para o modo cartão no celular + estado vazio.
    $$('table.dataGrid', root).forEach((t) => {
      const head = t.tHead ? t.tHead.rows[0] : null;
      const labels = head ? Array.from(head.cells).map(txt) : [];
      const body = t.tBodies[0];
      if (body) Array.from(body.rows).forEach((tr) => Array.from(tr.cells).forEach((td, i) => {
        if (labels[i]) td.dataset.label = labels[i];
      }));
      if (!body || !body.rows.length) {
        (t.closest('.bs-scroll') || t).after(el('div', { class: 'bs-empty' }, 'Nenhum registro encontrado.'));
      }
    });

    // Avisos inúteis do servidor ("só Firefox e IE são homologados"...).
    $$('.messageblock li', root).forEach((li) => {
      if (/homologad|Internet Explorer/i.test(txt(li))) li.dataset.bsHide = '';
    });
    $$('.messageblock', root).forEach((mb) => {
      if (mb.querySelector('li') && !$$('li', mb).some((li) => !li.hasAttribute('data-bs-hide'))) mb.dataset.bsHide = '';
    });

    // Botões de ação da listagem (ex.: "Novo Requerimento") ficam em destaque.
    $$('.barraAcaoListagem button', root).forEach((b) => (b.dataset.bs = 'primary'));
  }

  // =====================================================================
  //  PÁGINA INICIAL (aluno e avaliação institucional)
  // =====================================================================
  const SERVICES = [
    [/acessaAVA.*tipoposgraduacao=false/, 'AVA Graduação'],
    [/acessaAVA.*tipoposgraduacao=true/, 'AVA Pós-graduação'],
    [/repositorio/, 'Repositório Institucional'],
    [/Workalove/i, 'Workalove · Carreiras'],
    [/MinhaBiblioteca/i, 'Minha Biblioteca'],
    [/CAPES/i, 'Portal CAPES'],
    [/Gedweb/i, 'GEDWeb · Normas'],
    [/Microsoft|dsp-logo/i, 'Microsoft Store'],
    [/outlook/i, 'Webmail'],
  ];

  // Aviso da Avaliação Institucional → banner compacto no topo da home.
  // Texto original: "Atenção: está disponível: Avaliação Institucional 2026!"
  // + um <li> por vínculo: "Para responder como Aluno na FACE clique aqui!".
  function buildSurveyBanner(td, sel) {
    const m = /dispon[ií]vel:\s*([^!\n]+)/i.exec(txt(td));
    const title = m ? m[1].trim() : 'Avaliação Institucional';
    let options = $$('li', td).map((li) => ({
      who: txt(li).replace(/clique aqui!?/i, '').replace(/^para responder como\s*/i, '').trim(),
      href: (li.querySelector(sel) || {}).href,
    })).filter((o) => o.href);
    if (!options.length) {
      const links = $$(sel, td);
      const a = links.find((l) => /codigoclienteparticipacaoai=\d/.test(l.href)) || links[0];
      if (!a) return null;
      options = [{ who: '', href: a.href }];
    }
    const poster = $$('img', td).find((i) => !/bot_aviso/.test(i.src));
    const node = el('section', { class: 'bs-banner', 'data-bsui': '' },
      poster ? el('img', { class: 'bs-banner-img', src: poster.src, alt: '' }) : null,
      el('div', { class: 'bs-banner-text' },
        el('span', { class: 'bs-banner-kicker' }, icon('star'), 'Sua opinião conta'),
        el('h2', {}, `${title} está disponível`),
        options.length === 1 && options[0].who ? el('p', {}, `Responda como ${options[0].who}.`) : null),
      el('div', { class: 'bs-banner-actions' }, options.map((o) =>
        el('a', { class: 'bs-btn bs-btn-light', href: o.href, target: '_blank', rel: 'noopener' },
          options.length > 1 && o.who ? `Responder como ${o.who}` : 'Responder agora', icon('external-link')))));
    return { node, href: options[0].href };
  }

  function buildHome(main, ctx) {
    const g = $('.divgeral');
    const first = ctx.user.split(' ')[0];

    // Saudação
    let today = '';
    const tw = document.createTreeWalker(g, NodeFilter.SHOW_TEXT);
    while (tw.nextNode()) if (/Hoje é/.test(tw.currentNode.nodeValue)) { today = tw.currentNode.nodeValue.trim(); break; }
    main.querySelector('.bs-pagehead h1').textContent = first ? `Olá, ${first}` : 'Início';
    if (today) main.querySelector('.bs-pagehead').append(el('p', { class: 'bs-sub' }, today));

    // Acesso rápido (links normais: dá pra recriar)
    const quick = $$('.apoio a.documentolink', g);
    if (quick.length) {
      main.append(el('section', { class: 'bs-section' },
        el('h2', {}, 'Acesso rápido'),
        el('div', { class: 'bs-tiles', 'data-bsui': '' }, quick.map((a) =>
          el('a', { class: 'bs-tile', href: a.href, target: a.target || null },
            el('span', { class: 'bs-tile-ico' }, icon(iconNameFor(txt(a)))),
            el('span', {}, txt(a)))))));
    }

    // Avisos (sem as relíquias do ENADE 2010). O SINEF põe vários avisos numa
    // tabela só, um por <td class="textoaviso">: cada um vira um cartão.
    const SURVEY = 'a[href*="Avaliacaoinstitucional"]';
    const avisoCells = $$('table.caixaaviso', g)
      .filter((t) => !/\b2010\b/.test(txt(t)))
      .flatMap((t) => { const tds = $$('td.textoaviso', t); return tds.length ? tds : [t]; });
    const surveyCell = avisoCells.find((td) => td.querySelector(SURVEY));
    if (surveyCell) {
      const banner = buildSurveyBanner(surveyCell, SURVEY);
      if (banner) { ctx.surveyHref = banner.href; main.querySelector('.bs-pagehead').after(banner.node); }
    }
    const rest = avisoCells.filter((td) => td !== surveyCell && txt(td));
    if (rest.length) {
      const box = el('div', { class: 'bs-avisos' });
      rest.forEach((td) => box.append(el('div', { class: 'bs-card bs-aviso' }, Array.from(td.childNodes))));
      $$('a.documentolink', box).forEach((a) => a.prepend(icon('paperclip')));
      main.append(el('section', { class: 'bs-section' }, el('h2', {}, 'Avisos'), box));
    }

    // Serviços externos (alguns usam javascript:/onclick → movemos o elemento original)
    const services = $$('.apoio a', g).filter((a) => !a.classList.contains('documentolink') && a.querySelector('img'));
    if (services.length) {
      const grid = el('div', { class: 'bs-services' });
      services.forEach((a) => {
        const img = $('img', a);
        const key = (a.getAttribute('href') || '') + ' ' + (a.getAttribute('onclick') || '') + ' ' + (img.getAttribute('src') || '');
        const hit = SERVICES.find(([re]) => re.test(key));
        const label = hit ? hit[1] : (img.title || a.title || '').split(/ - |\.{2,}/)[0];
        a.classList.add('bs-service');
        a.title = img.title || a.title || label;
        img.removeAttribute('title');
        a.append(el('span', { class: 'bs-service-label' }, label));
        grid.append(a);
      });
      main.append(el('section', { class: 'bs-section' }, el('h2', {}, 'Serviços'), grid));
    }

    // Conta (alterar senha/e-mail: mantém os elementos e funções originais)
    const acct = [
      ...$$('a.acaoinicio', g),
      ...['alterarSenha', 'alterarEmail'].map((id) => document.getElementById(id)),
      ...$$('[id^="forcarNovaSenhaEmailCorp"]'),
    ].filter(Boolean);
    if (acct.length) {
      main.append(el('section', { class: 'bs-section' }, el('h2', {}, 'Minha conta'),
        el('div', { class: 'bs-card bs-account' }, acct)));
      $$('a.acaoinicio', main).forEach((a) => a.prepend(icon('key-round')));
    }

    // Rodapé com as informações do sistema
    const info = $$('div.data', g).map(txt).filter((t) => t && !/Hoje é/.test(t));
    if (info.length) main.append(el('footer', { class: 'bs-foot' }, info.join(' · ')));
  }

  // =====================================================================
  //  NOTAS E FALTAS
  // =====================================================================
  const MONTHS = ['Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

  function enhanceNotas(main) {
    const tables = [...new Set($$('tr.listagemHeader', main)
      .filter((tr) => /^Disciplina/.test(txt(tr.cells[0])))
      .map((tr) => tr.closest('table')))];
    if (!tables.length) return;

    let noteLabels = [];
    const items = [];
    for (const tr of tables.flatMap((t) => Array.from(t.rows))) {
      if (tr.cells.length < 6) continue;
      if (tr.classList.contains('listagemHeader')) {
        const nt = $('table', tr.cells[4]);
        noteLabels = nt && nt.rows[1] ? Array.from(nt.rows[1].cells).map(txt) : [];
        continue;
      }
      if (!/listagemBody/.test(tr.className)) continue;
      const fr = $('tr', tr.cells[3]);
      const nr = $('tr', tr.cells[4]);
      const fcells = fr ? Array.from(fr.cells) : [];
      const ncells = nr ? Array.from(nr.cells) : [];
      const n = fcells.length;
      items.push({
        name: titleCase(txt(tr.cells[0])),
        ch: txt(tr.cells[1]),
        turma: txt(tr.cells[2]),
        max: n >= 2 ? num(txt(fcells[n - 2])) : null,
        faltas: n >= 1 ? num(txt(fcells[n - 1])) : null,
        months: fcells.slice(0, Math.max(0, n - 2)).map((c, i) => ({ m: MONTHS[i] || '', v: txt(c) })).filter((x) => x.v !== ''),
        grades: ncells.slice(0, -1).map((c, i) => ({ label: noteLabels[i] || `Nota ${i + 1}`, value: txt(c), link: $('a', c) }))
          .filter((x) => x.value !== ''),
        total: ncells.length ? num(txt(ncells[ncells.length - 1])) : null,
        situacao: txt(tr.cells[5]),
      });
    }
    if (!items.length) return;

    const risk = (it) => (it.max ? it.faltas / it.max : 0);
    const level = (r) => (r >= 1 ? 'bad' : r >= 0.75 ? 'warn' : 'ok');
    const stLevel = (s) => (/reprov/.test(norm(s)) ? 'bad' : /aprov/.test(norm(s)) ? 'ok' : 'info');

    const cards = items.map((it) => {
      const r = risk(it);
      const pct = Math.max(0, Math.min(100, it.total || 0));
      return el('article', { class: 'bs-card bs-disc' },
        el('header', { class: 'bs-disc-head' },
          el('h3', {}, it.name),
          el('span', { class: `bs-badge bs-${stLevel(it.situacao)}` }, it.situacao || '—')),
        el('div', { class: 'bs-meta' }, [it.turma && `Turma ${it.turma}`, it.ch && `${it.ch}h`].filter(Boolean).join(' · ')),
        el('div', { class: 'bs-stats' },
          el('div', { class: 'bs-stat' },
            el('div', { class: 'bs-stat-top' }, el('span', {}, 'Pontos'), el('b', {}, fmt(it.total), el('small', {}, ' /100'))),
            el('div', { class: 'bs-bar' }, el('i', { style: `width:${pct}%` }))),
          el('div', { class: `bs-stat bs-${level(r)}` },
            el('div', { class: 'bs-stat-top' }, el('span', {}, 'Faltas'),
              el('b', {}, fmt(it.faltas), el('small', {}, it.max != null ? ` /${fmt(it.max)}` : ''))),
            el('div', { class: 'bs-bar' }, el('i', { style: `width:${Math.min(100, r * 100)}%` })))),
        it.grades.length
          ? el('ul', { class: 'bs-grades' }, it.grades.map((g) => el('li', {},
            el('span', {}, g.label),
            g.link ? Object.assign(g.link.cloneNode(true), { title: 'Ver detalhe da nota' }) : el('b', {}, g.value))))
          : el('p', { class: 'bs-muted' }, 'Nenhuma nota lançada ainda.'),
        it.months.length
          ? el('details', { class: 'bs-months' }, el('summary', {}, 'Faltas por mês'),
            el('div', {}, it.months.map((m) => el('span', {}, `${m.m} `, el('b', {}, m.v)))))
          : null,
      );
    });

    const atRisk = items.filter((it) => risk(it) >= 0.75);
    const summary = el('div', { class: 'bs-chips' },
      el('span', { class: 'bs-chip' }, `${items.length} disciplinas`),
      el('span', { class: 'bs-chip' }, `${items.reduce((s, it) => s + (it.faltas || 0), 0)} faltas no total`),
      atRisk.length ? el('span', { class: 'bs-chip bs-warn' }, icon('triangle-alert'), `${atRisk.length} perto do limite de faltas`) : null,
    );

    const boxes = tables.map((t) => t.closest('.bs-scroll') || t);
    boxes.forEach((b) => (b.dataset.bsHide = ''));
    const toggle = el('button', {
      class: 'bs-ghost bs-small',
      onclick() {
        const hidden = boxes[0].hasAttribute('data-bs-hide');
        boxes.forEach((b) => { if (hidden) b.removeAttribute('data-bs-hide'); else b.dataset.bsHide = ''; });
        toggle.textContent = hidden ? 'Esconder tabela original' : 'Ver tabela original';
      },
    }, 'Ver tabela original');

    // Os cartões vão logo depois da caixa de filtros (a tabela original fica dentro dela).
    const filtro = boxes[0].closest('table.janelaFiltro');
    const anchor = filtro || boxes[0];
    anchor[filtro ? 'after' : 'before'](el('div', { class: 'bs-notas', 'data-bsui': '' },
      el('div', { class: 'bs-notas-bar' }, summary, toggle),
      el('div', { class: 'bs-cards' }, cards)));
  }

  // =====================================================================
  //  POPUP DE CAMPANHA (#popup: Avaliação Institucional etc.)
  //  O original é uma imagem fixa com um GIF de "fechar" que aparece em toda
  //  visita à página inicial. Aqui vira um modal decente, que não insiste:
  //  depois de fechado (ou respondido), só volta numa nova sessão do navegador.
  // =====================================================================
  function portPopup(app, ctx) {
    const p = document.getElementById('popup');
    if (!p || p.style.display === 'none') return;
    const img = $$('img', p).find((i) => !i.closest('a.bt'));
    const link = $$('a[href]', p).find((a) => !a.classList.contains('bt') && !/^javascript:/i.test(a.getAttribute('href')));
    if (!img && !link) return;

    const key = 'bs-popup:' + ((img && img.src) || (link && link.href) || '');
    if (sessionStorage.getItem(key)) return;

    const title = (link && link.title) || (img && img.alt) || 'Aviso';
    const isSurvey = /avalia/i.test(title + ' ' + (link ? link.href : ''));
    let lastFocus = null;

    const close = () => {
      sessionStorage.setItem(key, '1');
      modal.classList.remove('bs-in');
      H.classList.remove('bs-modal-open');
      setTimeout(() => modal.remove(), 180);
      document.removeEventListener('keydown', onKey, true);
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };

    const titleId = 'bs-modal-title';
    const modal = el('div', {
      class: 'bs-modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId,
      onclick(e) { if (e.target === modal) close(); },
    }, el('div', { class: 'bs-modal-box' },
      el('button', { class: 'bs-modal-x', 'aria-label': 'Fechar', onclick: close }, icon('x')),
      img ? el('div', { class: 'bs-modal-media' }, el('img', { src: img.src, alt: '' })) : null,
      el('div', { class: 'bs-modal-body' },
        el('span', { class: 'bs-modal-kicker' }, icon(isSurvey ? 'star' : 'megaphone'), isSurvey ? 'Sua opinião conta' : 'Aviso da FUMEC'),
        el('h2', { id: titleId }, title),
        el('div', { class: 'bs-modal-actions' },
          link ? el('a', {
            class: 'bs-btn', href: (isSurvey && ctx.surveyHref) || link.href, target: link.target || '_blank', rel: 'noopener',
            onclick: () => close(),
          }, isSurvey ? 'Responder agora' : 'Abrir', icon('external-link')) : null,
          el('button', { class: 'bs-btn bs-btn-ghost', onclick: close }, 'Agora não')))));

    app.append(modal);
    H.classList.add('bs-modal-open');
    lastFocus = document.activeElement;
    document.addEventListener('keydown', onKey, true);
    requestAnimationFrame(() => {
      modal.classList.add('bs-in');
      const first = modal.querySelector('.bs-btn');
      if (first) first.focus({ preventScroll: true });
    });
  }

  // =====================================================================
  //  MONTAGEM
  // =====================================================================
  function moveContent(td, main) {
    const legacyMenu = document.getElementById('menu_modulos');
    Array.from(td.childNodes).forEach((n) => {
      if (n.nodeType !== 1) return;
      if (n === legacyMenu || /^(SCRIPT|STYLE)$/.test(n.nodeName) || n.id === 'popup') return;
      const st = n.getAttribute('style') || '';
      if (/menubar\.gif|#efb11d/i.test(st)) return; // barra do menu antigo / faixa laranja
      if (n.querySelector && n.querySelector('.ThemeOfficeMenu')) return;
      main.append(n);
    });
  }

  function build() {
    const legacyMenu = document.getElementById('menu_modulos');
    const legacyTd = legacyMenu.closest('td');
    const legacyRoot = legacyMenu.closest('body > table') || legacyTd;

    const ctx = {
      menu: parseMenu(),
      modules: $$('#menu_modulos a').map((a) => ({ label: txt(a), href: a.href, selected: a.classList.contains('menu_selected') })),
      user: findUser(),
    };

    const { app, main } = buildShell(ctx);

    // Cabeçalho da página
    const titleCell = $$('td.barraTituloListagem').find((td) => !td.closest('#divhelp'));
    const current = ctx.modules.find((m) => m.selected);
    const head = el('div', { class: 'bs-pagehead', 'data-bsui': '' },
      el('h1', {}, titleCell ? txt(titleCell) : (current ? current.label : 'SINEF')));
    const help = $('img[onclick*="showHelper"]');
    if (help) {
      // O ícone antigo (livrinho colorido) vira um botão no estilo novo que aciona o original.
      help.dataset.bsHide = '';
      head.append(help, el('button', { type: 'button', class: 'bs-help-btn', title: 'Ajuda desta tela', 'aria-label': 'Ajuda desta tela', onclick() { help.click(); } }, icon('circle-help')));
    }
    main.append(head);

    // Avisos que o SINEF mostrou em alert() durante o login (ver login-alert.js)
    let pending = [];
    try { pending = JSON.parse(sessionStorage.getItem('bs-pending-alerts') || '[]'); } catch (e) { /* ignora */ }
    sessionStorage.removeItem('bs-pending-alerts');
    pending = pending.map((m) => m.trim()).filter((m, i, a) => m && a.indexOf(m) === i);
    if (pending.length) {
      const note = el('div', { class: 'bs-notice', role: 'status', 'data-bsui': '' },
        icon('megaphone'),
        el('div', { class: 'bs-notice-text' }, el('b', {}, 'Aviso do SINEF'), pending.map((m) => el('p', {}, m))),
        el('button', { type: 'button', class: 'bs-notice-x', title: 'Fechar', 'aria-label': 'Fechar', onclick() { note.remove(); } }, icon('x')));
      main.append(note);
    }

    // Mensagens do servidor (erros de validação, confirmações...)
    const aviso = document.getElementById('aviso');
    if (aviso) main.append(aviso);

    const isHome = !!$('.divgeral') && !document.forms.form;
    if (isHome) buildHome(main, ctx);
    else moveContent(legacyTd, main);

    legacyRoot.classList.add('bs-legacy');
    document.body.prepend(app);
    portPopup(app, ctx);

    enhance(main);

    const form = document.forms.form;
    if (form && /Notafrequenciaaluno/.test(form.getAttribute('action') || '')) enhanceNotas(main);

    document.title = `${txt($('h1', head))} · SINEF`;
  }

  // =====================================================================
  //  TELAS DE ENTRADA / SAÍDA (login.jsp, loginServlet, logout.jsp)
  // =====================================================================
  function authKind() {
    if (document.getElementById('menu_modulos') || !document.getElementById('login')) return null;
    if (document.querySelector('form#loginForm input[name="j_password"]')) return 'login';
    if (document.getElementById('mensagemLogin')) return 'entering';
    if (/desconectad/i.test(txt($('#login .subtitulo')))) return 'logout';
    return null;
  }

  // Linhas de um nó, quebrando nos <br> (innerText não serve em nó escondido).
  function linesOf(node) {
    let s = '';
    const walk = (n) => n.childNodes.forEach((c) => {
      if (c.nodeType === 3) s += c.nodeValue;
      else if (c.nodeName === 'BR') s += '\n';
      else walk(c);
    });
    walk(node);
    return s.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  }

  const field = (label, ...control) =>
    el('label', { class: 'bs-field' }, el('span', { class: 'bs-field-label' }, label), control);

  function passwordToggle(input) {
    const b = el('button', { type: 'button', class: 'bs-input-btn', title: 'Mostrar senha', 'aria-label': 'Mostrar senha' }, icon('eye'));
    b.addEventListener('click', () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      b.replaceChildren(icon(show ? 'eye-off' : 'eye'));
      b.title = show ? 'Esconder senha' : 'Mostrar senha';
      b.setAttribute('aria-label', b.title);
      input.focus();
    });
    return b;
  }

  function buildLogin(card) {
    const form = document.getElementById('loginForm');
    const q = (sel) => form.querySelector(sel);
    $$('input.inputLogin', form).forEach((i) => i.classList.add('bs-input'));
    const user = q('[name="j_username"]');
    const userHidden = q('[name="j_usernamePWD"]');
    const pass = q('[name="j_password"]');
    user.setAttribute('autocomplete', 'username');
    user.setAttribute('placeholder', 'Ex.: 1A123456');
    user.setAttribute('autocapitalize', 'characters');
    userHidden.setAttribute('autocomplete', 'off');
    userHidden.setAttribute('tabindex', '-1');
    userHidden.setAttribute('placeholder', 'Usuário oculto');
    pass.setAttribute('autocomplete', 'current-password');

    // "Ocultar login": o SINEF troca o campo de usuário por um campo de senha.
    // Mantém os divs originais (o script deles mexe no display) e troca a chave por um olho.
    [['OCULTARLOGIN', 'eye-off', 'Esconder o usuário'], ['EXIBIRLOGIN', 'eye', 'Mostrar o usuário']].forEach(([id, ic, t]) => {
      const a = document.querySelector(`#${id} a`);
      if (!a) return;
      a.className = 'bs-input-btn';
      a.title = t;
      a.setAttribute('aria-label', t);
      a.replaceChildren(icon(ic));
    });

    // Esqueci a senha: reaproveita o bloco original (o SINEF mostra/esconde pelo display)
    const forgot = document.getElementById('enviarSenhaEmail');
    const forgotLink = q('a[href*="showEnviarSenhaEmail"]');
    if (forgotLink) { forgotLink.className = 'bs-link'; forgotLink.textContent = 'Esqueci minha senha'; }
    if (forgot) {
      const loginEmail = q('[name="login_email"]');
      const email = q('[name="email"]');
      const wait = document.getElementById('aguarde');
      const send = forgot.querySelector('a[href*="enviarSenhaEmail"]');
      email.setAttribute('inputmode', 'email');
      email.setAttribute('autocomplete', 'email');
      if (wait) { wait.className = 'bs-auth-wait'; wait.replaceChildren(icon('loader-circle', 'bs-spin'), 'Enviando…'); }
      if (send) { send.className = 'bs-btn bs-btn-ghost'; send.replaceChildren(icon('mail'), 'Enviar senha nova'); send.removeAttribute('align'); }
      forgot.className = 'bs-auth-forgot';
      forgot.replaceChildren(
        el('p', {}, 'Informe seu usuário e o e-mail cadastrado no SINEF. Uma senha nova será enviada para esse e-mail.'),
        field('Usuário', loginEmail), field('E-mail', email), wait, send);
    }

    const submit = q('button[type="submit"]');
    submit.className = 'bs-btn bs-btn-block';
    submit.replaceChildren(icon('log-in'), 'Entrar');

    // Ajuda sobre o formato do usuário (texto do próprio SINEF)
    let help = null;
    const ps = $$('#INFOLOGIN p').map(linesOf).filter((l) => l.length);
    if (ps.length) {
      help = el('details', { class: 'bs-auth-help' },
        el('summary', {}, icon('circle-help'), 'Como é o meu usuário?'),
        ps.map((lines, i) => {
          if (i === 0) return el('p', {}, lines.join(' '));
          return el('div', { class: 'bs-auth-help-group' },
            el('h4', {}, lines[0].replace(/:$/, '')),
            el('ul', {}, lines.slice(1).map((l) => {
              const [a, ...b] = l.split(' - ');
              return el('li', {}, el('b', {}, a), b.length ? el('span', {}, b.join(' - ')) : null);
            })));
        }));
    }

    // Mensagens do servidor. Senha errada volta para login.jsp?error=true com uma linha
    // "Usuário e/ou senha inválidos!" DENTRO da tabela antiga (que fica escondida):
    // pega o texto dessas linhas, mais qualquer coisa solta fora do formulário.
    const isMsg = (t) => /inválid|invalid|incorret|bloquead|expirad|erro|tente novamente/i.test(t);
    const msgs = [
      ...$$('table.loginform td', form).filter((td) => !td.querySelector('input, a, button, table') && isMsg(txt(td))).map(txt),
      ...$$('#login td.tela > *').filter((n) => !n.matches('.subtitulo, .form, br, center, script') && txt(n)).map(txt),
    ].filter((t, i, a) => a.indexOf(t) === i);
    if (!msgs.length && /[?&]error=true/.test(location.search)) msgs.push('Usuário e/ou senha inválidos.');

    const fields = el('div', { class: 'bs-auth-fields', 'data-bsui': '' },
      field('Usuário', el('div', { class: 'bs-input-wrap' },
        document.getElementById('LOGINSEMPASSWD'), document.getElementById('LOGINCOMPASSWD'),
        document.getElementById('OCULTARLOGIN'), document.getElementById('EXIBIRLOGIN'))),
      field('Senha', el('div', { class: 'bs-input-wrap' }, pass, passwordToggle(pass))),
      submit,
      el('div', { class: 'bs-auth-row' }, forgotLink),
      forgot);
    const oldTable = form.querySelector('center') || form.querySelector('table');
    form.append(fields);
    if (oldTable) oldTable.dataset.bsHide = '';

    card.append(...[
      el('h1', {}, 'Entrar'),
      el('p', { class: 'bs-sub' }, 'Use seu usuário e senha do SINEF.'),
      msgs.length ? el('div', { class: 'bs-auth-msg', role: 'alert' }, icon('triangle-alert'),
        el('div', {}, msgs.map((t) => el('div', {}, t.replace(/!+$/, '.'))))) : null,
      form, help].filter(Boolean));
  }

  function buildAuth(kind) {
    const card = el('div', { class: 'bs-auth-card bs-auth-' + kind });
    if (kind === 'login') buildLogin(card);
    else if (kind === 'entering') {
      card.append(el('div', { class: 'bs-auth-ico' }, icon('loader-circle', 'bs-spin')),
        el('h1', {}, 'Entrando…'), el('p', { class: 'bs-sub' }, 'Só um instante.'));
    } else {
      const again = $$('#login a[href]').find((a) => /\/sinef\/?$/.test(a.getAttribute('href')));
      card.append(el('div', { class: 'bs-auth-ico' }, icon('log-out')),
        el('h1', {}, 'Você saiu do SINEF'),
        el('p', { class: 'bs-sub' }, 'Sua sessão foi encerrada. Para continuar, entre de novo.'),
        el('div', { class: 'bs-auth-actions' },
          el('a', { class: 'bs-btn bs-btn-block', href: again ? again.href : '/sinef/' }, icon('log-in'), 'Entrar novamente')));
    }

    const app = el('div', { id: 'bs-app', class: 'bs-auth' },
      el('aside', { class: 'bs-auth-brand', 'data-bsui': '' },
        el('span', { class: 'bs-brand' }, el('b', {}, 'better'), 'sinef'),
        el('div', { class: 'bs-auth-pitch' },
          el('h2', {}, 'O SINEF de sempre, com uma cara nova.'),
          el('p', {}, 'Notas, boletos, horários e requerimentos, organizados e fáceis de achar em qualquer tela.')),
        el('small', {}, 'Projeto não oficial, sem vínculo com a Universidade FUMEC.')),
      el('main', { class: 'bs-auth-main' },
        el('div', { class: 'bs-auth-top', 'data-bsui': '' }, themeButton('bs-strip-btn')),
        card,
        el('div', { class: 'bs-auth-foot', 'data-bsui': '' },
          el('a', { href: 'https://www.fumec.br/' }, icon('external-link'), 'Site da FUMEC'),
          el('a', { href: '#', onclick(ev) { ev.preventDefault(); localStorage.setItem(OFF_KEY, '1'); location.reload(); } }, 'Interface antiga'))));

    Array.from(document.body.children).forEach((n) => { if (n.nodeName !== 'SCRIPT') n.classList.add('bs-legacy'); });
    document.body.prepend(app);
    document.title = { login: 'Entrar', entering: 'Entrando…', logout: 'Sessão encerrada' }[kind] + ' · SINEF';
    if (kind === 'login') document.querySelector('[name="j_username"]').focus();
  }

  // ---------- início ----------
  const legacyMenu = document.getElementById('menu_modulos');
  const auth = authKind();
  if (localStorage.getItem(OFF_KEY) === '1') {
    if ((legacyMenu || auth) && window.top === window) {
      addReenableButton();
      window.addEventListener('pageshow', (e) => {
        if (e.persisted && localStorage.getItem(OFF_KEY) !== '1') location.reload();
      });
    }
    return;
  }

  // Ao voltar pelo bfcache do Safari (swipe-back), garante estado e tema atualizados.
  const bindBfcache = () => window.addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    H.classList.remove('bs-loading');
    if (localStorage.getItem(OFF_KEY) === '1') { location.reload(); return; }
    applyTheme(getTheme());
  });

  if (auth) {
    bindBfcache();
    applyTheme(getTheme());
    try {
      buildAuth(auth);
      H.classList.add('bs-shell');
      syncThemeColor();
    } catch (e) {
      console.error('[Better Sinef] falhou nesta página:', e);
      H.classList.remove('bs', 'bs-shell');
      clearMeta();
    } finally {
      H.classList.remove('bs-loading');
    }
    return;
  }
  if (!legacyMenu) {
    // Login, popups e telas fora do layout padrão: deixa como está por enquanto.
    H.classList.remove('bs', 'bs-loading');
    clearMeta();
    return;
  }
  bindBfcache();
  applyTheme(getTheme());
  try {
    build();
    H.classList.add('bs-shell');
    syncThemeColor();
  } catch (e) {
    console.error('[Better Sinef] falhou nesta página:', e);
    H.classList.remove('bs', 'bs-shell');
    clearMeta();
    document.body.prepend(el('div', {
      style: 'background:#fee2e2;color:#7f1d1d;padding:8px 14px;font:13px system-ui,sans-serif',
    }, 'Better Sinef não conseguiu montar esta tela (veja o console). Você pode ',
      el('a', { href: '#', onclick(ev) { ev.preventDefault(); localStorage.setItem(OFF_KEY, '1'); location.href = location.href; } }, 'usar a interface antiga'), '.'));
  } finally {
    H.classList.remove('bs-loading');
  }
})();
