import { body, epoch, HttpError, json, sameOrigin, uuid } from './core';
import type { Env } from './core';
import { consultingDiscoveryCycles, consultingInitiatives, saveConsultingInitiative } from './intelligence-consulting-initiatives';
import { consultingReviewQueue, decideConsultingReview, submitConsultingReview } from './intelligence-consulting-reviews';
import { phases, sources } from './intelligence-scenario';

export const version = 'aurora-consulting-1';
const proposals = phases.map(phase => ({
  id: phase.id, title: phase.label, window: phase.days, priority: phase.priority,
  owner: phase.owner, dependency: phase.depends, action: phase.action, deliverable: phase.deliverable,
  acceptance: phase.accept, evidence: phase.evidence, risk: phase.risk,
}));
type Draft = { phaseId: string; objective: string; revision: number; updatedAt: number };

export async function intelligenceConsulting(request: Request, env: Env, accountId: string, isAdmin: boolean) {
  if (request.method === 'GET') {
    const params = new URL(request.url).searchParams;
    if (params.has('reviewQueue')) {
      if (!isAdmin) throw new HttpError(403, 'Acesso administrativo restrito.');
      return consultingReviewQueue(env, accountId);
    }
    const initiative = params.get('initiative');
    if (initiative !== null) {
      const before = Number(params.get('before') ?? Number.MAX_SAFE_INTEGER);
      if (!uuid.test(initiative) || !Number.isSafeInteger(before) || before < 1)
        throw new HttpError(400, 'Histórico inválido.');
      const { results } = await env.DB.prepare(`SELECT m.revision,m.metric,m.target,m.measured,m.measured_on AS measuredOn,m.evidence,
        r.requested_at AS reviewRequestedAt,r.decision,r.comment,r.reviewed_at AS reviewedAt
        FROM intelligence_consulting_measurement m
        LEFT JOIN intelligence_consulting_review r USING (account_id,initiative_id,revision)
        WHERE m.account_id=? AND m.initiative_id=? AND m.revision<?
        ORDER BY m.revision DESC LIMIT 21`).bind(accountId, initiative, before).all<{revision: number}>();
      return json({ measurements: results.slice(0, 20), next: results.length > 20 ? results[19].revision : null });
    }
    const [draft, initiatives, discoveryCycles] = await Promise.all([env.DB.prepare(`SELECT phase_id AS phaseId,objective,revision,updated_at AS updatedAt
      FROM intelligence_consulting_draft WHERE account_id=? AND scenario_version=?`)
      .bind(accountId, version).first<Draft>(), consultingInitiatives(env, accountId), consultingDiscoveryCycles(env, accountId)]);
    return json({ version, demo: true, canReview: isAdmin, proposals, draft, initiatives, discoveryCycles, source: sources['aurora-roadmap-v1'].title });
  }
  if (request.method !== 'POST') throw new HttpError(404, 'Operação não encontrada.');
  sameOrigin(request, env);
  const data = await body(request);
  const { action, planVersion, phaseId, objective, revision } = data;
  if (planVersion !== version) throw new HttpError(409, 'O plano mudou. Recarregue a página.');
  if (action === 'submitReview') return submitConsultingReview(request, env, accountId, data);
  if (action === 'decideReview') {
    if (!isAdmin) throw new HttpError(403, 'Acesso administrativo restrito.');
    return decideConsultingReview(request, env, accountId, data);
  }
  if (action === 'initiative') return saveConsultingInitiative(request, env, accountId, data);
  if (action !== undefined) throw new HttpError(400, 'Operação inválida.');
  const text = typeof objective === 'string' ? objective.trim() : '';
  if (typeof phaseId !== 'string' || !proposals.some(item => item.id === phaseId) ||
      text.length < 10 || text.length > 500 ||
      typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0)
    throw new HttpError(400, 'Selecione uma atividade e informe um objetivo fictício de 10 a 500 caracteres.');
  const updatedAt = epoch();
  const statement = revision === 0
    ? env.DB.prepare(`INSERT INTO intelligence_consulting_draft (account_id,scenario_version,phase_id,objective,revision,updated_at)
        VALUES (?,?,?,?,1,?) ON CONFLICT(account_id,scenario_version) DO NOTHING`)
      .bind(accountId, version, phaseId, text, updatedAt)
    : env.DB.prepare(`UPDATE intelligence_consulting_draft SET phase_id=?,objective=?,revision=revision+1,updated_at=?
        WHERE account_id=? AND scenario_version=? AND revision=?`)
      .bind(phaseId, text, updatedAt, accountId, version, revision);
  const saved = await statement.run();
  if (saved.meta.changes !== 1) throw new HttpError(409, 'O plano foi alterado em outra sessão. Carregue a versão salva antes de editar.');
  return json({ draft: { phaseId, objective: text, revision: revision + 1, updatedAt } });
}
