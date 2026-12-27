# Baseline e plano de execução

Repositório Mayveira/Bio-IA---Lading-page-, branch de origem local `codex/bio-ia-plataforma`, HEAD anterior `3bcc8f0`. A cópia de trabalho continha alterações de etapas anteriores. O snapshot local `78d420c` preserva esses arquivos de código. Os diretórios de arte existentes foram copiados para o build local e excluídos dos commits novos. A referência local de `origin/main` era `15f40ea`. O token GitHub disponível foi reportado como inválido. PRs, branches remotas atuais e pipelines hospedados permanecem sem confirmação. Não há `.github/workflows` na cópia inspecionada.

## Inventário e evidências

| Área | Arquitetura e estado observado |
| --- | --- |
| Site | Astro estático, layouts e CSS existentes. Pages encaminha APIs ao Worker via binding. Build local gera 19 rotas. |
| Discovery | Bancos de perguntas JSON, pontuação determinística, dois fluxos, devolutiva e código de entrega. A versão em produção tem auditorias próprias e não coincide integralmente com o build de referência. |
| Conta e administração | Implementações locais para cadastro, confirmação, sessão, RBAC e métricas. D1, Access e Brevo reais ainda exigem homologação. |
| Toolkit | Prontuário, instrumentos, armazenamento no navegador e exportação local. Há integração experimental de modelo local e controles comerciais. |
| Comércio | Worker com Pix, Asaas, Brevo, R2, rotinas agendadas e vendas desligadas na configuração de homologação. Sem chamadas externas nesta fase. |
| Deploy | Configuração Pages e Worker, D1 e R2 de homologação. Não reutilizar bancos, buckets ou chaves de produção. |

## Sequência aprovada pelo escopo

1. Registrar baseline, isolamento e critérios de regressão.
2. Entregar cenário fictício autenticado, explicações contextuais, roadmap e indicadores. Proteger tanto a página quanto a API. Acrescentar integração opcional de modelo com orçamento por usuário e fonte rastreável.
3. Vincular avaliações reais somente após verificar o esquema do D1 que recebe os resultados, identidade verificada, vínculo de titularidade e versão do instrumento.
4. Evoluir Meu BIO-IA, depois Knowledge e Academy. Consulting, Mentoring, Lab e comercial seguem após validar o fluxo com usuários.

Baseline executada antes do trabalho. `npm run check` e `npm run build` passaram. A suíte de integração encerrou com erro genérico no runner. A enumeração de navegador encontrou 22 testes. As quatro auditorias existentes no artefato de Sites passaram. Nenhuma publicação ou migração remota foi realizada.
