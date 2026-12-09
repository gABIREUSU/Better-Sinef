// Roda antes da página existir: liga o CSS novo (html.bs), aplica o tema salvo
// e esconde a página até o main.js montar a interface (evita o "flash" da UI antiga).
(() => {
  const h = document.documentElement;
  const theme = localStorage.getItem('bs-theme');
  if (theme) h.dataset.bsTheme = theme;
  if (localStorage.getItem('bs-off') === '1') return;
  h.classList.add('bs', 'bs-loading');
  // O SINEF não tem <meta viewport>: sem ela o celular desenha a página com ~980px
  // e encolhe tudo, e o layout responsivo nunca entra.
  if (!document.querySelector('meta[name="viewport"]')) {
    const vp = document.createElement('meta');
    vp.name = 'viewport';
    vp.content = 'width=device-width, initial-scale=1, viewport-fit=cover';
    (document.head || h).appendChild(vp);
  }
  setTimeout(() => h.classList.remove('bs-loading'), 4000); // failsafe: nunca deixa a página invisível
})();
