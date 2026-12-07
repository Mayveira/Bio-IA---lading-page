import { dimensions, levels, scale, validBank } from './content';
import { readingMap } from './reading';
import type { Questionnaire, Track } from './content';

export type Answer = (typeof scale)[number]['value'];
export type Answers = Record<string, Answer>;
export const itemKey = (dimension: string, index: number) => dimension + '-' + index;
export const profileFor = (score: number) => levels[Math.min(4, Math.floor(score / 20))];

export function validateAnswers(input: unknown, items: Questionnaire, track: Track): input is Answers {
  if (!input || typeof input !== 'object' || Array.isArray(input) || !validBank(items)) return false;
  const keys = dimensions.flatMap(({ id }) => items[track][id].map((_, index) => itemKey(id, index)));
  return (
    Object.keys(input).length === keys.length &&
    keys.every(
      (key) => Object.hasOwn(input, key) && scale.some(({ value }) => (input as Answers)[key] === value),
    )
  );
}

export function evaluate(items: Questionnaire, track: Track, answers: Answers) {
  if (!validateAnswers(answers, items, track)) throw new Error('Respostas incompletas ou incorretas.');
  const topics = new Map<keyof typeof readingMap, number>();
  const results = dimensions.map((dimension) => {
    const responses = items[track][dimension.id].map(([, action, measurement, topic], index) => {
      const answer = answers[itemKey(dimension.id, index)];
      const score = answer === 'na' ? null : Number(answer);
      if (score !== null) topics.set(topic, Math.min(topics.get(topic) ?? 4, score));
      return { measurement, action, score };
    });
    const valid = responses.filter(({ score }) => score !== null);
    const score =
      valid.length < 3
        ? null
        : Math.round((valid.reduce((sum, response) => sum + (response.score ?? 0), 0) * 25) / valid.length);
    const recommendations = [...valid]
      .sort((a, b) => a.score! - b.score!)
      .filter(({ score }) => score! < 4)
      .slice(0, 2)
      .map(({ action }) => action);
    const strengths = valid
      .filter(({ score }) => score! >= 3)
      .slice(0, 2)
      .map(({ measurement }) => measurement);
    return { ...dimension, score, valid: valid.length, recommendations, strengths };
  });
  const ranked = [...results].sort((a, b) => (a.score ?? -1) - (b.score ?? -1));
  const total = results.some(({ score }) => score === null)
    ? null
    : Math.round(results.reduce((sum, { score }) => sum + score!, 0) / dimensions.length);
  const minimum = ranked[0].score;
  const priorities = ranked.filter(({ score }) => score === minimum).map(({ id }) => id);
  return {
    results,
    total,
    priorities,
    profile: total === null ? null : profileFor(total),
    reading: [...topics.entries()]
      .sort((a, b) => a[1] - b[1])
      .slice(0, 3)
      .map(([topic]) => readingMap[topic]),
  };
}

export type Result = ReturnType<typeof evaluate>;
