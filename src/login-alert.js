// Roda no mundo da PÁGINA (world: MAIN), antes de tudo, só nas páginas de passagem
// do login (/loginServlet e /sinef/pub/*).
//
// Depois do login o SINEF às vezes mostra um alert() de aviso, que trava a navegação
// até alguém clicar em OK. Aqui o alert vira não bloqueante: a mensagem é guardada no
// sessionStorage e o main.js mostra ela na tela seguinte, já no visual novo.
// Se a página não sair do lugar (não houve redirecionamento), mostra o alert original.
(() => {
  'use strict';
  if (window.top !== window) return;
  try { if (localStorage.getItem('bs-off') === '1') return; } catch { /* ignora */ }
  const rt = (globalThis.browser || globalThis.chrome)?.runtime;
  if (typeof rt?.getURL === 'function') {
    const h = document.documentElement;
    if (h.dataset.bsAlertBridge) return;
    const url = rt.getURL('src/login-alert.js');
    if (!/^(safari-web|chrome|moz)-extension:\/\//.test(url)) return;
    h.dataset.bsAlertBridge = '1';
    // Fallback para versões do Safari que ignoram content_scripts.world:"MAIN":
    // reinjeta este arquivo no mundo da página via URL da extensão.
    const s = document.createElement('script');
    s.src = url;
    s.onload = s.onerror = () => s.remove();
    (document.head || h).append(s);
    return;
  }
  const FLAG = Symbol.for('bs-login-alert');
  if (window[FLAG]) return;
  window[FLAG] = true;
  const KEY = 'bs-pending-alerts';
  const nativeAlert = window.alert.bind(window);
  const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || '[]'); } catch (e) { return []; } };
  let mine = 0;

  window.alert = function (msg) {
    try {
      const list = read();
      list.push(String(msg == null ? '' : msg));
      sessionStorage.setItem(KEY, JSON.stringify(list));
      mine++;
    } catch (e) {
      nativeAlert(msg);
    }
  };

  // Ninguém navegou para outra página: devolve as mensagens do jeito original.
  window.addEventListener('load', () => setTimeout(() => {
    if (!mine) return;
    const list = read();
    sessionStorage.removeItem(KEY);
    list.forEach((m) => nativeAlert(m));
  }, 2500));
})();
