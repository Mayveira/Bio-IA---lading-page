import { test, expect } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test('Discovery apresenta as quatro notas e baixa o PDF em ' + viewport.width + ' px', async ({ page }) => {
    await page.setViewportSize(viewport);
    const pdf = await PDFDocument.create();
    pdf.addPage();
    const file = Buffer.from(await pdf.save());
    await page.route('https://challenges.cloudflare.com/**', route => route.fulfill({
      contentType: 'application/javascript',
      body: 'window.turnstile={render:(_,config)=>{config.callback("fixture");return "widget"},reset:()=>{}};',
    }));
    await page.route('**/api/offer**', route => route.fulfill({ json: { pix: false, card: false } }));
    await page.route('**/api/discover/**', route => {
      const action = new URL(route.request().url()).pathname.split('/').at(-1);
      if (action === 'report-settings') return route.fulfill({ json: { leads: true, automatic: true, privacyVersion: 'fixture' } });
      if (action === 'lead') {
        expect(route.request().postDataJSON()).toMatchObject({ reportConsent: true, contactConsent: false });
        return route.fulfill({ json: { reportPass: 'fixture-grant' } });
      }
      if (action === 'complete') {
        expect(Object.keys(route.request().postDataJSON().answers)).toHaveLength(15);
        return route.fulfill({ json: { score: 75, delivery: 'queued', scores: [
          { title: 'Base', score: 75 }, { title: 'Inteligência', score: 75 }, { title: 'Organização', score: 75 },
        ] } });
      }
      if (action === 'download') return route.fulfill({ contentType: 'application/pdf', body: file });
      return route.fulfill({ json: {} });
    });
    await page.goto('/discover');
    const form = page.locator('#discover-registration-form');
    test.skip(!await form.count(), 'Requer build com PUBLIC_DISCOVER_REGISTRATION=true.');
    await form.locator('[name="name"]').fill('Pessoa Fictícia');
    await form.locator('[name="email"]').fill('pessoa@example.test');
    await form.locator('[name="track"]').selectOption('individual');
    await form.locator('[name="reportConsent"]').check();
    await form.getByRole('button', { name: 'Começar diagnóstico' }).click();
    for (let step = 1; step <= 3; step++) {
      const controls = page.locator('#discover-form').getByRole('combobox');
      await expect(controls).toHaveCount(5);
      for (const control of await controls.all()) await control.selectOption('3');
      await page.getByRole('button', { name: step === 3 ? 'Ver meu resultado' : 'Avançar' }).click();
    }
    await expect(page.locator('#discover-score')).toHaveText('75/100');
    await expect(page.locator('#discover-dimension-scores li')).toHaveText([
      'Base · 75/100', 'Inteligência · 75/100', 'Organização · 75/100',
    ]);
    await expect(page.locator('#discover-registered-status')).toContainText('em processamento');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const downloaded = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Baixar meu relatório em PDF' }).click();
    expect((await downloaded).suggestedFilename()).toBe('BIO-IA-Discovery.pdf');
  });
}
