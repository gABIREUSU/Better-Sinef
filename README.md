# Better Sinef

Interface nova, responsiva e com tema claro/escuro para o SINEF (sinef.fumec.br).
Só muda o visual: os formulários, botões e links originais são movidos para o layout novo,
então tudo continua sendo processado pelo próprio SINEF.

> **Projeto não oficial.** Não tem nenhuma relação com a Universidade FUMEC. A extensão não coleta,
> armazena nem envia dados: ela só reorganiza, no seu navegador, a página que o SINEF já mostra.

## Estrutura

```
better-sinef/
├─ manifest.json
├─ src/                    o produto (não usa API de extensão: dá pra portar pra userscript/app)
│  ├─ early.js            roda antes da página: liga o CSS e o tema, evita o "flash" da UI antiga
│  ├─ icons.js            ícones Lucide usados (gerado do pacote lucide-static)
│  ├─ main.js             toda a lógica
│  ├─ style.css           todo o visual (cores e fonte da FUMEC)
│  └─ fonts/              Figtree (SIL OFL 1.1)
└─ dev/                    só para desenvolvimento
   ├─ hot-reload.js       vigia os arquivos e pede o reload quando algo muda
   └─ service-worker.js   recarrega a extensão e as abas do SINEF
```

## Instalar (uma vez só)

**Brave / Chrome / Edge:** `brave://extensions` → *Modo do desenvolvedor* → *Carregar sem compactação* → escolha esta pasta.

**Firefox:** `about:debugging#/runtime/this-firefox` → *Carregar extensão temporária…* → `manifest.json`.

## Desenvolver

Com a extensão carregada sem compactação, deixe uma aba do SINEF aberta e edite qualquer arquivo:
a extensão percebe a mudança em até 1 segundo, se recarrega sozinha e atualiza a aba.
Não precisa reinstalar nem clicar em nada. Instalada pela loja, o auto-reload fica desligado.

## Usar

- Menu de categorias no topo; cada uma abre um painel com as telas.
- **Ctrl+K** ou **/** abre a busca de telas (setas + Enter para navegar).
- O botão de tema na faixa de cima alterna entre automático, claro e escuro.
- **UI antiga** desliga a extensão. O botão flutuante **Usar o Better Sinef** religa.

## Convenções

- Elementos criados pela extensão usam classes `bs-*`. Elementos originais marcados usam `data-bs` / `data-bs-hide`.
- Todo o CSS fica sob `html.bs`, então desligar a extensão volta tudo ao original.
- O CSS reseta cores e fontes inline do conteúdo original, mas não mexe no que é `bs-*` nem no que está dentro de `[data-bsui]`.
- Telas especiais: crie uma função `enhanceAlgo(main)` no molde de `enhanceNotas` e chame no `build()`,
  detectando a tela pelo `action` do `document.forms.form`.
- Login, "Entrando…" e saída têm telas próprias (`buildAuth`). Outras telas sem o layout padrão (popups) ficam como estão.
- O popup da Avaliação Institucional vira um modal (uma vez por sessão) e o aviso dela vira um banner no topo da home.
- Ícones novos: adicione o nome em `tools/gen-icons.py` e rode o script (instruções no topo dele).
