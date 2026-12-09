<p align="center">
  <img src="store/marquee-1400x560.png" alt="Better Sinef: o SINEF de sempre, com cara nova" width="100%">
</p>

<p align="center">
  <img alt="Versão" src="https://img.shields.io/github/manifest-json/v/gABIREUSU/Better-Sinef?label=vers%C3%A3o&color=00629E">
  <img alt="Chrome, Edge, Brave e Firefox" src="https://img.shields.io/badge/navegadores-Chrome%20%C2%B7%20Edge%20%C2%B7%20Brave%20%C2%B7%20Firefox-002746">
  <a href="LICENSE"><img alt="Licença MIT" src="https://img.shields.io/badge/licen%C3%A7a-MIT-B3FC47"></a>
</p>

**Better Sinef** é uma extensão de navegador que troca a interface do [SINEF](https://sinef.fumec.br),
o portal acadêmico da Universidade FUMEC, por uma tela moderna, organizada, com tema escuro e que cabe no celular.

Só o visual muda. Os formulários, botões e links originais são movidos para o layout novo,
então tudo continua sendo processado pelo próprio SINEF, do mesmo jeito de sempre.

> [!NOTE]
> **Projeto não oficial**, feito por aluno, sem relação com a Universidade FUMEC.
> A extensão não coleta nem envia nenhum dado. Veja a [política de privacidade](PRIVACY.md).

## O que muda

| | |
| --- | --- |
| ![Notas e faltas](store/02-notas.png) | ![Menu por categorias](store/03-menu.png) |
| **Notas e faltas em cartões**, com quanto falta pra passar, cores pelo aproveitamento, alerta de faltas e as avaliações de cada disciplina. | **Menu por categorias no topo**, com todas as telas do SINEF agrupadas. |
| ![Busca com Ctrl+K](store/04-busca.png) | ![Versão para celular](store/05-mobile.png) |
| **Busca de telas com Ctrl+K** (ou `/`): digite e aperte Enter. | **Responsivo de verdade**, com menu em gaveta e botões do tamanho do dedo. Funciona no iPhone e no Android. |

E também:

- **Página inicial** com atalhos para as telas mais usadas, avisos organizados e o banner da Avaliação Institucional
- **Tema claro, escuro ou automático**, que segue o sistema
- **Login e saída novos**, com mostrar senha, recuperar senha e ajuda sobre o formato do usuário
- **Visual da FUMEC**: azul institucional e a fonte Figtree
- **UI antiga** a um clique, para voltar à interface original quando quiser

## Instalar

Por enquanto a extensão não está nas lojas. Para instalar pelo código:

1. Baixe o projeto (**Code → Download ZIP**) e extraia, ou clone com `git clone`.
2. **Chrome, Edge ou Brave:** abra `chrome://extensions` (ou `edge://`, `brave://`), ligue o
   **Modo do desenvolvedor** e clique em **Carregar sem compactação**. Escolha a pasta do projeto.
3. **Firefox:** abra `about:debugging#/runtime/this-firefox`, clique em **Carregar extensão temporária…**
   e escolha o `manifest.json`. (No Firefox ela some quando o navegador fecha.)
4. Entre no [SINEF](https://sinef.fumec.br) normalmente.

### Celular (iPhone e Android)

No celular a extensão vira um **userscript**: o mesmo código, num arquivo só, rodado por um app gratuito.

**iPhone / iPad**

1. Instale o app [**Userscripts**](https://apps.apple.com/app/userscripts/id1463298887) (gratuito, código aberto).
2. Abra o app uma vez e escolha uma pasta para os scripts (pode ser a sugerida).
3. Em **Ajustes → Apps → Safari → Extensões → Userscripts**, ative e permita em `sinef.fumec.br`.
4. No Safari, abra [`better-sinef.user.js`](https://github.com/gABIREUSU/Better-Sinef/releases/latest/download/better-sinef.user.js),
   toque no ícone de extensões (**ᴀA** ou o quebra-cabeça) → **Userscripts** → **Instalar**.

**Android**

1. Instale o **Firefox** (Play Store).
2. No Firefox, em **Extensões**, instale o **Violentmonkey** (ou o Tampermonkey).
3. Abra [`better-sinef.user.js`](https://github.com/gABIREUSU/Better-Sinef/releases/latest/download/better-sinef.user.js) e toque em **Instalar**.

Depois é só entrar no SINEF normalmente pelo Safari / Firefox. O app avisa quando sair versão nova.

## Como funciona

O SINEF é um sistema antigo em JSP. Boa parte das ações roda em JavaScript dentro da própria página,
inclusive respostas do servidor que a página executa. Recriar tudo seria frágil, por isso a
extensão **move os elementos originais** (formulários, campos, botões e links) para o layout novo,
e o código do SINEF continua funcionando neles.

A página antiga não é apagada, só escondida. Se algo der errado ao montar a tela, a extensão
mostra a interface original com um aviso.

## Desenvolvimento

Não precisa de Node nem de build para desenvolver: carregue a pasta como extensão sem compactação.

Com uma aba do SINEF aberta, salve qualquer arquivo e a extensão percebe a mudança em até 1 segundo,
se recarrega sozinha e atualiza a aba. Não precisa reinstalar nem clicar em nada.
Isso só vale para a extensão carregada sem compactação: o pacote publicado não leva o auto-reload.

```
better-sinef/
├─ manifest.json          manifest de desenvolvimento
├─ src/                   o produto (sem API de extensão: dá pra portar pra userscript/app)
│  ├─ early.js            roda antes da página: liga o CSS e o tema, evita o "flash" da UI antiga
│  ├─ alerts.js           troca os alert() do SINEF (que travam a página) por uma janela na própria página
│  ├─ main.js             toda a lógica
│  ├─ style.css           todo o visual
│  ├─ icons.js            ícones Lucide (gerado por tools/gen-icons.py)
│  └─ fonts/              Figtree
├─ icons/                 ícone da extensão (icon.svg é a fonte)
├─ dev/                   auto-reload (só desenvolvimento)
├─ tools/
│  ├─ build.py            gera os .zip para as lojas em dist/
│  └─ gen-icons.py        regenera src/icons.js
├─ store/                 imagens e textos para as lojas (dados fictícios)
└─ PRIVACY.md             política de privacidade
```

**Gerar o pacote para as lojas:**

```
python3 tools/build.py
```

Isso cria `dist/better-sinef-<versão>-chrome.zip`, `-firefox.zip` e o `better-sinef.user.js` (celular), sem a pasta `dev/`
e sem nenhuma permissão extra. Os textos para preencher as lojas estão em [`store/LISTING.md`](store/LISTING.md).

**Convenções:**

- Elementos criados pela extensão usam classes `bs-*`. Elementos originais marcados usam `data-bs` / `data-bs-hide`.
- Todo o CSS fica sob `html.bs`, então desligar a extensão volta tudo ao original.
- O CSS reseta cores e fontes inline do conteúdo original, mas não mexe no que é `bs-*` nem no que está dentro de `[data-bsui]`.
- Telas especiais ganham uma função `enhanceAlgo(main)`, no molde de `enhanceNotas`, chamada no `build()`
  e detectada pelo `action` do `document.forms.form`.
- Login, "Entrando…" e saída têm telas próprias (`buildAuth`).
- O SINEF usa windows-1252: mantenha as regex em ASCII, com escapes `\u`.
- Ícones novos: adicione o nome em `tools/gen-icons.py` e rode o script (instruções no topo dele).

> [!WARNING]
> Páginas do SINEF salvas para teste têm dados pessoais (nome, matrícula, boleto e até a senha,
> no caso do `loginServlet`). Mantenha-as fora do repositório: o `.gitignore` bloqueia `*.html`.

## Licença

[MIT](LICENSE). Ícones do [Lucide](https://lucide.dev) (ISC) e fonte [Figtree](https://github.com/erikdkennedy/figtree) (SIL OFL 1.1).
