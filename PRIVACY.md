# Política de privacidade do Better Sinef

*Última atualização: 2 de dezembro de 2026*

O Better Sinef é uma extensão de navegador que muda a aparência do SINEF (sinef.fumec.br),
o portal acadêmico da Universidade FUMEC. É um projeto não oficial, sem vínculo com a FUMEC.

## Resumo

**A extensão não coleta, não armazena em servidor nenhum e não envia nenhum dado seu.**

## O que a extensão faz com as páginas

Ela roda apenas nas páginas de `sinef.fumec.br`. Lá, lê o conteúdo que o próprio SINEF
mostra (por exemplo, seu nome, notas e avisos) só para reorganizar esse conteúdo na tela.
Tudo acontece dentro do seu navegador. Nada é copiado, registrado ou transmitido.

Seu usuário e sua senha são digitados nos campos originais do SINEF e enviados apenas para
o SINEF, como sempre. A extensão não lê nem guarda o que você digita.

## O que fica salvo no seu navegador

No armazenamento local do próprio site (`localStorage` de sinef.fumec.br), a extensão guarda:

- o tema escolhido (automático, claro ou escuro);
- se a interface nova está ligada ou desligada;
- o nome exibido na saudação, para aparecer também nas telas em que o SINEF não mostra o nome.

Na sessão atual (`sessionStorage`), ela lembra quais avisos você já fechou e guarda por até 1 minuto as mensagens de aviso do SINEF, só para mostrá-las na tela seguinte.
Esses dados não saem do seu computador. Para apagá-los, limpe os dados do site sinef.fumec.br
no navegador ou remova a extensão.

## Conexões de rede

A extensão não faz nenhuma requisição própria. Ela não usa servidores, análises de uso,
anúncios nem serviços de terceiros. As fontes e os ícones vêm dentro do pacote.

## Código aberto

O código completo está em https://github.com/gABIREUSU/Better-Sinef e pode ser conferido por qualquer pessoa.

## Contato

Dúvidas ou problemas: https://github.com/gABIREUSU/Better-Sinef/issues
