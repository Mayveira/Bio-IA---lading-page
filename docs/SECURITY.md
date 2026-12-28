# Segurança e privacidade

- HTTPS em homologação remota e produção. Workers sem workers.dev e sem URLs de prévia próprias, acessíveis via service binding.
- Cloudflare Access protege `/admin` e `/api/admin/*`. O Worker verifica assinatura, tipo de algoritmo, emissor, audiência, validade e e-mails autorizados. Restringir a homologação ao grupo de revisão, preservando a rota de webhook do sandbox.
- Segredos no Worker e no dashboard de cada fornecedor. Validação de origem para mutações, limite de tamanho dos pedidos e limitação por endereço IP com HMAC e expiração. A infraestrutura deve proteger a entrada pública contra abuso distribuído.
- Dados persistidos ficam limitados a contato, pedido, consentimentos, referências financeiras e auditoria. Cartões ficam no Asaas. Registros da aplicação são códigos operacionais genéricos. Exclua tokens de download, query strings e dados pessoais de exportações e da observabilidade de URLs.
- Acesso pós-pagamento via token individual derivado de segredo e UUID aleatório, hash em D1, R2 privado e resposta sem cache. Quem recebe o link pode baixar durante a validade. Um arquivo já baixado pode ser redistribuído.
- O registro de novidades exige consentimento específico. Use o descadastro do Brevo e mantenha a exclusão/opt-out sincronizada ao tratar solicitações. Evite rastreamento de cliques em links de entrega.
- Minutas de privacidade e condições precisam de aprovação jurídica e da controladora antes das vendas. Documente identidade e contato, bases legais adequadas, destinatários, transferência internacional, direitos e procedimento de atendimento.
- Janelas técnicas implementadas: rate limit de 10 minutos, eventos idempotentes por 90 dias e download por 24 horas. Para produção, aprove a política operacional de retenção, incluindo prazos para pedidos pendentes, vendas, documentos fiscais e auditoria. Defina rotina periódica de anonimização/eliminação em D1, R2 e Brevo, considerando obrigações legais e expiração de backups, com registro de execução. Até lá, use somente dados fictícios na homologação.

A consulta de pedido exige código e e-mail via POST da mesma origem. O endpoint aplica limite de tentativas, responde com `Cache-Control: no-store` e retorna apenas método de pagamento e estados. O código é mantido em `sessionStorage` para facilitar a consulta na mesma aba. E-mail e links de download ficam fora do armazenamento de sessão da página.

Em produção, o Pages lê o manifesto de hashes do build e encaminha as versões na chamada interna. Os cabeçalhos homônimos enviados pelo cliente são descartados. A API recusa novos pedidos quando as versões estiverem ausentes ou divergirem da configuração aprovada. O aceite continua gravado no pedido. Mantenha o Worker acessível apenas pelo binding do Pages.

## BIO-IA™ Toolkit

O Prontuário trata valores de projetos como texto e valida backups antes de gravar. A revisão exige build separado. Entitlements ainda precisam ser implementados antes da venda dos instrumentos.
