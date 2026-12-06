// DESENVOLVIMENTO: recarrega a extensão (relendo os arquivos do disco) e depois as abas do SINEF.
const api = globalThis.browser || globalThis.chrome;

api.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg && msg.type === 'bs-is-dev') {
    if (typeof api.management?.getSelf !== 'function') { reply(false); return; }
    api.management.getSelf().then((me) => reply(me.installType === 'development')).catch(() => reply(false));
    return true; // resposta assíncrona
  }
  if (msg && msg.type === 'bs-reload') {
    api.storage.local.set({ reloadTabs: true }).then(() => api.runtime.reload());
  }
});

// Depois de recarregar, atualiza as abas do SINEF que estavam abertas.
(async () => {
  const { reloadTabs } = await api.storage.local.get('reloadTabs');
  if (!reloadTabs) return;
  await api.storage.local.remove('reloadTabs');
  const tabs = await api.tabs.query({ url: 'https://sinef.fumec.br/*' });
  tabs.forEach((t) => api.tabs.reload(t.id));
})();
