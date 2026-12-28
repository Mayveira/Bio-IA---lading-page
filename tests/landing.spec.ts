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
    if (width < 1000) await page.locator('.nav-mobile summary').click();
    await expect(
      page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: 'O livro' }),
    ).toHaveAttribute('href', '/livro');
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
    if (url.origin !== new URL(page.url()).origin) continue;
    if (url.pathname === new URL(page.url()).pathname && url.hash) {
      await expect(page.locator(url.hash)).toHaveCount(1);
    } else {
      const response = await request.get(url.href);
      expect(response.ok()).toBe(true);
      if (url.hash) expect(await response.text()).toContain(`id="${url.hash.slice(1)}"`);
    }
  }
  for (const path of [
    '/livro',
    '/diagnostico',
    '/toolkit',
    '/autora',
    '/faq',
    '/privacidade',
    '/condicoes',
    '/admin',
    '/pedido',
  ]) {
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
    expect(body.beneficiary).toBe('abrace');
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
    '/livro#oferta',
  );
  await page.getByRole('link', { name: 'Comprar o livro' }).first().click();
  await expect(page).toHaveURL(/livro#oferta$/);
  const form = page.locator('#order-form');
  await form.getByLabel('Nome completo').fill('Compradora Teste');
  await form.getByLabel('E-mail', { exact: true }).fill('buyer@example.test');
  await form.getByLabel('Qual instituição você quer apoiar?').selectOption('abrace');
  await form.getByRole('checkbox').check();
  await form.getByRole('button', { name: 'Comprar via Pix' }).click();
  await expect(page.locator('#order-message')).toContainText('Pix de teste pendente');
  const interest = page.locator('#interest-form');
  await interest.getByRole('textbox', { name: 'E-mail', exact: true }).fill('interessado@example.test');
  await interest.getByRole('checkbox').check();
  await interest.getByRole('button', { name: 'Quero receber novidades' }).click();
  await expect(page.locator('#interest-message')).toContainText('Cadastro concluído');
  const savedId = await page.locator('#pix-id').textContent();
  await page.getByRole('link', { name: 'Acompanhar pagamento' }).click();
  await expect(page.getByLabel('Código do pedido')).toHaveValue(savedId ?? '');
  await expect(page.getByLabel('E-mail da compra')).toHaveValue('');
});

test('exemplo navegável por teclado e CTA ajustado ao cadastro', async ({ page }) => {
  await page.route('**/api/offer', (route) =>
    route.fulfill({ json: { pix: false, card: false, interest: true } }),
  );
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Receber novidades' }).first()).toHaveAttribute(
    'href',
    '/livro#novidades',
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

test('consulta confirma estado pelo servidor e permite corrigir o e-mail', async ({ page }) => {
  const id = '12345678-1234-4123-8123-123456789abc';
  await page.route('**/api/orders/status', (route) => {
    const fields = route.request().postDataJSON();
    expect(fields.id).toBe(id);
    if (fields.email !== 'cliente@example.test')
      return route.fulfill({
        status: 404,
        json: { error: 'Nenhum pedido encontrado com esses dados.' },
      });
    return route.fulfill({ json: { method: 'card', payment_status: 'pending', delivery_status: 'waiting' } });
  });
  await page.goto('/pedido?retorno=sucesso');
  await expect(page.locator('#checkout-message')).toContainText('Consulte abaixo');
  await page.getByLabel('Código do pedido').fill(id);
  await page.getByLabel('E-mail da compra').fill('incorreto@example.test');
  const submit = page.getByRole('button', { name: 'Consultar pedido' });
  await submit.click();
  await expect(page.getByRole('status')).toContainText('Nenhum pedido encontrado');
  await expect(page.getByLabel('Código do pedido')).toHaveValue(id);
  await page.getByLabel('E-mail da compra').fill('cliente@example.test');
  await submit.click();
  await expect(page.getByRole('status')).toContainText('Aguardando confirmação.');
  await expect(page).toHaveURL(/\/pedido\?retorno=sucesso$/);
});

test('admin diferencia configuração preenchida de arquivo ausente', async ({ page }) => {
  await page.route('**/api/admin/readiness', (route) =>
    route.fulfill({
      json: {
        sandbox: true,
        salesEnabled: false,
        database: true,
        book: false,
        overdueDeliveries: 2,
        policies: { terms: false, privacy: false },
        pixEnabled: true,
        cardEnabled: true,
        pixConfigured: true,
        cardConfigured: false,
        interestConfigured: false,
      },
    }),
  );
  await page.goto('/admin');
  await page.locator('summary').getByText('Verificar configuração').click();
  await page.getByRole('button', { name: 'Verificar configuração' }).click();
  await expect(page.getByText('Ausente, vazio ou indisponível')).toBeVisible();
  await expect(page.getByText('Desativada', { exact: true })).toBeVisible();
  await expect(page.getByText('2', { exact: true })).toBeVisible();
  await expect(page.locator('#readiness-message')).toContainText('Confirme as integrações');
});

test('diagnóstico local orienta por dimensão e planos futuros ficam sem preço', async ({ page }) => {
  await page.route('**/api/offer', (route) =>
    route.fulfill({ json: { pix: false, card: false, interest: false } }),
  );
  await page.goto('/');
  await page.goto('/diagnostico');
  const diagnosis = page.locator('#diagnostico');
  const fields = await diagnosis.getByRole('combobox').all();
  expect(fields).toHaveLength(12);
  for (const [index, field] of fields.entries()) {
    await field.selectOption(index < 4 ? '0' : index === 4 ? 'unknown' : '3');
  }
  await expect(page.locator('#assessment-count')).toHaveText('12 de 12 perguntas respondidas');
  await diagnosis.getByRole('button', { name: 'Ver meu diagnóstico' }).click();
  await expect(page.getByRole('heading', { name: 'Seu diagnóstico BIO-IA™' })).toBeFocused();
  await expect(page.locator('.assessment-card.base')).toContainText('0 de 12 pontos');
  await expect(page.locator('.assessment-card.intelligence')).toContainText('Evidências insuficientes');
  await expect(page.locator('.assessment-card.organization')).toContainText('Consistente');
  await expect(page.locator('.assessment-card.base')).toContainText('Registre o problema');
  await diagnosis.getByRole('button', { name: 'Limpar respostas' }).click();
  await expect(page.locator('#assessment-count')).toHaveText('0 de 12 perguntas respondidas');
  await expect(page.locator('#assessment-results')).toBeHidden();
  await page
    .getByRole('navigation', { name: 'Menu principal' })
    .getByRole('link', { name: 'Toolkit' })
    .click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('BIO-IA™ Toolkit');
  await expect(page.getByText('Disponibilidade a confirmar')).toBeVisible();
  await expect(page.locator('[data-journey-price]')).toBeHidden();
});

test('páginas editoriais têm navegação ativa e acessível no celular', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.route('**/api/offer', (route) =>
    route.fulfill({ json: { pix: false, card: false, interest: false } }),
  );
  for (const [name, route] of [
    ['O livro', '/livro'],
    ['Diagnóstico', '/discover'],
    ['Toolkit', '/toolkit'],
    ['Sobre a autora', '/autora'],
    ['Dúvidas frequentes', '/faq'],
  ]) {
    await page.goto(route);
    const menu = page.locator('.nav-mobile summary');
    await menu.focus();
    await page.keyboard.press('Enter');
    await expect(
      page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name, exact: true }),
    ).toHaveAttribute('aria-current', 'page');
    await page.keyboard.press('Escape');
    await expect(menu).toBeFocused();
    await expect(page.getByRole('link', { name: 'Voltar ao início' })).toHaveAttribute('href', '/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations,
    ).toEqual([]);
  }
});

test('checkout do Toolkit conserva o produto e o preço ao criar o pedido', async ({ page }) => {
  await page.route('**/api/offer?produto=bio-ia-toolkit', route => route.fulfill({ json: {
    amount: 29700, displayPrice: 'R$ 297,00', pix: true, card: false, interest: false,
    termsVersion: 'teste-1', privacyVersion: 'teste-1', sandbox: true,
  } }));
  await page.route('**/api/orders', route => {
    const data = route.request().postDataJSON();
    expect(data.product).toBe('bio-ia-toolkit');
    expect(data.amount).toBe(29700);
    return route.fulfill({ json: { id: data.id, status: 'pending', value: 'R$ 297,00', sandbox: true } });
  });
  await page.goto('/toolkit');
  await page.route('**/api/offer', route => route.fulfill({json:{pix:false,card:false,interest:false}}));
  await page.getByRole('link', { name: 'Ver oferta do Toolkit' }).click();
  await expect(page.locator('#offer-title')).toHaveText('BIO-IA™ Toolkit');
  await expect(page.locator('#offer-label')).toContainText('R$ 297,00');
  const form = page.locator('#order-form');
  await form.getByLabel('Nome completo').fill('Pessoa fictícia');
  await form.getByLabel('E-mail', { exact: true }).fill('ficticia@example.test');
  await form.getByRole('checkbox').check();
  await form.getByRole('button', { name: 'Comprar via Pix' }).click();
  await expect(page.locator('#pix-value')).toHaveText('R$ 297,00');
});

test('checkout do livro separa dados de compra e de presente', async ({ page }) => {
  await page.route('**/api/offer', route => route.fulfill({ json: {
    amount: 19000, displayPrice: 'R$ 190,00', pix: true, card: false, interest: false, gift: true,
    termsVersion: 'teste-1', privacyVersion: 'teste-1', sandbox: true,
  } }));
  await page.route('**/api/orders', route => {
    const data = route.request().postDataJSON();
    expect(data.email).toBe('compradora@example.test');
    expect(data.gift).toEqual({ recipient: 'Pessoa presenteada', email: 'presente@example.test', message: 'Boas leituras!' });
    return route.fulfill({ json: { id: data.id, status: 'pending', value: 'R$ 190,00', sandbox: true } });
  });
  await page.goto('/livro?modo=presente#oferta');
  const form = page.locator('#order-form');
  await expect(form.getByLabel('Quero presentear alguém')).toBeChecked();
  await form.getByLabel('Nome completo').fill('Pessoa compradora');
  await form.getByLabel('E-mail', { exact: true }).fill('compradora@example.test');
  await form.getByLabel('Nome de quem recebe').fill('Pessoa presenteada');
  await form.getByLabel('E-mail de quem recebe').fill('presente@example.test');
  await form.getByLabel('Dedicatória (opcional)').fill('Boas leituras!');
  await form.getByLabel('Qual instituição você quer apoiar?').selectOption('casa-de-ismael');
  await form.getByRole('checkbox', { name: /Aceito/ }).check();
  await form.getByRole('button', { name: 'Comprar via Pix' }).click();
  await expect(page.locator('#pix-value')).toHaveText('R$ 190,00');
});
