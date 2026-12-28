# Discovery Intelligence · homologação

## Product Blueprint e fluxo

**Conhecer → Diagnosticar → Transformar → Evoluir.** O Discovery entrega a avaliação. A primeira jornada autenticada apresenta a situação, explica indicadores por perspectiva e oferece um plano com critérios de aceite. O Grupo Aurora é fictício. A nota inicial de governança de 32/100 e as metas são premissas editoriais da demo. A pontuação do Discovery existente continua a ser calculada pelo instrumento atual.

**Fluxo de experiência.** Entrar em Minha conta → Explorar Discovery Intelligence → Ler o diagnóstico executivo → Selecionar um indicador ou atividade → Selecionar uma perspectiva → Consultar explicação, ação, risco e referência → Explorar o roadmap em linha do tempo, fases, lista ou quadro. Academy, Knowledge, Consulting, Mentoring e Lab permanecem no backlog. Os exercícios citados no roadmap são propostas, sem cursos publicados.

**Design System.** Astro e Lato existentes. Azul profundo `#102A43`, dourado `#B49A60`, marfim `#F5F2EA` e verde `#477D77`. Indicadores com texto e barra sem dependência de cor, controles nativos de seleção, botões rotulados, foco explícito e mensagens anunciadas. Grade fluida e ordem de leitura linear.

## Arquitetura de referência e mapa de integrações

```mermaid
flowchart LR
  UI["Minha conta · Astro"] --> P["Pages · middleware autenticado"]
  UI --> A["API da conta · Worker"]
  P --> A
  A --> D["D1 · conta e sessão"]
  A --> G["Contexto permitido · Grupo Aurora"]
  G --> E["Explicação editorial"]
  G --> M["Gateway opcional · OpenAI"]
  M --> V["Validação de resposta"]
  V --> UI
  E --> UI
```

| Componente | Integração e limite |
| --- | --- |
| Sessão | D1 e cookie existente. A página consulta a API por service binding. A API verifica a sessão antes de devolver qualquer cenário. |
| Disponibilidade | Flag no Worker desligada por padrão. Operação permitida apenas com `MODE=local` ou `MODE=homologacao`, mesmo se alguém ligar a flag em produção. |
| Gateway | Um adaptador OpenAI fixo e opcional. Sem chave, usa texto editorial identificado. Falha ou resposta inválida tem estado identificado, sem repetir a chamada. Nenhuma chave foi configurada ou serviço pago contratado. |
| Brevo e Access | Usam a arquitetura já existente para confirmação e administração. Nenhuma entrega real foi disparada. |
| RAG | Fora da fase. Fontes da demonstração são registradas no Worker, sem indexar livro, PDF ou documentos de clientes. |

### Alternativas para o gateway

OpenAI foi o único adaptador implementado. Deve ser avaliado em homologação por aderência ao português, validação de formato, custo e privacidade. Workers AI pode reduzir a complexidade de integração na Cloudflare, mas requer comparar qualidade, disponibilidade e termos de tratamento. Modelos locais reduzem a dependência de um serviço remoto, com maior exigência de capacidade no dispositivo ou servidor. Nenhuma comparação real de custo ou latência entre provedores foi executada.

## Modelo de dados

| Entidade | Dados da fase |
| --- | --- |
| Cenário | ID lógico, versão, organização fictícia, indicadores, perspectivas e catálogo de fontes. |
| Indicador | ID, unidade, valor inicial simulado, meta proposta, contexto, risco e ação editorial. |
| Fase | ID, janela de dias, responsável sugerido, dependência, atividade, entrega, evidência, aceite, risco e treinamento sugerido. |
| Explicação | Item, perspectiva validada, versão de cenário e instruções, modo, fonte, texto da explicação, ação e risco. Modelo, tokens e latência somente quando retornados pela integração. |
| Identidade | Contas e sessões existentes. A migração `0014_intelligence_progress.sql` adiciona o andamento da demonstração, isolado por conta, versão de cenário e fase. Não há armazenamento de prompts ou de saídas da demo. |

Para avaliações reais, versionar diagnóstico, rubrica, respostas e evidências com vínculo de titularidade. Dados institucionais futuros precisam de `organization_id` nas entidades e nas consultas antes de receber dados de mais de uma organização. Metas e resultados medidos terão campos distintos.

## Especialistas e Agent Skills

O MVP usa roteamento por perspectivas, com um gateway e sem agentes autônomos. Catálogo inicial de desenho para evolução:

| Especialista | Escopo | Encaminhamento humano |
| --- | --- | --- |
| Estratégia e negócios | Priorizar ações e explicitar dependências | Investimentos e compromissos formais |
| Arquitetura e dados | Definir evidências verificáveis e dependências | Aprovação de arquitetura |
| Governança e riscos | Explicar controles, responsáveis e revisão | Aceite de risco |
| Educação e aprendizagem | Desenvolver exemplos e exercícios | Validação e certificação |

Skills previstas e fronteiras. **Explicar indicador** lê contexto autorizado. **Propor ação** sugere uma atividade sem gravá-la. **Apresentar fonte** devolve IDs resolvidos no servidor. **Comparar avaliações** precisa de vínculo de titularidade e rubrica comparável, e permanece pendente. **Registrar evidência** fica para uma fase posterior, com autorização e auditoria. O modelo atual não tem ferramentas de escrita.

## Segurança, privacidade e custos

Autenticação e autorização no servidor, proteção de origem em POST, cache privado e ausência de indexação. O cliente envia apenas identificador e perspectiva. O contexto do modelo contém somente premissas fictícias previamente selecionadas pelo Worker. A resposta é tratada como texto e validada por formato e tamanho. A referência é anexada pelo servidor e identifica o contexto da demo. A fonte não comprova por si só a qualidade de uma resposta gerada. O modelo não faz cálculos nem escreve na base.

Orçamento inicial. Modelo fixo, até 320 tokens de saída, prazo de 8 segundos, limite de 6 chamadas por conta e 60 no ambiente, em janela de 10 minutos, reutilizando o limitador do Worker. A resposta expõe tokens e latência quando disponíveis. Limite financeiro por organização e consolidação de custos ainda não existem.

| Risco | Controle atual | Pendente |
| --- | --- | --- |
| Exposição em produção | Flag mais modo permitido e verificação em página/API | Validar binding e configuração do ambiente privado remoto |
| Mistura de dados reais e simulação | Fixture exclusiva e rótulos de simulação | Política de titularidade e isolamento corporativo |
| Resposta incorreta ou fonte insuficiente | Contexto limitado, referência explícita e fallback | Avaliação humana do conteúdo gerado e validação semântica |
| Crescimento de custo | Limites por chamada e de frequência | Tetos financeiros globais, relatórios de uso |
| Vazamento em RAG | Sem ingestão de material autoral nesta fase | ACL por fonte, retenção, avaliação de recuperação e proteção contra injeção |

## Avaliação, testes e decisões

Avaliar explicações por perspectiva quanto à fidelidade a números, distinção de meta, referência, ação executável, clareza e risco. Um conjunto inicial deve cobrir as nove perspectivas, valores zero, metas não atingidas, referências ausentes e recusa de acesso. Qualidade de modelo real, latência e custos de produção dependem de homologação. Nenhum resultado simulado representa eficácia da metodologia.

**ADRs.** 01 · Reutilizar Astro, Worker e D1 para reduzir migração. 02 · Conteúdo da demo exclusivamente no servidor e dois controles de acesso. 03 · Orquestração determinística e adaptador de modelo opcional. 04 · Avaliação oficial independente do LLM. 05 · Adiar ingestão autoral, publicação e qualquer integração cobrável.

**Regressões.** Typecheck e build passaram antes da alteração. Os quatro testes do artefato público passaram na baseline. O teste isolado `sh tests/intelligence.sh` usa SQLite em memória, e-mail simulado e modelo simulado. Verifica login, acesso por sessão, bloqueio de produção, nove perspectivas, rejeição de IDs inválidos, minimização do payload e tratamento de erro do fornecedor. A suíte geral de integração falhou na baseline. A tentativa do Playwright para Discovery não iniciou o servidor de testes. A prévia local respondeu ponta a ponta via HTTP usando a sessão da conta fictícia, retornou 401 antes do login para a API, entregou a página privada após login e apresentou cenário e explicação editorial. A revisão visual do navegador permanece pendente.

## Backlog e roadmap

1. Homologar navegação, login real, isolamento e configurações de prévia. Coletar comentários com o cenário fictício.
2. Conectar histórico real após verificar titularidade, esquema e critérios de acesso. A demo já registra andamento e evidências fictícias, por conta e versão de cenário.
3. Estender Knowledge e Academy com conteúdo aprovado, fluxo editorial, ACL por documento, recuperação avaliada e trilhas.
4. Integrar Consulting, Mentoring e Lab com acompanhamento, agenda e instrumentos autorizados.
5. Evoluir organizações, perfis corporativos, produtos, entitlements, assinaturas e cobrança apenas após aprovação.

## Incremento · andamento do roadmap

O usuário pode marcar uma fase como a fazer, em andamento ou concluída. Concluir exige uma evidência fictícia de até 600 caracteres. O contador indica as fases concluídas. Registrar uma atividade não altera a nota de maturidade. A API obtém a conta da sessão e grava somente nessa conta e versão de cenário. O texto não é enviado ao modelo. Conflitos entre abas são rejeitados com HTTP 409, com opção de carregar a versão salva. Para homologar fora da prévia local, aplicar a migração 0014 exclusivamente no D1 isolado.

Verificações deste incremento. Teste isolado de duas contas, validação da evidência, tentativa de forjar a conta, concorrência, controles de origem, nota invariável e bloqueio de produção. Prévia local via HTTP validada após login, incluindo persistência por releitura e rejeição de uma revisão obsoleta. A tentativa de Chromium iniciou o navegador, mas a navegação local abortou ou expirou, portanto a revisão visual permanece pendente.

## Incremento · ciclos de reavaliação

Na sessão autenticada, a reavaliação usa as 15 perguntas organizacionais e o cálculo determinístico do repositório de referência. O servidor calcula e salva um snapshot por conta e cenário. A migração 0015 cria histórico separado das avaliações reais. A API valida as versões do questionário e do cálculo e expõe os 20 ciclos mais recentes da conta. Repetir a mesma solicitação devolve o resultado salvo. Reutilizar o identificador com outras respostas retorna conflito.

A comparação usa o ciclo anterior com as mesmas versões e duas notas gerais disponíveis. As premissas de 32/100 e 65/100 da demonstração de governança ficam fora do comparativo do questionário organizacional. Respostas insuficientes podem resultar em um ciclo salvo sem nota geral. Nenhuma ação do roadmap altera a nota. A prévia local aplica a migração em memória. Em homologação remota, aplicar a migração somente ao D1 isolado.

Validação do incremento. O teste isolado cobre 50/100 e 75/100 na escala existente, diferença de 25 pontos, ausência de nota, solicitação repetida, conflito, versão obsoleta, autorização, isolamento e bloqueio em produção.

**Changelog.** Baseline separada. Primeira jornada privada com mapa de maturidade, nove perspectivas, roadmap de 180 dias, fontes fictícias rastreáveis, integração opcional, e testes de isolamento. Foram adicionados arquivos em `worker`, `functions/conta`, `src/pages/conta`, `src/intelligence`, `scripts` e `tests`. O Discovery público, rubrica, vendas e dados reais ficaram fora das mudanças da fase.

## Prévia funcional

Execute localmente com Node 24. A conta fictícia é `aurora@example.test`. A senha é a escolhida em `BIO_PREVIEW_PASSWORD`. O banco existe somente em memória, o servidor escuta apenas no loopback e as integrações externas ficam desligadas.

```sh
BIO_PREVIEW_PASSWORD='escolha-uma-senha-local' sh scripts/preview-intelligence.sh
```

Acesse `http://localhost:3088/conta/`. Para homologação remota, configure uma instância privada e independente, proteja-a com Access e ligue a flag somente no Worker de homologação. As contas e materiais reais não devem ser copiados para essa instância.

## Benchmarking de referência

- [Coursera for Enterprise](https://www.coursera.org/enterprise) · Aprendizagem corporativa orientada a competências. Aplicação futura na Academy, com conteúdo e nível de profundidade definidos.
- [BetterUp for Organizations](https://www.betterup.com/platform) · Jornada de desenvolvimento e acompanhamento. Aplicação na conexão entre diagnóstico, atividades e reavaliação.
- [Microsoft Power BI · Row-level security](https://learn.microsoft.com/en-us/fabric/security/service-admin-row-level-security) · Limites no acesso aos dados analíticos. Aplicação no desenho de titularidade e segregação por organização no servidor.
- [Microsoft Power BI · Drillthrough](https://learn.microsoft.com/en-us/power-bi/create-reports/desktop-drillthrough) · Exploração orientada pelo indicador selecionado. Aplicação no botão contextual de cada resultado e atividade.

## Incremento · recomendações e exportação da reavaliação

O último ciclo salvo pode sugerir uma atividade do roadmap pela menor nota disponível. A regra `aurora-priority-1` liga Base ao inventário, Inteligência à revisão de casos críticos e Organização à reavaliação. Empates são explícitos e a ordem do instrumento determina a primeira sugestão. Um ciclo parcial traz aviso e um ciclo sem notas ou sem lacunas entre as dimensões disponíveis não gera sugestão. A regra é exclusiva da simulação e não grava novas atividades, não recalcula notas nem envia dados ao modelo.

Cada ciclo pode ser baixado como CSV autenticado. O arquivo contém contexto fictício, data, versões, notas e sugestão quando disponível. Respostas brutas, evidências livres, e-mail e nome da conta ficam fora do arquivo. A consulta exige titularidade e retorna 404 para ciclo de outra conta. Nada foi migrado remotamente.

O [checklist do Prompt Mestre](CHECKLIST_PROMPT_MESTRE.md) reúne o estado da implementação e o índice dos 20 entregáveis.

## Incremento · biblioteca Knowledge

A jornada privada liga a dimensão recomendada a um catálogo com seis referências. A API oferece busca por palavras sem distinção de maiúsculas e acentos, filtro por origem e dimensão. A página e a API reutilizam os controles de sessão e de ambiente. Cada registro indica título, editor, origem, temas e link. A versão inicial usa metadados estáticos e não requer migração.

O catálogo distingue a apresentação pública do livro, referências externas do NIST e da OCDE e os dois materiais fictícios do Grupo Aurora. Os endereços públicos retornaram HTTP 200 durante a verificação. A fase entrega descoberta de fontes. Indexação de documentos, busca semântica, RAG e cursos continuam pendentes.

## Incremento · Academy

A trilha fictícia **Governança de IA na prática** cobre inventário e responsabilidades, revisão humana e reavaliação com evidências. O Discovery leva à aula da dimensão prioritária. Cada aula explicita a competência e liga ao catálogo Knowledge para aprofundamento.

O Worker corrige os exercícios de forma determinística e o catálogo de aulas omite o gabarito. A migração 0016 grava somente conclusões por conta, versão da trilha e aula, sem armazenar respostas incorretas. Repetir uma resposta correta não duplica o progresso. A regra de conclusão da aula não afeta a nota do Discovery. Certificação, tutores, vídeos e curadoria editorial continuam pendentes. O serviço de prévia cria a tabela apenas em memória.

## Incremento · Lab

Dois casos fictícios tratam da liberação de triagem com IA e da demonstração de evolução de maturidade. Cada caso oferece três decisões. A pessoa pode comparar, na mesma sessão da página, a consequência simulada, os riscos e a evidência sugerida. Cada resultado aponta para o roadmap fictício e o caso liga às referências da respectiva dimensão no Knowledge.

O Worker valida a versão do cenário e as opções permitidas, com sessão exigida e controle de origem no envio. Consequências são editoriais, calculadas pela escolha e sem chamadas a modelos. Decisões não são persistidas e não alteram a nota de maturidade. Sem migração adicional. Os testes verificam os seis caminhos, as opções inválidas, as versões obsoletas, o bloqueio anônimo e o bloqueio em produção.

## Incremento · Consulting

O módulo privado permite transformar uma atividade do Grupo Aurora em plano de ação com objetivo fictício, responsável sugerido, prazo, dependência, risco, entregável e critério de aceite. A recomendação do Discovery pode abrir o formulário com a atividade correspondente. Um rascunho já salvo tem precedência sobre essa sugestão. O plano é uma proposta de simulação, com conteúdo editorial derivado do roadmap. Nenhum pedido de atendimento humano é enviado.

A migração 0017 guarda um rascunho por conta e versão do plano e aplica controle de revisão para impedir sobrescrita silenciosa entre abas. O texto do objetivo fica no banco da homologação e não é enviado ao modelo. Testes cobrem os campos permitidos, recarga, concorrência, isolamento e bloqueio em produção.

## Incremento · Mentoring

O PDI fictício do Grupo Aurora combina três competências, três níveis de autopercepção, objetivo, prática sugerida, critério de revisão e reflexão. Uma recomendação do Discovery pode sugerir a competência. A prática é selecionada de forma editorial pela combinação escolhida, e leva à aula relevante na Academy. A autopercepção não é uma avaliação formal nem altera a nota do Discovery. Atendimento e agenda humana ficam pendentes.

A migração 0018 grava um plano por conta e versão, com controle de revisão. Marcar como revisado exige uma reflexão fictícia. Os textos não são enviados ao modelo. Os testes cobrem práticas distintas por nível, validação de revisão, isolamento de conta, conflito de edição e bloqueio em produção.

## Incremento · Meu BIO-IA™

O painel privado reúne, para a conta autenticada, o último ciclo do Discovery, as fases concluídas no roadmap, as aulas concluídas, a presença de um plano de Consulting e o objetivo salvo no Mentoring. O próximo passo vem de regras determinísticas com justificativa. A prioridade começa por um ciclo comparável, segue pela lacuna com atividade aberta ou pelo restante do roadmap, depois pela trilha, plano de ação e revisão do desenvolvimento.

O painel lê as tabelas de simulação e acompanha a versão vigente de cada módulo. Não há migração nova, escrita a partir do painel ou envio de dados ao modelo. Os testes confirmam ausência de acesso anônimo, isolamento entre duas contas, sugestão coerente com a dimensão prioritária e bloqueio em produção. Histórico real e configuração de privacidade da conta permanecem pendentes.

## Incremento · transparência e exportação da simulação

No Meu BIO-IA, a área Privacidade da simulação contabiliza os registros associados à conta e oferece exportação em JSON. O arquivo inclui ciclos e respostas simulados, andamento e evidências, aulas concluídas e rascunhos do Consulting e Mentoring. Exportação somente da própria conta, com sessão, controle de ambiente e resposta privada sem cache. Nenhum dado de credencial, pedido ou diagnóstico real é consultado. Partes acima de 200 registros por categoria são baixadas separadamente. Evite alterar os dados entre downloads caso queira manter as partes consistentes.

Nenhuma migração nova e nenhum provedor externo envolvido. Os testes usam duas contas, valores fictícios e um conjunto com mais de 200 registros para verificar paginação, autorização e ausência de dados cruzados. Esta funcionalidade é limitada à homologação. Exclusão e retenção formal ainda precisam de implementação e validação.

## Incremento · arquitetura e controles do gateway

O contrato do gateway foi separado do orquestrador. O adaptador mantém o contexto fictício em uma lista fixa de campos e valida a resposta bruta e estruturada antes de devolvê-la. A página usa cabeçalhos privados mesmo quando o serviço de autorização falha. Veja o [checklist de arquitetura, segurança e privacidade](ARQUITETURA_SEGURANCA_PRIVACIDADE.md) para os testes, limites e pendências.
