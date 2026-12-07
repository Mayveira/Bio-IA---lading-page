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
