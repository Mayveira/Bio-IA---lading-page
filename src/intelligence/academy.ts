export {};

type Lesson = {
  id: string; title: string; dimension: string; competency: string; content: string;
  practice: string; material: string;
  question: string; options: { id: string; label: string }[]; complete: boolean;
};
type Certificate = { id: string; name: string; score: number; issuedAt: number };
type Trail = {
  title: string; version: string; lessons: Lesson[]; video: string | null;
  assessment: { id: string; text: string; options: string[] }[]; passingScore: number;
  certificate: Certificate | null;
  recommendation: { dimensionId: string; dimension: string; track: string } | null;
};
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

function showCertificate(certificate: Certificate, title: string) {
  const panel = get('certificate');
  const print = el('button', 'Imprimir ou salvar PDF');
  print.className = 'btn outline';
  print.addEventListener('click', () => {
    document.body.classList.add('print-academy');
    window.addEventListener('afterprint', () => document.body.classList.remove('print-academy'), { once: true });
    window.print();
  });
  const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' }).format(certificate.issuedAt * 1000);
  panel.replaceChildren(
    el('h3', 'Certificado de conclusão'),
    el('p', 'Homologação · Sem validade oficial'),
    el('strong', certificate.name),
    el('p', `${title} · Nota ${certificate.score}% · ${date}`),
    el('small', `Identificador ${certificate.id}`), el('p'), print,
  );
  panel.hidden = false;
}

function assessmentForm(trail: Trail) {
  const form = get('exam') as HTMLFormElement;
  const result = get('result');
  for (const question of trail.assessment) {
    const fields = el('fieldset');
    fields.append(el('legend', question.text));
    question.options.forEach((option, index) => {
      const input = el('input');
      input.type = 'radio';
      input.name = question.id;
      input.value = String(index);
      input.required = true;
      const label = el('label');
      label.append(input, document.createTextNode(option));
      fields.append(label);
    });
    form.append(fields);
  }
  const submit = el('button', 'Corrigir avaliação');
  submit.className = 'btn';
  form.append(submit);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    result.textContent = 'Corrigindo avaliação…';
    const data = new FormData(form);
    try {
      const grade = await request<{
        score: number; feedback: { id: string; correct: boolean; explanation: string }[];
        certificate: Certificate | null;
      }>({
        action: 'assessment', trailVersion: trail.version,
        answers: trail.assessment.map(question => Number(data.get(question.id))),
      });
      const list = el('ol');
      for (const item of grade.feedback)
        list.append(el('li', (item.correct ? 'Correta. ' : 'Revise este ponto. ') + item.explanation));
      result.replaceChildren(el('strong', `Nota ${grade.score}%. ` + (grade.score >= trail.passingScore
        ? 'Avaliação aprovada.' : 'Revise o feedback e tente novamente.')), list);
      if (grade.certificate) showCertificate(grade.certificate, trail.title);
    } catch (error) {
      result.textContent = error instanceof Error ? error.message : 'Não foi possível corrigir.';
    } finally { submit.disabled = false; }
  });
}

function tutor(trail: Trail, lesson: Lesson) {
  const panel = el('div');
  panel.className = 'tutor';
  const label = el('label', 'Profundidade da orientação');
  const levels = el('select');
  for (const [value, text] of [['essencial', 'Essencial'], ['aprofundado', 'Aprofundada']]) {
    const option = el('option', text);
    option.value = value;
    levels.append(option);
  }
  label.append(levels);
  const button = el('button', 'Pedir orientação ao tutor');
  button.className = 'btn outline';
  const response = el('div');
  response.setAttribute('role', 'status');
  button.addEventListener('click', async () => {
    button.disabled = levels.disabled = true;
    response.textContent = 'Preparando orientação…';
    try {
      const result = await request<{ mode: string; explanation: string; action: string; routing: { specialist: { name: string } } }>({
        action: 'tutor', lessonId: lesson.id, trailVersion: trail.version, level: levels.value,
      });
      const label = result.mode === 'ai' ? 'Orientação gerada por IA'
        : result.mode === 'unavailable' ? 'IA indisponível. Orientação editorial da aula.' : 'Orientação editorial da aula';
      response.replaceChildren(el('strong', label + ' · ' + result.routing.specialist.name), el('p', result.explanation), el('p', result.action));
    } catch (error) {
      response.textContent = error instanceof Error ? error.message : 'Não foi possível consultar o tutor.';
    } finally { button.disabled = levels.disabled = false; }
  });
  panel.append(label, button, response);
  return panel;
}

async function load() {
  const trail = await request<Trail>();
  const requested = new URLSearchParams(location.search).get('dimension');
  const recommendation = trail.recommendation;
  const target = trail.lessons.some(item => item.dimension === requested) ? requested
    : recommendation?.dimensionId;
  const lessons = [...trail.lessons].sort((a, b) =>
    Number(b.dimension === target) - Number(a.dimension === target));
  if (trail.video) {
    const player = get('video') as HTMLVideoElement;
    player.src = trail.video;
    player.hidden = false;
    get('video-status').textContent = '';
    player.addEventListener('error', () => {
      get('video-status').textContent = 'Vídeo indisponível. Leia o caso abaixo.';
    });
  }
  get('recommendation').textContent = requested && target === requested
    ? 'A aula selecionada no Discovery aparece primeiro.'
    : recommendation
      ? `Comece por ${lessons[0].title}. A sugestão considera ${recommendation.dimension}, a dimensão com menor pontuação no seu último ciclo ${recommendation.track === 'individual' ? 'individual' : 'organizacional'}.`
      : 'Comece pelo inventário ou escolha a competência que deseja praticar.';
  get('criteria').textContent = `Para emitir o certificado de homologação, conclua as ${trail.lessons.length} aulas e acerte pelo menos ${trail.passingScore}% da avaliação.`;
  assessmentForm(trail);
  if (trail.certificate) showCertificate(trail.certificate, trail.title);
  const update = () => {
    const finished = trail.lessons.filter(lesson => lesson.complete).length;
    const meter = get('meter') as HTMLProgressElement;
    meter.max = trail.lessons.length;
    meter.value = finished;
    get('exam').hidden = finished !== trail.lessons.length;
    get('progress').textContent = `${finished} de ${trail.lessons.length} aulas concluídas`;
  };
  get('title').textContent = trail.title;
  for (const lesson of lessons) {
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
    const practice = el('div');
    practice.className = 'practice';
    practice.append(el('strong', 'Prática no Grupo Aurora'), el('p', lesson.practice));
    const material = el('details');
    material.append(el('summary', 'Material de apoio'), el('p', lesson.material), reading);
    card.append(summary, el('p', lesson.competency), el('p', lesson.content), practice, material, tutor(trail, lesson), form);
    get('lessons').append(card);
  }
  update();
  get('trail').hidden = false;
  status.textContent = '';
}
void load().catch(error => { status.textContent = error.message; });
