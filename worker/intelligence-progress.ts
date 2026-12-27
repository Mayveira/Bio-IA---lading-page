import { evidenceLimit, statuses } from '../src/intelligence/progress';
import type { ActivityProgress } from '../src/intelligence/progress';
import { body, epoch, HttpError, json, sameOrigin } from './core';
import type { Env } from './core';
import { phases, scenario } from './intelligence-scenario';

export async function intelligenceProgress(request: Request, env: Env, accountId: string) {
  if (request.method === 'GET') {
    const { results } = await env.DB.prepare(`SELECT phase_id AS phaseId,status,evidence,revision
      FROM intelligence_demo_progress WHERE account_id=? AND scenario_version=?`)
      .bind(accountId, scenario.version).all<ActivityProgress>();
    return json({ progress: results });
  }
  if (request.method !== 'POST') throw new HttpError(404, 'Operação não encontrada.');
  sameOrigin(request, env);
  const { phaseId, status, evidence, revision } = await body(request);
  if (typeof phaseId !== 'string' || !phases.some(phase => phase.id === phaseId) ||
      typeof status !== 'string' || !Object.hasOwn(statuses, status) ||
      typeof evidence !== 'string' || evidence.length > evidenceLimit ||
      typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0)
    throw new HttpError(400, 'Confira os dados da atividade.');
  const note = evidence.trim();
  if (status === 'complete' && !note)
    throw new HttpError(400, 'Registre uma evidência fictícia antes de concluir a atividade.');

  const update = revision === 0
    ? env.DB.prepare(`INSERT INTO intelligence_demo_progress
        (account_id,scenario_version,phase_id,status,evidence,revision,updated_at)
        VALUES (?,?,?,?,?,1,?) ON CONFLICT(account_id,scenario_version,phase_id) DO NOTHING`)
      .bind(accountId, scenario.version, phaseId, status, note, epoch())
    : env.DB.prepare(`UPDATE intelligence_demo_progress
        SET status=?,evidence=?,revision=revision+1,updated_at=?
        WHERE account_id=? AND scenario_version=? AND phase_id=? AND revision=?`)
      .bind(status, note, epoch(), accountId, scenario.version, phaseId, revision);
  const saved = await update.run();
  if (saved.meta.changes !== 1)
    throw new HttpError(409, 'A atividade foi atualizada em outra sessão. Recarregue o andamento antes de salvar.');
  return json({ progress: { phaseId, status, evidence: note, revision: revision + 1 } });
}
