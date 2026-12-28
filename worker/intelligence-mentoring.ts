import { body, epoch, HttpError, json, sameOrigin } from './core';
import type { Env } from './core';
import { assessmentQuestions, assessmentVersion, assessMentoring, mentoringAssessments } from './intelligence-mentoring-assessment';

import { mentoringSimulations, simulateMentoring, simulationScenarios, simulationVersion } from './intelligence-mentoring-simulation';

import { cancelMentoring, exportMentoringCalendar, mentoringAgenda, mentoringRequests, requestMentoring, respondMentoring } from './intelligence-mentoring-requests';

export const version = 'aurora-mentoring-1';
const confidenceLevels = {
  learning: 'Estou começando',
  practicing: 'Já pratico com apoio',
  leading: 'Já conduzo com autonomia',
} as const;
const stages = { planned: 'Planejado', practicing: 'Em prática', reviewed: 'Revisado' } as const;

const competencies = [
  {
    id: 'governance', title: 'Governança e responsabilidades', dimension: 'base',
    practice: {
      learning: 'Identifique quem propõe, quem aprova e quem revisa uma iniciativa fictícia do Grupo Aurora.',
      practicing: 'Monte uma matriz de responsabilidades para o inventário fictício e explique onde pedir uma decisão.',
      leading: 'Simule uma reunião de governança e conduza a negociação de responsabilidades entre duas áreas.',
    },
    checkpoint: 'Uma pessoa consegue explicar quem decide e como encaminhar uma exceção.',
  },
  {
    id: 'review', title: 'Revisão humana e riscos', dimension: 'intelligence',
    practice: {
      learning: 'Leia um caso fictício do Lab e liste dois sinais de que uma saída precisa de revisão.',
      practicing: 'Defina critérios de aceitação e parada para o piloto fictício de triagem.',
      leading: 'Conduza uma revisão simulada de um incidente e proponha um ajuste verificável no fluxo.',
    },
    checkpoint: 'A decisão de aceitar, interromper ou escalar um caso tem justificativa e evidência.',
  },
  {
    id: 'evolution', title: 'Acompanhamento de resultados', dimension: 'organization',
    practice: {
      learning: 'Separe uma tarefa concluída de um resultado medido no roadmap fictício.',
      practicing: 'Compare dois ciclos simulados com a mesma régua e registre o que sustenta a variação.',
      leading: 'Prepare uma apresentação executiva com evidências, limitações e a próxima decisão.',
    },
    checkpoint: 'As evidências permitem distinguir a execução, a maturidade medida e a meta proposta.',
  },
];

type SavedPlan = {
  competencyId: string; confidence: keyof typeof confidenceLevels; goal: string;
  stage: keyof typeof stages; reflection: string; revision: number; updatedAt: number;
};

export async function intelligenceMentoring(request: Request, env: Env, accountId: string, isAdmin = false) {
  if (request.method === 'GET') {
    const params = new URL(request.url).searchParams;
    const calendar = params.get('calendar');
    if (calendar !== null) return exportMentoringCalendar(env, accountId, calendar);
    if (params.has('mentoringQueue')) {
      if (!isAdmin) throw new HttpError(403, 'Acesso administrativo restrito.');
      const [queue, agenda] = await Promise.all([mentoringRequests(env, accountId, true), mentoringAgenda(env)]);
      return json({ queue, agenda });
    }
    const plan = await env.DB.prepare(`SELECT competency_id AS competencyId,confidence,goal,stage,reflection,revision,updated_at AS updatedAt
      FROM intelligence_mentoring_plan WHERE account_id=? AND plan_version=?`)
      .bind(accountId, version).first<SavedPlan>();
    return json({ version, demo: true, competencies, confidenceLevels, stages, plan,
      assessmentQuestions, assessmentVersion, assessments: await mentoringAssessments(env, accountId),
      simulationScenarios, simulationVersion, simulations: await mentoringSimulations(env, accountId),
      canManageRequests: isAdmin, requests: await mentoringRequests(env, accountId) });
  }

  if (request.method !== 'POST') throw new HttpError(404, 'Operação não encontrada.');
  sameOrigin(request, env);
  const data = await body(request);
  if (data.action === 'requestMentor') return requestMentoring(request, env, accountId, data, competencies.map(item => item.id));
  if (data.action === 'cancelMentor') return cancelMentoring(env, accountId, data);
  if (data.action === 'respondMentor') {
    if (!isAdmin) throw new HttpError(403, 'Acesso administrativo restrito.');
    return respondMentoring(request, env, accountId, data);
  }
  if (data.action === 'simulate') return simulateMentoring(request, env, accountId, data);
  if (data.action === 'assess') return assessMentoring(request, env, accountId, data);
  if (data.action !== undefined) throw new HttpError(400, 'Operação inválida.');
  const { planVersion, competencyId, confidence, goal, stage, reflection, revision } = data;
  if (planVersion !== version) throw new HttpError(409, 'A versão do plano mudou. Recarregue a página.');
  const cleanGoal = typeof goal === 'string' ? goal.trim() : '';
  const note = typeof reflection === 'string' ? reflection.trim() : '';
  if (!competencies.some(item => item.id === competencyId) ||
      typeof confidence !== 'string' || !Object.hasOwn(confidenceLevels, confidence) ||
      typeof stage !== 'string' || !Object.hasOwn(stages, stage) ||
      cleanGoal.length < 10 || cleanGoal.length > 400 || typeof reflection !== 'string' || note.length > 500 ||
      typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0)
    throw new HttpError(400, 'Confira a competência, o objetivo e o estágio do plano.');
  if (stage === 'reviewed' && note.length < 10)
    throw new HttpError(400, 'Descreva em pelo menos 10 caracteres o que aprendeu na prática fictícia.');

  const updatedAt = epoch();
  const statement = revision === 0
    ? env.DB.prepare(`INSERT INTO intelligence_mentoring_plan
        (account_id,plan_version,competency_id,confidence,goal,stage,reflection,revision,updated_at)
        VALUES (?,?,?,?,?,?,?,1,?) ON CONFLICT(account_id,plan_version) DO NOTHING`)
      .bind(accountId, version, competencyId, confidence, cleanGoal, stage, note, updatedAt)
    : env.DB.prepare(`UPDATE intelligence_mentoring_plan
        SET competency_id=?,confidence=?,goal=?,stage=?,reflection=?,revision=revision+1,updated_at=?
        WHERE account_id=? AND plan_version=? AND revision=?`)
      .bind(competencyId, confidence, cleanGoal, stage, note, updatedAt, accountId, version, revision);
  if ((await statement.run()).meta.changes !== 1)
    throw new HttpError(409, 'O plano mudou em outra sessão. Carregue a versão salva antes de continuar.');
  return json({ plan: { competencyId, confidence, goal: cleanGoal, stage, reflection: note, revision: revision + 1, updatedAt } });
}
