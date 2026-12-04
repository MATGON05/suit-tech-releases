# Atualização 1.0.24 — SUIT TECH Mobile

- Criado gateway HTTP local privado em `127.0.0.1:3218`.
- Pareamento por código de uso único (6 dígitos / 10 minutos).
- Autorização por token aleatório com expiração de 12 horas; até 3 dispositivos.
- Integração do gateway com a sessão Supabase já aberta no Electron.
- PWA instalável com cadastro e consulta de clientes.
- Ditado por voz para preencher campos do cadastro.
- Painel de pareamento dentro de SUIT FINANCE AI.
- Acesso remoto recomendado por Tailscale Serve; sem alteração do site público/DNS.
- Testes existentes de caixa, OS e memória financeira executados com sucesso.

A primeira etapa não implementa ainda comandos de IA genéricos para estoque, ordens de serviço e financeiro pelo celular. A arquitetura do gateway e o aplicativo móvel ficam preparados para ampliar os módulos com autenticação centralizada.
