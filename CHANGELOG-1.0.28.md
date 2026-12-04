# SUIT TECH 1.0.28 — IA local automática

## Alterações
- O aplicativo prepara o Ollama automaticamente no Windows quando ele ainda não está instalado.
- O instalador oficial é baixado de `ollama.com` e sua assinatura Authenticode é validada, exigindo o certificado `O=Ollama Inc.` antes da execução.
- A instalação do runtime é silenciosa e por usuário, sem exigir comandos manuais do cliente.
- O serviço Ollama é iniciado em segundo plano e permanece restrito a `127.0.0.1:11434`.
- O modelo avançado `qwen2.5:7b` é baixado automaticamente na primeira preparação.
- A tela SUIT FINANCE AI atualiza o estado da preparação automaticamente.
- O fluxo financeiro continua exigindo confirmação explícita antes de gravar lançamentos.

## Requisitos e limitações
- A primeira preparação exige internet e espaço livre para o instalador e o modelo (vários GB).
- O runtime e o modelo são obtidos dos servidores oficiais no primeiro uso; não estão embutidos offline no instalador do SUIT TECH.
- Após o download, a inferência do modelo é local. A sincronização de dados do sistema continua seguindo a configuração Supabase existente.
- O provisionamento automático foi implementado para Windows. Outras plataformas continuam dependendo de Ollama instalado previamente.
- Não foi possível executar a instalação real do Ollama/Windows neste ambiente de desenvolvimento; ela deve ser validada em um PC Windows limpo antes de distribuir amplamente.
