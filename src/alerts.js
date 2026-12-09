// alert() do SINEF vira uma janela dentro da página.
//
// O SINEF usa alert() para avisos (por exemplo, logo depois do login). A caixa do
// navegador trava a página até alguém clicar em OK e, no login, segura a ida para a
// tela inicial. Aqui o alert() é trocado por uma janela própria:
//   - a mensagem fica guardada na sessão por alguns segundos;
//   - se a página está indo para outra (o caso comum), a janela aparece na próxima;
//   - se a página fica onde está, a janela aparece nela mesma.
// confirm() e prompt() continuam os do navegador: eles precisam de resposta na hora.
//
// Roda no "mundo" da página (world: MAIN), antes dos scripts dela, para conseguir
// trocar o window.alert.
(() => {
  if (localStorage.getItem('bs-off') === '1') return;
  if (window.opener && !window.opener.closed) return; // janelinhas (popups) costumam dar alert() e fechar: deixa o nativo

  const KEY = 'bs-pending-alerts';
  const TTL = 60 * 1000; // aviso guardado e não mostrado em 1 min (ex.: saiu do site) é descartado
  const ss = sessionStorage;

  const read = () => {
    try {
      const now = Date.now();
      return JSON.parse(ss.getItem(KEY) || '[]').filter((a) => a && typeof a.m === 'string' && now - a.t < TTL);
    } catch (e) { return []; }
  };

  const nativeAlert = window.alert.bind(window);
  window.alert = function (msg) {
    try {
      const list = read();
      list.push({ m: String(msg == null ? '' : msg), t: Date.now() });
      ss.setItem(KEY, JSON.stringify(list));
      if (ready) flush();
    } catch (e) {
      nativeAlert(msg);
    }
  };

  let leaving = false;
  let ready = false; // depois do load, alert() novos aparecem na hora (sem esperar a página trocar)
  addEventListener('beforeunload', () => { leaving = true; });
  addEventListener('pagehide', () => { leaving = true; });
  addEventListener('pageshow', (e) => { if (e.persisted) leaving = false; });

  let timer = 0;
  function flush() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (leaving) return; // a próxima página mostra
      const list = read().map((a) => a.m.trim()).filter((m, i, a) => m && a.indexOf(m) === i);
      ss.removeItem(KEY);
      if (list.length) show(list);
    }, 250);
  }
  addEventListener('load', () => { ready = true; flush(); });

  // ---------- janela ----------
  // Shadow DOM: o CSS antigo do SINEF não alcança. As cores vêm das variáveis do
  // tema (--bs-*), que atravessam o shadow; sem a extensão montada, valem as do fallback.
  const MEGAPHONE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<path d="M11 6a13 13 0 0 0 8.4-2.8A1 1 0 0 1 21 4v12a1 1 0 0 1-1.6.8A13 13 0 0 0 11 14H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"/>'
    + '<path d="M6 14a12 12 0 0 0 2.4 7.2 2 2 0 0 0 3.2-2.4A8 8 0 0 1 10 14"/><path d="M8 6v8"/></svg>';

  const CSS = `
    :host { all: initial; }
    .ov {
      position: fixed; inset: 0; z-index: 2147483000; display: flex; align-items: center; justify-content: center;
      padding: 16px; background: rgba(0, 20, 38, .55); opacity: 0; transition: opacity .18s ease;
      font-family: var(--bs-font, "Figtree", system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif);
    }
    .ov.in { opacity: 1; }
    .box {
      width: 100%; max-width: 460px; max-height: calc(100vh - 32px); overflow: auto; box-sizing: border-box;
      background: var(--bs-surface, #fff); color: var(--bs-text, #0E1C29); border-radius: 14px; padding: 22px 22px 18px;
      box-shadow: 0 20px 50px rgba(0, 20, 38, .35); transform: translateY(10px) scale(.98); transition: transform .18s ease;
    }
    .ov.in .box { transform: none; }
    .kicker {
      display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px;
      background: var(--bs-accent-soft, #E2EFF7); color: var(--bs-accent, #00629E);
      font-size: 12.5px; font-weight: 700; letter-spacing: .02em;
    }
    h2 { margin: 12px 0 8px; font-size: 20px; line-height: 1.25; font-weight: 700; color: inherit; }
    p { margin: 0 0 10px; font-size: 15px; line-height: 1.55; white-space: pre-line; overflow-wrap: anywhere; color: inherit; }
    .actions { display: flex; justify-content: flex-end; margin-top: 18px; }
    button {
      font: inherit; font-size: 15px; font-weight: 600; min-width: 110px; padding: 10px 22px; border: 0; border-radius: 9px;
      background: var(--bs-accent, #00629E); color: var(--bs-on-accent, #fff); cursor: pointer;
    }
    button:hover { background: var(--bs-accent-hover, #004472); }
    button:focus-visible { outline: 3px solid var(--bs-accent-soft, #E2EFF7); outline-offset: 2px; }
    @media (prefers-reduced-motion: reduce) { .ov, .box { transition: none; } }
  `;

  let openBody = null; // janela aberta: avisos novos entram nela em vez de abrir outra
  const addLines = (body, list) => list.forEach((m) => { const p = document.createElement('p'); p.textContent = m; body.append(p); });

  function show(list) {
    if (openBody) { addLines(openBody, list); return; }
    const host = document.createElement('div');
    host.setAttribute('data-bsui', '');
    const root = host.attachShadow({ mode: 'closed' });

    const style = document.createElement('style');
    style.textContent = CSS;

    const ov = document.createElement('div');
    ov.className = 'ov';
    ov.setAttribute('role', 'alertdialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-labelledby', 't');
    ov.setAttribute('aria-describedby', 'd');

    const box = document.createElement('div');
    box.className = 'box';
    const kicker = document.createElement('span');
    kicker.className = 'kicker';
    kicker.innerHTML = MEGAPHONE;
    kicker.append('Aviso');
    const h2 = document.createElement('h2');
    h2.id = 't';
    h2.textContent = 'Mensagem do SINEF';
    const body = document.createElement('div');
    body.id = 'd';
    addLines(body, list);
    openBody = body;
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.textContent = 'OK';
    const actions = document.createElement('div');
    actions.className = 'actions';
    actions.append(ok);
    box.append(kicker, h2, body, actions);
    ov.append(box);
    root.append(style, ov);

    const lastFocus = document.activeElement;
    const close = () => {
      openBody = null;
      document.removeEventListener('keydown', onKey, true);
      ov.classList.remove('in');
      setTimeout(() => host.remove(), 180);
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    };
    const onKey = (e) => {
      if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === 'Tab') { e.preventDefault(); ok.focus(); } // só há um botão: o foco fica nele
    };
    ok.addEventListener('click', close);
    ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
    document.addEventListener('keydown', onKey, true);

    (document.body || document.documentElement).append(host);
    requestAnimationFrame(() => { ov.classList.add('in'); ok.focus({ preventScroll: true }); });
  }
})();
