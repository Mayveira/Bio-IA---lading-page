import type { Env } from './core';
import { recommendNextStep } from './intelligence-recommendation';
import type { CycleResult } from './intelligence-recommendation';

const root = '/conta/discovery-intelligence/';
const version = 'aurora-adaptive-1';

export async function adaptiveConsulting(env: Env, accountId: string, cycle: { id: string; result: string } | null) {
  if (!cycle) return { version, stage: 'Diagnosticar', why: 'Registre um ciclo organizacional para orientar o plano.', href: root + '#cycles-title' };
  const result = JSON.parse(cycle.result) as CycleResult;
  if (result.total === null) return { version, stage: 'Diagnosticar', why: 'O último ciclo ficou sem nota geral comparável.', href: root + '#cycles-title' };
  const priority = recommendNextStep(result);
  const linked = await env.DB.prepare(`SELECT COUNT(*) AS total,
    COUNT(CASE WHEN i.status='complete' THEN 1 END) AS completed,
    COUNT(CASE WHEN i.status='complete' AND r.decision='approved' THEN 1 END) AS approved,
    COUNT(CASE WHEN i.status='complete' AND r.decision='changes' THEN 1 END) AS changes
    FROM intelligence_consulting_initiative i
    LEFT JOIN intelligence_consulting_measurement m ON m.account_id=i.account_id AND m.initiative_id=i.id
      AND m.metric=i.metric AND m.measured=i.measured AND m.measured_on=i.measured_on AND m.evidence=i.evidence
      AND m.revision=(SELECT MAX(latest.revision) FROM intelligence_consulting_measurement latest
        WHERE latest.account_id=i.account_id AND latest.initiative_id=i.id)
    LEFT JOIN intelligence_consulting_review r ON r.account_id=i.account_id AND r.initiative_id=i.id AND r.revision=m.revision
    WHERE i.account_id=? AND i.discovery_cycle_id=? AND i.status<>'archived'`)
    .bind(accountId,cycle.id).first<{total:number; completed:number; approved:number; changes:number}>();
  const total = linked?.total ?? 0;
  const completed = linked?.completed ?? 0;
  const approved = linked?.approved ?? 0;
  const why = priority ? `A menor nota disponível foi em ${priority.dimension} (${priority.score}/100).`
    : 'As dimensões com nota não indicam lacuna no instrumento usado.';
  const planUrl = root + 'consulting/?' + new URLSearchParams({
    cycle: cycle.id, ...(priority ? { phase: priority.phaseId } : {}),
  }) + '#consulting-initiative-heading';
  const base = { version, total, completed, approved, ...(priority ? { priority: priority.dimension } : {}) };
  if (!total) return { ...base, stage: 'Priorizar', why, href: planUrl };
  if (linked?.changes) return { ...base, stage: 'Revisar evidências', why: 'A revisão administrativa solicitou ajustes em uma medição vinculada.', href: planUrl };
  if (completed < total) return { ...base, stage: 'Executar', why: `${completed} de ${total} iniciativas vinculadas foram concluídas. Registre as evidências à medida que avançar.`, href: planUrl };
  if (approved < total) return { ...base, stage: 'Mensurar', why: 'As iniciativas foram concluídas. Registre a medição e encaminhe a evidência para revisão antes de reavaliar.', href: planUrl };
  return { ...base, stage: 'Reavaliar', why: 'Há evidências aprovadas para todas as iniciativas vinculadas. Registre um novo ciclo com a mesma régua para medir a evolução.', href: root + '#cycles-title' };
}
