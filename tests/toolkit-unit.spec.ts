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
