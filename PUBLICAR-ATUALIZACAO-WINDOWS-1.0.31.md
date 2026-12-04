# SUIT TECH Desktop 1.0.31 — publicação de atualização

Esta versão corrige o fluxo de identificação e acompanhamento de atualizações do Desktop.

## O que mudou
- A versão exibida na tela Ferramentas agora vem do próprio aplicativo (`app.getVersion()`), sem número fixo no HTML.
- O resultado da verificação fica guardado no processo principal, então a tela consegue recuperar o estado mesmo se a checagem automática ocorrer antes de ela ser aberta.
- A tela acompanha disponibilidade, progresso do download, conclusão e erros.
- O download continua manual: o usuário escolhe quando baixar e quando reiniciar para instalar.
- O processo bloqueia download sem atualização disponível e instalação antes de o download terminar.
- A checagem automática na inicialização permanece ativa.

## Como gerar o instalador no Windows
1. Instale Node.js LTS e Git.
2. Abra PowerShell na pasta do projeto.
3. Execute `npm ci`.
4. Execute `npm test` e confirme que os três testes passam.
5. Execute `npm run build`.
6. Confira a pasta `dist`.

## Arquivos obrigatórios na GitHub Release
Crie uma Release com a tag `v1.0.31` e anexe os artefatos Windows gerados pelo electron-builder:
- `SUIT-TECH Setup 1.0.31.exe` (nome pode variar conforme o artefato produzido)
- `SUIT-TECH Setup 1.0.31.exe.blockmap` (se gerado)
- `latest.yml`

O `latest.yml` é essencial para o `electron-updater` localizar a versão e o instalador. Não basta anexar o ZIP do código-fonte. A Release deve ser publicada como versão estável, não como pré-lançamento.

## Dados e segurança
O atualizador padrão do Electron instala a nova versão no diretório do aplicativo. Dados mantidos em `app.getPath('userData')` permanecem fora do pacote instalado. Não inclua banco de dados local, backups, `.env`, tokens ou credenciais nos artefatos publicados.

## Limite desta entrega
Este pacote contém o código-fonte corrigido e testado. O instalador Windows e o `latest.yml` ainda precisam ser gerados em Windows e anexados à Release `v1.0.31`. A atualização automática só poderá ser validada de ponta a ponta depois dessa publicação e de um teste em uma instalação Windows anterior.
