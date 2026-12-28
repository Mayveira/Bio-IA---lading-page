# Pagamentos e conciliação

## Pix direto

A produção usa a chave informada, `Maygp.edu@gmail.com`. O pedido registra valor, comprador e UUID. O cliente recebe a chave e as orientações de conferência. O QR estático BR Code inclui valor, identificador derivado do UUID e CRC16 quando o nome e a cidade do recebedor estiverem confirmados e configurados em ASCII maiúsculo. Em homologação o pedido Pix é simulado e oculta a chave e o QR comerciais.

A administradora cruza pedido, valor e crédito no extrato e informa a referência bancária única. Em transferências manuais de mesmo valor, confirme a identificação antes de liberar. Guarde o código do pedido para atendimento. Comprovantes e declarações do comprador são insuficientes. Reembolso Pix é executado no banco e depois registrado no painel, que revoga o acesso. O cancelamento de Pix pendente também requer conferência do extrato.

## Cartão

Use o checkout Asaas hospedado e card-only. `MAX_INSTALLMENTS` aceita 1 a 21, com 1 à vista por padrão. O cliente preenche os dados exigidos pelo provedor. A API grava o checkout e redireciona para host fixo do ambiente Asaas. Para um checkout expirado ou indisponível, a compradora pode reiniciar o pedido depois de conferir se houve cobrança.

Configure `/api/webhooks/asaas` com token de autenticação longo e envio sequencial. Cadastre `CHECKOUT_PAID`, `CHECKOUT_CANCELED`, `CHECKOUT_EXPIRED`, `PAYMENT_CONFIRMED`, `PAYMENT_RECEIVED`, `PAYMENT_DELETED`, `PAYMENT_RESTORED`, `PAYMENT_REFUNDED`, `PAYMENT_PARTIALLY_REFUNDED`, `PAYMENT_REFUND_IN_PROGRESS`, `PAYMENT_REFUND_DENIED`, `PAYMENT_CHARGEBACK_REQUESTED`, `PAYMENT_CHARGEBACK_DISPUTE` e `PAYMENT_AWAITING_CHARGEBACK_REVERSAL`. O Worker valida o token, consulta cobranças pela API, valida checkout/cartão/valor, deduplica por ID do evento e atualiza o pedido. O retorno na landing serve como mensagem ao comprador. Estornos de cartão são feitos pelo Asaas. A política conservadora revoga o acesso também em estorno parcial ou disputa.

Reconcilie divergências, notificações pausadas e pedidos travados pelo painel Asaas antes de reenviar webhooks. Confirme o formato de `checkoutSession` e o comportamento de estornos e parcelas no sandbox.

- [Banco Central · Manual do Pix](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf)
- [Asaas · Cartão e checkout](https://docs.asaas.com/docs/checkout-for-credit-card)
- [Asaas · Eventos do checkout](https://docs.asaas.com/docs/eventos-para-checkout)
- [Asaas · Eventos de pagamentos](https://docs.asaas.com/docs/webhook-para-cobrancas)

## Acompanhamento do pedido

A compradora pode abrir `/pedido` e informar o código do pedido com o e-mail usado na compra. A consulta exibe o estado do pagamento e da entrega registrados em D1. O retorno do Asaas orienta a consulta. No mesmo navegador, o código do último pedido é preenchido durante a sessão. O e-mail precisa ser informado.

## Livro digital para presentear

Aplique `0004_gift_orders.sql` antes de habilitar o checkout atualizado. Mantenha `GIFT_SALES_ENABLED=false` até a homologação com o PDF definitivo no R2. A opção aparece no checkout do livro quando o Worker a autoriza. O comprador informa nome e e-mail de quem vai receber e uma dedicatória opcional. Pagamento e consulta do pedido continuam vinculados ao comprador. A entrega do livro é enviada somente ao destinatário, após o pagamento confirmado.

O Worker gera um PDF com página de dedicatória, nome e número de série nas páginas internas. O PDF fica no R2 privado. O primeiro envio e os reenvios do mesmo pedido usam o mesmo exemplar. O download verifica pagamento, estado da entrega e validade do link. Reembolso e disputa revogam o acesso. O PDF definitivo deve ser homologado quanto a tamanho, caracteres, rodapé, CPU e memória. A compra para si mantém a entrega padrão nesta fase.
