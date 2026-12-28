export const costFields = ['recurring', 'security', 'integration', 'training', 'operation', 'retirement'] as const;
export const benefitFields = ['realized', 'avoided', 'margin'] as const;
type Key = typeof costFields[number] | typeof benefitFields[number];
export type CashPeriod = Record<Key, number>;
export interface FinancialScenario {
  investment: number;
  periods: CashPeriod[];
}

export function financialResult(scenario: FinancialScenario) {
  const validate = (value: number) => {
    if (!Number.isSafeInteger(value) || value < 0 || value > 100_000_000_000) {
      throw new Error('Informe valores em centavos não negativos dentro do limite.');
    }
    return value;
  };
  if (scenario.periods.length > 120) throw new Error('Use até 120 períodos.');
  const investment = validate(scenario.investment);
  let cost = investment;
  let benefit = 0;
  let cumulative = -investment;
  let payback: number | null = investment === 0 ? 0 : null;
  const flow = scenario.periods.map((period, index) => {
    const expenses = costFields.reduce((total, field) => total + validate(period[field]), 0);
    const gains = benefitFields.reduce((total, field) => total + validate(period[field]), 0);
    cost += expenses;
    benefit += gains;
    const net = gains - expenses;
    cumulative += net;
    if (cumulative < 0) payback = null;
    else if (payback === null) payback = index + 1;
    return { period: index + 1, expenses, gains, net, cumulative };
  });
  return { cost, benefit, net: benefit - cost, roi: cost === 0 ? null : (benefit - cost) / cost * 100, payback, flow };
}

export const scenarioNames = ['Conservador', 'Intermediário', 'Otimista'] as const;
export type ScenarioName = (typeof scenarioNames)[number];
export const financeLabels: Record<Key, string> = {
  realized: 'Benefícios financeiros realizados', avoided: 'Custos evitados', margin: 'Margem incremental',
  recurring: 'Custos recorrentes', security: 'Segurança', integration: 'Integração', training: 'Treinamento',
  operation: 'Operação', retirement: 'Descontinuação no último mês',
};
export interface ScenarioPlan {
  investment: number;
  months: number;
  amounts: CashPeriod;
  basis: 'Estimativa' | 'Observado';
  confidence: 'Baixa' | 'Média' | 'Alta';
  assumptions: string;
  source: string;
  capacity: string;
  qualitative: string;
}
export type ScenarioPlans = Partial<Record<ScenarioName, ScenarioPlan>>;

export function assessPlan(plan: ScenarioPlan) {
  if (!Number.isInteger(plan.months) || plan.months < 1 || plan.months > 120) {
    throw new Error('Informe um horizonte de 1 a 120 meses.');
  }
  return financialResult({
    investment: plan.investment,
    periods: Array.from({ length: plan.months }, (_, index) => ({
      ...plan.amounts, retirement: index === plan.months - 1 ? plan.amounts.retirement : 0,
    })),
  });
}

export function parseScenarioPlans(input: unknown): ScenarioPlans {
  if (input === undefined) return {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Cenários financeiros inválidos.');
  return Object.fromEntries(Object.entries(input).map(([name, value]) => {
    if (!scenarioNames.some(item => item === name) || !value || typeof value !== 'object') {
      throw new Error('Cenário financeiro inválido.');
    }
    const { investment, months, amounts, basis, confidence, assumptions, source, capacity, qualitative } = value as ScenarioPlan;
    if (!amounts || typeof amounts !== 'object' ||
        !['Estimativa', 'Observado'].includes(basis) || !['Baixa', 'Média', 'Alta'].includes(confidence) ||
        ![assumptions, source, capacity, qualitative].every(field => typeof field === 'string' && field.length <= 4000)) {
      throw new Error('Premissas ou valores do cenário inválidos.');
    }
    const plan = { investment, months, amounts: Object.fromEntries(
      [...costFields, ...benefitFields].map(key => [key, amounts[key]]),
    ) as CashPeriod, basis, confidence, assumptions, source, capacity, qualitative };
    if (!Number.isSafeInteger(amounts.retirement) || amounts.retirement < 0) throw new Error('Custo de descontinuação inválido.');
    assessPlan(plan);
    return [name, plan];
  }));
}
