import { assessPlan, benefitFields, costFields } from './finance';
import type { CashPeriod, ScenarioName, ScenarioPlan, ScenarioPlans } from './finance';

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 });
const keys = [...benefitFields, ...costFields];
const reais = (cents: number) => currency.format(cents / 100);
export const scenarioName = (form: HTMLFormElement) => form.dataset.finance as ScenarioName;

export function readPlan(form: HTMLFormElement): ScenarioPlan {
  const data = new FormData(form);
  const value = (name: string) => String(data.get(name) ?? '').trim();
  const money = (name: string) => Math.round(Number(value(name)) * 100);
  return {
    months: Number(value('months')), investment: money('investment'),
    amounts: Object.fromEntries(keys.map(key => [key, money(key)])) as CashPeriod,
    basis: value('basis') as ScenarioPlan['basis'], confidence: value('confidence') as ScenarioPlan['confidence'],
    assumptions: value('assumptions'), source: value('source'),
    capacity: value('capacity'), qualitative: value('qualitative'),
  };
}

export function renderPlans(forms: HTMLFormElement[], plans: ScenarioPlans) {
  for (const form of forms) {
    const name = scenarioName(form);
    const plan = plans[name];
    const target = form.parentElement!.querySelector('[data-finance-result]')!;
    form.reset();
    target.replaceChildren();
    if (!plan) continue;
    const values = { ...plan, ...Object.fromEntries(keys.map(key => [key, plan.amounts[key] / 100])),
      investment: plan.investment / 100 };
    for (const [key, value] of Object.entries(values)) {
      const field = form.elements.namedItem(key) as HTMLInputElement | null;
      if (field) field.value = String(value);
    }
    const result = assessPlan(plan);
    const list = document.createElement('dl');
    list.className = 'toolkit-finance-summary';
    const entries = [
      ['Custo total', reais(result.cost)], ['Benefícios', reais(result.benefit)],
      ['Resultado líquido', reais(result.net)], ['ROI', result.roi === null ? 'Indefinido (custo zero)' : percent.format(result.roi / 100)],
      ['Payback', result.payback === null ? 'Sem recuperação no horizonte' : result.payback === 0 ? 'Imediato' : 'Mês ' + result.payback],
    ];
    for (const [label, value] of entries) {
      const term = document.createElement('dt');
      const detail = document.createElement('dd');
      term.textContent = label;
      detail.textContent = value;
      list.append(term, detail);
    }
    const flows = document.createElement('details');
    const heading = document.createElement('summary');
    heading.textContent = 'Fluxo de caixa mensal';
    const periods = document.createElement('ol');
    for (const month of result.flow) {
      const item = document.createElement('li');
      item.textContent = 'Mês ' + month.period + ' · fluxo ' + reais(month.net) + ' · acumulado ' + reais(month.cumulative);
      periods.append(item);
    }
    flows.append(heading, periods);
    target.append(list, flows);
  }
}
