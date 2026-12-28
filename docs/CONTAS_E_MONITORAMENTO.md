# Contas e monitoramento do BIO-IA

A rota `/conta/` atende membros e administração. O cadastro cria um membro identificado pelo nome e e-mail. O servidor verifica o perfil em cada consulta protegida. A elevação exige uma sessão da conta e uma identidade do Cloudflare Access que corresponda a uma das duas contas administrativas definidas no servidor. A área administrativa existente mantém suas próprias permissões e fluxo de pedidos.

## Referências de produto

- **Shopify Admin**. Visão geral com métricas e filtro de período. No BIO-IA, o painel mostra visualizações, cliques e relatórios salvos. [Shopify Analytics](https://help.shopify.com/en/manual/reports-and-analytics/shopify-reports)
- **Matomo**. Eventos separados de visualizações. No BIO-IA, cliques são registrados por funcionalidade e por página de origem. [Matomo Event Tracking](https://matomo.org/faq/reports/implement-event-tracking-with-matomo/)
- **Typeform**. Resultados individuais em uma tabela consultável. No BIO-IA, a lista inclui nome, e-mail, modalidade, data e pontuação. [Typeform Results](https://help.typeform.com/hc/en-us/categories/360001372371-Share-and-analyze)

## Integração

1. Aplicar `0012_member_accounts.sql` e `0013_account_email.sql` no D1 que contém `discover_reports`. Conferir a estrutura e se os diagnósticos do domínio oficial são gravados nessa tabela antes de publicar a contagem.
2. Configurar o binding `COMMERCE` das funções Pages para o Worker, `SITE_ORIGIN` e `RATE_SECRET`, além de `BREVO_KEY` e `BREVO_SENDER` para e-mails transacionais. Proteger `/api/account/activate-admin` com a mesma aplicação Cloudflare Access que fornece o emissor e o público esperados pelo Worker. Autorizar as duas contas administrativas também na política do Cloudflare Access e em `ADMIN_EMAILS`. Manter as proteções do painel de pedidos.
3. Entrar em `/conta/` com o e-mail autorizado. Abrir a área administrativa existente, autenticar-se pelo Cloudflare Access e usar **Ativar perfil administrativo**. Testar com uma conta de membro e confirmar a resposta HTTP 403 das rotas de relatórios e métricas.
4. Validar, em homologação, que abrir uma página e clicar em uma funcionalidade incrementam as linhas esperadas. Conferir o total de relatórios e a deduplicação por e-mail em cada modalidade. Conta de teste e relatórios fictícios devem ficar em homologação.

A tabela de atividade agrega contagens por dia na hora de Brasília, página de origem e evento. Visualizações representam carregamentos e a coleta começa na publicação. A tabela de atividade contém totais e caminhos públicos. A limitação de requisições usa o mecanismo temporário já existente no Worker.

Os links de confirmação e recuperação são enviados pelo Brevo, expiram em 30 minutos e têm uso único. A confirmação exige a senha escolhida no cadastro. A redefinição encerra as sessões existentes. Valide a entrega real em homologação antes de abrir o cadastro ao público. Administrações futuras precisam de permissões explícitas e trilha de auditoria quando houver alterações de dados.
