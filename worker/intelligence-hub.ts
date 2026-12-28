import { HttpError, json } from './core';
import { adaptiveConsulting } from './intelligence-adaptive';
import type { Env } from './core';
import { lessonCount, version as academyVersion } from './intelligence-academy';
import { version as consultingVersion } from './intelligence-consulting';
import { version as mentoringVersion } from './intelligence-mentoring';
import { phases, scenario } from './intelligence-scenario';
import { recommendNextStep } from './intelligence-recommendation';
import type { CycleResult } from './intelligence-recommendation';

const root = '/conta/discovery-intelligence/';
type LatestCycle = { id: string; result: string; createdAt: number };
type MentoringPlan = { stage: string; goal: string };
type NextStep = { title: string; why: string; href: string };

export async function intelligenceHub(request: Request, env: Env, accountId: string) {
  if (request.method !== 'GET') throw new HttpError(404, 'Operação não encontrada.');
  const [cycles, roadmap, academy, consulting, mentoring] = await Promise.all([
    env.DB.prepare(`SELECT cycle_id AS id,result,created_at AS createdAt FROM intelligence_demo_cycles
      WHERE account_id=? AND scenario_version=? AND track='organization' ORDER BY sequence DESC LIMIT 1`)
      .bind(accountId, scenario.version).first<LatestCycle>(),
    env.DB.prepare(`SELECT phase_id AS phaseId FROM intelligence_demo_progress
      WHERE account_id=? AND scenario_version=? AND status='complete'`)
      .bind(accountId, scenario.version).all<{ phaseId: string }>(),
    env.DB.prepare(`SELECT COUNT(*) AS total FROM intelligence_academy_completion
      WHERE account_id=? AND trail_version=?`).bind(accountId, academyVersion).first<{ total: number }>(),
    env.DB.prepare(`SELECT phase_id AS phaseId FROM intelligence_consulting_draft
      WHERE account_id=? AND scenario_version=?`).bind(accountId, consultingVersion).first<{ phaseId: string }>(),
    env.DB.prepare(`SELECT stage,goal FROM intelligence_mentoring_plan
      WHERE account_id=? AND plan_version=?`).bind(accountId, mentoringVersion).first<MentoringPlan>(),
  ]);
  const result: CycleResult | null = cycles ? JSON.parse(cycles.result) : null;
  const recommendation = result ? recommendNextStep(result) : null;
  const completed = new Set(roadmap.results.map(item => item.phaseId));
  const pending = phases.find(item => !completed.has(item.id));
  const academyCompleted = academy?.total ?? 0;

  let next: NextStep;
  if (!result || result.total === null) next = {
    title: result ? 'Completar a reavaliação' : 'Registrar o primeiro ciclo',
    why: result ? 'O último ciclo ficou sem nota geral. Revise as respostas para obter uma referência comparável.' : 'Um ciclo simulado dá uma referência para acompanhar sua evolução.',
    href: root + '#cycles-title',
  };
  else if (recommendation && !completed.has(recommendation.phaseId)) next = {
    title: 'Explorar a atividade prioritária',
    why: `A menor nota do último ciclo foi em ${recommendation.dimension}. A atividade sugerida ainda está aberta no roadmap.`,
    href: root + '#intelligence-phase-' + recommendation.phaseId,
  };
  else if (pending) next = {
    title: 'Registrar o andamento do roadmap',
    why: 'Ainda há atividades em aberto na simulação. Registre a prática e a evidência correspondente.',
    href: root + '#intelligence-phase-' + pending.id,
  };
  else if (academyCompleted < lessonCount) next = {
    title: 'Continuar na Academy',
    why: 'O roadmap está concluído na simulação e ainda há exercícios da trilha para praticar.',
    href: root + 'academy/',
  };
  else if (!consulting) next = {
    title: 'Montar um plano no Consulting',
    why: 'Você concluiu o roadmap e a trilha. Use uma das atividades como base para elaborar um plano simulado.',
    href: root + 'consulting/',
  };
  else if (mentoring?.stage !== 'reviewed') next = {
    title: mentoring ? 'Revisar o plano de desenvolvimento' : 'Planejar seu desenvolvimento',
    why: mentoring ? 'Seu plano no Mentoring ainda está em aberto. Registre uma reflexão sobre a prática.' : 'Você ainda não tem um plano de desenvolvimento individual nesta simulação.',
    href: root + 'mentoring/',
  };
  else next = {
    title: 'Registrar um novo ciclo de avaliação',
    why: 'O roteiro de atividades e a prática individual estão concluídos. Use o mesmo instrumento para comparar os ciclos.',
    href: root + '#cycles-title',
  };

  return json({
    demo: true, next, adaptive: await adaptiveConsulting(env, accountId, cycles),
    discovery: cycles ? { total: result?.total ?? null, createdAt: cycles.createdAt } : null,
    roadmap: { completed: phases.filter(item => completed.has(item.id)).length, total: phases.length },
    academy: { completed: academyCompleted, total: lessonCount },
    consulting: { hasDraft: Boolean(consulting) },
    mentoring,
  });
}
