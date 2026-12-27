# Plano de testes

| Verificação | Ferramenta |
| --- | --- |
| HTML estático e bundle Worker | `npm run build` e `wrangler deploy --dry-run --config worker/wrangler.toml` |
| TypeScript strict | `npm run check` |
| Larguras 320, 390, 768 e 1440, navegação por teclado, links e WCAG 2.1 AA automatizado | `npm run test:browser` com Chromium e axe |
| Pix pendente, idempotência de pedido, cheque de origem, autorização, referência única, cancelamento e reembolso | `npm test` com D1/R2 local |
| Checkout, parcelas, confirmação, webhook forjado e duplicado, expiração do checkout e estorno | `npm test` com Asaas simulado |
| Entrega, link expirado/revogado, reenvio e recuperação de falha | `npm test` com R2 local e Brevo simulado |
| Cadastro consentido e conteúdo Pix condicionado aos dados de recebedor | `npm test` |

## Homologação com fornecedores

1. Faça pedidos com dados fictícios, valide o administrador autorizado via Access e confirme a negação para usuário fora da lista.
2. Use o checkout do Asaas Sandbox, simule à vista e parcelado, capture webhook e valide confirmação por consulta. Repita a notificação. Simule expiração e reembolso e confirme revogação. Confira a URL redirecionada, o payload e a associação dos parcelamentos.
3. Confirme Pix de homologação usando referência fictícia e um PDF de teste. Valide separadamente a leitura do QR oficial com nome e cidade confirmados, sem autorizar transferência.
4. Com Brevo e remetente verificado, confira uma entrega em caixa de teste, expiração, reenvio, falhas temporárias e descadastro de marketing. Execute validação manual de leitor de tela e zoom com os arquivos oficiais.
5. Meça o tempo de CPU real do Worker no plano Free, resposta de Pages e cadência de fila. Verifique o bloqueio de acesso anônimo ao bucket e a ausência de dados sensíveis na telemetria.

### Acompanhamento pela compradora

- Confirmar que código e e-mail corretos exibem os estados registrados, sem dados pessoais na resposta ou na URL.
- Confirmar que e-mail incorreto e pedido inexistente recebem a mesma mensagem e permitem corrigir o formulário.
- Simular o retorno de sucesso do checkout com cobrança ainda pendente e conferir que a página exibe a pendência até a confirmação.

### Configuração antes de abrir vendas

- Em `/admin`, conferir que somente a conta autorizada acessa o diagnóstico.
- Remover ou esvaziar o PDF fictício em R2 e verificar que as compras ficam indisponíveis, mesmo com as credenciais de teste configuradas.
- Restaurar o arquivo e validar a retomada da oferta no ambiente de teste. O diagnóstico verifica existência e tamanho. O teste de abertura do PDF e os testes dos fornecedores continuam necessários.

### Discovery
- Conferir os 30 enunciados transcritos, agrupamento 5×3 e capítulos com a referência editorial.
- Exercitar mínimo, máximo, fronteiras, empates e exclusão de respostas não aplicáveis.
- Verificar as duas trilhas, etapas incompletas, revisão, teclado, layout móvel, resultado antes do formulário e cartão.
- Simular Turnstile inválido, falha no Brevo, entrega de PDF, aceite comercial independente e métricas agregadas. Verificar atribuição de compra apenas após confirmação.
- Em homologação remota, validar CSP do Pages, hostname/action do Turnstile, PDF em pelo menos dois clientes de e-mail, acessibilidade manual e limites de CPU/volume.

## BIO-IA™ Toolkit

No build de revisão, rode npm run test:browser -- toolkit. A jornada cobre armazenamento, backup, reabertura de gates e checagem automatizada de acessibilidade. A suíte unitária verifica formato, respostas e fluxo financeiro.
