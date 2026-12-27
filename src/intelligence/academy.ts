export {};

type Lesson = {
  id: string; title: string; dimension: string; competency: string; content: string;
  question: string; options: { id: string; label: string }[]; complete: boolean;
};
type Trail = { title: string; version: string; lessons: Lesson[] };
const get = (id: string) => document.getElementById('academy-' + id)!;
const status = get('status');

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}

async function request<T>(data?: object): Promise<T> {
  const response = await fetch('/api/account/intelligence/academy', data ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  } : {});
  if (response.status === 401) location.assign('/conta/');
  const value = await response.json().catch(() => null);
  if (!response.ok || !value) throw new Error(value?.error ?? 'Trilha indisponível. Tente novamente.');
  return value;
}

async function load() {
  const trail = await request<Trail>();
  const target = new URLSearchParams(location.search).get('dimension');
  const update = () => {
    const finished = trail.lessons.filter(lesson => lesson.complete).length;
    get('progress').textContent = `${finished} de ${trail.lessons.length} aulas concluídas`;
  };
  get('title').textContent = trail.title;
  for (const lesson of trail.lessons) {
    const card = el('details');
    card.open = lesson.dimension === target;
    const summary = el('summary');
    const setLabel = () => { summary.textContent = lesson.title + (lesson.complete ? ' · Concluída' : ''); };
    setLabel();
    const reading = el('a', 'Referências desta dimensão');
    reading.href = '/conta/discovery-intelligence/knowledge/?' + new URLSearchParams({ dimension: lesson.dimension });
    const form = el('form');
    const fields = el('fieldset');
    fields.append(el('legend', lesson.question));
    for (const option of lesson.options) {
      const input = el('input');
      input.type = 'radio';
      input.name = 'answer';
      input.value = option.id;
      input.required = true;
      const label = el('label');
      label.append(input, document.createTextNode(option.label));
      fields.append(label);
    }
    const button = el('button', 'Conferir resposta');
    button.className = 'btn outline';
    const feedback = el('p');
    feedback.setAttribute('role', 'status');
    form.append(fields, button, feedback);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (button.disabled) return;
      const optionId = new FormData(form).get('answer');
      button.disabled = fields.disabled = true;
      feedback.textContent = 'Conferindo resposta…';
      try {
        const result = await request<{ correct: boolean; feedback: string }>({
          lessonId: lesson.id, optionId, trailVersion: trail.version,
        });
        feedback.textContent = result.feedback;
        if (result.correct) {
          lesson.complete = true;
          setLabel();
          update();
        }
      } catch (error) {
        feedback.textContent = error instanceof Error ? error.message : 'Não foi possível conferir.';
      } finally { button.disabled = fields.disabled = false; }
    });
    card.append(summary, el('p', lesson.competency), el('p', lesson.content), reading, form);
    get('lessons').append(card);
  }
  update();
  get('trail').hidden = false;
  status.textContent = '';
}
void load().catch(error => { status.textContent = error.message; });
