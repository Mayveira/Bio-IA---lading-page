# BIO-IA™ Discovery

Em `/discover`, a pessoa escolhe **Perfil individual de IA** ou **Maturidade organizacional de IA**. O fluxo tem três etapas, cinco perguntas por dimensão, progresso visível e retorno com respostas preservadas. O resultado é gratuito, imediato e calculado no navegador. Inclui pontuação por dimensão, radar quando há três dimensões pontuáveis, perfil, prioridades, recomendações e capítulos. O cartão PNG compartilha apenas o nome do perfil. A rota anterior `/diagnostico` permanece acessível como exercício inicial.

O arquivo versionado `src/discover/questionnaire-v1.json` transcreve as 30 perguntas e os critérios “O que avalia” enviados pela autora. As ações práticas são sugestões editoriais novas, vinculadas aos critérios de cada pergunta. `src/discover/reading.ts` registra o mapa de capítulos enviado junto ao questionário. O instrumento é uma autoavaliação orientativa, sem validação científica ou certificação profissional.

## Homologação

- Aplique as duas migrações D1. Use um ambiente separado, um domínio autorizado no Turnstile e um remetente verificado no Brevo.
- Configure `PUBLIC_TURNSTILE_SITE_KEY` no build e `TURNSTILE_SECRET`, `RATE_SECRET`, `BREVO_KEY`, `BREVO_SENDER`, `SITE_ORIGIN` e `PRIVACY_VERSION` no Worker. A versão do checkout usa a política publicada em produção. Configure `BREVO_DISCOVER_LIST` com uma lista dedicada se quiser oferecer o aceite separado para campanhas.
- Use `PUBLIC_DISCOVER_PREVIEW=true` exclusivamente para gerar uma prévia com resultado e cartão, sem envio de relatório ou eventos do navegador.
- Para coletar métricas, ative `PUBLIC_DISCOVER_METRICS_ENABLED=true` no build e `DISCOVER_METRICS_ENABLED=true` no Worker. Os contadores administrativos estão em `GET /api/admin/discover/metrics`.
- Valide o PDF em provedores de e-mail de teste. O processamento de PDF não usa inferência paga. Pages, Workers, D1, Brevo e Turnstile continuam sujeitos ao plano e ao volume. Meça CPU do Worker para PDFs e a cota real do Brevo da conta antes de abrir o envio.

## Limites das métricas

Início, conclusão, abandono, compartilhamento, intenção de compra do livro, interesse pelo Toolkit, pedido de relatório e cadastro de lead são contadores distintos. O abandono por etapa é estimado pelo retorno à escolha ou pelo evento de saída da página, que pode não ser entregue. As conversões usam a data de confirmação do pedido. A origem Discovery é identificada quando a compra começa pelo link de oferta do resultado e é registrada no pedido, sem vincular a compra a respostas. O Toolkit ainda não tem checkout ativo.
