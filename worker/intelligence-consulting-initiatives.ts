import { HttpError, json, rateLimit, uuid } from './core';
import type { Env } from './core';
import { phases } from './intelligence-scenario';

const columns = 'id, phase_id AS phaseId, title, owner, priority, due_date AS dueDate, risk, deliverable, acceptance, evidence, status, approver, consulted, informed, metric, target, measured, measured_on AS measuredOn, revision';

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

function validDate(value: string) {
  const date = new Date(value + 'T00:00:00Z');
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

function metricValue(value: unknown) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 1e12) return value;
  throw new HttpError(400, 'Informe um valor numérico válido para a meta ou a medição.');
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
  if (!validDate(dueDate)) throw new HttpError(400, 'Informe um prazo válido.');
  const risk = field(data.risk, 300);
  const deliverable = field(data.deliverable, 300);
  const acceptance = field(data.acceptance, 300);
  const evidence = field(data.evidence, 500, status === 'complete');
  const approver = field(data.approver ?? '', 100, false);
  const consulted = field(data.consulted ?? '', 200, false);
  const informed = field(data.informed ?? '', 200, false);
  const metric = field(data.metric ?? '', 120, false);
  const target = metricValue(data.target);
  const measured = metricValue(data.measured);
  const measuredOn = field(data.measuredOn ?? '', 10, false);
  if (Boolean(metric) !== (target !== null) ||
      (measured !== null && (!metric || !validDate(measuredOn) || !evidence)) ||
      (measured === null && measuredOn))
    throw new HttpError(400, 'Informe indicador e meta juntos. Para registrar um resultado, inclua a data e a evidência da medição.');
  const values = [phaseId, title, owner, priority, dueDate, risk, deliverable, acceptance, evidence, status,
    approver, consulted, informed, metric, target, measured, measuredOn];
  await rateLimit(request, env, 'consulting-initiatives:' + accountId, 60, 'scope');

  const statement = revision === 0
    ? env.DB.prepare(`INSERT INTO intelligence_consulting_initiative
      (account_id,id,phase_id,title,owner,priority,due_date,risk,deliverable,acceptance,evidence,status,approver,consulted,informed,metric,target,measured,measured_on,revision)
      SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1
      WHERE (SELECT COUNT(*) FROM intelligence_consulting_initiative WHERE account_id=?) < 100
      ON CONFLICT(account_id,id) DO NOTHING`).bind(accountId,id,...values,accountId)
    : env.DB.prepare(`UPDATE intelligence_consulting_initiative
      SET phase_id=?,title=?,owner=?,priority=?,due_date=?,risk=?,deliverable=?,acceptance=?,evidence=?,status=?,
          approver=?,consulted=?,informed=?,metric=?,target=?,measured=?,measured_on=?,revision=revision+1
      WHERE account_id=? AND id=? AND revision=?`).bind(...values,accountId,id,revision);
  const saved = await statement.run();
  if (saved.meta.changes !== 1)
    throw new HttpError(409, 'A iniciativa mudou, ou o limite de 100 registros foi atingido. Confira a versão salva.');
  return json({ initiative: { id, phaseId, title, owner, priority, dueDate, risk, deliverable, acceptance, evidence, status, approver, consulted, informed, metric, target, measured, measuredOn, revision: revision + 1 } });
}
