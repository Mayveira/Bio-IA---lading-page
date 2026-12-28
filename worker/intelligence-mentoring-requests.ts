import { epoch, HttpError, json, rateLimit, uuid } from './core';
import type { Env } from './core';

const fields = 'id,competency_id AS competencyId,objective,status,requested_at AS requestedAt,scheduled_at AS scheduledAt,reply';

export async function mentoringRequests(env: Env, accountId: string, queue = false) {
  const query = queue
    ? `SELECT ${fields} FROM intelligence_mentoring_request WHERE status='pending' AND account_id<>?
       ORDER BY requested_at,id LIMIT 50`
    : `SELECT ${fields} FROM intelligence_mentoring_request WHERE account_id=?
       ORDER BY requested_at DESC,id DESC LIMIT 30`;
  const { results } = await env.DB.prepare(query).bind(accountId).all();
  return results;
}

export async function requestMentoring(request: Request, env: Env, accountId: string, data: Record<string, unknown>, competencies: readonly string[]) {
  const { id, competencyId } = data;
  const objective = typeof data.objective === 'string' ? data.objective.trim() : '';
  if (typeof id !== 'string' || !uuid.test(id) || typeof competencyId !== 'string' ||
      !competencies.includes(competencyId) || objective.length < 10 || objective.length > 400)
    throw new HttpError(400, 'Selecione a competência e informe um objetivo fictício de 10 a 400 caracteres.');
  await rateLimit(request, env, 'mentoring-request:' + accountId, 10, 'scope');
  const now = epoch();
  const saved = await env.DB.prepare(`INSERT INTO intelligence_mentoring_request
    (account_id,id,competency_id,objective,status,requested_at,updated_at)
    VALUES (?,?,?,?,'pending',?,?) ON CONFLICT DO NOTHING`)
    .bind(accountId,id,competencyId,objective,now,now).run();
  if (saved.meta.changes !== 1) {
    const prior = await env.DB.prepare(`SELECT competency_id AS competencyId,objective
      FROM intelligence_mentoring_request WHERE account_id=? AND id=?`)
      .bind(accountId,id).first<{competencyId: string; objective: string}>();
    if (!prior || prior.competencyId !== competencyId || prior.objective !== objective)
      throw new HttpError(409, 'Já há uma solicitação em análise ou esta referência já foi utilizada.');
  }
  return json({ requests: await mentoringRequests(env, accountId) });
}

export async function cancelMentoring(env: Env, accountId: string, data: Record<string, unknown>) {
  if (typeof data.id !== 'string' || !uuid.test(data.id)) throw new HttpError(400, 'Solicitação inválida.');
  const now = epoch();
  const changed = await env.DB.prepare(`UPDATE intelligence_mentoring_request
    SET status='cancelled',updated_at=? WHERE account_id=? AND id=?
    AND (status='pending' OR (status='scheduled' AND scheduled_at>?))`).bind(now,accountId,data.id,now).run();
  if (changed.meta.changes !== 1) throw new HttpError(409, 'A solicitação não está disponível para cancelar.');
  return json({ requests: await mentoringRequests(env, accountId) });
}

export async function respondMentoring(request: Request, env: Env, reviewer: string, data: Record<string, unknown>) {
  const { id, decision } = data;
  const reply = typeof data.reply === 'string' ? data.reply.trim() : '';
  if (typeof id !== 'string' || !uuid.test(id) || (decision !== 'scheduled' && decision !== 'declined') ||
      reply.length < 5 || reply.length > 500)
    throw new HttpError(400, 'Informe a decisão e uma resposta de 5 a 500 caracteres.');
  const now = epoch();
  const scheduled = decision === 'scheduled' ? data.scheduledAt : null;
  if (decision === 'scheduled' && (typeof scheduled !== 'number' || !Number.isSafeInteger(scheduled) ||
      scheduled <= now || scheduled > now + 90 * 86400 || scheduled % 1800 !== 0))
    throw new HttpError(400, 'Escolha um horário futuro de meia em meia hora, dentro dos próximos 90 dias.');
  await rateLimit(request, env, 'mentoring-response:' + reviewer, 40, 'scope');
  const changed = await env.DB.prepare(`UPDATE OR IGNORE intelligence_mentoring_request
    SET status=?,scheduled_at=?,reply=?,reviewer_id=?,updated_at=?
    WHERE id=? AND status='pending' AND account_id<>?`)
    .bind(decision,scheduled,reply,reviewer,now,id,reviewer).run();
  if (changed.meta.changes !== 1) throw new HttpError(409, 'A solicitação ou o horário não está mais disponível.');
  return json({ queue: await mentoringRequests(env, reviewer, true) });
}
