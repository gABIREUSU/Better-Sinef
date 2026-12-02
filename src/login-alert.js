// Roda no mundo da PÁGINA (world: MAIN), antes de tudo, só nas páginas de passagem
// do login (/loginServlet e /sinef/pub/*).
//
// Depois do login o SINEF às vezes mostra um alert() de aviso, que trava a navegação
// até alguém clicar em OK. Aqui o alert vira não bloqueante: a mensagem é guardada no
// sessionStorage e o main.js mostra ela na tela seguinte, já no visual novo.
// Se a página não sair do lugar (não houve redirecionamento), mostra o alert original.
(() => {
  if (localStorage.getItem('bs-off') === '1') return;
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
