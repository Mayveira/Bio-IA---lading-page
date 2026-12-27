import { emptyPlanning, parsePlanning, rankOpportunities } from '../src/toolkit/planning';
import { expect, test } from '@playwright/test';
import { benefitFields, costFields, financialResult } from '../src/toolkit/finance';
import type { CashPeriod } from '../src/toolkit/finance';
import { backup, newInitiative, parseBackup } from '../src/toolkit/project';

test('valida versão do backup, catálogo e conteúdo', () => {
  const project = newInitiative();
  project.fields.name = 'Piloto fictício';
  project.responses.T01 = { f0: 'Problema' };
  expect(parseBackup(backup(project))).toEqual(project);
  expect(() => parseBackup(backup(project).replace('"version": 1', '"version": 99'))).toThrow(/versão/);
  project.responses.T01.f99 = 'Não previsto';
  expect(() => parseBackup(backup(project))).toThrow(/instrumento/);
});

test('calcula fluxo, custo zero e recuperação sustentável em centavos', () => {
  const empty = Object.fromEntries([...costFields, ...benefitFields].map(key => [key, 0])) as CashPeriod;
  expect(financialResult({ investment: 0, periods: [empty] }).roi).toBeNull();
  expect(financialResult({ investment: 100, periods: [empty] }).payback).toBeNull();
  const result = financialResult({ investment: 100, periods: [
    { ...empty, realized: 120 }, { ...empty, recurring: 40 }, { ...empty, margin: 60 },
  ] });
  expect(result.flow.map(period => period.cumulative)).toEqual([20, -20, 40]);
  expect(result).toMatchObject({ cost: 140, benefit: 180, net: 40, payback: 3 });
  expect(result.roi).toBeCloseTo(28.5714);
  expect(() => financialResult({ investment: -1, periods: [] })).toThrow();
});


test('ordena oportunidades pelos pesos e exclui critérios eliminatórios', () => {
  const plan = emptyPlanning();
  const id = () => crypto.randomUUID();
  plan.opportunities = [
    { id: id(), name: 'Baixo impacto', ratings: { impact: 1, feasibility: 5, complexity: 1, risk: 1 }, blocker: '' },
    { id: id(), name: 'Maior impacto', ratings: { impact: 5, feasibility: 1, complexity: 4, risk: 4 }, blocker: '' },
    { id: id(), name: 'Impedida', ratings: { impact: 5, feasibility: 5, complexity: 1, risk: 1 }, blocker: 'Sem autorização' },
  ];
  plan.weights = { impact: 10, feasibility: 1, complexity: 1, risk: 1 };
  const ranked = rankOpportunities(parsePlanning(plan));
  expect(ranked.map(row => row.name)).toEqual(['Maior impacto', 'Baixo impacto', 'Impedida']);
  expect(ranked[2].score).toBeNull();
  expect(() => parsePlanning({ ...plan, weights: { impact: 0, feasibility: 0, complexity: 0, risk: 0 } })).toThrow();
});
