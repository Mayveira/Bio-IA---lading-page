# Privacidade do Discovery

O questionário e o resultado gratuito não pedem nome ou e-mail. Sem solicitação de relatório, as respostas ficam na memória do navegador. Em homologação sem relatório, não há encaminhamento de respostas. Quando a pessoa pede o PDF, nome, e-mail e respostas são enviados por POST ao Worker para cálculo e entrega. O Turnstile verifica a solicitação e o Brevo recebe o anexo por e-mail. Esses fornecedores precisam constar da política publicada.

A caixa de novidades começa desmarcada. O pedido de relatório continua disponível sem aceitar marketing. O consentimento informado grava apenas e-mail, versão e data em D1. O e-mail entra na lista dedicada do Discovery no Brevo somente se a pessoa optar por isso. Configure descadastro e uma rotina de atendimento, retenção e exclusão em D1 e Brevo antes de ativar campanhas. O cartão de compartilhamento contém apenas o perfil publicado pela ação do participante.

As métricas são opt-in na configuração técnica da plataforma e ficam desligadas por padrão. São agregadas por dia, trilha e etapa, com volume de tentativas limitado. Os registros transitórios de limitação seguem a política técnica do Worker. A atribuição de pedidos pelo link de oferta não usa respostas do diagnóstico ou identificadores de acompanhamento.

## BIO-IA™ Toolkit

O Prontuário armazena iniciativas por origem de navegador e não envia dados de projeto ao servidor ou a analytics. O usuário pode excluir iniciativas e deve proteger as cópias exportadas.

## Cadastro de contato do Discovery

Após o resultado, o visitante pode cadastrar nome, e-mail e WhatsApp opcional. A autorização de contato é explícita e separada do envio do relatório. O cadastro guarda os dados de contato, a versão da política e a data do aceite em D1. O endpoint de cadastro recebe a modalidade para a métrica agregada e não recebe as respostas. A consulta usa a autenticação administrativa existente em `/admin`, na seção **Contatos do diagnóstico gratuito**. O cadastro permite contato posterior pela equipe. Mensagens de WhatsApp não são enviadas automaticamente.

Antes de habilitar em homologação, aplique `worker/migrations/0005_discover_leads.sql`, configure `PUBLIC_TURNSTILE_SITE_KEY` no build e os segredos de verificação e versionamento da política no Worker. Em produção, o cadastro depende da política publicada. Atualize o aviso de privacidade aprovado para refletir a finalidade, a retenção e o canal de atendimento aos titulares.

A configuração `PUBLIC_DISCOVER_REGISTRATION=true` coloca o cadastro antes do questionário. A migração `0006_discover_registration.sql` registra separadamente a escolha sobre novidades. Na área administrativa, trate entradas com **Somente cadastro** como participação no diagnóstico. A escolha comercial é opcional.
