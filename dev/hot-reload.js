// DESENVOLVIMENTO: auto-reload. Só roda quando a extensão foi carregada "sem compactação".
// A cada segundo compara os arquivos da pasta com os que esta página carregou;
// se algo mudou, pede ao service worker para recarregar a extensão e a aba.
(async () => {
  const api = globalThis.browser || globalThis.chrome;
  let isDev = false;
  try { isDev = await api.runtime.sendMessage({ type: 'bs-is-dev' }); } catch { return; }
  if (!isDev) return;

  const FILES = ['src/early.js', 'src/login-alert.js', 'src/icons.js', 'src/main.js', 'src/style.css', 'manifest.json'];
  const read = async (f) => (await fetch(api.runtime.getURL(f), { cache: 'no-store' })).text();
  const base = {};
  for (const f of FILES) { try { base[f] = await read(f); } catch { /* ignora */ } }

  const timer = setInterval(async () => {
    for (const f of FILES) {
      let now;
      try { now = await read(f); } catch { clearInterval(timer); return; } // extensão recarregando
      if (base[f] !== undefined && now !== base[f]) {
        clearInterval(timer);
        console.info(`[Better Sinef] ${f} mudou, recarregando…`);
        api.runtime.sendMessage({ type: 'bs-reload' }).catch(() => {});
        return;
      }
    }
  }, 1000);
  console.info('[Better Sinef] modo dev: auto-reload ligado');
})();
