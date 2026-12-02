// Better Sinef: carregador da extensão (content script, roda em document_start).
//
// Este é o ÚNICO arquivo que o navegador guarda em cache ao instalar a extensão.
// O style.css e o main.js são injetados na página a partir dos arquivos da pasta,
// então editar esses dois exige só recarregar a página, sem reinstalar nada.
//
// Live reload: com localStorage 'bs-dev' = '1' (ative pelo console do SINEF),
// a página verifica os arquivos a cada segundo: mudou o CSS, ele é trocado na hora;
// mudou o JS, a página recarrega.
(() => {
  const api = globalThis.browser || globalThis.chrome;
  const url = (p) => api.runtime.getURL(p);
  const H = document.documentElement;

  // 1) Antes de qualquer pintura: liga o tema e esconde a página até o layout novo ficar pronto.
  if (localStorage.getItem('bs-off') !== '1') {
    H.classList.add('bs', 'bs-loading');
    setTimeout(() => H.classList.remove('bs-loading'), 4000); // failsafe
  }
  const theme = localStorage.getItem('bs-theme');
  if (theme) H.dataset.bsTheme = theme;

  // 2) CSS
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.id = 'bs-css';
  css.href = url('src/style.css') + '?t=' + Date.now();
  H.append(css);

  // 3) JS (roda no contexto da página, igual rodará como userscript/app)
  const inject = () => {
    const s = document.createElement('script');
    s.src = url('src/main.js') + '?t=' + Date.now();
    s.onload = () => s.remove();
    (document.head || H).append(s);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', inject, { once: true });
  else inject();

  // 4) Live reload (só em modo dev)
  if (localStorage.getItem('bs-dev') === '1') {
    const last = {};
    const check = async (file, onChange) => {
      try {
        const t = await (await fetch(url(file) + '?t=' + Date.now(), { cache: 'no-store' })).text();
        if (last[file] !== undefined && last[file] !== t) onChange();
        last[file] = t;
      } catch { /* extensão recarregada/removida */ }
    };
    setInterval(() => {
      check('src/style.css', () => { css.href = url('src/style.css') + '?t=' + Date.now(); });
      check('src/main.js', () => location.reload());
    }, 1000);
    console.info('[Better Sinef] modo dev: live reload ligado');
  }
})();
