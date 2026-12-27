# BIO-IA™ Academy em homologação

A Academy reaproveita a sessão do Meu BIO-IA™, os ciclos versionados do Discovery e o gateway de IA do Grupo Aurora. A rota `/conta/discovery-intelligence/academy/` passa pela proteção do Pages e a API verifica a sessão e a configuração de ambiente no Worker. A entrega usa a arquitetura Astro, Pages, Worker e D1 existente.

| Funcionalidade | Estado |
| --- | --- |
| Trilha por competências | Governança de IA na prática, com três competências. A Academy recomenda a primeira aula pela menor dimensão pontuada no último ciclo simulado da conta. Um link do Discovery pode selecionar uma aula específica. |
| Aulas e prática | Aula textual, caso fictício, exercícios, modelos de apoio e links para referências do Knowledge. |
| Vídeo | Player protegido com suporte a requisições parciais. Exige MP4 aprovado em R2 privado e a configuração `ACADEMY_VIDEO_KEY` de homologação. A lição escrita está disponível sem o vídeo. |
| Tutor | Orientação essencial e aprofundada sob demanda. Usa o gateway existente com orçamento por conta e ambiente. Na ausência ou falha do provedor, a interface identifica a orientação editorial. |
| Avaliação | Cinco questões corrigidas deterministamente no servidor. Feedback por questão, com novas tentativas limitadas. |
| Progresso | Preserva os registros da trilha `aurora-academy-1`, escopados à conta. |
| Certificado | Todas as aulas concluídas e nota mínima de 80% na avaliação de homologação. A primeira aprovação emite um certificado persistente por conta e versão, disponível para impressão e PDF pelo navegador. |
| Privacidade | A exportação privada inclui os certificados. O tutor recebe somente material didático fictício e nível selecionado. |

## Implantação e homologação

A migração aditiva `0020_intelligence_academy_certificate.sql` cria a tabela de certificados. Aplique-a no banco separado de homologação antes de habilitar a branch. A regra de 80% e o conteúdo didático fictício são propostas para validação autoral. Certificados estão marcados como sem validade oficial.

Para homologação local use `scripts/preview-intelligence.sh` com `BIO_PREVIEW_PASSWORD` definido. A prévia usa dados fictícios, banco em memória e conta de teste. 
Execute `npm run check`, `npm run build` e `sh tests/intelligence.sh`.

A expansão do catálogo, a curadoria audiovisual, a validação com o provedor real e a aprovação dos critérios de certificação formal seguem pendentes.
