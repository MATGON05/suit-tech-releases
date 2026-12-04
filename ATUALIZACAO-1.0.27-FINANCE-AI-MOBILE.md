# SUIT TECH 1.0.27 — SUIT FINANCE AI no Mobile

## O que foi adicionado
- Nova aba **Financeiro** no SUIT TECH Mobile.
- Envio de mensagens por texto ou reconhecimento de voz do navegador/teclado do celular.
- Interpretação feita pelo Ollama no computador, usando o modelo `qwen2.5:3b` já utilizado pelo SUIT FINANCE AI.
- Consulta de resumo do mês atual nas coleções `caixa_entrada`, `caixa_saida` e `finance_personal_transactions`.
- Cartão de revisão para editar descrição, valor, data, categoria, tipo, classificação e status pago/recebido.
- Nenhum lançamento é gravado até o usuário tocar em **Confirmar e registrar**.
- Escrita nas mesmas coleções e formatos usados pelo agente financeiro da versão desktop.
- Cache do PWA atualizado para `suit-tech-mobile-v4`.

## Requisitos
- SUIT TECH desktop aberto e autenticado no Supabase.
- Tailscale conectado e Serve encaminhando para `127.0.0.1:3218`.
- Ollama aberto no computador com o modelo `qwen2.5:3b` instalado.
- O computador precisa permanecer ligado para o agente de IA responder pelo celular.

## Como testar
1. No computador, abra o SUIT TECH e confirme que está conectado ao Supabase.
2. Confirme que o Ollama responde e que `qwen2.5:3b` está instalado (`ollama list`).
3. Gere/renove o instalador no Windows com `npm install` e `npm run build`.
4. Abra o Mobile no iPhone e entre na aba **Financeiro**.
5. Teste uma pergunta: `Quanto entrou este mês?`.
6. Teste um lançamento: `Paguei R$ 85 em peças para a loja`.
7. Confira o cartão de revisão e só então confirme. Verifique a movimentação no caixa do computador.

## Observações
- O agente não substitui conciliação contábil. Os totais são calculados com base nos registros encontrados no sistema no mês atual.
- A IA continua local no computador; o celular não recebe a chave do Supabase nem acessa diretamente o Ollama.
- O gateway mobile permanece vinculado à autorização do dispositivo e ao login Supabase ativo no computador.
