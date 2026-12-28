import { epoch, HttpError, json, rateLimit, uuid } from './core';
import type { Env } from './core';

export const assessmentVersion = 'aurora-competencias-1';
const items = [
  [
    "governance",
    "Quem responde pela decisão de avançar com um piloto compartilhado?",
    [
      "Quem instalou a ferramenta",
      "Um responsável designado com participação das áreas afetadas",
      "Cada usuário decide sozinho"
    ],
    1,
    "Identifique quem responde pela decisão e consulte as áreas afetadas."
  ],
  [
    "governance",
    "Qual registro encaminha melhor uma iniciativa para revisão?",
    [
      "Finalidade, dados, responsável e dependências",
      "Nome e data da contratação",
      "Somente o custo mensal"
    ],
    0,
    "Contexto e responsabilidade orientam a revisão."
  ],
  [
    "review",
    "O resumo de um chamado crítico omitiu o prazo. O que fazer?",
    [
      "Aprovar e avisar depois",
      "Aguardar a média semanal",
      "Pausar e encaminhar a exceção com evidência"
    ],
    2,
    "Um requisito crítico ausente pede pausa, registro e revisão."
  ],
  [
    "review",
    "Qual critério permite verificar a qualidade dos resumos?",
    [
      "O texto parece claro",
      "Conferir o prazo na fonte antes da liberação",
      "Aumentar o volume"
    ],
    1,
    "Um critério verificável define o que conferir, em qual fonte e quando."
  ],
  [
    "evolution",
    "O treinamento terminou e a qualidade ainda não foi medida. O que relatar?",
    [
      "O treinamento terminou e a qualidade ainda será medida",
      "A maturidade já aumentou",
      "A meta é o resultado atual"
    ],
    0,
    "Separe a entrega concluída do resultado ainda a medir."
  ],
  [
    "evolution",
    "Como comparar dois ciclos?",
    [
      "Conte as tarefas concluídas",
      "Use a mesma régua e documente evidências e mudanças",
      "Ajuste os critérios à meta mais recente"
    ],
    1,
    "Critérios e evidências comparáveis ajudam a interpretar a mudança."
  ]
] as const;
export const assessmentQuestions = items.map(([competency, prompt, options]) => ({ competency, prompt, options }));

export function grade(answers: number[]) {
  const feedback = items.map(([competency, , , answer, explanation], index) => ({
    competency, correct: answers[index] === answer, explanation,
  }));
  const scores = [...new Set(items.map(([competency]) => competency))].map(competency => {
    const group = feedback.filter(item => item.competency === competency);
    return { competency, correct: group.filter(item => item.correct).length, total: group.length };
  });
  const minimum = Math.min(...scores.map(item => item.correct));
  const recommended = scores.filter(item => item.correct === minimum && item.correct < item.total)
    .map(item => item.competency);
  return { scores, recommended, feedback };
}

export async function mentoringAssessments(env: Env, accountId: string) {
  const { results } = await env.DB.prepare(`SELECT result, completed_at AS completedAt
    FROM intelligence_mentoring_assessment WHERE account_id=? AND version=?
    ORDER BY sequence DESC LIMIT 2`).bind(accountId, assessmentVersion).all<{result: string; completedAt: number}>();
  return results.map(row => ({ ...JSON.parse(row.result) as ReturnType<typeof grade>, completedAt: row.completedAt }));
}

export async function assessMentoring(request: Request, env: Env, accountId: string, data: Record<string, unknown>) {
  const { attemptId, answers } = data;
  if (data.assessmentVersion !== assessmentVersion)
    throw new HttpError(409, 'A avaliação mudou. Recarregue a página.');
  if (typeof attemptId !== 'string' || !uuid.test(attemptId) || !Array.isArray(answers) ||
      answers.length !== items.length || !items.every(([, , options], index) =>
        Number.isInteger(answers[index]) && Boolean(options[answers[index]])))
    throw new HttpError(400, 'Responda a todas as situações.');
  await rateLimit(request, env, 'mentoring-assessment:' + accountId, 10, 'scope');
  await env.DB.prepare(`INSERT INTO intelligence_mentoring_assessment
    (account_id,version,attempt_id,result,completed_at)
    VALUES (?,?,?,?,?) ON CONFLICT(account_id,version,attempt_id) DO NOTHING`)
    .bind(accountId, assessmentVersion, attemptId, JSON.stringify(grade(answers)), epoch()).run();
  return json({ assessments: await mentoringAssessments(env, accountId) });
}
