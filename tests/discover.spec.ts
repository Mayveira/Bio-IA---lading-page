import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

for (const [track, title, first] of [
  ['individual', 'perfil individual de IA', 'Você consegue explicar o que é inteligência artificial?'],
  [
    'organization',
    'maturidade organizacional de IA',
    'A organização possui objetivos claros para a adoção de IA?',
  ],
]) {
  test(`Discover ${track} tem 15 perguntas e resultado gratuito`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route('**/api/**', (route) => route.fulfill({ json: { ok: true, available: false } }));
    await page.goto('/');
    await page.getByRole('link', { name: 'Fazer diagnóstico gratuito' }).click();
    await expect(page).toHaveURL(/discover$/);
    await page.getByRole('button', { name: 'Iniciar ' + title }).click();
    await expect(page.getByText(first, { exact: true })).toBeVisible();
    const question = page.getByRole('combobox').first();
    await question.selectOption('4');
    await page.getByRole('button', { name: 'Avançar' }).click();
    await expect(page.getByText('Etapa 1 de 3')).toBeVisible();

    for (let step = 1; step <= 3; step++) {
      await expect(page.getByText(`Etapa ${step} de 3`)).toBeVisible();
      const list = await page.getByRole('combobox').all();
      expect(list).toHaveLength(5);
      for (const entry of list) await entry.selectOption(step === 1 ? '0' : '4');
      await page.getByRole('button', { name: step === 3 ? 'Ver meu resultado' : 'Avançar' }).click();
    }
    await expect(page.getByRole('heading', { name: 'Seu resultado BIO-IA™' })).toBeFocused();
    await expect(page.getByText('Integrador · 67/100')).toBeVisible();
    await expect(page.getByText('Capítulos 1 e 2', { exact: false })).toBeVisible();
    await expect(page.locator('#discover-radar svg')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze())
        .violations,
    ).toEqual([]);
    await page.getByRole('button', { name: 'Rever respostas' }).click();
    await expect(page.getByRole('combobox').first()).toHaveValue('0');
    await expect(page.getByText('15 de 15 respostas')).toBeVisible();
  });
}
