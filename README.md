# Better Sinef

Interface nova, responsiva e com tema claro/escuro para o SINEF (sinef.fumec.br).
Só muda o visual: os formulários, botões e links originais são movidos para o layout novo,
então tudo continua sendo processado pelo próprio SINEF.

> **Projeto não oficial.** Não tem nenhuma relação com a Universidade FUMEC. A extensão não coleta,
> armazena nem envia dados: ela só reorganiza, no seu navegador, a página que o SINEF já mostra.

## Estrutura

```
better-sinef/
├─ manifest.json   extensão (Chrome/Brave/Edge/Firefox)
├─ loader.js       único arquivo que o navegador guarda em cache: injeta src/* na página
└─ src/
   ├─ main.js      toda a lógica (não usa nenhuma API de extensão: roda igual em userscript/app)
   └─ style.css    todo o visual
```

## Instalar (uma vez só)

**Brave / Chrome / Edge:** `brave://extensions` → *Modo do desenvolvedor* → *Carregar sem compactação* → escolha esta pasta.

**Firefox:** `about:debugging#/runtime/this-firefox` → *Carregar extensão temporária…* → `manifest.json`.

## Desenvolver

- Editou `src/main.js` ou `src/style.css`? É só recarregar a página do SINEF, sem reinstalar nada.
- **Live reload:** no console do SINEF (F12), rode `localStorage.setItem('bs-dev', '1')` e recarregue.
  A partir daí, salvar o CSS aplica na hora, e salvar o JS recarrega a página.
  Para desligar: `localStorage.removeItem('bs-dev')`.
- Só mexeu em `loader.js` ou `manifest.json`? Aí precisa clicar no ↻ da extensão em `brave://extensions`.

## Usar

- **Ctrl+K** ou **/** abre a busca de telas.
- 🌓 / ☀️ / 🌙 no topo alterna o tema: automático, claro ou escuro.
- **UI antiga** desliga a extensão. O botão flutuante **✨ Usar interface nova** religa.

## Convenções

- Elementos criados pela extensão usam classes `bs-*`. Elementos originais marcados usam `data-bs` / `data-bs-hide`.
- Todo o CSS fica sob `html.bs`, então desligar a extensão volta tudo ao original.
- O CSS reseta cores e fontes inline do conteúdo original, mas não mexe no que é `bs-*` nem no que está dentro de `[data-bsui]`.
- Telas especiais: crie uma função `enhanceAlgo(main)` no molde de `enhanceNotas` e chame no `build()`,
  detectando a tela pelo `action` do `document.forms.form`.
- Telas sem o layout padrão (login, popups) ficam como estão.
