export const criteria = ['impact', 'feasibility', 'complexity', 'risk'] as const;
export const criterionLabels = { impact: 'Impacto', feasibility: 'Viabilidade', complexity: 'Complexidade', risk: 'Risco' };
export type Ratings = Record<(typeof criteria)[number], number>;
export interface Opportunity {
  id: string;
  name: string;
  ratings: Ratings;
  blocker: string;
}
export interface Milestone {
  id: string;
  name: string;
  cycle: number;
  due: string;
  owner: string;
  deliverable: string;
  dependency: string;
  done: boolean;
}
export interface Planning {
  weights: Ratings;
  opportunities: Opportunity[];
  milestones: Milestone[];
}
export const emptyPlanning = (): Planning => ({
  weights: { impact: 1, feasibility: 1, complexity: 1, risk: 1 }, opportunities: [], milestones: [],
});

function requiredObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Planejamento inválido.');
  return value as Record<string, unknown>;
}
function field(value: unknown, required = false) {
  if (typeof value !== 'string' || value.length > 500 || (required && !value.trim())) {
    throw new Error('Verifique os campos de texto do planejamento.');
  }
  return value.trim();
}
function integer(value: unknown, minimum: number, maximum: number) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < minimum || value > maximum) {
    throw new Error('Valor numérico fora da faixa do planejamento.');
  }
  return value;
}
function ratings(value: unknown, min: number, max: number): Ratings {
  const record = requiredObject(value);
  return Object.fromEntries(criteria.map(key => [key, integer(record[key], min, max)])) as Ratings;
}
function rows<T>(value: unknown, parse: (row: Record<string, unknown>, id: string) => T): T[] {
  if (!Array.isArray(value) || value.length > 100) throw new Error('Use até 100 registros por seção.');
  const ids = new Set<string>();
  return value.map(item => {
    const row = requiredObject(item);
    const id = field(row.id, true);
    if (ids.has(id) || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) {
      throw new Error('Identificador inválido ou repetido.');
    }
    ids.add(id);
    return parse(row, id);
  });
}

export function parsePlanning(input: unknown): Planning {
  if (input === undefined) return emptyPlanning();
  const data = requiredObject(input);
  const weights = ratings(data.weights, 0, 100);
  if (!criteria.some(key => weights[key] > 0)) throw new Error('Defina pelo menos um peso maior que zero.');
  const opportunities = rows(data.opportunities, (row, id) => ({
    id, name: field(row.name, true), ratings: ratings(row.ratings, 1, 5), blocker: field(row.blocker),
  }));
  const milestones = rows(data.milestones, (row, id) => {
    const due = field(row.due, true);
    const day = new Date(due + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(due) || !Number.isFinite(day.getTime()) ||
        day.toISOString().slice(0, 10) !== due || typeof row.done !== 'boolean') {
      throw new Error('Data ou estado do marco inválido.');
    }
    return { id, name: field(row.name, true), cycle: integer(row.cycle, 0, 5), due,
      owner: field(row.owner), deliverable: field(row.deliverable), dependency: field(row.dependency), done: row.done };
  });
  return { weights, opportunities, milestones };
}

export function rankOpportunities(planning: Planning) {
  const totalWeight = criteria.reduce((sum, key) => sum + planning.weights[key], 0);
  return planning.opportunities.map(opportunity => {
    const weighted = criteria.reduce((sum, key) => {
      const value = opportunity.ratings[key];
      const beneficial = key === 'impact' || key === 'feasibility' ? value - 1 : 5 - value;
      return sum + beneficial * planning.weights[key];
    }, 0);
    return { ...opportunity, score: opportunity.blocker ? null : Math.round(25 * weighted / totalWeight) };
  }).sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
}
