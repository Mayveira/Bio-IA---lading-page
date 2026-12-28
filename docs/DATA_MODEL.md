# Modelo de dados

As tabelas do checkout e da entrega permanecem na migração inicial. A migração `0002_discover.sql` acrescenta:

| Entidade | Conteúdo |
| --- | --- |
| `discover_metrics` | Agregado diário UTC por evento permitido, trilha e etapa. Sem resposta, IP, nome ou e-mail. |
| `discover_marketing_consents` | E-mail, versão da política e instante do consentimento explícito para comunicações. |
| `orders.source` | Origem opcional `discover`, gravada somente quando o link de oferta informa essa origem. |

A identificação do participante, suas respostas e o PDF são processados na solicitação de relatório. O Worker não grava esses dados em D1 ou R2 para o envio. O Brevo recebe o e-mail e o PDF como anexo. A consulta administrativa agrega conversões usando `orders.confirmed_at`.

## BIO-IA™ Toolkit

Initiative v1 contém campos do Prontuário, respostas indexadas por instrumento, revisões e registros locais de risco, evidência, decisão, indicador e gate. A importação completa campos opcionais ausentes no formato v1 e rejeita versões desconhecidas.
