import type { Dimension } from '../src/discover/content';
import { phases, scenario } from './intelligence-scenario';

export interface CycleResult {
  total: number | null;
  dimensions: {
    id: Dimension; title: string; score: number | null;
    valid?: number; strengths?: string[]; recommendations?: string[];
  }[];
}

const phaseByDimension = {
  base: phases[0],
  intelligence: phases[1],
  organization: phases[2],
} satisfies Record<Dimension, (typeof phases)[number]>;

export function recommendNextStep(result: CycleResult) {
  const scored = result.dimensions.filter((dimension): dimension is typeof dimension & { score: number } => dimension.score !== null);
  if (!scored.length) return null;
  const lowest = Math.min(...scored.map(({ score }) => score));
  if (lowest === 100) return null;
  const [priority, ...ties] = scored.filter(({ score }) => score === lowest);
  const phase = phaseByDimension[priority.id];
  return {
    version: 'aurora-priority-1',
    phaseId: phase.id,
    title: phase.label,
    dimension: priority.title,
    dimensionId: priority.id,
    score: priority.score,
    partial: result.total === null,
    tiedDimensions: ties.map(({ title }) => title),
    action: phase.action,
    evidence: phase.evidence,
    source: scenario.sources['aurora-roadmap-v1'].title,
  };
}
