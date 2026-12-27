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
  if (!validateAnswers(answers, items, track)) throw new Error('Preencha todas as opções da autoavaliação.');
  const topics: { topic: keyof typeof readingMap; score: number; dimension: string }[] = [];
  const results = dimensions.map((dimension) => {
    const responses = items[track][dimension.id].map(([, action, measurement, topic], index) => {
      const answer = answers[itemKey(dimension.id, index)];
      const score = answer === 'na' ? null : Number(answer);
      if (score !== null) topics.push({ topic, score, dimension: dimension.id });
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
  const calibrated = topics.filter(({ dimension, score }) =>
    score < 4 && results.some(result => result.id === dimension && result.score !== null));
  calibrated.sort((a, b) => {
    const rank = (id: string) => results.find(result => result.id === id)?.score ?? 101;
    return track === 'individual' ? rank(a.dimension) - rank(b.dimension) || a.score - b.score : a.score - b.score;
  });
  const reading = [...new Set(calibrated.map(({ topic }) => topic))].slice(0, 3);
  if (!reading.length && total === 100) reading.push('evolution');
  return {
    results,
    total,
    priorities,
    profile: total === null ? null : profileFor(total),
    reading: reading.map(topic => readingMap[topic]),
  };
}

export type Result = ReturnType<typeof evaluate>;
