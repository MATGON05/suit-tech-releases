# Atualização 1.0.25 — SUIT TECH Mobile

- Dispositivos confiáveis por 30 dias, com tokens persistidos como hash no computador.
- Tokens vinculados ao usuário e workspace Supabase que fizeram o pareamento.
- Até 5 dispositivos confiáveis; logout pelo celular revoga somente aquele dispositivo.
- PWA atualizado para exibir a data de expiração da confiança.
- Nova aba **Orçamento** para criar orçamentos pelo celular.
- Orçamentos móveis são gravados na coleção `vendas` e aparecem no módulo desktop de Orçamentos.
- Orçamentos móveis iniciam como pendentes e não pagos; não fazem baixa de estoque nem registram recebimento automaticamente.
- Cache do service worker atualizado para entregar os novos arquivos móveis.
