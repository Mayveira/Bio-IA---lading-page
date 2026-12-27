import type { Track } from '../src/discover/content';
import { approvedQuestionnaire, dimensions, scale, scoringVersion } from '../src/discover/content';
import { evaluate, itemKey, validateAnswers } from '../src/discover/scoring';
import { body, epoch, HttpError, json, rateLimit, sameOrigin, uuid } from './core';
import type { Env } from './core';
import { scenario } from './intelligence-scenario';
import { recommendNextStep } from './intelligence-recommendation';
import type { CycleResult } from './intelligence-recommendation';

const questionnaireFor = (track: Track) => dimensions.map(({ id, title }) => ({
  title,
  items: approvedQuestionnaire.items[track][id].map(([label], index) => ({
    id: itemKey(id, index), label,
  })),
}));
type SavedCycle = {
  id: string; track: Track; questionnaireVersion: string; scoringVersion: string;
  result: string; createdAt: number; answers: string;
};
const columns = 'cycle_id AS id,track,questionnaire_version AS questionnaireVersion,scoring_version AS scoringVersion,result,created_at AS createdAt,answers';

function present({ answers: _answers, result, ...cycle }: SavedCycle) {
  return { ...cycle, result: JSON.parse(result) as CycleResult };
}

export async function exportIntelligenceCycle(request: Request, env: Env, accountId: string) {
  if (request.method !== 'GET') throw new HttpError(404, 'Operação não encontrada.');
  const id = new URL(request.url).searchParams.get('id') ?? '';
  if (!uuid.test(id)) throw new HttpError(400, 'Ciclo inválido.');
  const saved = await env.DB.prepare(`SELECT ${columns} FROM intelligence_demo_cycles
    WHERE account_id=? AND scenario_version=? AND cycle_id=?`)
    .bind(accountId, scenario.version, id).first<SavedCycle>();
  if (!saved) throw new HttpError(404, 'Ciclo não encontrado.');
  const cycle = present(saved);
  const recommendation = cycle.track === 'organization' ? recommendNextStep(cycle.result) : null;
  const rows: (string | number)[][] = [
    ['Campo', 'Valor'],
    ['Cenário', 'Grupo Aurora · demonstração fictícia'],
    ['Modalidade', cycle.track === 'individual' ? 'Individual' : 'Organizacional'],
    ['Ciclo', cycle.id],
    ['Data UTC', new Date(cycle.createdAt * 1000).toISOString()],
    ['Instrumento', cycle.questionnaireVersion],
    ['Versão do cálculo', cycle.scoringVersion],
    ['Nota geral /100', cycle.result.total ?? 'Sem nota'],
    ...cycle.result.dimensions.map(({ title, score }) => [title + ' /100', score ?? 'Sem nota']),
  ];
  if (recommendation) rows.push(
    ['Próxima atividade sugerida', recommendation.title],
    ['Ação sugerida', recommendation.action],
    ['Evidência fictícia sugerida', recommendation.evidence],
    ['Regra da recomendação', recommendation.version],
  );
  const cell = (value: string | number) => {
    const text = String(value);
    const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const csv = '\uFEFF' + rows.map(row => row.map(cell).join(';')).join('\r\n') + '\r\n';
  return new Response(csv, { headers: {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="bio-ia-aurora-ciclo.csv"',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  } });
}

export async function intelligenceCycles(request: Request, env: Env, accountId: string) {
  const track = new URL(request.url).searchParams.get('track') ?? 'organization';
  if (track !== 'organization' && track !== 'individual') throw new HttpError(400, 'Modalidade inválida.');
  const questions = questionnaireFor(track);
  if (request.method === 'GET') {
    const { results } = await env.DB.prepare(`SELECT ${columns} FROM intelligence_demo_cycles
      WHERE account_id=? AND scenario_version=? AND track=? ORDER BY sequence DESC LIMIT 20`)
      .bind(accountId, scenario.version, track).all<SavedCycle>();
    const cycles = results.map(present);
    return json({ track, questionnaireVersion: approvedQuestionnaire.version, scoringVersion, questions, scale, cycles,
      recommendation: track === 'organization' && cycles.length ? recommendNextStep(cycles[0].result) : null,
    });
  }
  if (request.method !== 'POST') throw new HttpError(404, 'Operação não encontrada.');
  sameOrigin(request, env);
  await rateLimit(request, env, 'intelligence-cycle:' + accountId, 12);
  const { id, answers, questionnaireVersion, scoringVersion: submittedScoring } = await body(request);
  if (typeof id !== 'string' || !uuid.test(id)) throw new HttpError(400, 'Ciclo inválido.');
  if (questionnaireVersion !== approvedQuestionnaire.version || submittedScoring !== scoringVersion)
    throw new HttpError(409, 'A versão da avaliação mudou. Recarregue a página antes de continuar.');
  if (!validateAnswers(answers, approvedQuestionnaire.items, track))
    throw new HttpError(400, 'Responda todas as perguntas da reavaliação.');
  const canonical = JSON.stringify(Object.fromEntries(questions.flatMap(group => group.items.map(item => [item.id, answers[item.id]]))));
  const result = evaluate(approvedQuestionnaire.items, track, answers);
  const snapshot: CycleResult = {
    total: result.total,
    dimensions: result.results.map(({ id, title, score, valid, strengths, recommendations }) =>
      ({ id, title, score, valid, strengths, recommendations })),
  };
  await env.DB.prepare(`INSERT INTO intelligence_demo_cycles
    (account_id,scenario_version,cycle_id,questionnaire_version,scoring_version,answers,result,created_at,track)
    VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(account_id,scenario_version,cycle_id) DO NOTHING`)
    .bind(accountId, scenario.version, id, approvedQuestionnaire.version, scoringVersion, canonical, JSON.stringify(snapshot), epoch(), track).run();
  const saved = await env.DB.prepare(`SELECT ${columns} FROM intelligence_demo_cycles
    WHERE account_id=? AND scenario_version=? AND cycle_id=?`)
    .bind(accountId, scenario.version, id).first<SavedCycle>();
  if (!saved || saved.track !== track || saved.answers !== canonical || saved.questionnaireVersion !== questionnaireVersion || saved.scoringVersion !== submittedScoring)
    throw new HttpError(409, 'Este ciclo já foi salvo com outros dados. Inicie um novo ciclo.');
  return json({ cycle: present(saved) });
}
