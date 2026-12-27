export {};

type Option = { id: string; label: string };
type Case = { id: string; title: string; briefing: string; dimension: string; options: Option[] };
type Simulation = {
  option: Option & { result: string; risk: string; evidence: string };
  reference: { id: string; title: string };
};
const status = document.getElementById('lab-status')!;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}

async function request<T>(data?: object): Promise<T> {
  const response = await fetch('/api/account/intelligence/lab', data ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  } : {});
  if (response.status === 401) location.assign('/conta/');
  const value = await response.json().catch(() => null);
  if (!response.ok || !value) throw new Error(value?.error ?? 'Simulador indisponível. Tente novamente.');
  return value;
}

function simulate(scenario: Case, version: string) {
  const article = el('article');
  const form = el('form');
  form.setAttribute('aria-label', scenario.title);
  const fields = el('fieldset');
  fields.append(el('legend', 'Qual decisão você tomaria?'));
  for (const option of scenario.options) {
    const input = el('input');
    input.type = 'radio';
    input.name = 'option';
    input.value = option.id;
    input.required = true;
    const label = el('label');
    label.append(input, document.createTextNode(option.label));
    fields.append(label);
  }
  const button = el('button', 'Simular decisão');
  button.className = 'btn';
  const feedback = el('p');
  feedback.setAttribute('role', 'status');
  form.append(fields, button, feedback);
  const outcomes = el('div');
  outcomes.className = 'outcomes';
  const shown = new Set<string>();
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    const optionId = new FormData(form).get('option');
    if (typeof optionId !== 'string') return;
    if (shown.has(optionId)) {
      feedback.textContent = 'Esta decisão já está na comparação. Selecione outra para explorar.';
      return;
    }
    button.disabled = fields.disabled = true;
    feedback.textContent = 'Carregando consequência simulada…';
    try {
      const { option, reference } = await request<Simulation>({ caseId: scenario.id, optionId, scenarioVersion: version });
      const card = el('section');
      card.className = 'outcome';
      const info = el('dl');
      info.append(
        el('dt', 'Consequência simulada'), el('dd', option.result),
        el('dt', 'Risco'), el('dd', option.risk),
        el('dt', 'Evidência a reunir'), el('dd', option.evidence),
      );
      const source = el('a', reference.title);
      source.href = '/conta/discovery-intelligence/#roadmap-title';
      card.append(el('h3', option.label), info, source);
      outcomes.append(card);
      shown.add(optionId);
      feedback.textContent = shown.size + ' de ' + scenario.options.length + ' decisões na comparação.';
    } catch (error) {
      feedback.textContent = error instanceof Error ? error.message : 'Não foi possível simular.';
    } finally { button.disabled = fields.disabled = false; }
  });
  const reading = el('a', 'Consultar referências da dimensão');
  reading.href = '/conta/discovery-intelligence/knowledge/?' + new URLSearchParams({ dimension: scenario.dimension });
  article.append(el('h2', scenario.title), el('p', scenario.briefing), form, outcomes, reading);
  return article;
}

async function load() {
  const { cases, version } = await request<{ cases: Case[]; version: string }>();
  document.getElementById('lab-cases')!.replaceChildren(...cases.map(scenario => simulate(scenario, version)));
  status.textContent = '';
}
void load().catch(error => { status.textContent = error.message; });
