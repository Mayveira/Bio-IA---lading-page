export {};

type Option = { id: string; label: string };
type Case = { id: string; title: string; briefing: string; dimension: string; options: Option[] };
type Simulation = {
  option: Option & { result: string; risk: string; evidence: string };
  reference: { id: string; title: string };
};
type Saved = Simulation & { caseId: string; optionId: string; simulatedAt: number };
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

function simulate(scenario: Case, version: string, saved: Saved[]) {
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
  const remember = el('input');
  remember.type = 'checkbox';
  remember.name = 'remember';
  const rememberLabel = el('label');
  rememberLabel.className = 'remember';
  rememberLabel.append(remember, document.createTextNode('Guardar esta decisão no histórico da conta'));
  form.append(fields, rememberLabel, button, feedback);
  const outcomes = el('div');
  outcomes.className = 'outcomes';
  const shown = new Map<string, HTMLElement>();
  const remembered = new Set<string>();
  const compare = ({option, reference}: Simulation, retained: boolean) => {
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
    if (retained) {
      remembered.add(option.id);
      card.append(el('small', 'Salva no histórico'));
    }
    const prior = shown.get(option.id);
    if (prior) prior.replaceWith(card);
    else outcomes.append(card);
    shown.set(option.id, card);
  };
  for (const result of saved) compare(result,true);
  if (shown.size) feedback.textContent = `${shown.size} de ${scenario.options.length} decisões recuperadas do histórico.`;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    const optionId = new FormData(form).get('option');
    if (typeof optionId !== 'string') return;
    const retain = remember.checked;
    if (shown.has(optionId) && (!retain || remembered.has(optionId))) {
      feedback.textContent = 'Esta decisão já está na comparação. Selecione outra para explorar.';
      return;
    }
    button.disabled = fields.disabled = remember.disabled = true;
    feedback.textContent = 'Carregando consequência simulada…';
    try {
      const result = await request<Simulation>({ caseId: scenario.id, optionId, scenarioVersion: version, remember:retain });
      compare(result,retain);
      feedback.textContent = `${shown.size} de ${scenario.options.length} decisões na comparação.`
        + (retain ? ' Decisão salva no histórico.' : '');
    } catch (error) {
      feedback.textContent = error instanceof Error ? error.message : 'Não foi possível simular.';
    } finally { button.disabled = fields.disabled = remember.disabled = false; }
  });
  const reading = el('a', 'Consultar referências da dimensão');
  reading.href = '/conta/discovery-intelligence/knowledge/?' + new URLSearchParams({ dimension: scenario.dimension });
  article.append(el('h2', scenario.title), el('p', scenario.briefing), form, outcomes, reading);
  return article;
}

async function load() {
  const { cases, version, history } = await request<{ cases: Case[]; version: string; history: Saved[] }>();
  document.getElementById('lab-cases')!.replaceChildren(...cases.map(scenario => simulate(scenario, version, history.filter(item => item.caseId === scenario.id))));
  status.textContent = '';
}
void load().catch(error => { status.textContent = error.message; });
