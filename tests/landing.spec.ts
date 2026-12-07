import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

for (const width of [320, 390, 768, 1440]) {
  test(`landing responsiva e acessível em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route('**/api/offer', (route) =>
      route.fulfill({ json: { pix: false, card: false, interest: false } }),
    );
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('E se a IA tivesse uma anatomia?');
    await expect(page.getByText('As vendas ainda não abriram.', { exact: false })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Comprar via Pix' })).toHaveCount(0);
    await expect(page.locator('#framework summary').filter({ hasText: 'Inteligência' })).toBeVisible();
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(fits).toBe(true);
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations,
    ).toEqual([]);
  });
}

test('âncoras, páginas e navegação por teclado', async ({ page, request }) => {
  await page.route('**/api/offer', (route) =>
    route.fulfill({ json: { pix: false, card: false, interest: false } }),
  );
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Ir para o conteúdo' })).toBeFocused();
  for (const href of await page
    .locator('a[href]')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href')!))) {
    const url = new URL(href, page.url());
    if (url.hash) await expect(page.locator(url.hash)).toHaveCount(1);
    else if (url.origin === new URL(page.url()).origin) expect((await request.get(url.href)).ok()).toBe(true);
  }
  for (const path of ['/privacidade', '/condicoes', '/admin', '/pedido']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
});

test('oferta habilitada e cadastro chamam a API com versões exibidas', async ({ page }) => {
  await page.route('**/api/offer', (route) =>
    route.fulfill({
      json: {
        pix: true,
        card: true,
        interest: true,
        sandbox: true,
        amount: 12345,
        displayPrice: 'R$ 123,45',
        termsVersion: 'teste-1',
        privacyVersion: 'teste-1',
      },
    }),
  );
  await page.route('**/api/orders', (route) => {
    const body = route.request().postDataJSON();
    expect(body.method).toBe('pix');
    expect(body.termsVersion).toBe('teste-1');
    expect(body.amount).toBe(12345);
    return route.fulfill({ json: { id: body.id, status: 'pending', sandbox: true, value: 'R$ 123,45' } });
  });
  await page.route('**/api/interest', (route) => {
    expect(route.request().postDataJSON()).toEqual({
      email: 'interessado@example.test',
      consent: true,
      privacyVersion: 'teste-1',
    });
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Comprar o livro' }).first()).toHaveAttribute(
    'href',
    '#oferta',
  );
  const form = page.locator('#order-form');
  await form.getByLabel('Nome completo').fill('Compradora Teste');
  await form.getByLabel('E-mail').fill('buyer@example.test');
  await form.getByRole('checkbox').check();
  await form.getByRole('button', { name: 'Comprar via Pix' }).click();
  await expect(page.locator('#order-message')).toContainText('Pix de teste pendente');
  const interest = page.locator('#interest-form');
  await interest.getByRole('textbox', { name: 'E-mail', exact: true }).fill('interessado@example.test');
  await interest.getByRole('checkbox').check();
  await interest.getByRole('button', { name: 'Quero receber novidades' }).click();
  await expect(page.locator('#interest-message')).toContainText('Cadastro concluído');
});

test('exemplo navegável por teclado e CTA ajustado ao cadastro', async ({ page }) => {
  await page.route('**/api/offer', (route) =>
    route.fulfill({ json: { pix: false, card: false, interest: true } }),
  );
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Receber novidades' }).first()).toHaveAttribute(
    'href',
    '#novidades',
  );
  const options = page.locator('#framework summary');
  await options.nth(0).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Os documentos que alimentam a busca', { exact: false })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(options.nth(1)).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.getByText('A ferramenta interpreta a pergunta', { exact: false })).toBeVisible();
  await expect(page.getByText('Os documentos que alimentam a busca', { exact: false })).toBeHidden();
});
