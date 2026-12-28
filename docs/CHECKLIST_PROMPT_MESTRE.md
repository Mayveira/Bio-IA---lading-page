# Checklist do Prompt Mestre · BIO-IA™

**Ambiente:** branch `codex/discovery-intelligence-homologacao`. Evidências referentes à prévia local com dados fictícios. A produção permanece fora do escopo. O módulo exige sessão na página e na API e retorna 404 quando executado em modo de produção.

**Como ler:** **Verificado** significa que há implementação e evidência no escopo descrito. **Parcial** indica entrega limitada, validação pendente ou desenho sem execução. **Pendente** indica ausência da funcionalidade solicitada.

| Seção | Estado | Evidência e lacunas |
|---|---|---|
| 1 · Missão | Parcial | Jornada de diagnóstico, ação e reavaliação demonstrada com o Grupo Aurora. Uso do livro como base autorizada de conhecimento fica para Knowledge. |
| 2 · Diretrizes | Parcial | Baseline `78d420c`, documentação de inspeção `813fffd`, branch isolada e commits incrementais. Inventário e configurações locais verificados. PRs e pipelines remotos não confirmados. |
| 3 · Visão | Parcial | Perfil autenticado e nove perspectivas. Personalização por objetivo, experiência e segmento ainda não implementada. |
| 4.1 · Discovery | Parcial | Diagnósticos públicos preservados. Na prévia: diagnóstico executivo, mapa, riscos e lacunas, 15 perguntas organizacionais com cálculo existente, histórico por conta, comparação versionada, relatório visual do último ciclo, CSV por ciclo e sugestão de próxima atividade. A prévia privada inclui devolutiva individual e organizacional e impressão do relatório em A4. Faltam questionários adaptativos, histórico real e homologação completa da jornada. |
| 4.2 · Academy | Parcial | Trilha inicial de governança com três aulas, exercícios corrigidos no servidor, feedback, referências e progresso privado. O Discovery recomenda uma aula pela dimensão prioritária. Avaliação final, certificado privado de homologação, tutor contextual e player privado integrados. Catálogo ampliado, vídeos aprovados e provedor real pendentes. |
| 4.3 · Consulting | Parcial | Planejamento privado para o Grupo Aurora com objetivo fictício editável, atividade do roadmap, prioridades, responsáveis, riscos e evidências sugeridas. Inclui plano com várias iniciativas, prazos, critérios de aceite, evidência de conclusão e contadores de execução. Cada iniciativa registra execução, aprovação, consulta e comunicação, além de meta e último resultado medido com data e evidência. O histórico preserva valor, meta na medição, data e evidência. O titular pode enviar uma medição para revisão. A administração aprova ou solicita ajustes com comentário, sem revisar o próprio registro. As iniciativas podem ser vinculadas a um ciclo organizacional simulado da conta. Faltam projetos por organização, revisores por projeto e atendimento humano. |
| 4.4 · Mentoring | Parcial | PDI privado e fictício com competência, autopercepção, objetivo, prática adaptada, reflexão e acompanhamento. Ligações com Discovery e Academy. Avaliação formativa com seis situações, feedback, recomendação para o PDI e comparação das duas últimas tentativas. Inclui três simulações de liderança com feedback, reflexão e passagem para o PDI. A homologação permite solicitar, responder, agendar e cancelar sessões fictícias de 30 minutos, com fila administrativa e prevenção de conflito. Inclui agenda administrativa de sessões fictícias e exportação privada de evento para calendário. Validação formal, trilhas completas, sincronização com agenda externa e notificações pendentes. |
| 4.5 · Knowledge | Parcial | Biblioteca privada com catálogo inicial, busca textual e filtros por origem e dimensão. O livro aponta para sua apresentação oficial. Inclui consulta extrativa com fontes, leitura por papel e catálogo editorial com rascunho, publicação em homologação, arquivamento e histórico de revisões. Ingestão de acervo autorizado e busca por embeddings pendentes. |
| 4.6 · Lab | Parcial | Simulador privado de decisões e riscos do Grupo Aurora, com três casos e comparação de consequências, riscos e evidências. Histórico privado opcional, recuperado ao reabrir e incluído na exportação da conta. O Toolkit preexistente traz instrumentos. Simulação quantitativa versionada, modelo de plano para download, conexão ao Consulting e orientação contextual sob demanda. O provedor de IA real e instrumentos adicionais ainda dependem de homologação. |
| 5 · Camada Intelligence | Parcial | Orquestração compartilhada de Discovery, Academy e Lab com dez perfis especializados versionados, limites compartilhados e resposta editorial. Cobertura dos outros módulos, avaliação com provedor real e ferramentas adicionais pendentes. |
| 6 · Explicação contextual | Parcial | Explicação sob demanda em indicadores e fases, com nove perspectivas e referência fixa. Teste com provedor simulado e fallback editorial. Discovery oferece oito intenções de orientação e consulta de referências autorizadas, comparação determinística de ciclos e recomendação de uma aula no painel. Faltam provedor real e cobertura de todos os elementos. |
| 7 · Adaptive Consulting | Parcial | Ciclo de diagnóstico, explicação, andamento, evidência, reavaliação e comparação. A última nota mais baixa sugere uma atividade pela regra versionada da demo. Meu BIO-IA™ apresenta a próxima etapa conforme iniciativas vinculadas e estado da revisão de evidências, sem recálculo de maturidade. Ainda faltam jornadas por organização e integração com cursos reais. |
| 8 · Roadmap | Parcial | 180 dias, quatro apresentações, atividades, dependências, responsáveis, evidências, critérios e andamento por conta. Reutilização em múltiplos cenários e edição do plano ainda pendentes. |
| 9 · Meu BIO-IA | Parcial | Painel privado reúne último ciclo, andamento do roadmap, Academy, Consulting e objetivo do Mentoring, com próximo passo justificado. Pedidos permanecem no código de referência. A conta pode consultar e exportar os próprios dados simulados. O monitoramento administrativo do Discovery inclui série diária, estados em tela, notas armazenadas e filtros por período. Histórico real, exclusão autogerida e histórico de IA pendentes. |
| 10 · Multiempresa | Pendente | Há segregação por conta nas tabelas da demo. Não há cadastro de organizações, funções corporativas ou segregação multiempresa implementada. |
| 11 · RAG | Pendente | Fontes estáticas e rastreáveis da simulação. Faltam ingestão aprovada, ACL documental, pesquisa híbrida, citações recuperadas e testes de recuperação. |
| 12 · Arquitetura | Parcial | Astro, Pages, Worker e D1 reutilizados. Gateway tipado com um adaptador, timeout e cotas por conta e ambiente. Notas e permissões ficam em fluxos determinísticos. Segundo provedor, observabilidade e arquitetura corporativa pendentes. |
| 13 · Segurança e privacidade | Parcial | Sessão, autorização, controle de origem, segregação por conta, saída do modelo validada, limites e bloqueio de produção testados. O middleware bloqueia a página quando o serviço de autorização falha. Exportação autenticada de resultado e registros da própria simulação. Retenção formal, exclusão, auditoria completa, incidentes e avaliação LGPD pendentes. |
| 14 · UX/UI | Parcial | Interface responsiva implementada em CSS, estados de feedback e controles semânticos. Validação visual em navegador, tablet e auditoria de acessibilidade ainda pendentes. |
| 15 · Administração editorial | Pendente | Administração preexistente não cobre o fluxo editorial, aprovação, conteúdos por perspectiva ou versionamento de publicação. |
| 16 · Comercial | Parcial | Há fluxos de comércio no repositório de referência. Planos, cupons, assinatura, licenciamento e limites por plano não foram integrados à evolução da plataforma. |
| 17 · Custos e desempenho | Parcial | Limite de frequência, teto de tokens, timeout e modo editorial. Painel de custos, orçamento por organização, cache e processamento assíncrono pendentes. |
| 18 · Qualidade de IA | Parcial | Testes distinguem explicação editorial, provedor simulado e indisponibilidade. Faltam avaliação estruturada da qualidade com provedor real e conjuntos para RAG, custo e latência. |
| 19 · Priorização | Parcial | Fase 0 registrada; Fase 1 em homologação local; Fase 2 cobre conta e jornada simulada. Fase 3 iniciada pelo catálogo Knowledge e pela trilha fictícia Academy. Fase 4 iniciada pelo Lab, pelo plano do Consulting e pelo PDI do Mentoring. Atendimento humano e fase 5 seguem no backlog. |
| 20 · Grupo Aurora | Parcial | Cenário fictício, 32/100 inicial, mapa, nove perspectivas, riscos, metas, roadmap e recomendações. As orientações de IA real ainda não foram homologadas. |
| 21 · Aceite | Parcial | Build, tipos, regressões disponíveis e fluxo HTTP autenticado verificados. Revisão visual, configuração remota privada e integrações reais ainda pendentes. |
| 22 · Entregáveis | Parcial | O índice abaixo localiza as evidências e distingue documentação de funcionalidade validada. |
| 23 · Execução | Parcial | Benchmarking documentado, alterações incrementais e testes locais. Sem publicação em produção ou contratação. Revisão em PR não confirmada pelo GitHub. |
| 24 · Ordem de execução | Verificado | Inspeção, baseline, plano e implementação incremental em branch isolada. Este estado se refere à ordem de trabalho, não ao aceite integral da plataforma. |

## Índice dos 20 entregáveis

| # | Entregável | Onde está e estado |
|---|---|---|
| 1 | Diagnóstico técnico | [Baseline](INTELLIGENCE_BASELINE.md), inspeção local com lacunas remotas |
| 2 | Product Blueprint | [Discovery Intelligence](DISCOVERY_INTELLIGENCE.md), escopo inicial |
| 3 | Arquitetura de referência | [Discovery Intelligence](DISCOVERY_INTELLIGENCE.md), MVP |
| 4 | Diagrama de componentes | [Discovery Intelligence](DISCOVERY_INTELLIGENCE.md), Mermaid |
| 5 | Modelo de dados | [Discovery Intelligence](DISCOVERY_INTELLIGENCE.md) e migrações 0014–0015 |
| 6 | Mapa de integrações | [Discovery Intelligence](DISCOVERY_INTELLIGENCE.md), distingue integração prevista e validada |
| 7 | Catálogo de especialistas | [Discovery Intelligence](DISCOVERY_INTELLIGENCE.md), desenho inicial |
| 8 | Catálogo de Agent Skills | [Discovery Intelligence](DISCOVERY_INTELLIGENCE.md), desenho inicial |
| 9 | Fluxos de experiência | [Discovery Intelligence](DISCOVERY_INTELLIGENCE.md), jornada da demo |
| 10 | Design System | [Design System](DESIGN_SYSTEM.md) e seção de UI da prévia |
| 11 | Backlog | Este checklist e [Discovery Intelligence](DISCOVERY_INTELLIGENCE.md) |
| 12 | Roadmap de implementação | [Baseline](INTELLIGENCE_BASELINE.md) e fases neste checklist |
| 13 | Matriz de riscos | [Discovery Intelligence](DISCOVERY_INTELLIGENCE.md), riscos do MVP |
| 14 | Segurança e governança | [Security](SECURITY.md) e [Discovery Intelligence](DISCOVERY_INTELLIGENCE.md) |
| 15 | Avaliação de IA | [Discovery Intelligence](DISCOVERY_INTELLIGENCE.md), estratégia inicial sem avaliação real do modelo |
| 16 | Plano de testes | [Test Plan](TEST_PLAN.md) e suíte `tests/intelligence.sh` |
| 17 | ADRs | [Discovery Intelligence](DISCOVERY_INTELLIGENCE.md), decisões da homologação |
| 18 | Changelog | [Discovery Intelligence](DISCOVERY_INTELLIGENCE.md) e commits da branch |
| 19 | Regressões | [Baseline](INTELLIGENCE_BASELINE.md) e resultados incrementais documentados |
| 20 | Prévia funcional | `scripts/preview-intelligence.sh`, loopback autenticado; homologação remota pendente |

## Próximas etapas em ordem de dependência

1. Revisar visualmente o fluxo e validar uma instância privada com login e dados fictícios. Validar separadamente um provedor real, se autorizado.
2. Validar vínculo de titularidade e versões antes de conectar o histórico real ao Meu BIO-IA.
3. Evoluir o catálogo Knowledge com fontes aprovadas e permissões por documento, antes de integrar a Academy. Consulting, Mentoring, Lab e multiempresa seguem as dependências do plano.

Checklist detalhado das seções 12 e 13 em [Arquitetura, segurança e privacidade](ARQUITETURA_SEGURANCA_PRIVACIDADE.md).

[Inventário do Discovery e revisão do relatório](DISCOVERY_INVENTARIO_E_RELATORIO.md).
