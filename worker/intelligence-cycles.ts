import { approvedQuestionnaire, dimensions, scale, scoringVersion } from '../src/discover/content';
import { evaluate, itemKey, validateAnswers } from '../src/discover/scoring';
import { body, epoch, HttpError, json, rateLimit, sameOrigin, uuid } from './core';
import type { Env } from './core';
import { scenario } from './intelligence-scenario';

const track = 'organization';
const questions = dimensions.map(({ id, title }) => ({
  title,
  items: approvedQuestionnaire.items[track][id].map(([label], index) => ({
    id: itemKey(id, index), label,
  })),
}));
type SavedCycle = {
  id: string; questionnaireVersion: string; scoringVersion: string;
  result: string; createdAt: number; answers: string;
};
const columns = 'cycle_id AS id,questionnaire_version AS questionnaireVersion,scoring_version AS scoringVersion,result,created_at AS createdAt,answers';

function present({ answers: _answers, result, ...cycle }: SavedCycle) {
  return { ...cycle, result: JSON.parse(result) };
}

export async function intelligenceCycles(request: Request, env: Env, accountId: string) {
  if (request.method === 'GET') {
    const { results } = await env.DB.prepare(`SELECT ${columns} FROM intelligence_demo_cycles
      WHERE account_id=? AND scenario_version=? ORDER BY sequence DESC LIMIT 20`)
      .bind(accountId, scenario.version).all<SavedCycle>();
    return json({ questionnaireVersion: approvedQuestionnaire.version, scoringVersion, questions, scale, cycles: results.map(present) });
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
  const snapshot = { total: result.total, dimensions: result.results.map(({ id, title, score }) => ({ id, title, score })) };
  await env.DB.prepare(`INSERT INTO intelligence_demo_cycles
    (account_id,scenario_version,cycle_id,questionnaire_version,scoring_version,answers,result,created_at)
    VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(account_id,scenario_version,cycle_id) DO NOTHING`)
    .bind(accountId, scenario.version, id, approvedQuestionnaire.version, scoringVersion, canonical, JSON.stringify(snapshot), epoch()).run();
  const saved = await env.DB.prepare(`SELECT ${columns} FROM intelligence_demo_cycles
    WHERE account_id=? AND scenario_version=? AND cycle_id=?`)
    .bind(accountId, scenario.version, id).first<SavedCycle>();
  if (!saved || saved.answers !== canonical || saved.questionnaireVersion !== questionnaireVersion || saved.scoringVersion !== submittedScoring)
    throw new HttpError(409, 'Este ciclo já foi salvo com outros dados. Inicie um novo ciclo.');
  return json({ cycle: present(saved) });
}
