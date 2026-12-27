import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';

test('Prontuário cria, persiste, importa e exclui com confirmação', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/offer', route => route.fulfill({ status: 503 }));
  await page.goto('/prontuario');
  test.skip(await page.getByText('A área de trabalho está em preparação.').isVisible(), 'Requer build de homologação');
  await page.getByRole('button', { name: 'Nova iniciativa' }).click();
  const help = page.locator('summary[aria-label="Ajuda para Problema"]');
  await help.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('O que acontece hoje, quem é afetado e qual consequência isso tem?')).toBeVisible();
  await expect(page.locator('#initiative-edit').getByLabel('Problema', { exact: true })).toHaveValue('');
  await page.keyboard.press('Enter');

  await page.getByLabel('Nome', { exact: true }).fill('Piloto fictício');
  await page.locator('#initiative-edit').getByLabel('Problema', { exact: true }).fill('<script>teste</script>');
  await page.getByRole('button', { name: 'Salvar prontuário' }).click();
  await expect(page.getByRole('status')).toContainText('Prontuário salvo');
  await page.reload();
  await page.getByRole('button', { name: /Piloto fictício/ }).click();
  await expect(page.locator('#initiative-edit').getByLabel('Problema', { exact: true })).toHaveValue('<script>teste</script>');
  await page.getByLabel('Descrição do registro').fill('Revisão fictícia');
  await page.getByRole('button', { name: 'Adicionar registro' }).click();
  await expect(page.locator('#project-records')).toContainText('Revisão fictícia');
  await page.getByText('T01 · BIO-IA™ Canvas', { exact: true }).click();
  await page.locator('[data-instrument="T01"]').getByLabel('Problema', { exact: true }).fill('Testar triagem');
  await page.getByRole('button', { name: 'Salvar T01' }).click();
  await expect(page.locator('#instrument-progress')).toContainText('1 de');
  await page.getByText('G1 · Propósito e viabilidade', { exact: true }).click();
  const gate = page.locator('[data-gate="0"]');
  await gate.locator('select[name=state]').selectOption('Aprovado');
  await gate.getByLabel('Responsável').fill('Equipe fictícia');
  await gate.getByLabel('Justificativa').fill('Revisão simulada');
  await gate.getByRole('button').click();
  await expect(page.getByRole('alert')).toContainText('critérios obrigatórios');
  await gate.getByLabel('Problema e propósito definidos').check();
  await gate.getByLabel('Viabilidade avaliada').check();
  await gate.getByLabel('Evidências').fill('Registro de teste');
  await gate.getByRole('button').click();
  await expect(page.locator('[data-gate-state="0"]')).toHaveText('Aprovado');
  await gate.locator('select[name=state]').selectOption('Em revisão');
  await gate.getByLabel('Responsável').fill('Equipe fictícia');
  await gate.getByLabel('Justificativa').fill('Reabrir após alteração');
  await gate.getByRole('button').click();
  await expect(page.locator('[data-gate-state="0"]')).toHaveText('Em revisão');
  await expect(page.locator('[data-gate-history="0"] li')).toHaveCount(2);
  await page.getByText('Conservador', { exact: true }).click();
  const finance = page.locator('[data-finance="Conservador"]');
  await finance.getByLabel('Horizonte em meses').fill('3');
  await finance.getByLabel('Investimento inicial').fill('100');
  await finance.getByLabel('Benefícios financeiros realizados').fill('50');
  await finance.getByLabel('Custos recorrentes').fill('10');
  await finance.getByLabel('Descontinuação no último mês').fill('10');
  await finance.getByRole('button', { name: 'Salvar cenário conservador' }).click();
  await expect(page.locator('[data-finance-result="Conservador"]')).toContainText('Mês 3');
  await expect(page.locator('[data-finance-result="Conservador"]')).toContainText('7,1%');
  await page.getByText('T02 · Matriz de Oportunidades', { exact: true }).click();
  const opportunity = page.locator('#opportunity-form');
  await opportunity.getByLabel('Nome da oportunidade').fill('Triagem assistida');
  await opportunity.getByLabel('Impacto', { exact: true }).fill('5');
  await opportunity.getByLabel('Critério eliminatório não atendido (opcional)').fill('Autorização pendente');
  await opportunity.getByRole('button').click();
  await expect(page.locator('#opportunity-ranking')).toContainText('Eliminada: Autorização pendente');

  await page.getByText('Roadmap por ciclos', { exact: true }).click();
  const roadmap = page.locator('#roadmap-form');
  await roadmap.getByLabel('Atividade ou marco').fill('Revisar desenho');
  await roadmap.getByLabel('Data prevista').fill('2027-02-01');
  await roadmap.getByRole('button').click();
  await page.getByRole('button', { name: 'Concluir Revisar desenho' }).click();
  await expect(page.locator('#roadmap-timeline')).toContainText('Concluído');
  await page.getByRole('button', { name: 'Editar Revisar desenho' }).click();
  await roadmap.getByLabel('Responsável pelo marco').fill('Equipe de revisão');
  await roadmap.getByRole('button', { name: 'Salvar edição' }).click();
  await expect(page.locator('#roadmap-timeline')).toContainText('Equipe de revisão');
  const pdfDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar PDF' }).click();
  const pdf = await readFile((await (await pdfDownload).path())!);
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar JSON' }).click();
  const contents = await readFile((await (await download).path())!);
  await page.getByText('Backups e armazenamento', { exact: true }).click();
  await page.getByLabel('Arquivo de backup (.json)').setInputFiles({
    name: 'backup.json', mimeType: 'application/json', buffer: contents,
  });
  await page.getByRole('button', { name: 'Importar backup' }).click();
  await expect(page.getByRole('status')).toContainText('Backup importado');
  await expect(page.getByLabel('Nome', { exact: true })).toHaveValue('Piloto fictício (importada)');
  await expect(page.locator('#opportunity-ranking')).toContainText('Triagem assistida');
  await expect(page.locator('#roadmap-timeline')).toContainText('Concluído');
  await page.getByRole('button', { name: 'Arquivar' }).click();
  await expect(page.locator('#initiative-edit select[name=status]')).toHaveValue('Arquivada');
  expect((await new AxeBuilder({ page }).include('.toolkit').withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze()).violations).toEqual([]);
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Excluir' }).click();
  await expect(page.getByRole('status')).toContainText('Iniciativa excluída');
  await expect(page.getByRole('button', { name: 'Piloto fictício · Em andamento' })).toBeVisible();
});

test('protege rascunhos ao trocar de iniciativa e cabe em telas estreitas', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.route('**/api/offer', route => route.fulfill({ status: 503 }));
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, 'LanguageModel', { value: {
      availability: async () => 'available',
      create: async () => ({
        prompt: async (input: string) => input.includes('Medição ainda pendente')
          ? 'Qual amostra você pode acompanhar?' : 'Contexto inesperado.',
        destroy: () => {},
      }),
    } });
  });
  await page.goto('/prontuario');
  test.skip(await page.getByText('A área de trabalho está em preparação.').isVisible(), 'Requer build de homologação');
  for (const name of ['Iniciativa A', 'Iniciativa B']) {
    await page.getByRole('button', { name: 'Nova iniciativa' }).click();
    await page.getByLabel('Nome', { exact: true }).fill(name);
    await page.getByRole('button', { name: 'Salvar prontuário' }).click();
    await expect(page.getByRole('button', { name: new RegExp(name) })).toBeVisible();
  }
  const guide = page.locator('[data-fill-guide="Baseline"]');
  await guide.locator('summary').first().click();
  await guide.getByLabel('O que está faltando em Baseline?').selectOption('dependency');
  await expect(guide.locator('[data-next-step]')).toContainText('pessoa responsável');
  await guide.getByText('Me ajude a pensar', { exact: true }).click();
  await guide.getByLabel('Contexto para a sugestão sobre Baseline').fill('Medição ainda pendente');
  await guide.getByRole('button', { name: 'Gerar sugestão local' }).click();
  await expect(guide.locator('[data-local-output]')).toHaveText('Qual amostra você pode acompanhar?');
  await guide.getByRole('button', { name: 'Preparar marco no roadmap' }).click();
  await expect(page.getByLabel('Atividade ou marco')).toHaveValue('Levantar informação para Baseline');
  await expect(page.locator('#initiative-edit').getByLabel('Baseline', { exact: true })).toHaveValue('');
  await page.getByLabel('Data prevista').fill('2027-02-10');
  await page.getByRole('button', { name: 'Registrar marco' }).click();
  await expect(page.locator('#roadmap-timeline')).toContainText('Levantar informação para Baseline');
  const record = page.getByLabel('Descrição do registro');
  await record.fill('Informação temporária da iniciativa B');
  const projectA = page.getByRole('button', { name: /Iniciativa A/ });
  page.once('dialog', dialog => dialog.dismiss());
  await projectA.click();
  await expect(record).toHaveValue('Informação temporária da iniciativa B');
  await expect(page.getByLabel('Nome', { exact: true })).toHaveValue('Iniciativa B');
  page.once('dialog', dialog => dialog.accept());
  await projectA.click();
  await expect(page.getByLabel('Nome', { exact: true })).toHaveValue('Iniciativa A');
  await expect(record).toHaveValue('');
  await page.getByText('T02 · Matriz de Oportunidades', { exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1440, height: 975 });
  const heading = page.locator('#initiative-list-title');
  expect(await heading.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});
