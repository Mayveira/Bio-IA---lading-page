export const study = {
  inventario: {
    practice: 'Uma equipe quer usar IA para resumir chamados. Esboce um registro com finalidade, fontes de dados, responsável e dependências. Quem precisa revisar a iniciativa antes do piloto?',
    material: 'Modelo de inventário: iniciativa | finalidade | dados e origem | responsável | dependências | revisão prevista.',
    advanced: 'Para cada fonte de dados, considere quem controla o acesso e como a equipe identificará mudanças que exijam nova revisão.',
  },
  revisao: {
    practice: 'O resumo de um chamado crítico omitiu o prazo. Defina um critério de aceite, uma condição de parada e para quem a equipe deve encaminhar a exceção.',
    material: 'Checklist de revisão: requisito crítico | teste | evidência | decisão | responsável pela exceção.',
    advanced: 'Defina como acompanhar a frequência das exceções e em que condições o piloto deve ser interrompido.',
  },
  reavaliacao: {
    practice: 'O Grupo Aurora concluiu a primeira etapa do roadmap. Escolha duas evidências para o próximo ciclo e explique como você vai garantir uma comparação justa.',
    material: 'Ficha de reavaliação: dimensão | instrumento e versão | evidência | data | resultado observado.',
    advanced: 'Se o instrumento mudar, documente a quebra de comparabilidade e estabeleça uma nova linha de base.',
  },
};

export const passingScore = 80;

export const assessment = [
  {
    id: 'ownership', text: 'Quem deve validar a finalidade de uma iniciativa antes do piloto?',
    options: ['A área responsável pelo uso e pela decisão.', 'O fornecedor da ferramenta sozinho.', 'A primeira pessoa a testar a ferramenta.'],
    answer: 0, feedback: 'A área responsável conhece a finalidade, as pessoas afetadas e os critérios da decisão.',
  },
  {
    id: 'exception', text: 'O resumo de um chamado crítico omitiu o prazo. Qual ação vem primeiro?',
    options: ['Publicar e corrigir na próxima rodada.', 'Pausar e aplicar o procedimento de exceção.', 'Calcular a média de acertos de todos os chamados.'],
    answer: 1, feedback: 'A omissão de um requisito crítico exige interromper a liberação, registrar a evidência e encaminhar o caso.',
  },
  {
    id: 'evidence', text: 'Qual evidência permite revisar a nova rotina de supervisão?',
    options: ['O título da atividade marcada como concluída.', 'A meta de maturidade no roadmap.', 'Um registro de teste com decisão, critério e responsável.'],
    answer: 2, feedback: 'Um registro testável permite verificar como a supervisão foi aplicada.',
  },
  {
    id: 'comparison', text: 'O que mantém a comparação de maturidade interpretável entre dois ciclos?',
    options: ['Aplicar a mesma régua e documentar evidências em ambos os ciclos.', 'Reaproveitar a nota anterior para preencher itens sem evidência.', 'Somar as tarefas encerradas ao resultado anterior.'],
    answer: 0, feedback: 'Uma régua consistente torna comparáveis os resultados sustentados por evidências.',
  },
  {
    id: 'result', text: 'O roadmap prevê alcançar 65 pontos. Como apresentar esse número hoje?',
    options: ['Como resultado atual, se o cronograma estiver em dia.', 'Como meta proposta, ao lado do último resultado medido.', 'Como nota oficial aprovada pela equipe.'],
    answer: 1, feedback: 'A meta orienta o plano. A pontuação medida vem de uma avaliação com critérios e evidências.',
  },
];

export const lessons = [
  {
    id: 'inventario', title: 'Inventário e responsabilidades', dimension: 'base',
    competency: 'Registrar as iniciativas de IA e identificar quem responde por elas.',
    content: 'No Grupo Aurora, comece registrando a finalidade, os dados utilizados, a área responsável e as dependências de cada iniciativa. Esse inventário ajuda a identificar quais casos precisam de revisão antes de avançar.',
    question: 'Qual registro ajuda mais a decidir quem deve revisar uma iniciativa?',
    options: [
      { id: 'ferramenta', label: 'Apenas o nome da ferramenta e quando ela foi contratada.' },
      { id: 'finalidade', label: 'A finalidade, os dados usados, o responsável e as dependências.' },
      { id: 'quantidade', label: 'Apenas o número de pessoas que usaram a ferramenta.' },
    ],
    correct: 'finalidade',
    feedback: 'Com finalidade, dados, responsável e dependências, a equipe consegue encaminhar a iniciativa para a revisão adequada.',
  },
  {
    id: 'revisao', title: 'Revisão humana em casos críticos', dimension: 'intelligence',
    competency: 'Definir quando revisar uma saída de IA e como tratar uma exceção.',
    content: 'Nos casos críticos do cenário, a equipe precisa de critérios de aceitação e parada. Quem revisa deve saber o que conferir, como documentar a decisão e quando encaminhar a exceção.',
    question: 'O que deve acontecer se um caso crítico não atender aos critérios de aceitação?',
    options: [
      { id: 'media', label: 'Liberar a saída se a média dos testes anteriores for alta.' },
      { id: 'registro', label: 'Apenas copiar a saída para uma planilha depois da liberação.' },
      { id: 'escalonar', label: 'Pausar a liberação, registrar a evidência e encaminhar o caso ao responsável.' },
    ],
    correct: 'escalonar',
    feedback: 'Pausar, registrar e encaminhar preserva a evidência e dá ao responsável a oportunidade de revisar a decisão.',
  },
  {
    id: 'reavaliacao', title: 'Reavaliação com evidências', dimension: 'organization',
    competency: 'Comparar ciclos de maturidade usando uma régua consistente.',
    content: 'Uma atividade concluída demonstra execução. Para medir a evolução da maturidade, reúna as evidências e faça nova avaliação com a mesma versão do instrumento e do cálculo.',
    question: 'O que permite comparar a evolução entre dois ciclos?',
    options: [
      { id: 'comparavel', label: 'Duas avaliações com evidências e as mesmas versões do instrumento e do cálculo.' },
      { id: 'automatico', label: 'Somar pontos automaticamente a cada tarefa concluída.' },
      { id: 'meta', label: 'Usar a meta do roadmap como nota final.' },
    ],
    correct: 'comparavel',
    feedback: 'Avaliações com a mesma régua e evidências tornam a comparação interpretável. O andamento do roadmap acompanha a execução.',
  },
];
