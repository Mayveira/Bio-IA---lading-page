import { epoch, HttpError, json, rateLimit, uuid } from './core';
import type { Env } from './core';

export const simulationVersion = 'aurora-lideranca-1';
const scenarios = [
  {
    id: 'piloto', competency: 'governance', title: 'Quem decide sobre o piloto?',
    context: 'Operações quer ampliar um piloto de IA na sexta-feira. Dados mantém a ferramenta, mas não conhece as exceções do processo. As duas áreas discordam sobre quem deve aprovar o avanço.',
    question: 'Como você conduz a decisão?',
    reflection: 'Quem assume a decisão final e quais evidências as áreas devem levar à reunião?',
    options: [
      { id: 'tecnica', label: 'Pedir à equipe de Dados que aprove o avanço.', feedback: 'Dados pode avaliar dependências técnicas. Operações precisa trazer as exceções e assumir a responsabilidade pelo uso no processo.' },
      { id: 'comite', label: 'Designar quem decide e reunir as áreas para acordar critérios de avanço.', feedback: 'A decisão ganha autoria e critérios verificáveis. Registre quem decide, quem revisa e o que impede a ampliação do piloto.' },
      { id: 'prazo', label: 'Manter o prazo e definir a responsabilidade depois.', feedback: 'Adiar essa definição deixa a equipe sem referência para suspender o piloto. Faça o acordo antes de ampliar o uso.' },
    ],
  },
  {
    id: 'chamado', competency: 'review', title: 'Um prazo crítico ficou de fora',
    context: 'A IA omitiu o prazo de um chamado crítico. A equipe quer manter o fluxo automático para evitar atrasos na fila.',
    question: 'Qual decisão você toma?',
    reflection: 'Qual condição de parada você comunicaria à equipe e quem deve receber a exceção?',
    options: [
      { id: 'fila', label: 'Manter o fluxo e revisar a média de acertos no fim da semana.', feedback: 'Uma média pode esconder casos críticos. Defina um critério de parada que funcione no momento da ocorrência.' },
      { id: 'pausa', label: 'Pausar os casos críticos, registrar a omissão e encaminhar a exceção.', feedback: 'A pausa reduz a exposição enquanto a equipe revisa o problema. Defina também as condições para retomar o fluxo.' },
      { id: 'correcao', label: 'Corrigir esse chamado manualmente e seguir com o fluxo.', feedback: 'A correção resolve o caso imediato. Registre a falha e confira se outros chamados críticos podem ter sido afetados.' },
    ],
  },
  {
    id: 'comite', competency: 'evolution', title: 'O que apresentar ao comitê?',
    context: 'A equipe concluiu o treinamento. A meta é revisar 90% dos casos críticos, mas a única medição disponível ainda cobre uma amostra pequena.',
    question: 'Como você apresenta o andamento?',
    reflection: 'Que medição adicional permitiria ordenar as próximas ações com mais confiança?',
    options: [
      { id: 'meta', label: 'Apresentar a meta como resultado, pois o treinamento já foi concluído.', feedback: 'O treinamento é uma entrega. A meta só pode ser apresentada como resultado após uma medição que a sustente.' },
      { id: 'amostra', label: 'Apresentar a medição da amostra como resultado de todos os casos.', feedback: 'A amostra é informativa dentro dos seus limites. Explique o que ela cobre antes de extrapolar.' },
      { id: 'separar', label: 'Separar a entrega, a medição disponível e a meta, deixando explícito o limite da amostra.', feedback: 'O comitê consegue decidir com base no que foi observado. Indique o que ainda precisa ser medido e quando trazer a revisão.' },
    ],
  },
];

export const simulationScenarios = scenarios.map(({ options, ...scenario }) => ({
  ...scenario, options: options.map(({ id, label }) => ({ id, label })),
}));

type Saved = { scenarioId: string; optionId: string; completedAt: number };

function result(saved: Saved) {
  const scenario = scenarios.find(item => item.id === saved.scenarioId);
  const option = scenario?.options.find(item => item.id === saved.optionId);
  if (!scenario || !option) throw new HttpError(409, 'A simulação mudou. Recarregue a página.');
  return { ...saved, feedback: option.feedback };
}

export async function mentoringSimulations(env: Env, accountId: string) {
  const { results } = await env.DB.prepare(`SELECT scenario_id AS scenarioId, option_id AS optionId, completed_at AS completedAt
    FROM intelligence_mentoring_simulation WHERE account_id=? AND simulation_version=?
    AND sequence IN (SELECT MAX(sequence) FROM intelligence_mentoring_simulation
      WHERE account_id=? AND simulation_version=? GROUP BY scenario_id)`)
    .bind(accountId, simulationVersion, accountId, simulationVersion).all<Saved>();
  return results.map(result);
}

export async function simulateMentoring(request: Request, env: Env, accountId: string, data: Record<string, unknown>) {
  const { attemptId, scenarioId, optionId } = data;
  if (data.simulationVersion !== simulationVersion) throw new HttpError(409, 'A simulação mudou. Recarregue a página.');
  const scenario = scenarios.find(item => item.id === scenarioId);
  const option = scenario?.options.find(item => item.id === optionId);
  if (!scenario || !option || typeof attemptId !== 'string' || !uuid.test(attemptId))
    throw new HttpError(400, 'Selecione uma decisão válida.');
  await rateLimit(request, env, 'mentoring-simulation:' + accountId, 20, 'scope');
  await env.DB.prepare(`INSERT INTO intelligence_mentoring_simulation
    (account_id,simulation_version,attempt_id,scenario_id,option_id,completed_at)
    VALUES (?,?,?,?,?,?) ON CONFLICT(account_id,simulation_version,attempt_id) DO NOTHING`)
    .bind(accountId, simulationVersion, attemptId, scenario.id, option.id, epoch()).run();
  const saved = await env.DB.prepare(`SELECT scenario_id AS scenarioId, option_id AS optionId, completed_at AS completedAt
    FROM intelligence_mentoring_simulation WHERE account_id=? AND simulation_version=? AND attempt_id=?`)
    .bind(accountId, simulationVersion, attemptId).first<Saved>();
  if (saved?.scenarioId !== scenario.id || saved.optionId !== option.id)
    throw new HttpError(409, 'Esta tentativa já foi registrada com outra decisão. Recarregue a página.');
  return json({ simulation: result(saved) });
}
