# Inventário do Discovery e revisão do relatório

## O que existe hoje

| Ambiente ou recurso | Estado e evidência |
| --- | --- |
| Discovery público | O artefato publicado está em um repositório de Sites separado. Contém diagnósticos individual e organizacional, questionários por dimensão, cadastro, devolutiva e envio do resultado à API. As quatro auditorias disponíveis cobrem fluxo simulado, cálculo, escalas e devolutiva. Este incremento não publica nem altera aquele artefato. |
| Área logada | Grupo Aurora fictício, com premissas de governança, mapa de maturidade, explicações em nove perspectivas e roadmap de 180 dias. O módulo exige sessão, fica bloqueado em modo de produção e usa tabelas separadas dos diagnósticos reais. |
| Reavaliação | Questionários individual e organizacional de 15 itens cada, com cálculo determinístico, versão do instrumento, histórico por conta e modalidade e comparação de ciclos compatíveis. O histórico real dos participantes ainda não está associado às contas da prévia. |
| Acompanhamento | Andamento e evidências simuladas no roadmap. O último ciclo pode sugerir uma atividade, com links para Knowledge, Academy, Consulting e Mentoring. O Meu BIO-IA resume a jornada. |
| Exportação | CSV privado por ciclo e JSON privado dos registros simulados da conta. O CSV contém modalidade e notas, com sugestão de ação para o ciclo organizacional quando disponível. A leitura visual pode ser impressa ou salva em PDF pelo navegador. |
| IA | Explicações editoriais operacionais. O gateway foi testado com fornecedor simulado; nenhuma resposta de fornecedor real é usada como evidência de precisão. |

## Novo relatório do último ciclo

A leitura começa pela nota geral e pela variação desde o ciclo anterior com as mesmas versões. Cada dimensão tem nota textual, barra, variação, cobertura de respostas aplicáveis e, quando registradas, práticas observadas e recomendações produzidas pelas regras existentes. A menor nota disponível recebe destaque, inclusive em caso de empate. Uma dimensão sem nota não recebe barra. Um ciclo sem nota geral explica o requisito mínimo de cobertura.

Os questionários mais recentes persistem a cobertura, as práticas e as recomendações como parte do resultado. Os resultados antigos continuam legíveis sem inferir esses dados. Os scores existentes, os requisitos de cobertura e as versões do questionário e do cálculo permanecem os mesmos. A área de método fica recolhida até ser solicitada. Os ciclos anteriores ficam em um histórico compacto. O próximo passo com ligações aos módulos continua junto do relatório.

A prévia visual usa dados sintéticos e foi renderizada no Chromium em 390 px e 1440 px. O teste de apresentação verificou presença das três barras, variação do total e ausência de rolagem horizontal. As capturas são uma demonstração de interface com respostas simuladas, distinta de um teste de navegação autenticada em navegador. Os testes do Worker exercitam cobertura válida e insuficiente, compatibilidade com ciclos antigos, comparação de scores, persistência, acesso por sessão e bloqueio de produção.

## O que precisa ser desenvolvido

1. Validar a experiência inteira em homologação privada com navegador e login reais. Verificar teclado, contraste e leitor de tela, incluindo ciclos incompletos.
2. Conectar o histórico real ao Meu BIO-IA após confirmar a origem das avaliações, conferir titularidade e validar as versões do instrumento. Garantir que a pessoa só pode consultar seus resultados.
3. Revisar a versão A4 com a autora e decidir se é necessário um PDF gerado no servidor. A impressão atual é local e exclui a navegação e os formulários.
4. Validar com a autora a interpretação por perfil e, se aprovado, aprofundar as recomendações individuais por competência.
5. Homologar o provedor de IA e avaliar a aderência das explicações à metodologia. Separar explicitamente interpretação, fatos e recomendações.
6. Avaliar exportação visual e periodicidade com a autora antes de replicar qualquer alteração no Discovery público.

## Incremento · modalidade individual e impressão

A área logada permite alternar entre Individual e Organizacional. Ambos os fluxos usam os respectivos itens do instrumento versionado já presente no repositório. A migração 0019 adiciona a modalidade aos ciclos e marca os registros antigos como organizacionais pelo valor padrão. As consultas filtram por conta, cenário e modalidade; tentativas de reutilizar o mesmo ID em outra modalidade são rejeitadas. O caminho organizacional alimenta o roadmap do Grupo Aurora. No relatório individual, as práticas e orientações vêm da rubrica do questionário e não geram prioridade para o roadmap fictício.

Na prévia autenticada por HTTP, foram salvos e recuperados ciclos de 50/100 (organizacional) e 75/100 (individual) em históricos separados. O Chromium renderizou o resultado individual obtido nessa prévia, a 390 px, e gerou a versão A4. A exportação em PDF usa a caixa de impressão do navegador. Os testes automatizados também verificaram autorização, exportação por titular, isolamento e ausência de publicação em produção.
