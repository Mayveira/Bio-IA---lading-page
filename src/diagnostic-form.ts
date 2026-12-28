import { dimensions, evaluateDimension } from './diagnostic';

const form = document.querySelector<HTMLFormElement>('#diagnostico')!;
const progress = document.querySelector<HTMLProgressElement>('#assessment-progress')!;
const progressLabel = document.querySelector<HTMLElement>('#assessment-count')!;
const results = document.querySelector<HTMLElement>('#assessment-results')!;
const cards = document.querySelector<HTMLElement>('#assessment-cards')!;
const heading = document.querySelector<HTMLElement>('#assessment-title')!;

function updateProgress() {
  const count = Array.from(form.querySelectorAll('select')).filter((field) => field.value !== '').length;
  progress.value = count;
  progressLabel.textContent = `${count} de ${progress.max} perguntas respondidas`;
  results.hidden = true;
}

function node<K extends keyof HTMLElementTagNameMap>(tag: K, text: string) {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

form.addEventListener('change', updateProgress);
form.addEventListener('reset', () => requestAnimationFrame(updateProgress));
form.addEventListener('submit', (event) => {
  event.preventDefault();
  const data = new FormData(form);
  cards.replaceChildren(
    ...dimensions.map((dimension) => {
      const result = evaluateDimension(dimension, data);
      const card = document.createElement('article');
      card.className = 'assessment-card ' + dimension.id;
      card.append(
        node('h3', dimension.title),
        node('p', result.level),
        node(
          'p',
          result.withoutEvidence
            ? `${result.withoutEvidence} de ${dimension.questions.length} respostas sem evidências. Confirme os pontos em aberto antes de atribuir uma pontuação.`
            : `${result.total} de ${result.maximum} pontos nesta dimensão.`,
        ),
      );
      if (result.priorities.length) {
        const list = document.createElement('ul');
        list.append(...result.priorities.map((action) => node('li', action)));
        card.append(node('h4', 'Próximos passos'), list);
      } else {
        card.append(node('p', 'Mantenha o acompanhamento e reavalie quando houver mudanças no projeto.'));
      }
      return card;
    }),
  );
  results.hidden = false;
  heading.focus();
});
form.hidden = false;
updateProgress();
