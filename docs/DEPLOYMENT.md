# Homologação e publicação

1. Use conta Cloudflare autorizada e confira custos antes de ativar recursos. Designe um hostname HTTPS de homologação. Separe projetos, tokens, banco de dados e bucket de produção.
2. Crie D1 e R2 na conta Cloudflare e coloque o ID de D1 e o nome do bucket em `worker/wrangler.toml`. Deixe r2.dev, domínio público e compartilhamento do bucket desligados. Envie um PDF de teste para `BOOK_KEY` usando o painel R2 ou upload autenticado.
3. Configure as variáveis abaixo. Configure segredos via `npx wrangler secret put NOME --config worker/wrangler.toml` ou no painel. Instale dependências e aplique `npx wrangler d1 migrations apply DB --remote --config worker/wrangler.toml`. Use `wrangler deploy --dry-run` antes de aplicar qualquer publicação autorizada.
4. Implante o Worker de homologação e configure Pages com Node compatível, `npm run build`, diretório `dist` e função `functions/`. Vincule COMMERCE ao Worker de homologação. Confira bindings de prévia e de produção do projeto Pages antes de aplicar o deploy. Use branch de revisão e desative publicação comercial automática. Um deploy Pages padrão sem Access pode ser público.
5. Configure uma aplicação Cloudflare Access para `/admin` e `/api/admin/*` no hostname utilizado, com e-mails explicitamente autorizados. Restrinja o ambiente de revisão. Deixe a rota webhook disponível para o Asaas com validação do token próprio. Confirme que o service binding preserva o hostname e autenticação. Preencha `SITE_ORIGIN` com origem HTTPS sem barra final e configure o webhook no sandbox.
6. Use conta/teste Brevo com remetente autenticado, lista de teste, destinatários controlados e modelo/descadastro para campanhas. Ative Web Analytics opcionalmente com o token público, considerando a política aprovada.
7. Execute o roteiro de homologação. Somente após aprovação da autora, configure um ambiente independente, políticas oficiais, preço, suporte e credenciais de produção. Valide o processo de rollback preservando D1 e revogações.

| Contexto | Configuração |
| --- | --- |
| Worker | `MODE=homologacao`, `SITE_ORIGIN`, `BOOK_KEY`, `SALES_ENABLED=false`, `PRICE_CENTS`, `TERMS_VERSION`, `PRIVACY_VERSION`, `MAX_INSTALLMENTS` |
| Worker Pix | `PIX_RECEIVER_NAME`, `PIX_RECEIVER_CITY` após validação |
| Worker Access | `ACCESS_TEAM` (hostname team.cloudflareaccess.com), `ACCESS_AUD`, `ADMIN_EMAILS` |
| Worker Brevo | `BREVO_SENDER`, `BREVO_LIST` |
| Segredos do Worker | `ASAAS_KEY`, `ASAAS_WEBHOOK_TOKEN`, `BREVO_KEY`, `DOWNLOAD_SECRET`, `RATE_SECRET` |
| Build Astro | `PUBLIC_SUPPORT_EMAIL`, `PUBLIC_CF_ANALYTICS_TOKEN`, `PUBLIC_INDEXABLE` |
| Textos aprovados | HTML editorial em `src/policies/privacidade.html` e `src/policies/condicoes.html`, versionados em coordenação com o Worker |
| Apenas local | `MODE=local`, `LOCAL_ADMIN_TOKEN` e `PUBLIC_LOCAL_ADMIN=true` |

Para interromper vendas, desligue `SALES_ENABLED`. Mantenha webhook, processamento de entregas e suporte disponíveis para pedidos já criados. Uma troca de `DOWNLOAD_SECRET` afeta entregas pendentes. Use reenvio supervisionado após uma rotação emergencial.

- [Cloudflare · Service bindings de Pages](https://developers.cloudflare.com/pages/functions/bindings/#service-bindings)
- [Cloudflare · Verificação de JWT do Access](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/)

## Verificação antes de habilitar vendas

Com `SALES_ENABLED=false`, acesse `/admin` pela conta autorizada e use **Verificar configuração**. O diagnóstico confere a presença das tabelas D1, verifica se o objeto privado de entrega existe e tem bytes e indica se as variáveis esperadas para Pix, cartão e cadastro estão preenchidas. O Worker oculta os meios de compra e recusa novos pedidos se o arquivo estiver ausente, vazio ou indisponível.

O diagnóstico confere presença e configuração local. Abra o PDF de teste, faça os testes reais no Asaas Sandbox e no Brevo, valide a autorização do Access e confira a conciliação Pix antes de habilitar vendas. Mantenha `SITE_ORIGIN` como origem HTTPS exata em ambientes remotos. Para desenvolvimento local, o Worker aceita HTTP em endereço de loopback.

### Abertura comercial com cartão

Mantenha `SALES_ENABLED=false` durante a publicação. Configure `CARD_ENABLED=true` e `PIX_ENABLED=false` para a primeira etapa. O desligamento do Pix afeta apenas novos pedidos, e o painel continua disponível para conciliar pedidos já criados.

Após aprovar os textos legais, adicione os HTMLs finais e publique o build. Leve os hashes do manifesto `/politicas-publicadas.json` aos campos `TERMS_VERSION` e `PRIVACY_VERSION` do Worker. O manifesto é gerado do conteúdo publicado. Em produção, alterar ou remover os textos fecha a oferta até atualizar as versões com os textos aprovados. A política de privacidade correspondente também é necessária para abrir o cadastro. O Pages remove cabeçalhos do cliente antes de enviar a evidência do próprio build ao Worker. Mantenha o Worker de comércio acessível apenas por service binding.

A área de verificação administrativa indica títulos legais sem correspondência e o total de pedidos pagos com falha de envio ou na fila há 15 minutos. Consulte pendências antes da abertura e durante o lançamento.

## BIO-IA™ Toolkit

Use PUBLIC_TOOLKIT_REVIEW=true apenas em builds separados de revisão com dados fictícios. O deploy comercial deve usar o padrão desligado.

## Aceite da homologação do livro

Use um projeto Pages e um Worker de homologação com D1 e R2 próprios. Aplique as migrações de `0001` a `0006` e carregue um PDF identificado como fictício antes do primeiro pedido. Use Asaas Sandbox e uma caixa de e-mail de teste controlada no Brevo.

1. Com vendas desligadas, execute **Verificar configuração** em `/admin`. Confira o banco, o arquivo privado e o remetente. Confirme que a oferta de compra está indisponível.
2. Habilite pedidos apenas no ambiente isolado e com o Asaas Sandbox confirmado. Crie um pedido do livro e verifique no acompanhamento que o estado está pendente. Confirme que nenhum e-mail de entrega saiu nessa etapa.
3. Confirme o pagamento pelo sandbox. Confira que o pedido passou a pago pelo webhook, que o e-mail chegou à caixa de teste e que o PDF baixado abre no celular. Reenvie o acesso e valide o vencimento do link.
4. Simule um estorno e confirme que o link deixa de funcionar. Desligue a criação de novos pedidos de teste ao concluir.
5. Repita a conciliação manual do Pix apenas se esse meio fizer parte da abertura aprovada. Use referência e pagamento de teste.

A suíte local usa Miniflare e adaptações de teste para as respostas dos provedores. Os testes do Pix e do cartão abrem o PDF válido baixado pelo link de entrega e verificam a revogação. A etapa de sandbox continua necessária para validar a comunicação com os serviços externos.

### Discovery com validação de celular

Aplique as migrações D1, incluindo `0010_discover_phone.sql`, e publique o Discovery
com `PUBLIC_DISCOVER_REGISTRATION=true` e a chave pública do Turnstile. Configure no
Worker `DISCOVER_PHONE_REQUIRED=true`, `BREVO_SMS_SENDER` com o remetente de SMS
aprovado e `BREVO_KEY` como segredo. Para o relatório, configure também
`BREVO_SENDER` com o remetente de e-mail verificado. A conta do Brevo precisa
estar habilitada para SMS transacional e ter crédito de envio.

O código SMS expira em dez minutos. Uma tentativa conta ao concluir as respostas,
com limite de duas conclusões por modalidade e celular. Repetir o mesmo pedido
de conclusão ou reenvio de relatório não consome outra tentativa.

### Portal privado de revisão do front

A rota `/homologacao/` pertence ao servidor de prévia local e fica fora do artefato estático de produção. O login usa a API de conta da prévia e a sessão protege os módulos do Discovery Intelligence. A prévia usa uma conta fictícia e um banco em memória.

Para uma prévia hospedada no ambiente Cloud, use uma porta de HTTP Preview livre, defina `BIO_PREVIEW_PORT`, `BIO_PREVIEW_HOST=0.0.0.0` e `BIO_PREVIEW_ORIGIN` igual à origem HTTPS exata do portal. Defina `BIO_PREVIEW_PASSWORD` fora do repositório e inicie `sh scripts/preview-intelligence.sh`. A conta de teste é `aurora@example.test`. A opção `BIO_PREVIEW_SAMPLE=consulting` inclui iniciativas fictícias para revisão.


### Roteiro de aceite da jornada logada

1. Abra a entrada privada de homologação e entre com a conta fictícia. Confira se o painel abre e o acesso aos módulos exige sessão.
2. Use **Fazer diagnóstico organizacional** para registrar um ciclo simulado. Confira se o painel indica o próximo passo e mostra a razão da prioridade.
3. Abra o plano pelo Consulting, salve uma iniciativa vinculada ao ciclo, complete a execução e registre um resultado com evidência.
4. Envie a medição para revisão. Em uma conta administrativa autorizada diferente da titular, examine a evidência e registre uma decisão.
5. Retorne ao painel da conta titular. Confirme que a etapa muda após a aprovação e que a nota do Discovery permanece a mesma.
6. Registre um novo ciclo com o mesmo instrumento e compare os resultados. Encerre a sessão e confirme que o painel passou a exigir login.

O fluxo acima tem cobertura de integração em `sh tests/intelligence.sh`. A prévia padrão oferece só a conta fictícia de membro. A etapa de revisão visual administrativa requer uma conta de administração própria em homologação. Para o aceite final, execute o roteiro no endereço privado e teste separadamente as jornadas ativas no site público.
