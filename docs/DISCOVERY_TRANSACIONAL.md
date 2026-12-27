# Homologação do BIO-IA™ Discovery

A versão pública permanece como referência editorial. O Worker recebe o resultado por rotas dedicadas e não depende do provedor de e-mail para persistir ou gerar o relatório. O formulário envia duas escolhas distintas, a autorização para gerar e entregar o relatório e a adesão opcional a novidades.

## Brevo e Registro.br

1. No Brevo, abra **Configurações → Remetentes, domínios e IPs → Domínios → biologiadaia.com.br → Autenticar**.
2. No Registro.br, edite a zona DNS de **biologiadaia.com.br**. Compare com os valores que o Brevo exibe. Os dois CNAMEs DKIM e o DMARC já estavam publicados na consulta DNS. O TXT de verificação `brevo-code:` não apareceu na consulta ao resolvedor público. Se o painel solicitar o TXT, publique o valor exato no domínio raiz, mantendo os TXT existentes. Confirme a autenticação no Brevo.
3. No mesmo menu, em **Remetentes**, confirme o remetente institucional no domínio e a assinatura exibida. Crie uma chave REST para o ambiente de homologação.
4. No Brevo, crie um webhook transacional de e-mail sem agrupamento em `/api/webhooks/brevo-discovery` no host do Worker ou no Pages com proxy. Configure autenticação Bearer com um segredo aleatório independente de pelo menos 32 caracteres. Habilite `delivered`, `hardBounce`, `blocked` e `invalid`.
5. Confira no Gmail do teste o remetente efetivo, DKIM e DMARC, e registre a abertura do PDF. A API responder com sucesso significa aceitação. O estado entregue exige o evento autenticado correlacionado ao destinatário e à mensagem. Timeout ou resposta ambígua fica sem confirmação para evitar duplicação.

## Cloudflare

- Aplique as migrações D1 na ordem, incluindo `0010_discover_phone.sql` e `0011_discover_reports.sql`. Use um banco de homologação independente.
- Configure `BREVO_KEY`, `BREVO_DISCOVER_WEBHOOK_SECRET`, `TURNSTILE_SECRET` e `RATE_SECRET` como secrets do Worker. Configure `BREVO_SENDER`, `DISCOVER_OWNER_EMAIL` e `DISCOVER_TEST_EMAIL` conforme o remetente, a conta Access e a caixa autorizada. Preserve `ACCESS_TEAM`, `ACCESS_AUD`, `ADMIN_EMAILS`, `PRIVACY_VERSION` e `SITE_ORIGIN`. No Cloudflare Access, restrinja a administração à conta autorizada.
- Use o sitekey público correspondente ao host de homologação. Compile o front com `PUBLIC_DISCOVER_REGISTRATION=true`, `PUBLIC_DISCOVER_PREVIEW=false` e o sitekey do ambiente. Sirva as rotas pelo binding `COMMERCE`. O Workers Cron recupera itens pendentes.
- Mantenha `DISCOVER_REPORTS_ENABLED=false` em produção. Em homologação, ative a opção com o destinatário autorizado para enviar um único relatório fictício. Configure verificação de celular somente em ambiente e número autorizados. Mantenha vendas desabilitadas. A página pública atual é uma publicação do Sites, com implementação estática de demonstração. A integração de produção precisa de roteamento para o Worker e da versão do front correspondente, preservando as rotas públicas restantes.

## Evidências

- Compilação Astro e checagem TypeScript.
- Integração local com D1 e provedor simulado, incluindo quatro notas, 15 respostas, autorização separada, PDF protegido, download com falha do provedor, idempotência, evento de entrega autenticado e CSV acessível exclusivamente à identidade titular.
- Pendência de homologação externa. Confirmar remetente no Brevo, recebimento na caixa autorizada e abertura do anexo em iPhone, Android e desktop. Registrar os resultados sem nomes, e-mails, tokens ou PDFs de participantes.
- Após o aceite, registrar o SHA do commit, o ID do deployment do Worker e o ID da versão publicada do site.
