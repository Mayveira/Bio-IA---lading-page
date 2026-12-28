# Arquitetura, segurança e privacidade · checklist

Escopo do incremento: seções 12 e 13 do Prompt Mestre. Implementação local na branch de homologação. Sem migração ou publicação remota. O produto usa o cenário fictício Grupo Aurora. Este documento não é uma avaliação de conformidade legal.

## Arquitetura tecnológica

| Camada | Estado em homologação | Próximo marco |
| --- | --- | --- |
| 1. Experiência digital | Aplicada. Astro estático, interface autenticada e componentes dos módulos. | Validação visual em dispositivos e revisão de acessibilidade. |
| 2. Identidade e acesso | Aplicada localmente. Sessões verificadas no Worker e middleware Pages; perfis existentes para administração. | Validar Access, sessões e convites na instância privada remota. |
| 3. Domínios | Aplicada no MVP. Separação por módulos e cálculo determinístico do Discovery. | Definir titularidade antes de conectar dados reais. |
| 4. Contexto e personalização | Parcial. Conta e cenário segregados; sugestão por dimensão e andamento já disponíveis. | Perfil contextual real e consentimentos de uso quando aplicáveis. |
| 5. Orquestração | Parcial. A rota escolhe o item, a perspectiva, a referência e o modo editorial ou de IA. | Generalizar para intenções e produtos adicionais quando houver casos aprovados. |
| 6. Especialistas e skills | Desenho inicial documentado. A experiência usa fluxo determinístico e uma instrução versionada. | Implementar catálogo executável, limites de ferramentas e escalonamento humano. |
| 7. Recuperação | Parcial. Knowledge busca metadados autorizados e exibe fontes identificadas. | Ingestão autorizada, ACL por documento, busca semântica e testes de recuperação. |
| 8. Gateway de modelos | Aplicado o contrato tipado e um adaptador OpenAI de homologação, com fallback editorial. | Validar provedor real e avaliar um segundo adaptador sem contratação antecipada. |
| 9. Dados e persistência | Aplicada no MVP. D1, chaves por conta e versão, exportação privada. | Isolamento por organização, retenção e exclusão verificável. |
| 10. Integrações | Parcial. Worker, Pages e D1 testados localmente; provedor de IA simulado. | Ambiente remoto isolado e testes autorizados de serviço real. |
| 11. Observabilidade | Parcial. A resposta inclui versão, modo e, quando disponíveis, tokens e latência. | Telemetria agregada, alertas operacionais, métricas de custo e trilha administrativa. |
| 12. Governança transversal | Parcial. Versões de cenário e instrução, regras de autorização, teste de regressão e limite de uso. | Aprovações editoriais, revisão humana e política operacional de incidentes. |

O Worker mantém autorização, cálculo e persistência fora do modelo. O gateway aceita um contexto curto de uma lista fixa de itens fictícios. A interface do provedor não recebe sessão, identidade, rascunhos, documentos ou ferramentas. O adaptador pede `store: false`. Retenção do fornecedor precisa de revisão contratual e configuração antes de receber dados reais.

## Security by Design e Privacy by Design

| Controle | Implementado e testado | Pendente |
| --- | --- | --- |
| Isolamento e autorização | Sessão exigida na página e na API, escopo por titular e bloqueio em modo produção. | RBAC multiempresa, evidência em ambiente remoto e gestão de acessos privilegiados. |
| Falha fechada | Binding de autorização indisponível devolve 503 sem servir a página. Respostas de página protegida, redirecionamento e erro usam cache privado, noindex e no-referrer. | Verificar cabeçalhos, rotas e bindings no host de homologação. |
| Minimização | Somente cinco campos predefinidos são enviados ao modelo. A exportação consulta os registros simulados do titular e exclui pedidos e credenciais. | Inventário do tratamento de dados reais, base legal, retenção e exclusão. |
| Entradas e saídas de IA | IDs e perspectivas validados. Três textos exigidos no retorno, limite de tamanho e resposta bruta limitada a 16 KiB. Saída inválida ou falha usa texto editorial identificado. | Avaliação semântica de precisão, avaliação humana e controles específicos para RAG. |
| Limites de uso | Janelas de 10 minutos com até seis chamadas por conta, independentemente da rede, e até 60 no ambiente. Até 320 tokens de saída e timeout de oito segundos. | Orçamento financeiro, concorrência global e alertas. |
| Secrets e rastreabilidade | Chave somente no Worker, endpoint de provedor fixo, redirecionamento externo bloqueado e referências da demo anexadas pelo servidor. | Gestão documentada de rotação, validação de ambientes e trilha de operações administrativas. |

**Verificações locais.** A suíte automatizada exercita dados extras que devem ficar fora do provedor, saída inválida ou grande demais, metadados inválidos, falha do binding, limitação por conta com mudança de IP, cota geral e regressões no acesso e na exportação. A chave e o provedor dessas verificações são fictícios. Os limites são de quantidade de chamadas e tokens, sem estimativa de cobrança real.
