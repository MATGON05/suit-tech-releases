# Revisão do pacote SUIT TECH Desktop 1.0.31

- Atualizado o mecanismo de atualização automática e a interface de status.
- Atualizada a versão do aplicativo e do package-lock para 1.0.31.
- Removida a cópia duplicada `servicos-tercerizados.html` da raiz (a página oficial permanece em `src/renderer/pages/`).
- Removido o script antigo `publicar-suit-tech-automatico.ps1`, que continha caminho/versão de instalação desatualizados.
- Removido o arquivo `atualizador manual.txt`, substituído pelas instruções atuais em `PUBLICAR-ATUALIZACAO-WINDOWS-1.0.31.md`.
- Mantidos os arquivos de código, configuração, testes e scripts ativos do projeto.

Validações executadas:
- `node --check src/main/main.js` — OK.
- `node --check src/main/preload.js` — OK.
- Sintaxe do script inline da tela Ferramentas — OK.
- `npm test` — 3 conjuntos de testes passaram.
- Integridade do ZIP — validada após empacotamento.

Não foi gerado instalador Windows neste ambiente. A publicação dos artefatos da Release e o teste real de atualização em Windows ainda estão pendentes.
