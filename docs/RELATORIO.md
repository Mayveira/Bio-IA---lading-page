# Relatório de implementação · BIO-IA™

## Escopo implementado

| Entrega | Arquivos |
| --- | --- |
| Landing, oferta, perguntas frequentes, suporte, lista de lançamento e telas legais | `src/pages/index.astro`, `src/store.ts`, `src/layouts/Layout.astro`, `src/styles/site.css`, `src/pages/privacidade.astro` e `src/pages/condicoes.astro` |
| Carteira de pedidos, Pix direto, checkout Asaas e retorno | `worker/orders.ts`, `worker/pix.ts`, `worker/providers.ts`, `src/pages/pedido.astro` |
| Área administrativa, autenticação e auditoria | `src/pages/admin.astro`, `src/admin.ts`, `worker/admin.ts`, `worker/core.ts` |
| Entrega individual, expirável e revogável | `worker/delivery.ts`, `worker/index.ts` |
| Diagnóstico de homologação e bloqueio de venda sem arquivo | `worker/readiness.ts`, `src/admin.ts` e `src/pages/admin.astro` |
| Infraestrutura e armazenamento | `functions/api/[[path]].ts`, `wrangler.toml`, `worker/wrangler.toml`, `worker/migrations/0001_initial.sql`, `public/_headers` |
| Documentação e validação | `AGENTS.md`, `README.md`, `docs/`, `tests/` e `playwright.config.ts` |

## Validação

O build Astro gerou dez rotas. A verificação TypeScript strict incluiu o frontend, Worker e função Pages. Sete testes integrados exercitaram D1 e R2 locais, autorização por JWT assinado de teste, Pix pendente e conferência manual, consulta simulada de cartão, webhook forjado e duplicado, QR, estornos, link expirado, reenvio, falha transitória de entrega e bloqueio de venda sem arquivo privado, com Pix desligado ou com políticas publicadas ausentes ou divergentes. Onze testes Chromium/axe verificaram responsividade nas larguras de 320, 390, 768 e 1440 px, links, navegação por teclado, formulários, consulta de pedidos e diagnóstico administrativo. O ambiente real do Asaas Sandbox, Brevo e Cloudflare Access continua pendente de provisionamento e credenciais de teste.

## Custos e operação

Pages, Workers, D1, R2, Access, Analytics e Brevo têm faixas gratuitas adequadas para avaliar pequeno volume. As tarifas padrão publicadas do Asaas à vista começam no cenário de R$ 0,49 + 2,99%. Tarifa do Pix direto e demais encargos dependem do banco e dos contratos. A cota diária de Brevo, a CPU dos Workers, o limite de arquivos estáticos e o uso medido de R2 são os pontos de acompanhamento inicial. [Valores e fontes](COSTS.md)

## Pendências

- A branch de revisão foi preparada sobre a main do repositório corrigido. A API do GitHub devolveu HTTP 401 para a credencial do ambiente. O envio da branch e a abertura do PR dependem de acesso de escrita.
- A vitrine contém espaços reservados para materiais não fornecidos. Pendem os arquivos oficiais, os dados do beneficiário para o QR, o preço, a data exata, o canal de suporte e os textos e prazos aprovados.
- O deploy comercial e a validação com fornecedores permanecem pendentes. A homologação local usa dados fictícios e vende apenas se explicitamente configurada. O cenário padrão mantém venda e cadastro desabilitados.
- Pix direto exige conciliação humana. A entrega expira e pode ser revogada. O arquivo baixado pode ser redistribuído.
