// Roda antes da página existir: liga o CSS novo (html.bs), aplica o tema salvo
// e esconde a página até o main.js montar a interface (evita o "flash" da UI antiga).
(() => {
  'use strict';
  if (window.top !== window) return;
  const h = document.documentElement;
  if (h.dataset.bsEarly) return;
  h.dataset.bsEarly = '1';
  let theme = null;
  let off = false;
  try {
    theme = localStorage.getItem('bs-theme');
    off = localStorage.getItem('bs-off') === '1';
  } catch { /* armazenamento indisponível */ }
  if (theme === 'light' || theme === 'dark') h.dataset.bsTheme = theme;
  else theme = null;
  if (off) return;

  h.classList.add('bs', 'bs-loading');
  if (!h.lang) h.lang = 'pt-BR';
  setTimeout(() => h.classList.remove('bs-loading'), 4000); // failsafe: nunca deixa a página invisível

  const dark = theme === 'dark' || (!theme && matchMedia('(prefers-color-scheme: dark)').matches);
  const rt = (globalThis.browser || globalThis.chrome)?.runtime;
  const baseUrl = typeof rt?.getURL === 'function' ? rt.getURL('') : '';
  const safariFontCss = baseUrl.startsWith('safari-web-extension://')
    ? '@font-face{font-family:"Figtree";font-style:normal;font-weight:300 900;font-display:swap;' +
      `src:url("${rt.getURL('src/fonts/figtree-latin-wght-normal.woff2')}") format("woff2");` +
      'unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD;}' +
      '@font-face{font-family:"Figtree";font-style:normal;font-weight:300 900;font-display:swap;' +
      `src:url("${rt.getURL('src/fonts/figtree-latin-ext-wght-normal.woff2')}") format("woff2");` +
      'unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF;}'
    : '';

  // Injeta theme-color e a fonte Figtree cedo para o Safari macOS pintar a barra
  // sem flash branco e carregar a fonte embutida pela URL da extensão.
  const injectHead = () => {
    const head = document.head;
    if (!head) return false;
    let tc = head.querySelector('meta[name="theme-color"][data-bs-meta]');
    if (!tc) {
      tc = document.createElement('meta');
      tc.name = 'theme-color';
      tc.dataset.bsMeta = 'theme';
      head.append(tc);
    }
    tc.content = dark ? '#0B141C' : '#F5F8FA';
    if (safariFontCss && !head.querySelector('style[data-bs-meta="fonts"]')) {
      const st = document.createElement('style');
      st.dataset.bsMeta = 'fonts';
      st.textContent = safariFontCss;
      head.append(st);
    }
    return true;
  };

  if (!injectHead()) {
    const mo = new MutationObserver(() => { if (injectHead()) mo.disconnect(); });
    mo.observe(h, { childList: true });
    document.addEventListener('DOMContentLoaded', () => { mo.disconnect(); injectHead(); }, { once: true });
  }
})();
