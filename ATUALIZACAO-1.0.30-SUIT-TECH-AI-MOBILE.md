# SUIT TECH Desktop 1.0.30 — compatibilidade com SUIT TECH Mobile AI Bridge

- Mantém a integração local do Ollama com `qwen2.5:7b` no Desktop.
- Reserva `127.0.0.1:3218` para a ponte SUIT TECH AI usada pelo Mobile 1.0.33.
- Move o gateway de pareamento móvel legado do Desktop para `127.0.0.1:3219`, evitando disputa pela mesma porta.
- Atualiza a configuração auxiliar do Tailscale para adicionar o gateway legado em HTTPS `:8443`, sem redefinir a rota raiz existente usada pela ponte AI.
- Não altera tabelas, registros, credenciais ou dados do Supabase.
- Não altera a publicação Cloudflare Pages nem o site principal.

## Observação

O pacote é o código-fonte do projeto. A geração do instalador Windows e a publicação de uma Release no GitHub são etapas separadas; esta atualização não foi publicada automaticamente.
