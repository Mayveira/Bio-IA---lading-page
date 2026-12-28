# Integração comercial do Toolkit

O Worker aceita ofertas para o livro, o Toolkit e o conjunto. Cada pedido grava o SKU e o valor, e o checkout hospedado recebe o nome do produto correto. Os preços aprovados são R$ 190,00, R$ 297,00 e R$ 397,00. O valor do livro pode ser configurado para homologação em `PRICE_CENTS`. O pedido rejeita preços divergentes e impede a troca de produto em um identificador já existente.

Toolkit e conjunto exigem `TOOLKIT_SALES_ENABLED=true`, além da habilitação geral e de todos os 15 modelos Word no R2 em `toolkit/word/v1/`. O conjunto também exige o PDF privado do livro. A flag de revisão do Prontuário é exclusiva de homologação. A biblioteca confere o produto adquirido e o pagamento confirmado antes de liberar arquivos.

O checkout do projeto aceita selecionar Toolkit e conjunto pela página do produto. O site institucional publicado continua com compras desativadas. A próxima etapa é exercitar Asaas Sandbox, conciliação Pix e a entrega no ambiente implantado. A compra do livro para presentear usa o fluxo próprio descrito em PAYMENTS.md. A marca d'água nas compras para si continua pendente.

## Área do comprador do Toolkit

Habilite `PUBLIC_TOOLKIT_WORKSPACE=true` no build comercial, com `PUBLIC_TOOLKIT_REVIEW` desativado. As Pages Functions precisam do binding `COMMERCE`. Um pedido pago do Toolkit ou combo recebe o link de entrada por e-mail. O código abre uma sessão HTTPS com validade limitada à da entrega. O Worker consulta o pedido e a entrega antes de autorizar o Prontuário ou o download Word. Estornos e revogações impedem novas verificações. O reenvio administrativo renova a entrega.

Os projetos ficam no navegador e usam armazenamento separado por pedido. Para levar um projeto a outro dispositivo, o comprador deve usar a exportação e a importação. Se houver projetos criados na homologação, a transferência também é feita por backup.
