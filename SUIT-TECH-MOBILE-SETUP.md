# SUIT TECH Mobile — versão 1.0.25

O SUIT TECH Mobile é uma extensão do aplicativo Electron existente. O computador continua sendo a central e o celular usa o mesmo workspace Supabase.

## O que está incluído

- PWA instalável para Android e iPhone.
- Pareamento inicial por código de seis dígitos, válido por 10 minutos e de uso único.
- Dispositivo confiável por 30 dias. O token é aleatório; somente seu hash e os metadados mínimos do dispositivo ficam persistidos no computador, vinculados ao usuário e workspace Supabase.
- Até 5 dispositivos confiáveis. Sair pelo botão do aplicativo revoga o token daquele aparelho. Ao parear novamente o mesmo aparelho, a autorização anterior é substituída.
- Cadastro e consulta de clientes, com ditado por voz para preencher o cadastro.
- Criação de novo orçamento pelo celular, vinculado a um cliente já cadastrado e salvo na coleção `vendas` do mesmo workspace.
- Orçamentos criados pelo celular iniciam como **pendentes** e **não pagos**. A versão mobile não faz baixa de estoque, não registra recebimento e não coleta assinatura digital; esses passos continuam disponíveis no sistema desktop.
- Gateway móvel legado restrito a `127.0.0.1:3219`; Tailscale Serve oferece HTTPS somente dentro do tailnet. A ponte SUIT TECH AI usa separadamente `127.0.0.1:3218`.
- Nenhuma alteração no site público ou no DNS.

## Atualizar e compilar no Windows

1. Faça backup dos dados do SUIT TECH antes de atualizar.
2. Extraia o pacote 1.0.25 em uma pasta nova.
3. Abra CMD nessa pasta e execute `npm install`.
4. Execute `npm run build`.
5. Execute o instalador gerado na pasta `dist`.
6. Mantenha o computador conectado ao Tailscale e o SUIT TECH aberto e autenticado no Supabase.

## Acesso remoto

1. Confirme que Tailscale está conectado no PC e no celular, na mesma tailnet.
2. No PowerShell, confira `tailscale serve status`.
3. O gateway móvel legado é `http://127.0.0.1:3219`. Para não substituir a rota raiz da ponte de IA em `3218`, execute `CONFIGURAR-TAILSCALE-SUIT-TECH.ps1`, que adiciona HTTPS na porta `8443`.
4. Abra `https://NOME-DO-PC.tailnet.ts.net:8443` no celular. Pareie uma vez com o código mostrado no SUIT TECH.
5. Para instalar como app, no iPhone use **Compartilhar → Adicionar à Tela de Início**; no Android use **Instalar app** ou **Adicionar à tela inicial**.

## Segurança e operação

- O PC precisa permanecer ligado, conectado à internet, com SUIT TECH aberto e autenticado no Supabase.
- O celular precisa estar conectado ao Tailscale.
- Não compartilhe o código de pareamento nem habilite Tailscale Funnel ou encaminhamento de portas no roteador.
- O arquivo local `mobile-trusted-devices.json` armazena hashes de tokens, nunca os tokens em texto puro.
- A autorização dura 30 dias a partir do pareamento; não é renovada automaticamente. Depois desse prazo, será necessário parear novamente.
- Sair no botão do aplicativo remove a autorização daquele celular. Fazer logout da conta no computador interrompe o acesso enquanto não houver uma sessão Supabase autenticada; os tokens continuam vinculados ao usuário/workspace original e não autorizam outra conta.
- O servidor não publica o Ollama nem a chave Supabase. A ponte de IA em `3218` permanece separada do gateway móvel legado em `3219`.

## Limites desta versão

O cadastro de orçamento móvel cobre cliente, aparelho, identificação, defeito, serviço, mão de obra, custos extras e observações. Peças do estoque, assinatura digital, recebimento e baixa de estoque permanecem no fluxo desktop para evitar movimentações financeiras ou de estoque não confirmadas pelo usuário.
