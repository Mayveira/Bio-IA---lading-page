# Arquitetura

`src/` gera as rotas Astro estáticas. A função Pages em `functions/api/[[path]].ts` encaminha a API via service binding COMMERCE. O Worker independente tem bindings D1 e R2 e um Cron Trigger de dois minutos. Em homologação remota, o Worker usa a API Sandbox do Asaas. Brevo atende e-mail transacional e a lista de lançamento.

| Componente | Responsabilidade |
| --- | --- |
| `src/pages` e `src/store.ts` | Vitrine, políticas, oferta, retorno do checkout e cadastro |
| `src/pages/admin.astro` e `src/admin.ts` | Consulta, conciliação Pix e reenvio |
| `worker/orders.ts` e `worker/providers.ts` | Pedidos, checkout, validação de webhooks e integração externa |
| `worker/delivery.ts` | Fila persistida, tentativas e download privado |
| `worker/migrations` | Pedidos, eventos idempotentes, auditoria, entregas, consentimentos e limites |

O pedido é criado em D1 com UUID, valor em centavos, produto, dados essenciais do comprador, referência externa e versões de aceite. As mudanças concorrentes usam revisão e escrita condicional. O Worker confirma parcelas pela soma das cobranças de cartão vinculadas ao checkout. Pix e cartão convergem em `payment_status=paid` e `delivery_status=queued`. A futura conciliação bancária deverá reutilizar essa transição com referência única e autenticação própria.

O Cron cria um acesso por tentativa de entrega, grava o hash do token assinado e usa uma chave de idempotência no Brevo. O mesmo link é usado nas tentativas de recuperação e expira após 24 horas. O download faz streaming de um único objeto privado de R2. O status “enviado” significa aceitação pelo provedor. O reenvio revoga o link anterior. Estorno, disputa ou cancelamento revogam acessos ativos.

O Discovery calcula o resultado no navegador com TypeScript compartilhado. O Worker valida Turnstile e a política publicada, recalcula a avaliação, gera o PDF e envia um anexo por Brevo. A migração 0002 armazena contadores agregados, consentimento explícito de marketing e a origem opcional de pedidos. O fluxo do livro usa os mesmos mecanismos anteriores de reconciliação e entrega.

## BIO-IA™ Toolkit

O Toolkit usa Astro estático, formulários em TypeScript e IndexedDB. O banco comercial D1 não recebe projetos do Prontuário.
