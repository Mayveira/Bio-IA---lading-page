export const answers = [
  { value: '0', label: 'Ainda não praticamos' },
  { value: '1', label: 'Estamos começando' },
  { value: '2', label: 'Já fazemos, com inconsistências' },
  { value: '3', label: 'Fazemos de forma consistente' },
  { value: 'unknown', label: 'Não tenho evidências para responder' },
] as const;

export const dimensions = [
  {
    id: 'base',
    title: 'Base',
    focus: 'Propósito, estratégia, dados e pessoas',
    questions: [
      {
        id: 'purpose',
        text: 'A equipe definiu o problema e como vai medir se a IA ajuda a resolvê-lo?',
        action:
          'Registre o problema, para quem ele importa e um indicador que permita comparar o antes e o depois.',
      },
      {
        id: 'strategy',
        text: 'O projeto tem prioridade, recursos e critérios para avançar ou parar?',
        action:
          'Combine quem decide, quais recursos estão disponíveis e quais evidências justificam avançar.',
      },
      {
        id: 'data',
        text: 'A equipe conhece a origem, a qualidade e as permissões de uso dos dados?',
        action:
          'Liste as fontes, confirme autorizações e verifique lacunas, dados pessoais e frequência de atualização.',
      },
      {
        id: 'people',
        text: 'Quem vai usar ou será afetado pela IA participou da definição dos requisitos?',
        action: 'Converse com as pessoas afetadas e transforme suas necessidades em requisitos verificáveis.',
      },
    ],
  },
  {
    id: 'intelligence',
    title: 'Inteligência',
    focus: 'Modelos, capacidades e avaliação',
    questions: [
      {
        id: 'fit',
        text: 'O modelo escolhido foi comparado com alternativas para a tarefa real?',
        action:
          'Compare opções, incluindo o processo atual, usando a mesma amostra e critérios de qualidade, custo e tempo.',
      },
      {
        id: 'evidence',
        text: 'As respostas são testadas com casos reais, casos difíceis e critérios definidos?',
        action:
          'Crie um conjunto de testes com exemplos representativos e defina o que conta como uma resposta aceitável.',
      },
      {
        id: 'limitations',
        text: 'A equipe conhece os limites do modelo e sabe quando encaminhar a resposta para revisão humana?',
        action:
          'Documente os erros mais prováveis e defina em quais situações uma pessoa precisa revisar a saída.',
      },
      {
        id: 'evaluation',
        text: 'A qualidade e possíveis vieses são revistos quando mudam os dados, o modelo ou o uso?',
        action: 'Defina quando repetir as avaliações e registre os resultados por tipo de caso afetado.',
      },
    ],
  },
  {
    id: 'organization',
    title: 'Organização',
    focus: 'Integração, governança e operação',
    questions: [
      {
        id: 'integration',
        text: 'A solução está integrada ao processo real, com responsabilidades claras em cada etapa?',
        action:
          'Desenhe o fluxo do trabalho, indique quem recebe cada saída e combine como lidar com exceções.',
      },
      {
        id: 'supervision',
        text: 'Existe uma pessoa responsável por supervisionar o uso da IA e decidir quando intervir?',
        action:
          'Nomeie uma pessoa responsável e combine quando uma decisão deve ser revista, interrompida ou escalada.',
      },
      {
        id: 'incident',
        text: 'A equipe sabe como relatar uma falha e como manter a operação se o sistema for suspenso?',
        action:
          'Defina um canal de incidentes, uma alternativa manual e quem pode suspender ou restaurar o sistema.',
      },
      {
        id: 'value',
        text: 'Os resultados, custos e riscos são revistos para decidir se a solução deve continuar?',
        action:
          'Agende uma revisão com indicadores de valor, custo, segurança e impacto para orientar a decisão.',
      },
    ],
  },
] as const;

export function evaluateDimension(dimension: (typeof dimensions)[number], form: FormData) {
  const items = dimension.questions.map((question) => {
    const value = form.get(question.id);
    return {
      ...question,
      score: value === '0' || value === '1' || value === '2' || value === '3' ? Number(value) : null,
    };
  });
  const withoutEvidence = items.filter(({ score }) => score === null).length;
  const total = items.reduce((sum, { score }) => sum + (score ?? 0), 0);
  const maximum = items.length * 3;
  const average = total / items.length;
  const level = withoutEvidence
    ? 'Evidências insuficientes'
    : average < 1
      ? 'Inicial'
      : average < 2
        ? 'Em desenvolvimento'
        : average < 2.75
          ? 'Em consolidação'
          : 'Consistente';
  const priorities = items
    .filter(({ score }) => score !== 3)
    .sort((first, second) => (first.score ?? -1) - (second.score ?? -1))
    .slice(0, 2)
    .map(({ action, score }) => (score === null ? 'Verifique com a equipe. ' + action : action));
  return { withoutEvidence, total, maximum, level, priorities };
}
