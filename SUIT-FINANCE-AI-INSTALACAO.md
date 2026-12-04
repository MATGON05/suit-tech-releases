# SUIT TECH AI — provisionamento automático (versão 1.0.30)

Este pacote adiciona ao aplicativo Electron da SUIT-TECH uma primeira versão do assistente financeiro local.

## O que esta versão faz

- Adiciona a página `SUIT FINANCE AI` ao menu Financeiro.
- Usa o Ollama no próprio computador (`127.0.0.1:11434`).
- Usa o modelo avançado `qwen2.5:7b`.
- No Windows, baixa e instala automaticamente o runtime oficial do Ollama quando necessário.
- Valida a assinatura digital Authenticode do instalador antes de executá-lo.
- Inicia o serviço local em segundo plano e baixa o modelo automaticamente na primeira execução.
- Exibe o estado de preparação na tela do agente.
- Interpreta mensagens como despesas, entradas e perguntas financeiras.
- Mostra um cartão de revisão; nada é gravado sem clicar em **Confirmar e registrar**.
- Reutiliza `caixa_saida` para despesas empresariais e pessoais.
- Reutiliza `caixa_entrada` para entradas empresariais.
- Armazena entradas pessoais em `finance_personal_transactions`, para não misturá-las ao faturamento empresarial existente.
- Faz consultas básicas do mês usando os registros já salvos.

## Instalação no computador da loja

1. Instale o SUIT-TECH 1.0.30 normalmente.
2. Na primeira abertura, o aplicativo verifica se o Ollama já está instalado.
3. Se estiver ausente, baixa o instalador oficial, valida a assinatura digital e executa a instalação silenciosa por usuário.
4. O aplicativo inicia o serviço local e baixa `qwen2.5:7b` automaticamente.
5. A tela do agente mostra o estado enquanto a preparação acontece. Quando aparecer **IA pronta**, o assistente pode ser utilizado.

É necessária conexão com a internet na primeira preparação. O instalador do SUIT-TECH não carrega uma cópia offline do runtime nem do modelo: ele os obtém dos servidores oficiais no primeiro uso. O modelo ocupa vários GB e o primeiro download pode demorar conforme a conexão. Depois de baixado, a inferência é local. Não é necessário abrir PowerShell, executar comandos ou instalar o Ollama manualmente.

Se o Ollama já estiver instalado, o aplicativo reutiliza a instalação existente e apenas inicia o serviço/verifica o modelo.

## Privacidade e rede

- O texto da conversa é enviado ao Ollama local em `127.0.0.1`; não é enviado a uma API comercial de IA.
- Os lançamentos continuam sendo armazenados pelo mecanismo atual do SUIT-TECH. Se o usuário estiver autenticado no Supabase, os dados são sincronizados com o Supabase, conforme a configuração atual do aplicativo.
- Portanto, esta versão tem IA local, mas não é um sistema totalmente offline quando o Supabase está em uso.
- Não exponha a porta 11434 à internet. O aplicativo chama somente o endereço local.
- A IA não tem permissão para executar SQL nem gravar diretamente no Supabase. O aplicativo valida a proposta e só grava após confirmação explícita.

## Observações importantes da primeira versão

- A interpretação de linguagem natural depende do modelo instalado e pode cometer erros. Sempre revise descrição, valor, data, categoria e classificação antes de confirmar.
- Entradas pessoais ficam em `finance_personal_transactions`; elas não são somadas ao faturamento empresarial do caixa de entrada.
- Perguntas de resumo são calculadas pelo JavaScript a partir dos dados encontrados. O resumo mensal desta versão é básico e não substitui fechamento contábil.
- O modelo `qwen2.5:7b` foi escolhido como opção mais capaz que a versão anterior. O tempo de resposta depende do processador, da memória e do suporte gráfico do computador.

## Arquivos adicionados/alterados

- `src/main/main.js` — provisionamento automático, validação de assinatura, inicialização local e handlers do Ollama.
- `src/main/preload.js` — ponte IPC limitada para status e interpretação.
- `src/renderer/pages/agente-financeiro.html` — interface do agente.
- `src/renderer/js/agente-financeiro.js` — revisão, consultas e gravação após confirmação.
- `src/renderer/pages/menu.html` — item no menu Financeiro.
- `src/renderer/js/app.js` — acesso restrito ao perfil administrador.


## Integração com SUIT TECH Mobile 1.0.33

O Desktop continua usando o Ollama local (`qwen2.5:7b`). A ponte Windows do Mobile utiliza a porta `3218`; para evitar conflito, o gateway móvel legado embutido no Desktop foi movido para `3219`. A configuração Tailscale auxiliar adiciona o gateway legado na porta HTTPS `8443` e preserva a rota raiz já utilizada pela ponte de IA. Não é necessário alterar o Supabase para essa separação.
