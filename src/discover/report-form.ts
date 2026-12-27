import { approvedQuestionnaire } from './content';
import type { Track } from './content';
import type { Answers } from './scoring';

interface Turnstile {
  render(
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      language: string;
      callback: (token: string) => void;
      'expired-callback': () => void;
      'error-callback': () => void;
    },
  ): string;
  reset(widget: string): void;
}

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

export async function loadTurnstile() {
  if (window.turnstile) return window.turnstile;
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      reject(new Error('Turnstile indisponível.'));
    };
    document.head.append(script);
  });
  if (!window.turnstile) throw new Error('Turnstile indisponível.');
  return window.turnstile;
}

export async function enableReport(
  form: HTMLFormElement,
  sitekey: string,
  current: () => { track?: Track; answers: Answers },
) {
  const response = await fetch('/api/discover/report-settings');
  if (!response.ok) return;
  const settings = (await response.json()) as {
    available: boolean;
    leads?: boolean;
    marketing: boolean;
    privacyVersion?: string;
  };
  if ((!settings.available && !settings.leads) || !settings.privacyVersion) return;
  const details = form.closest('details')!;
  const status = form.querySelector<HTMLElement>('#discover-send-status')!;
  const reportButton = form.querySelector<HTMLButtonElement>('[value="report"]')!;
  const leadOptions = form.querySelector<HTMLFieldSetElement>('#discover-lead-options')!;
  const leadButton = leadOptions.querySelector('button')!;
  reportButton.hidden = !settings.available;
  reportButton.disabled = !settings.available;
  leadOptions.hidden = !settings.leads;
  leadOptions.disabled = !settings.leads;
  if (!settings.available) details.querySelector('summary')!.textContent = 'Deixar meu contato';
  else if (!settings.leads) details.querySelector('summary')!.textContent = 'Solicitar relatório detalhado';
  const challenge = form.querySelector<HTMLElement>('#discover-turnstile')!;
  const marketing = form.querySelector<HTMLElement>('#discover-marketing')!;
  let token = '';
  let widget: string | undefined;
  let loading = false;
  let attempt: { key: string; id: string } | undefined;
  marketing.hidden = !settings.marketing;

  async function verify() {
    if (widget !== undefined || loading) return;
    loading = true;
    token = '';
    status.textContent = 'Carregando verificação…';
    try {
      widget = (await loadTurnstile()).render(challenge, {
        sitekey,
        action: 'discover_report',
        language: 'pt-br',
        callback: (value) => {
          token = value;
          status.textContent = '';
        },
        'expired-callback': () => {
          token = '';
          status.textContent = 'Verificação expirada. Aguarde a renovação.';
        },
        'error-callback': () => {
          token = '';
          status.textContent = 'Verificação indisponível. Tente novamente.';
        },
      });
    } catch {
      status.textContent = 'Não foi possível carregar a verificação. Tente novamente.';
    } finally {
      loading = false;
    }
  }

  details.addEventListener('toggle', () => {
    if (details.open) void verify();
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const isLead = event.submitter === leadButton || !settings.available;
    const values = new FormData(form);
    if (isLead && !values.has('contactConsent')) {
      status.textContent = 'Autorize o contato para concluir seu cadastro.';
      form.querySelector<HTMLInputElement>('[name="contactConsent"]')?.focus();
      return;
    }
    if (!token) {
      await verify();
      if (widget !== undefined && !token) status.textContent = 'Conclua a verificação antes de enviar.';
      return;
    }
    const contact = {
      name: values.get('name'),
      email: values.get('email'),
      privacyVersion: settings.privacyVersion,
    };
    const selection = current();
    const payload = isLead
      ? { ...contact, track: selection.track, whatsapp: values.get('whatsapp'), contactConsent: true }
      : { ...contact, ...selection, marketing: values.has('marketing'), version: approvedQuestionnaire.version };
    const key = JSON.stringify(payload);
    if (attempt?.key !== key) attempt = { key, id: crypto.randomUUID() };
    reportButton.disabled = true;
    leadButton.disabled = true;
    status.textContent = isLead ? 'Salvando cadastro…' : 'Enviando relatório…';
    try {
      const sent = await fetch(isLead ? '/api/discover/lead' : '/api/discover/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, token, requestId: attempt.id }),
      });
      const data = (await sent.json()) as { marketing?: boolean; error?: string };
      status.textContent = sent.ok
        ? isLead
          ? 'Solicitação de cadastro recebida.'
          : 'marketing' in payload && payload.marketing && !data.marketing
          ? 'Relatório aceito para envio. O cadastro de novidades não foi concluído.'
          : 'Relatório aceito para envio. Confira sua caixa de entrada.'
        : (data.error ?? 'Não foi possível concluir a solicitação.');
      if (sent.ok) form.reset();
    } catch {
      status.textContent = 'Envio indisponível. Tente novamente em instantes.';
    } finally {
      token = '';
      if (widget !== undefined) window.turnstile?.reset(widget);
      reportButton.disabled = !settings.available;
      leadButton.disabled = false;
    }
  });
  details.hidden = false;
}
