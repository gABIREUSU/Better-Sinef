# Textos para as lojas

Tudo o que o painel da Chrome Web Store (e do Edge / Firefox) pede, pronto para colar.
As imagens desta pasta usam dados fictícios ("Ana", notas inventadas).

## Pacote

```
python3 tools/build.py
```

Envie `dist/better-sinef-<versão>-chrome.zip` (Chrome e Edge) ou `-firefox.zip` (addons.mozilla.org).

## Ficha da loja

**Nome:** Better Sinef

**Resumo** (até 132 caracteres, igual ao `description` do manifest):

> Interface nova, responsiva e com tema escuro para o SINEF da FUMEC. Projeto não oficial: só muda o visual.

**Categoria:** Educação (Chrome: "Ferramentas" também serve)

**Idioma:** Português (Brasil)

**Descrição:**

> O Better Sinef troca a interface do SINEF, o portal acadêmico da Universidade FUMEC, por uma tela moderna, organizada e que funciona bem em qualquer tamanho de tela.
>
> Só o visual muda: os formulários, botões e links continuam sendo os do próprio SINEF, então tudo é processado pelo sistema original, do mesmo jeito de sempre.
>
> O que muda:
> • Página inicial com atalhos para as telas mais usadas e avisos organizados
> • Notas e faltas em cartões, com barra de pontos e alerta de faltas
> • Menu por categorias no topo e busca de telas com Ctrl+K
> • Tema claro, escuro ou automático
> • Telas novas de login e de saída
> • Layout responsivo, pensado também para telas pequenas
> • Um clique em "UI antiga" volta para a interface original a qualquer momento
>
> Privacidade: a extensão não coleta, não armazena e não envia nenhum dado. Ela não faz nenhuma conexão própria com a internet: só reorganiza, dentro do seu navegador, a página que o SINEF já mostra.
>
> Projeto não oficial, de código aberto, feito por aluno. Não tem relação com a Universidade FUMEC.
> Código: https://github.com/gABIREUSU/Better-Sinef

**Site:** https://github.com/gABIREUSU/Better-Sinef

**Suporte:** https://github.com/gABIREUSU/Better-Sinef/issues

## Imagens

| Campo da loja | Arquivo |
| --- | --- |
| Ícone (128×128) | `icons/icon-128.png` |
| Capturas de tela (1280×800, até 5) | `01-home.png`, `02-notas.png`, `03-menu.png`, `04-busca.png`, `05-mobile.png` |
| Bloco promocional pequeno (440×280) | `promo-440x280.png` |
| Bloco promocional grande (1400×560, opcional) | `marquee-1400x560.png` |

`06-login.png` é uma alternativa caso queira trocar alguma das cinco.

## Aba "Práticas de privacidade"

**Finalidade única:**

> Substituir a interface visual do SINEF (sinef.fumec.br), o portal acadêmico da Universidade FUMEC, por uma interface moderna e responsiva, sem alterar o funcionamento do sistema.

**Justificativa de permissões:**

A versão publicada não pede nenhuma permissão (`permissions` e `host_permissions` saem no build).
Os scripts de conteúdo rodam só em `https://sinef.fumec.br/sinef`, `/sinef/*`, `/aluno/*`, `/jsp/*` e `/loginServlet*`. Se o painel pedir justificativa para o acesso ao site:

> A extensão precisa rodar nas páginas do SINEF (sinef.fumec.br) para reorganizar o visual delas. Ela não roda em nenhum outro site.

**Código remoto:** Não, não uso código remoto. (Todo o JavaScript está no pacote.)

**Uso de dados:** não marcar nenhuma categoria. A extensão não coleta nem transmite dados.
Ela guarda só preferências no `localStorage` do próprio site (tema escolhido, se a interface nova está ligada e o nome exibido na saudação), e esses dados nunca saem do navegador.

Marcar as três declarações:
- Não vendo nem transfiro dados de usuários a terceiros, fora dos casos de uso aprovados
- Não uso nem transfiro dados de usuários para finalidades não relacionadas à finalidade única
- Não uso nem transfiro dados de usuários para determinar crédito ou conceder empréstimos

**Política de privacidade (URL):** https://github.com/gABIREUSU/Better-Sinef/blob/main/PRIVACY.md

## Antes de enviar

- [ ] Subir a `version` no `manifest.json` (cada envio precisa de uma versão maior)
- [ ] `python3 tools/build.py`
- [ ] Testar o zip: em `brave://extensions`, desligar a versão de desenvolvimento e "Carregar sem compactação" com o zip extraído
- [ ] Visibilidade: começar como **Não listada** (só quem tem o link acha)
