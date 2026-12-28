import { organizationHelp } from './organization-help';
import { approvedQuestionnaire, dimensions, scale } from './content';
import type { Track } from './content';
import { evaluate, itemKey } from './scoring';
import type { Answer, Answers } from './scoring';
import type { browserEvents } from './events';

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}

function launch(root: HTMLElement) {
  const demo = root.dataset.demo === 'true';
  const bank = approvedQuestionnaire;
  if (!bank) return;
  const get = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>('#discover-' + id)!;
  const form = get<HTMLFormElement>('form');
  const choice = get('choice');
  const result = get('result');
  const answers: Answers = {};
  let track: Track | undefined;
  let step = 0;
  let completed = false;
  let hasCompleted = false;
  let reportLoaded = false;
  let registration: { pass?: string; privacyVersion?: string; phoneVerified?: boolean; automatic?: boolean } | undefined;
  let reportAttempt: { key: string; id: string; sent?: boolean; available?: boolean } | undefined;
  const sendReport = get<HTMLButtonElement>('send-registered');
  const emailStatus = get('registered-status');
  root.addEventListener('discover:registered', (event) => {
    registration = (event as CustomEvent<typeof registration>).detail;
    reportAttempt = undefined;
  });

  const download = get<HTMLAnchorElement>('download');
  let pdfUrl: string | undefined;
  const scores = get('dimension-scores');

  download?.addEventListener('click', async event => {
    if (pdfUrl) return;
    event.preventDefault();
    if (!reportAttempt || !registration?.pass || !track || download.getAttribute('aria-busy') === 'true') return;
    download.setAttribute('aria-busy', 'true');
    try {
      const response = await fetch('/api/discover/download', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: reportAttempt.id, reportPass: registration.pass, track }),
      });
      if (!response.ok) throw new Error('Não foi possível baixar o PDF. Tente novamente.');
      pdfUrl = URL.createObjectURL(await response.blob());
      download.href = pdfUrl;
      download.click();
    } catch (error) {
      emailStatus.textContent = error instanceof Error ? error.message : 'Não foi possível baixar o PDF.';
    } finally {
      download.removeAttribute('aria-busy');
    }
  });

  sendReport?.addEventListener('click', async () => {
    if (!registration?.pass || !track || !completed || !reportAttempt || reportAttempt.sent) return;
    const attempt = reportAttempt;
    sendReport.disabled = true;
    emailStatus.textContent = 'Enviando seu relatório…';
    try {
      const response = await fetch('/api/discover/report', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportPass: registration.pass, privacyVersion: registration.privacyVersion, track,
          answers, version: bank.version, marketing: false, requestId: attempt.id,
        }),
      });
      const receipt = await response.json().catch(() => null);
      if (!response.ok || receipt?.ok !== true) throw new Error(receipt?.error ?? 'Não foi possível enviar. Tente novamente.');
      attempt.sent = true;
      if (reportAttempt === attempt) emailStatus.textContent = 'Relatório encaminhado ao e-mail que você informou. Confira também o spam.';
    } catch (error) {
      if (reportAttempt === attempt) emailStatus.textContent = error instanceof Error ? error.message : 'Não foi possível enviar. Tente novamente.';
    } finally {
      if (reportAttempt === attempt) sendReport.disabled = !!attempt.sent;
    }
  });


  function metric(event: (typeof browserEvents)[number]) {
    if (demo || root.dataset.metrics !== 'true' || !track) return;
    void fetch('/api/discover/events', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event, track, step: step + 1 }),
    }).catch(() => {});
  }

  function progress() {
    const count = Object.keys(answers).length;
    get('count').textContent = `${count} de 15 respostas`;
    get<HTMLProgressElement>('progress').value = count;
  }

  function showStep() {
    if (!track || !bank) return;
    const dimension = dimensions[step];
    get('stage').textContent = `Etapa ${step + 1} de ${dimensions.length}`;
    get('dimension').textContent = dimension.title;
    get('help-intro').hidden = track !== 'organization';
    get('questions').replaceChildren(
      ...bank.items[track][dimension.id].map(([question], index) => {
        const key = itemKey(dimension.id, index);
        const label = element('label');
        const select = element('select');
        select.required = true;
        select.name = key;
        const blank = element('option', 'Escolha uma resposta');
        blank.value = '';
        select.append(blank);
        for (const { value, label } of scale) {
          const option = element('option', label);
          option.value = value;
          select.append(option);
        }
        select.value = answers[key] ?? '';
        select.addEventListener('change', () => {
          if (select.value) answers[key] = select.value as Answer;
          else delete answers[key];
          progress();
        });
        label.append(element('span', question), select);
        if (track !== 'organization') return label;

        const group = element('div');
        const help = element('details');
        help.className = 'discover-item-help';
        const summary = element('summary');
        summary.setAttribute('aria-label', 'Ajuda para a pergunta ' + (index + 1) + ': ' + question);
        const icon = element('span', '?');
        icon.setAttribute('aria-hidden', 'true');
        summary.append(icon, ' Ajuda');
        help.append(summary, element('p', organizationHelp[dimension.id][index]));
        group.append(label, help);
        return group;
      }),
    );
    get('next').textContent = step < 2 ? 'Avançar' : 'Ver meu resultado';
    progress();
    get('dimension').focus();
  }

  root.querySelectorAll<HTMLButtonElement>('[data-track]').forEach((button) => {
    button.addEventListener('click', () => {
      track = button.dataset.track as Track;
      step = 0;
      completed = false;
      hasCompleted = false;
      for (const key of Object.keys(answers)) delete answers[key];
      choice.hidden = true;
      form.hidden = false;
      result.hidden = true;
      metric('start');
      showStep();
    });
  });
  get('back').addEventListener('click', () => {
    if (step > 0) {
      step--;
      showStep();
    } else {
      if (!completed) metric('abandon');
      track = undefined;
      form.hidden = true;
      const registration = root.querySelector<HTMLElement>('#discover-registration');
      if (registration) {
        registration.hidden = false;
        registration.querySelector<HTMLElement>('#registration-title')?.focus();
      } else {
        choice.hidden = false;
        get('choice-heading').focus();
      }
    }
  });
  get('review').addEventListener('click', () => {
    result.hidden = true;
    form.hidden = false;
    step = 0;
    showStep();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!track || !bank) return;
    if (step < 2) {
      step++;
      showStep();
      return;
    }
    const outcome = evaluate(bank.items, track, answers);
    const key = JSON.stringify([track, answers]);
    if (reportAttempt?.key !== key) reportAttempt = { key, id: crypto.randomUUID() };
    let score = outcome.total;
    let delivery: string | undefined;
    let dimensionScores: { title: string; score: number | null }[] | undefined;
    if (registration?.phoneVerified || registration?.automatic) {
      const next = get<HTMLButtonElement>('next');
      const back = get<HTMLButtonElement>('back');
      const message = get('completion-status');
      if (next.disabled) return;
      next.disabled = back.disabled = true;
      message.textContent = 'Confirmando a tentativa…';
      try {
        const response = await fetch('/api/discover/complete', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reportPass: registration.pass, track, answers, version: bank.version, requestId: reportAttempt.id }),
        });
        const data = await response.json().catch(() => null);
        if (!response.ok || !data) throw new Error(data?.error ?? 'Não foi possível confirmar a tentativa.');
        score = data.score;
        delivery = data.delivery;
        dimensionScores = data.scores;
        reportAttempt.available = data.reportAvailable === true;
        message.textContent = '';
      } catch (error) {
        message.textContent = error instanceof Error ? error.message : 'Não foi possível confirmar a tentativa.';
        return;
      } finally {
        next.disabled = back.disabled = false;
      }
    }
    completed = true;
    if (!hasCompleted) metric('complete');
    hasCompleted = true;
    form.hidden = true;
    result.hidden = false;
    get('score').textContent = score === null
      ? 'Pontuação geral indisponível'
      : `${score}/100`;
    get('score-rule').textContent = score === null
      ? 'São necessárias pelo menos três respostas válidas em cada dimensão.'
      : 'Escala de 0 a 100. As três dimensões têm o mesmo peso na média geral.';
    if (registration?.automatic) {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      pdfUrl = undefined;
      download.href = '#discover-result';
      download.download = 'BIO-IA-Discovery.pdf';
      download.hidden = false;
      scores.replaceChildren(...(dimensionScores ?? []).map(({ title, score }) =>
        element('li', title + ' · ' + (score === null ? 'pontuação indisponível' : score + '/100'))));
      scores.hidden = false;
      sendReport.hidden = true;
      emailStatus.textContent = delivery === 'delivered' ? 'Entrega por e-mail confirmada.' :
        delivery === 'failed' ? 'O e-mail não pôde ser entregue. Baixe o PDF acima.' :
        'O envio por e-mail está em processamento. Você já pode baixar o PDF.';
    } else if (sendReport && emailStatus) {
      const available = !!registration?.pass && reportAttempt.available !== false;
      sendReport.hidden = !available;
      sendReport.disabled = !!reportAttempt.sent;
      emailStatus.textContent = !available
        ? 'O envio por e-mail está indisponível nesta versão.'
        : reportAttempt.sent ? 'Relatório encaminhado ao e-mail informado.' : 'Usaremos o e-mail do seu cadastro.';
    }
    if (!demo && !reportLoaded && get('report')) {
      reportLoaded = true;
      void import('./report-form')
        .then(({ enableReport }) =>
          enableReport(get<HTMLFormElement>('report'), root.dataset.sitekey ?? '', () => ({
            track,
            answers,
          })),
        )
        .catch(() => {});
    }
    get('title').focus();
  });

  root.querySelectorAll<HTMLAnchorElement>('[data-discover-link]').forEach((link) => {
    link.addEventListener('click', () => metric(link.dataset.discoverLink as 'book_click' | 'toolkit_click'));
  });
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted && track && !hasCompleted) metric('abandon');
  });
}

const root = document.querySelector<HTMLElement>('#discover');
if (root) launch(root);
