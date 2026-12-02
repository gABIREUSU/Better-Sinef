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

  const H = document.documentElement;
  const OFF_KEY = 'bs-off';
  const THEME_KEY = 'bs-theme';

  // ---------- tema (auto → claro → escuro) ----------
  const THEMES = [
    { id: '', icon: '🌓', label: 'Tema: automático (segue o sistema)' },
    { id: 'light', icon: '☀️', label: 'Tema: claro' },
    { id: 'dark', icon: '🌙', label: 'Tema: escuro' },
  ];
  const getTheme = () => THEMES.find((t) => t.id === (localStorage.getItem(THEME_KEY) || '')) || THEMES[0];
  const applyTheme = (t) => {
    if (t.id) { H.dataset.bsTheme = t.id; localStorage.setItem(THEME_KEY, t.id); }
    else { delete H.dataset.bsTheme; localStorage.removeItem(THEME_KEY); }
  };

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
    ).join(' ');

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

  // ---------- ícones das telas (por palavra-chave) ----------
  const ICONS = [
    [/^principal$/, '🏠'],
    [/apoio academ/, '🎓'],
    [/didatic/, '🧑‍🏫'],
    [/portaria|resoluc/, '⚖️'],
    [/boleto|financ|quitac|mensalid|cheque|imposto/, '💳'],
    [/agendar prova|prova/, '📝'],
    [/nota|falta|frequenc/, '📊'],
    [/historic/, '📜'],
    [/horario atual|horario$/, '🕒'],
    [/professor/, '🧑‍🏫'],
    [/cronograma|data/, '🗓️'],
    [/plano de ensino|pedagog/, '📘'],
    [/oferta|emprego|estagio/, '💼'],
    [/material/, '📚'],
    [/aviso/, '📢'],
    [/entrega|trabalho/, '📤'],
    [/inscric|evento/, '🎟️'],
    [/curriculo/, '👤'],
    [/requerimento/, '📄'],
    [/documento|diploma|declarac|contrato/, '📁'],
    [/rematricula/, '🔁'],
    [/avaliac/, '⭐'],
  ];
  const iconFor = (label) => {
    const n = norm(label);
    for (const [re, ic] of ICONS) if (re.test(n)) return ic;
    return '🔗';
  };

  // ---------- botão para voltar à UI nova quando desligada ----------
  function addReenableButton() {
    document.body.append(el('button', {
      style: 'position:fixed;right:14px;bottom:14px;z-index:99999;padding:10px 16px;border-radius:999px;border:0;' +
        'background:#4f46e5;color:#fff;font:600 13px system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.25);cursor:pointer',
      onclick() { localStorage.removeItem(OFF_KEY); location.href = location.href; },
    }, '✨ Usar interface nova'));
  }

  // =====================================================================
  //  SHELL
  // =====================================================================
  function buildShell(ctx) {
    const { menu, modules, user } = ctx;

    // --- sidebar ---
    const containsCurrent = (it) => (it.url && samePath(it.url)) || it.children.some(containsCurrent);
    const renderTree = (items, depth = 0) => el('ul', { class: 'bs-tree' }, items.map((it) => {
      if (it.children.length) {
        const d = el('details', {}, el('summary', {},
          depth === 0 ? el('span', { class: 'bs-ico' }, iconFor(it.label)) : null, it.label), renderTree(it.children, depth + 1));
        if (containsCurrent(it)) d.open = true;
        return el('li', {}, d);
      }
      if (!it.url) return null;
      return el('li', {}, el('a', {
        href: it.url,
        target: it.target || null,
        class: samePath(it.url) ? 'bs-current' : null,
      }, depth === 0 ? el('span', { class: 'bs-ico' }, iconFor(it.label)) : null, it.label));
    }));

    const flat = [];
    const walk = (items, trail) => items.forEach((it) => {
      if (it.children.length) walk(it.children, [...trail, it.label]);
      else if (it.url) flat.push({ ...it, trail: trail.join(' › '), key: norm(trail.join(' ') + ' ' + it.label) });
    });
    walk(menu, []);

    const results = el('ul', { class: 'bs-results', hidden: true });
    const tree = renderTree(menu);
    const search = el('input', {
      class: 'bs-search', type: 'search', placeholder: 'Buscar tela…  (Ctrl+K)', autocomplete: 'off',
      oninput() {
        const q = norm(search.value).trim();
        if (!q) { results.hidden = true; tree.hidden = false; return; }
        const words = q.split(/\s+/);
        const found = flat.filter((f) => words.every((w) => f.key.includes(w))).slice(0, 40);
        results.replaceChildren(...(found.length ? found.map((f) =>
          el('li', {}, el('a', { href: f.url, target: f.target || null },
            el('span', {}, f.label), f.trail ? el('small', {}, f.trail) : null))
        ) : [el('li', { class: 'bs-noresult' }, 'Nada encontrado')]));
        results.hidden = false; tree.hidden = true;
      },
      onkeydown(e) {
        if (e.key === 'Enter') { const a = $('a', results); if (a && !results.hidden) a.click(); }
        if (e.key === 'Escape') { search.value = ''; search.dispatchEvent(new Event('input')); search.blur(); H.classList.remove('bs-nav-open'); }
      },
    });

    const moduleLinks = (cls) => el('nav', { class: cls }, modules.filter((m) => !/sair/i.test(m.label)).map((m) =>
      el('a', { href: m.href, class: m.selected ? 'bs-on' : null }, m.label)));
    const logout = modules.find((m) => /sair/i.test(m.label));

    const side = el('aside', { class: 'bs-side', id: 'bs-side' },
      search,
      moduleLinks('bs-side-modules'),
      results,
      tree,
    );

    const toggleNav = () => H.classList.toggle('bs-nav-open');
    const initials = user ? user.split(' ').filter((w) => w.length > 2).slice(0, 2).map((w) => w[0]).join('') : '?';

    const top = el('header', { class: 'bs-top' },
      el('button', { class: 'bs-iconbtn bs-burger', 'aria-label': 'Menu', onclick: toggleNav }, '☰'),
      el('a', { class: 'bs-brand', href: '/sinef/aluno/index.html' }, el('span', {}, 'better'), 'sinef'),
      moduleLinks('bs-modules'),
      el('div', { class: 'bs-spacer' }),
      (() => {
        const b = el('button', { class: 'bs-iconbtn bs-theme', 'aria-label': getTheme().label, title: getTheme().label }, getTheme().icon);
        b.addEventListener('click', () => {
          const next = THEMES[(THEMES.indexOf(getTheme()) + 1) % THEMES.length];
          applyTheme(next);
          b.textContent = next.icon;
          b.title = next.label;
          b.setAttribute('aria-label', next.label);
        });
        return b;
      })(),
      el('button', {
        class: 'bs-ghost', title: 'Voltar para a interface antiga do SINEF',
        onclick() { localStorage.setItem(OFF_KEY, '1'); location.href = location.href; },
      }, 'UI antiga'),
      el('div', { class: 'bs-user', title: user },
        el('span', { class: 'bs-avatar' }, initials),
        el('span', { class: 'bs-username' }, user.split(' ')[0] || '')),
      logout ? el('a', { class: 'bs-ghost', href: logout.href }, 'Sair') : null,
    );

    const main = el('main', { class: 'bs-main', id: 'bs-main' });
    const app = el('div', { id: 'bs-app' },
      top,
      el('div', { class: 'bs-layout' }, side, main),
      el('div', { class: 'bs-scrim', onclick: toggleNav }),
    );

    document.addEventListener('keydown', (e) => {
      const typing = /^(input|textarea|select)$/i.test(e.target.tagName);
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) {
        e.preventDefault();
        H.classList.add('bs-nav-open');
        search.focus();
        search.select();
      }
    });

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

  function buildHome(main, ctx) {
    const g = $('.divgeral');
    const first = ctx.user.split(' ')[0];

    // Saudação
    let today = '';
    const tw = document.createTreeWalker(g, NodeFilter.SHOW_TEXT);
    while (tw.nextNode()) if (/Hoje é/.test(tw.currentNode.nodeValue)) { today = tw.currentNode.nodeValue.trim(); break; }
    main.querySelector('.bs-pagehead h1').textContent = first ? `Olá, ${first} 👋` : 'Início';
    if (today) main.querySelector('.bs-pagehead').append(el('p', { class: 'bs-sub' }, today));

    // Acesso rápido (links normais: dá pra recriar)
    const quick = $$('.apoio a.documentolink', g);
    if (quick.length) {
      main.append(el('section', { class: 'bs-section' },
        el('h2', {}, 'Acesso rápido'),
        el('div', { class: 'bs-tiles', 'data-bsui': '' }, quick.map((a) =>
          el('a', { class: 'bs-tile', href: a.href, target: a.target || null },
            el('span', { class: 'bs-tile-ico' }, iconFor(txt(a))),
            el('span', {}, txt(a)))))));
    }

    // Avisos (sem as relíquias do ENADE 2010)
    const avisos = $$('table.caixaaviso', g).filter((t) => !/\b2010\b/.test(txt(t)));
    if (avisos.length) {
      const box = el('div', { class: 'bs-avisos' });
      avisos.forEach((t) => box.append(el('div', { class: 'bs-card bs-aviso' }, t)));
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
      atRisk.length ? el('span', { class: 'bs-chip bs-warn' }, `⚠ ${atRisk.length} perto do limite de faltas`) : null,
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
    if (help) { help.dataset.bs = 'help'; help.title = 'Ajuda'; head.append(help); }
    main.append(head);

    // Mensagens do servidor (erros de validação, confirmações...)
    const aviso = document.getElementById('aviso');
    if (aviso) main.append(aviso);

    const isHome = !!$('.divgeral') && !document.forms.form;
    if (isHome) buildHome(main, ctx);
    else moveContent(legacyTd, main);

    legacyRoot.classList.add('bs-legacy');
    document.body.prepend(app);

    enhance(main);

    const form = document.forms.form;
    if (form && /Notafrequenciaaluno/.test(form.getAttribute('action') || '')) enhanceNotas(main);

    document.title = `${txt($('h1', head))} · SINEF`;
  }

  // ---------- início ----------
  const legacyMenu = document.getElementById('menu_modulos');
  if (localStorage.getItem(OFF_KEY) === '1') {
    if (legacyMenu && window.top === window) addReenableButton();
    return;
  }
  if (!legacyMenu) {
    // Login, popups e telas fora do layout padrão: deixa como está por enquanto.
    H.classList.remove('bs', 'bs-loading');
    return;
  }
  applyTheme(getTheme());
  try {
    build();
    H.classList.add('bs-shell');
  } catch (e) {
    console.error('[Better Sinef] falhou nesta página:', e);
    H.classList.remove('bs', 'bs-shell');
    document.body.prepend(el('div', {
      style: 'background:#fee2e2;color:#7f1d1d;padding:8px 14px;font:13px system-ui,sans-serif',
    }, 'Better Sinef não conseguiu montar esta tela (veja o console). Você pode ',
      el('a', { href: '#', onclick(ev) { ev.preventDefault(); localStorage.setItem(OFF_KEY, '1'); location.href = location.href; } }, 'usar a interface antiga'), '.'));
  } finally {
    H.classList.remove('bs-loading');
  }
})();
