# SUIT FINANCE AI — Memória Financeira V1

## O que foi adicionado

- Memória de preferências de classificação após o usuário confirmar um lançamento.
- Reaproveitamento de categoria e classificação empresarial/pessoal em mensagens futuras que contenham o mesmo padrão.
- Lista visual de preferências aprendidas no painel do agente.
- Ação individual para esquecer uma preferência.

## Privacidade e armazenamento

A memória V1 é armazenada no `localStorage` do aplicativo neste computador, na chave `suit_finance_ai_memory_v1`.
Ela guarda apenas palavras-chave de padrões, categoria, classificação, tipo e contador de confirmações. Não armazena valores, saldos, datas de movimentações nem o texto completo da conversa. Não é enviada ao Supabase.

Por ser local, a memória não sincroniza automaticamente com outros computadores. Uma futura sincronização exigirá uma estrutura de dados por usuário e políticas RLS específicas.

## Como ensinar o agente

1. Envie uma mensagem de despesa ou entrada.
2. Revise a proposta gerada pelo agente.
3. Corrija categoria ou classificação se necessário.
4. Clique em **Confirmar e registrar**.
5. Se houver palavras-chave suficientes, a preferência será aprendida e aparecerá no painel **Memória financeira**.

A preferência pode ser removida individualmente pelo botão **Esquecer**.

## Testes

Execute `npm test` para rodar os testes de caixa mensal, atendimento e memória financeira.
