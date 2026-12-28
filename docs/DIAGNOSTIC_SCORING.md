# Pontuação do Discovery

- Cada trilha tem três grupos de cinco perguntas. Cada etapa exige uma resposta explícita em cada item. “Não sei avaliar / não se aplica” completa o item e fica fora da soma e do denominador.
- Para uma dimensão com pelo menos três respostas numéricas, a pontuação é `arredondar(25 × média das respostas válidas)`. O resultado geral é a média simples arredondada das três dimensões. Se qualquer dimensão não atingir o mínimo, a tela preserva as demais pontuações e informa que o perfil geral e o radar estão indisponíveis.
- O perfil usa o inteiro geral de 0 a 100. Explorador 0–19, Aprendiz 20–39, Conector 40–59, Integrador 60–79 e Estrategista 80–100.
- São prioritárias as dimensões sem evidência suficiente ou, quando todas têm pontuação, as de menor pontuação. Empates incluem todas as dimensões empatadas. Recomendações usam até duas respostas válidas mais baixas por dimensão. Pontos fortes do PDF são autopercebidos e selecionados de respostas 3 ou 4.
- A jornada deduplica assuntos, dá prioridade aos menores valores válidos e sugere até três leituras usando a tabela de capítulos enviada. Empates respeitam a ordem publicada das perguntas. Com todos os itens não aplicáveis, a jornada pede revisão das evidências.
- O motor compartilhado é determinístico. A interface calcula localmente e o Worker recalcula a partir das respostas válidas ao gerar o PDF. A versão atual do motor é `discover-1`.

## Devolutiva individual

O parecer usa as cinco faixas de maturidade percebida e explica a média com peso igual entre as três dimensões. A jornada de leitura ordena primeiro pela dimensão com menor nota calculável e depois pelos itens com menor autoavaliação, deduplicando os temas. Dimensões com menos de três itens avaliados não determinam leituras. Quando todas as práticas recebem nota máxima, o tema indicado é Evolução da IA. As referências de capítulos seguem a tabela editorial disponibilizada pela autora.

Benchmark de experiência: Microsoft Learn Assessments oferece orientação acionável e trilhas de aprendizado após a avaliação guiada. O DigCompSat usa autorreflexão sobre competências digitais e identificação de lacunas. Esses exemplos informam a apresentação da devolutiva. As faixas do BIO-IA™ são próprias e orientativas.

- https://learn.microsoft.com/en-us/assessments/
- https://publications.jrc.ec.europa.eu/repository/handle/JRC123226
