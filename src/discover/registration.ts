import { loadTurnstile } from './report-form';

const registration = document.querySelector<HTMLElement>('#discover-registration');
const root = document.querySelector<HTMLElement>('#discover');
const form = registration?.querySelector('form');

if (form && root && registration) {
  const button = form.querySelector('button')!;
  const status = form.querySelector<HTMLElement>('#registration-status')!;
  const challenge = form.querySelector<HTMLElement>('#registration-turnstile')!;
  let token = '';
  let widget: string | undefined;
  let privacyVersion: string | undefined;
  let busy = false;
  let challengeId: string | undefined;
  let selectedTrack: FormDataEntryValue | null;
  let phoneRequired = false;
  let automatic = false;
  const reportConsent = form.querySelector<HTMLInputElement>('[name="reportConsent"]')!;
  const settingsRequest = fetch('/api/discover/report-settings')
    .then(async response => response.ok ? await response.json() : null)
    .catch(() => null);
  void settingsRequest.then(settings => {
    if (settings?.automatic !== true) return;
    automatic = true;
    reportConsent.disabled = false;
    reportConsent.required = true;
    reportConsent.closest('label')!.hidden = false;
    const intro = root.querySelector('#discover-registration-intro');
    if (intro) intro.textContent = 'Responda a 15 perguntas, veja suas pontuações e baixe o relatório completo. Uma cópia será enviada ao seu e-mail.';
    const christmas = root.querySelector<HTMLElement>('#discover-christmas');
    if (christmas) christmas.hidden = new Intl.DateTimeFormat('pt-BR', { month: 'numeric', timeZone: 'America/Sao_Paulo' }).format(new Date()) !== '12';
  });
  const phoneLabel = form.querySelector<HTMLElement>('#registration-phone-label')!;
  const phone = form.querySelector<HTMLInputElement>('[name="whatsapp"]')!;
  const code = form.querySelector<HTMLInputElement>('[name="phoneCode"]')!;

  function startAssessment(pass?: string) {
    const start = [...root!.querySelectorAll<HTMLButtonElement>('[data-track]')]
      .find(item => item.dataset.track === selectedTrack);
    if (!start) throw new Error('Selecione o que você quer avaliar.');
    root!.dispatchEvent(new CustomEvent('discover:registered', {
      detail: { pass, privacyVersion, phoneVerified: phoneRequired, automatic },
    }));
    registration!.hidden = true;
    status.textContent = '';
    if (challengeId) {
      challengeId = undefined;
      code.value = '';
      code.disabled = true;
      code.required = false;
      code.closest('label')!.hidden = true;
      challenge.hidden = false;
      button.textContent = 'Começar diagnóstico';
    }
    start.click();
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    busy = button.disabled = true;
    status.textContent = 'Validando seu cadastro…';
    try {
      if (challengeId) {
        const response = await fetch('/api/discover/phone/verify', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ challengeId, code: code.value }),
        });
        const result = await response.json() as { reportPass?: string; error?: string };
        if (!response.ok || !result.reportPass) throw new Error(result.error ?? 'Não foi possível validar o celular.');
        startAssessment(result.reportPass);
        return;
      }
      if (!privacyVersion) {
        const settings = await settingsRequest;
        if (!settings?.leads || !settings.privacyVersion || !root.dataset.sitekey)
          throw new Error('Cadastro indisponível. Tente novamente.');
        privacyVersion = settings.privacyVersion;
        if (automatic && !reportConsent.reportValidity()) return;
        phoneRequired = settings.phoneRequired === true;
        if (phoneRequired) {
          phone.required = true;
          phoneLabel.textContent = 'Celular com DDD (verificado por SMS)';
          if (!phone.reportValidity()) {
            status.textContent = 'Informe seu celular para receber o código.';
            return;
          }
        }
      }
      if (widget === undefined) {
        widget = (await loadTurnstile()).render(challenge, {
          sitekey: root.dataset.sitekey!, action: 'discover_report', language: 'pt-br',
          callback: value => { token = value; status.textContent = 'Verificação concluída. Toque em Começar diagnóstico.'; },
          'expired-callback': () => { token = ''; status.textContent = 'Aguarde a renovação da verificação.'; },
          'error-callback': () => { token = ''; status.textContent = 'Verificação indisponível. Tente novamente.'; },
        });
      }
      if (!token) {
        status.textContent = 'Conclua a verificação para continuar.';
        challenge.scrollIntoView({ block: 'nearest' });
        return;
      }
      const values = new FormData(form);
      selectedTrack = values.get('track');
      const response = await fetch('/api/discover/lead', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...Object.fromEntries(values), track: selectedTrack, token, privacyVersion, registration: true, reportConsent: values.has('reportConsent'), contactConsent: values.has('contactConsent') }),
      });
      token = '';
      window.turnstile?.reset(widget);
      if (!response.ok) {
        const error = await response.json() as { error?: string };
        throw new Error(error.error ?? 'Não foi possível cadastrar. Tente novamente.');
      }
      const saved = await response.json() as { reportPass?: string; challengeId?: string };
      if (phoneRequired) {
        if (!saved.challengeId) throw new Error('O código não foi gerado.');
        challengeId = saved.challengeId;
        challenge.hidden = true;
        code.disabled = false;
        code.required = true;
        code.closest('label')!.hidden = false;
        button.textContent = 'Confirmar celular';
        status.textContent = 'Digite o código enviado por SMS. Se precisar de outro código, recarregue a página.';
        code.focus();
        return;
      }
      startAssessment(saved.reportPass);
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : 'Não foi possível cadastrar. Tente novamente.';
    } finally {
      busy = button.disabled = false;
    }
  });
}
