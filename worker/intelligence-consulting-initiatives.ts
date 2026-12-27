import { HttpError, json, rateLimit, uuid } from './core';
import type { Env } from './core';
import { phases } from './intelligence-scenario';

const columns = 'id, phase_id AS phaseId, title, owner, priority, due_date AS dueDate, risk, deliverable, acceptance, evidence, status, revision';

export async function consultingInitiatives(env: Env, accountId: string) {
  const { results } = await env.DB.prepare(`SELECT ${columns} FROM intelligence_consulting_initiative
    WHERE account_id=? ORDER BY due_date, id`).bind(accountId).all();
  return results;
}

function field(value: unknown, max: number, required = true) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim()))
    throw new HttpError(400, 'Confira os campos da iniciativa.');
  return value.trim();
}

export async function saveConsultingInitiative(request: Request, env: Env, accountId: string, data: Record<string, unknown>) {
  const { id, phaseId, revision, priority, status } = data;
  if (typeof id !== 'string' || !uuid.test(id) || !phases.some(phase => phase.id === phaseId) ||
      typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0 ||
      typeof priority !== 'string' || !['high','medium','low'].includes(priority) ||
      typeof status !== 'string' || !['planned','active','complete','archived'].includes(status))
    throw new HttpError(400, 'Confira a fase, prioridade e situação da iniciativa.');

  const title = field(data.title, 120);
  const owner = field(data.owner, 100);
  const dueDate = field(data.dueDate, 10);
  const date = new Date(dueDate + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== dueDate)
    throw new HttpError(400, 'Informe um prazo válido.');
  const risk = field(data.risk, 300);
  const deliverable = field(data.deliverable, 300);
  const acceptance = field(data.acceptance, 300);
  const evidence = field(data.evidence, 500, status === 'complete');
  const values = [phaseId, title, owner, priority, dueDate, risk, deliverable, acceptance, evidence, status];
  await rateLimit(request, env, 'consulting-initiatives:' + accountId, 60, 'scope');

  const statement = revision === 0
    ? env.DB.prepare(`INSERT INTO intelligence_consulting_initiative
      (account_id,id,phase_id,title,owner,priority,due_date,risk,deliverable,acceptance,evidence,status,revision)
      SELECT ?,?,?,?,?,?,?,?,?,?,?,?,1
      WHERE (SELECT COUNT(*) FROM intelligence_consulting_initiative WHERE account_id=?) < 100
      ON CONFLICT(account_id,id) DO NOTHING`).bind(accountId,id,...values,accountId)
    : env.DB.prepare(`UPDATE intelligence_consulting_initiative
      SET phase_id=?,title=?,owner=?,priority=?,due_date=?,risk=?,deliverable=?,acceptance=?,evidence=?,status=?,revision=revision+1
      WHERE account_id=? AND id=? AND revision=?`).bind(...values,accountId,id,revision);
  const saved = await statement.run();
  if (saved.meta.changes !== 1)
    throw new HttpError(409, 'A iniciativa mudou, ou o limite de 100 registros foi atingido. Confira a versão salva.');
  return json({ initiative: { id, phaseId, title, owner, priority, dueDate, risk, deliverable, acceptance, evidence, status, revision: revision + 1 } });
}
