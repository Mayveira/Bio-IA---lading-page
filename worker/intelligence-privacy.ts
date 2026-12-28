import { HttpError, json } from './core';
import type { Env } from './core';

const collections = [
  { key: 'cycles', table: 'intelligence_demo_cycles', order: 'sequence',
    columns: 'cycle_id,scenario_version,track,questionnaire_version,scoring_version,answers,result,created_at' },
  { key: 'roadmap', table: 'intelligence_demo_progress', order: 'updated_at,scenario_version,phase_id',
    columns: 'scenario_version,phase_id,status,evidence,revision,updated_at' },
  { key: 'academy', table: 'intelligence_academy_completion', order: 'completed_at,trail_version,lesson_id',
    columns: 'trail_version,lesson_id,completed_at' },
  { key: 'academyCertificates', table: 'intelligence_academy_certificate', order: 'issued_at,trail_version',
    columns: 'trail_version,certificate_id,score,issued_at' },
  { key: 'consulting', table: 'intelligence_consulting_draft', order: 'updated_at,scenario_version',
    columns: 'scenario_version,phase_id,objective,revision,updated_at' },
  { key: 'consultingInitiatives', table: 'intelligence_consulting_initiative', order: 'due_date,id',
    columns: 'id,phase_id,title,owner,priority,due_date,risk,deliverable,acceptance,evidence,status,approver,consulted,informed,metric,target,measured,measured_on,discovery_cycle_id,revision' },
  { key: 'consultingMeasurements', table: 'intelligence_consulting_measurement', order: 'initiative_id,revision',
    columns: 'initiative_id,revision,metric,target,measured,measured_on,evidence' },
  { key: 'consultingReviews', table: 'intelligence_consulting_review', order: 'initiative_id,revision',
    columns: 'initiative_id,revision,requested_at,decision,comment,reviewed_at' },
  { key: 'mentoring', table: 'intelligence_mentoring_plan', order: 'updated_at,plan_version',
    columns: 'plan_version,competency_id,confidence,goal,stage,reflection,revision,updated_at' },
  { key: 'mentoringAssessments', table: 'intelligence_mentoring_assessment', order: 'sequence',
    columns: 'attempt_id,version,result,completed_at' },
  { key: 'mentoringSimulations', table: 'intelligence_mentoring_simulation', order: 'sequence',
    columns: 'attempt_id,simulation_version,scenario_id,option_id,completed_at' },
  { key: 'mentoringRequests', table: 'intelligence_mentoring_request', order: 'requested_at,id',
    columns: 'id,competency_id,objective,status,requested_at,updated_at,scheduled_at,reply' },
  { key: 'labHistory', table: 'intelligence_lab_history', order: 'simulated_at,scenario_version,case_id,option_id',
    columns: 'scenario_version,case_id,option_id,simulated_at' },
] as const;
const pageSize = 200;

export async function intelligencePrivacy(request: Request, env: Env, accountId: string, exportData: boolean) {
  if (request.method !== 'GET') throw new HttpError(404, 'Operação não encontrada.');
  if (!exportData) {
    const counts = await Promise.all(collections.map(({ table }) => env.DB.prepare(
      `SELECT COUNT(*) AS total FROM ${table} WHERE account_id=?`,
    ).bind(accountId).first<{ total: number }>()));
    return json({
      demo: true, pageSize,
      counts: Object.fromEntries(collections.map(({ key }, index) => [key, counts[index]?.total ?? 0])),
    });
  }

  const rawPage = new URL(request.url).searchParams.get('page') ?? '1';
  const page = Number(rawPage);
  if (!/^\d+$/.test(rawPage) || !Number.isSafeInteger(page) || page < 1 || page > 10_000)
    throw new HttpError(400, 'Página de exportação inválida.');
  const results = await Promise.all(collections.map(({ table, columns, order }) => env.DB.prepare(
    `SELECT ${columns} FROM ${table} WHERE account_id=? ORDER BY ${order} LIMIT ? OFFSET ?`,
  ).bind(accountId, pageSize + 1, (page - 1) * pageSize).all<Record<string, unknown>>()));
  const hasMore = results.some(({ results }) => results.length > pageSize);
  const records = Object.fromEntries(collections.map(({ key }, index) => [
    key, results[index].results.slice(0, pageSize).map(row => key === 'cycles' ? {
      ...row, answers: JSON.parse(String(row.answers)), result: JSON.parse(String(row.result)),
    } : row),
  ]));
  return Response.json({ schemaVersion: 1, demo: true, exportedAt: new Date().toISOString(), page, pageSize, hasMore, records }, {
    headers: {
      'Content-Disposition': `attachment; filename="bio-ia-dados-da-simulacao-${page}.json"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    },
  });
}
