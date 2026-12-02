// Roda antes da página existir: liga o CSS novo (html.bs), aplica o tema salvo
// e esconde a página até o main.js montar a interface (evita o "flash" da UI antiga).
(() => {
  const h = document.documentElement;
  const theme = localStorage.getItem('bs-theme');
  if (theme) h.dataset.bsTheme = theme;
  if (localStorage.getItem('bs-off') === '1') return;
  h.classList.add('bs', 'bs-loading');
  setTimeout(() => h.classList.remove('bs-loading'), 4000); // failsafe: nunca deixa a página invisível
})();
