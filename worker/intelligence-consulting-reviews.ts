import { epoch, HttpError, json, rateLimit, uuid } from './core';
import type { Env } from './core';

export async function consultingReviewQueue(env: Env, accountId: string) {
  const { results } = await env.DB.prepare(`SELECT r.id, i.title, m.metric, m.target, m.measured,
    m.measured_on AS measuredOn, m.evidence, r.requested_at AS requestedAt
    FROM intelligence_consulting_review r
    JOIN intelligence_consulting_measurement m USING (account_id,initiative_id,revision)
    JOIN intelligence_consulting_initiative i ON i.account_id=r.account_id AND i.id=r.initiative_id
    WHERE r.decision IS NULL AND r.account_id<>? ORDER BY r.requested_at,r.id LIMIT 50`).bind(accountId).all();
  return json({ reviews: results });
}

export async function submitConsultingReview(request: Request, env: Env, accountId: string, data: Record<string, unknown>) {
  const { initiativeId, revision } = data;
  if (typeof initiativeId !== 'string' || !uuid.test(initiativeId) ||
      typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1)
    throw new HttpError(400, 'Selecione uma medição válida.');
  await rateLimit(request, env, 'consulting-review-submit:' + accountId, 30, 'scope');
  const result = await env.DB.prepare(`INSERT INTO intelligence_consulting_review
    (id,account_id,initiative_id,revision,requested_at)
    SELECT ?,account_id,initiative_id,revision,? FROM intelligence_consulting_measurement
    WHERE account_id=? AND initiative_id=? AND revision=?
    ON CONFLICT(account_id,initiative_id,revision) DO NOTHING`)
    .bind(crypto.randomUUID(),epoch(),accountId,initiativeId,revision).run();
  if (result.meta.changes !== 1) {
    const existing = await env.DB.prepare(`SELECT id FROM intelligence_consulting_review
      WHERE account_id=? AND initiative_id=? AND revision=?`).bind(accountId,initiativeId,revision).first();
    if (!existing) throw new HttpError(404, 'Medição não encontrada.');
  }
  return json({ ok: true });
}

export async function decideConsultingReview(request: Request, env: Env, accountId: string, data: Record<string, unknown>) {
  const { reviewId, decision } = data;
  const comment = typeof data.comment === 'string' ? data.comment.trim() : '';
  if (typeof reviewId !== 'string' || !uuid.test(reviewId) ||
      (decision !== 'approved' && decision !== 'changes') || comment.length < 5 || comment.length > 500)
    throw new HttpError(400, 'Informe uma decisão e um comentário de 5 a 500 caracteres.');
  await rateLimit(request, env, 'consulting-review-decide:' + accountId, 40, 'scope');
  const result = await env.DB.prepare(`UPDATE intelligence_consulting_review
    SET decision=?,comment=?,reviewer_id=?,reviewed_at=?
    WHERE id=? AND decision IS NULL AND account_id<>?`)
    .bind(decision,comment,accountId,epoch(),reviewId,accountId).run();
  if (result.meta.changes !== 1) throw new HttpError(409, 'Esta medição não está disponível para sua revisão.');
  return json({ ok: true });
}
