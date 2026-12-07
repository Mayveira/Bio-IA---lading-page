import { approvedQuestionnaire, dimensions, profileDescriptions, scale } from './content';
import type { Track } from './content';
import { evaluate, itemKey } from './scoring';
import type { Answer, Answers } from './scoring';
import { point } from './radar';
import type { browserEvents } from './events';

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}

function radar(scores: readonly number[]) {
  const namespace = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(namespace, 'svg');
  svg.setAttribute('viewBox', '0 0 200 200');
  svg.setAttribute('aria-hidden', 'true');
  for (const level of [0.25, 0.5, 0.75, 1]) {
    const grid = document.createElementNS(namespace, 'polygon');
    grid.setAttribute('points', [0, 1, 2].map((index) => point(index, level).join(',')).join(' '));
    grid.setAttribute('fill', 'none');
    grid.setAttribute('stroke', '#97aaa1');
    svg.append(grid);
  }
  const data = document.createElementNS(namespace, 'polygon');
  data.setAttribute('points', scores.map((value, index) => point(index, value / 100).join(',')).join(' '));
  data.setAttribute('fill', '#56846a55');
  data.setAttribute('stroke', '#12343f');
  svg.append(data);
  dimensions.forEach(({ title, color }, index) => {
    const [x, y] = point(index, index === 0 ? 1.2 : 1.13);
    const label = document.createElementNS(namespace, 'text');
    label.setAttribute('x', String(x));
    label.setAttribute('y', String(y));
    label.setAttribute('text-anchor', 'middle');
    label.setAttribute('font-size', '8');
    label.setAttribute('fill', '#12343f');
    label.textContent = title;
    const marker = document.createElementNS(namespace, 'circle');
    const [cx, cy] = point(index, scores[index] / 100);
    marker.setAttribute('cx', String(cx));
    marker.setAttribute('cy', String(cy));
    marker.setAttribute('r', '3');
    marker.setAttribute('fill', color);
    svg.append(marker, label);
  });
  return svg;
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
        return label;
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
      choice.hidden = false;
      form.hidden = true;
      get('choice-heading').focus();
    }
  });
  get('review').addEventListener('click', () => {
    result.hidden = true;
    form.hidden = false;
    step = 0;
    showStep();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!track || !bank) return;
    if (step < 2) {
      step++;
      showStep();
      return;
    }
    const outcome = evaluate(bank.items, track, answers);
    completed = true;
    if (!hasCompleted) metric('complete');
    hasCompleted = true;
    form.hidden = true;
    result.hidden = false;
    get('feedback').textContent = '';
    get('score').textContent = outcome.profile
      ? `${outcome.profile} · ${outcome.total}/100`
      : 'Perfil geral indisponível. São necessárias três respostas válidas em cada dimensão.';
    get('description').textContent = outcome.profile ? profileDescriptions[outcome.profile] : '';
    get('priority').textContent =
      'Prioridades de revisão: ' +
      outcome.results
        .filter(({ id }) => outcome.priorities.includes(id))
        .map(({ title }) => title)
        .join(', ') +
      '.';
    const scores = outcome.results.map(({ score }) => score);
    get('radar').replaceChildren(
      scores.every((score) => score !== null)
        ? radar(scores)
        : element('p', 'Radar indisponível enquanto houver dimensões sem pontuação.'),
    );
    get('dimensions').replaceChildren(
      ...outcome.results.map((section) => {
        const card = element('article');
        card.className = 'discover-card ' + section.id;
        card.append(
          element('h3', section.title),
          element(
            'p',
            section.score === null
              ? `${section.valid} respostas válidas. São necessárias pelo menos três.`
              : `${section.score}/100 · ${section.valid} respostas válidas`,
          ),
        );
        if (section.recommendations.length) {
          const list = element('ul');
          list.append(...section.recommendations.map((item) => element('li', item)));
          card.append(list);
        } else {
          card.append(
            element(
              'p',
              section.score === null
                ? 'Reúna exemplos para responder aos pontos em aberto.'
                : 'Mantenha práticas consistentes e faça revisões periódicas.',
            ),
          );
        }
        return card;
      }),
    );
    const readings = outcome.reading.map(({ title, chapters }) => element('li', `${chapters} · ${title}`));
    get('reading').replaceChildren(
      ...(readings.length
        ? readings
        : [element('li', 'Revise as respostas sem evidências para receber indicações personalizadas.')]),
    );
    get<HTMLButtonElement>('share').hidden = !outcome.profile;
    get<HTMLButtonElement>('share').onclick = async () => {
      const summary = `Meu perfil no BIO-IA™ Discover é ${outcome.profile}. ${location.origin}/discover`;
      try {
        const { shareProfile } = await import('./share');
        const shared = await shareProfile(outcome.profile!, summary);
        if (!shared) return;
        metric('share');
        get('feedback').textContent = 'Cartão de perfil pronto para compartilhar.';
      } catch {
        get('feedback').textContent = summary;
      }
    };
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
