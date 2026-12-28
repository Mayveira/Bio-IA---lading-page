import { setupMentoringRequests } from './mentoring-requests';
import type { MentoringData } from './mentoring-requests';

type SavedPlan = { competencyId: string; confidence: string; goal: string; stage: string; reflection: string; revision: number };
type Assessment = {
  scores: { competency: string; correct: number; total: number }[];
  recommended: string[];
  feedback: { competency: string; correct: boolean; explanation: string }[];
  completedAt: number;
};
type Simulation = { scenarioId: string; optionId: string; completedAt: number; feedback: string };
type Scenario = {
  id: string; competency: string; title: string; context: string; question: string; reflection: string;
  options: { id: string; label: string }[];
};
type Catalog = Omit<MentoringData, 'competencies'> & {
  simulationVersion: string; simulationScenarios: Scenario[]; simulations: Simulation[];
  assessmentVersion: string;
  assessmentQuestions: { competency: string; prompt: string; options: string[] }[];
  assessments: Assessment[];
  version: string; confidenceLevels: Record<string, string>; stages: Record<string, string>;
  competencies: { id: string; title: string; dimension: string; practice: Record<string, string>; checkpoint: string }[];
  plan: SavedPlan | null;
};
const get = (id: string) => document.getElementById('mentoring-' + id)!;
const form = get('form') as HTMLFormElement;
const competency = form.elements.namedItem('competencyId') as HTMLSelectElement;
const confidence = form.elements.namedItem('confidence') as HTMLSelectElement;
const stage = form.elements.namedItem('stage') as HTMLSelectElement;
const goal = form.elements.namedItem('goal') as HTMLTextAreaElement;
const reflection = form.elements.namedItem('reflection') as HTMLTextAreaElement;
const save = form.querySelector<HTMLButtonElement>('[type=submit]')!;
const reload = get('reload') as HTMLButtonElement;
const status = get('status');

async function request<T>(data?: object, query = ''): Promise<T> {
  const response = await fetch('/api/account/intelligence/mentoring' + query, data ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  } : {});
  if (response.status === 401) location.assign('/conta/');
  const value = await response.json().catch(() => null);
  if (!response.ok || !value)
    throw Object.assign(new Error(value?.error ?? 'Mentoring indisponível.'), { status: response.status });
  return value;
}

function setupAssessment(catalog: Catalog, apply: (id: string) => void) {
  const assessmentForm = get('assessment-form') as HTMLFormElement;
  const details = get('questions') as HTMLDetailsElement;
  const feedback = get('assessment-status');
  const results = get('results');
  const titleFor = (id: string) => catalog.competencies.find(item => item.id === id)?.title ?? id;
  const submit = document.createElement('button');
  submit.type = 'submit';
  submit.className = 'btn';
  submit.textContent = 'Ver resultados';
  let attemptId = crypto.randomUUID();

  const render = ([current, previous]: Assessment[]) => {
    if (!current) return;
    const list = document.createElement('ul');
    list.className = 'skills-grid';
    for (const score of current.scores) {
      const card = document.createElement('li');
      const label = document.createElement('strong');
      label.textContent = titleFor(score.competency);
      const prior = previous?.scores.find(item => item.competency === score.competency);
      const attempt = (name: string, correct: number, total: number) => {
        const row = document.createElement('div');
        row.className = 'skill-attempt';
        const text = document.createElement('span');
        text.textContent = `${name} · ${correct} de ${total} acertos`;
        const bar = document.createElement('progress');
        bar.value = correct;
        bar.max = total;
        bar.setAttribute('aria-label', `${label.textContent} · ${name}`);
        row.append(text, bar);
        return row;
      };
      card.append(label, attempt('Atual', score.correct, score.total));
      if (prior) {
        card.append(attempt('Anterior', prior.correct, prior.total));
        const delta = score.correct - prior.correct;
        const change = document.createElement('p');
        change.className = 'skill-change';
        const unit = Math.abs(delta) === 1 ? 'acerto' : 'acertos';
        change.textContent = delta === 0 ? 'Mesmo número de acertos'
          : `${delta > 0 ? '+' : '−'}${Math.abs(delta)} ${unit} desde a anterior`;
        card.append(change);
      }
      if (current.recommended.includes(score.competency)) {
        const use = document.createElement('button');
        use.type = 'button';
        use.className = 'btn outline';
        use.textContent = 'Praticar no PDI';
        use.setAttribute('aria-label', 'Praticar no PDI: ' + label.textContent);
        use.addEventListener('click', () => apply(score.competency));
        card.append(use);
      }
      list.append(card);
    }
    const notes = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Feedback da avaliação atual';
    const answers = document.createElement('ol');
    for (const item of current.feedback) {
      const row = document.createElement('li');
      row.textContent = `${titleFor(item.competency)} · ${item.correct ? 'Correta.' : 'Ponto para praticar.'} ${item.explanation}`;
      answers.append(row);
    }
    notes.append(summary, answers);
    const period = document.createElement('p');
    const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'America/Sao_Paulo' });
    period.textContent = 'Última tentativa em ' + date.format(current.completedAt * 1000)
      + (previous ? ' · Anterior em ' + date.format(previous.completedAt * 1000) : '');
    results.replaceChildren(period, list, notes);
  };

  for (const [index, question] of catalog.assessmentQuestions.entries()) {
    const group = document.createElement('fieldset');
    const prompt = document.createElement('legend');
    prompt.textContent = question.prompt;
    group.append(prompt);
    question.options.forEach((option, position) => {
      const label = document.createElement('label');
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.required = true;
      radio.name = String(index);
      radio.value = String(position);
      label.append(radio, document.createTextNode(option));
      group.append(label);
    });
    assessmentForm.append(group);
  }
  assessmentForm.append(submit);
  assessmentForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const data = new FormData(assessmentForm);
    submit.disabled = true;
    feedback.textContent = 'Corrigindo avaliação…';
    try {
      const { assessments } = await request<{ assessments: Assessment[] }>({
        action: 'assess', attemptId, assessmentVersion: catalog.assessmentVersion,
        answers: catalog.assessmentQuestions.map((_, index) => Number(data.get(String(index)))),
      });
      render(assessments);
      assessmentForm.reset();
      attemptId = crypto.randomUUID();
      details.open = false;
      feedback.textContent = 'Avaliação salva. Consulte seus resultados acima.';
    } catch (error) {
      feedback.textContent = error instanceof Error ? error.message : 'Não foi possível salvar a avaliação.';
    } finally { submit.disabled = false; }
  });

  render(catalog.assessments);
  get('assessment').hidden = false;
}

function setupSimulations(catalog: Catalog, apply: (id: string) => void) {
  const cases = get('simulation-cases');
  for (const scenario of catalog.simulationScenarios) {
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = scenario.title;
    const context = document.createElement('p');
    context.textContent = scenario.context;
    const decision = document.createElement('form');
    decision.className = 'stack';
    const choices = document.createElement('fieldset');
    const prompt = document.createElement('legend');
    prompt.textContent = scenario.question;
    choices.append(prompt);
    for (const option of scenario.options) {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.name = 'option';
      input.type = 'radio';
      input.value = option.id;
      input.required = true;
      label.append(input, document.createTextNode(option.label));
      choices.append(label);
    }
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'btn';
    submit.textContent = 'Ver implicações da decisão';
    const notice = document.createElement('p');
    notice.setAttribute('role', 'status');
    const feedback = document.createElement('div');
    feedback.className = 'simulation-feedback stack';
    feedback.hidden = true;
    const render = (saved: Simulation) => {
      const selected = scenario.options.find(option => option.id === saved.optionId);
      const heading = document.createElement('strong');
      heading.textContent = 'Sua última decisão';
      const choice = document.createElement('p');
      choice.textContent = selected?.label ?? '';
      const implication = document.createElement('p');
      implication.textContent = saved.feedback;
      const reflection = document.createElement('p');
      reflection.textContent = scenario.reflection;
      const practice = document.createElement('button');
      practice.type = 'button';
      practice.className = 'btn outline';
      practice.textContent = 'Levar a competência ao PDI';
      practice.addEventListener('click', () => apply(scenario.competency));
      feedback.replaceChildren(heading, choice, implication, reflection, practice);
      feedback.hidden = false;
    };
    const saved = catalog.simulations.find(item => item.scenarioId === scenario.id);
    if (saved) render(saved);
    let attemptId = crypto.randomUUID();
    decision.addEventListener('submit', async event => {
      event.preventDefault();
      if (submit.disabled) return;
      const optionId = new FormData(decision).get('option');
      choices.disabled = submit.disabled = true;
      notice.textContent = 'Registrando decisão…';
      try {
        const { simulation } = await request<{ simulation: Simulation }>({
          action: 'simulate', simulationVersion: catalog.simulationVersion, scenarioId: scenario.id, attemptId, optionId,
        });
        render(simulation);
        attemptId = crypto.randomUUID();
        notice.textContent = 'Decisão salva. Veja as implicações abaixo.';
      } catch (error) {
        notice.textContent = error instanceof Error ? error.message : 'Não foi possível registrar a decisão.';
      } finally { choices.disabled = submit.disabled = false; }
    });
    decision.append(choices, submit, notice);
    details.append(summary, context, decision, feedback);
    cases.append(details);
  }
  get('simulations').hidden = false;
}

async function load() {
  let catalog = await request<Catalog>();
  const suggested = new URLSearchParams(location.search).get('dimension');
  const renderPractice = () => {
    const entry = catalog.competencies.find(item => item.id === competency.value);
    if (!entry) return;
    get('practice').textContent = entry.practice[confidence.value];
    get('checkpoint').textContent = 'Como revisar: ' + entry.checkpoint;
    (get('academy') as HTMLAnchorElement).href = '/conta/discovery-intelligence/academy/?' + new URLSearchParams({ dimension: entry.dimension });
  };
  const renderForm = () => {
    const saved = catalog.plan;
    competency.replaceChildren(...catalog.competencies.map(item => new Option(item.title, item.id)));
    confidence.replaceChildren(...Object.entries(catalog.confidenceLevels).map(([id, label]) => new Option(label, id)));
    stage.replaceChildren(...Object.entries(catalog.stages).map(([id, label]) => new Option(label, id)));
    competency.value = saved?.competencyId ?? catalog.competencies.find(item => item.dimension === suggested)?.id ?? catalog.competencies[0].id;
    confidence.value = saved?.confidence ?? 'learning';
    stage.value = saved?.stage ?? 'planned';
    goal.value = saved?.goal ?? '';
    reflection.value = saved?.reflection ?? '';
    renderPractice();
  };
  const busy = (value: boolean) => { for (const field of [competency, confidence, stage, goal, reflection, save, reload]) field.disabled = value; };
  renderForm();
  form.hidden = false;
  const applyPractice = (id: string) => {
    if (competency.value !== id) {
      competency.value = id;
      confidence.value = 'learning';
      stage.value = 'planned';
      status.textContent = 'Competência selecionada. Revise seu objetivo e sua reflexão antes de salvar.';
    }
    renderPractice();
    competency.focus();
  };
  setupAssessment(catalog, applyPractice);
  setupSimulations(catalog, applyPractice);
  setupMentoringRequests(get, request, catalog);
  status.textContent = catalog.plan ? 'Plano salvo carregado.' : '';
  competency.addEventListener('change', renderPractice);
  confidence.addEventListener('change', renderPractice);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (save.disabled) return;
    const data = { ...Object.fromEntries(new FormData(form)), planVersion: catalog.version, revision: catalog.plan?.revision ?? 0 };
    busy(true);
    status.textContent = 'Salvando plano…';
    try {
      const { plan } = await request<{ plan: SavedPlan }>(data);
      catalog.plan = plan;
      goal.value = plan.goal;
      reflection.value = plan.reflection;
      reload.hidden = true;
      status.textContent = 'Plano de desenvolvimento salvo.';
    } catch (error) {
      reload.hidden = !(error instanceof Error && 'status' in error && error.status === 409);
      status.textContent = error instanceof Error ? error.message : 'Não foi possível salvar.';
    } finally { busy(false); }
  });
  reload.addEventListener('click', async () => {
    busy(true);
    try {
      catalog = await request<Catalog>();
      renderForm();
      reload.hidden = true;
      status.textContent = 'Versão salva carregada.';
    } catch { status.textContent = 'Não foi possível carregar a versão salva.'; }
    finally { busy(false); }
  });
}
void load().catch(error => { status.textContent = error.message; });
