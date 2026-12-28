import type { Dimension, Track } from '../src/discover/content';
import type { Env } from './core';
import { lessons } from './intelligence-academy-content';
import type { CycleResult } from './intelligence-recommendation';
import { scenario } from './intelligence-scenario';

type Cycle = {
  id: string; createdAt: number; questionnaireVersion: string; scoringVersion: string; result: string;
};

export async function compareDiscoveryCycles(env: Env, accountId: string, track: Track, dimension: Dimension | 'total') {
  const { results } = await env.DB.prepare(`SELECT cycle_id AS id, created_at AS createdAt,
    questionnaire_version AS questionnaireVersion, scoring_version AS scoringVersion, result
    FROM intelligence_demo_cycles WHERE account_id=? AND scenario_version=? AND track=?
    ORDER BY sequence DESC LIMIT 2`).bind(accountId, scenario.version, track).all<Cycle>();
  const [current, previous] = results;
  if (!current || !previous) return { status:'insufficient', track, dimension } as const;
  if (current.questionnaireVersion !== previous.questionnaireVersion || current.scoringVersion !== previous.scoringVersion)
    return { status:'incompatible', track, dimension } as const;

  const snapshot = ({ result, id, createdAt }: Cycle) => {
    const saved: CycleResult = JSON.parse(result);
    const score = dimension === 'total' ? saved.total : saved.dimensions.find(item => item.id === dimension)?.score;
    return { id, createdAt, score: typeof score === 'number' && Number.isFinite(score) ? score : null };
  };
  const latest = snapshot(current);
  const earlier = snapshot(previous);
  if (latest.score === null || earlier.score === null) return { status:'unscored', track, dimension } as const;
  return {
    status:'comparable', track, dimension, latest, earlier, delta:latest.score-earlier.score,
    questionnaireVersion:current.questionnaireVersion, scoringVersion:current.scoringVersion,
  } as const;
}

export function contextualTraining(dimension: Dimension) {
  const lesson = lessons.find(item => item.dimension === dimension);
  return lesson ? {
    dimension, lessonId:lesson.id, title:lesson.title, competency:lesson.competency,
    href:'/conta/discovery-intelligence/academy/?' + new URLSearchParams({ dimension }),
  } : null;
}
