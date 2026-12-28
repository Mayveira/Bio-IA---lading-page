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

type ProjectionModel = {
  version: string; baseline: number; target: number;
  inventory: { baseline: number; target: number; total: number; weight: number };
  review: { baseline: number; target: number; total: number; weight: number };
};
type Projection = { estimate: number; baseline: number; target: number; gap: number; inventoryEffect: number; reviewEffect: number };
type Guide = {
  plan: { title: string; decision: string; owner: string; window: string; dependency: string;
    action: string; deliverable: string; acceptance: string; evidence: string; risk: string; phaseId: string };
  guidance: { explanation: string; action: string; risk: string };
  mode: 'editorial' | 'ai' | 'unavailable'; routing: { specialist: { name: string } }; reference: { title: string };
};

function actionPlan(caseId: string, optionId: string, version: string) {
  const panel = el('details');
  const summary = el('summary', 'Plano de ação sugerido');
  const content = el('div');
  const message = el('p');
  message.setAttribute('role','status');
  const guidance = el('button', 'Consultar orientação contextual');
  guidance.type = 'button';
  guidance.className = 'btn outline';
  const output = el('div');
  output.setAttribute('aria-live','polite');
  panel.append(summary, message, content);
  let planLoaded = false;
  let loading = false;
  const render = ({ plan, reference }: Guide) => {
    const rows = [
      ['Decisão explorada', plan.decision], ['Ação recomendada', plan.action], ['Responsável sugerido', plan.owner],
      ['Janela proposta', plan.window], ['Dependência', plan.dependency], ['Entregável', plan.deliverable],
      ['Critério de aceite', plan.acceptance], ['Evidência a reunir', plan.evidence], ['Risco', plan.risk],
      ['Referência', reference.title],
    ];
    const list = el('dl');
    for (const [key,value] of rows) list.append(el('dt', key),el('dd', value));
    const save = el('button', 'Baixar modelo de plano');
    save.type = 'button';
    save.className = 'btn outline';
    save.addEventListener('click', () => {
      const text = ['BIO-IA™ Lab · Plano fictício do Grupo Aurora', plan.title, '', ...rows.map(([key,value]) => key + ': ' + value)].join('\n');
      const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
      const link = el('a');
      link.href = url;
      link.download = 'bio-ia-lab-plano-de-acao.txt';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    const consulting = el('a','Abrir a fase no Consulting');
    consulting.href = '/conta/discovery-intelligence/consulting/?' + new URLSearchParams({ phase: plan.phaseId });
    const box = el('div');
    box.className = 'stack action-plan';
    box.append(list,save,consulting,guidance,output);
    content.replaceChildren(box);
  };
  async function loadGuide(withAi: boolean) {
    if (loading) return;
    loading = true;
    guidance.disabled = true;
    message.textContent = withAi ? 'Preparando orientação…' : 'Preparando plano…';
    try {
      const result = await request<Guide>({ action: 'guide', caseId, optionId, scenarioVersion: version, withAi });
      if (!planLoaded) render(result);
      planLoaded = true;
      message.textContent = '';
      if (withAi) {
        const mode = result.mode === 'ai' ? 'Orientação por IA'
          : result.mode === 'unavailable' ? 'IA indisponível · orientação editorial' : 'Orientação editorial';
        output.replaceChildren(el('strong', mode + ' · ' + result.routing.specialist.name),
        el('p',result.guidance.explanation), el('p',result.guidance.action), el('p',result.guidance.risk));
      }
    } catch (error) {
      message.textContent = error instanceof Error ? error.message : 'Não foi possível carregar a orientação.';
    } finally { loading = guidance.disabled = false; }
  }
  panel.addEventListener('toggle', () => { if (panel.open && !planLoaded) void loadGuide(false); });
  guidance.addEventListener('click', () => loadGuide(true));
  return panel;
}

function setupProjection(model: ProjectionModel) {
  const form = document.getElementById('lab-projection-form') as HTMLFormElement;
  const submit = form.querySelector('button')!;
  const message = document.getElementById('lab-projection-status')!;
  const result = document.getElementById('lab-projection-result')!;
  const inventory = form.elements.namedItem('inventoried') as HTMLInputElement;
  const review = form.elements.namedItem('reviewed') as HTMLInputElement;
  inventory.max = String(model.inventory.total);
  inventory.value = String(model.inventory.baseline);
  review.max = String(model.review.total);
  review.value = String(model.review.baseline);
  document.getElementById('lab-projection-rule')!.textContent = `Modelo ${model.version}. Parte de ${model.baseline} pontos. Passar de ${model.inventory.baseline} para ${model.inventory.target} iniciativas inventariadas soma ${model.inventory.weight} pontos. Passar de ${model.review.baseline} para ${model.review.target} revisões soma ${model.review.weight}. A contribuição varia proporcionalmente, e o total é arredondado e limitado à escala de 0 a 100.`;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const inventoried = inventory.valueAsNumber;
    const reviewed = review.valueAsNumber;
    submit.disabled = inventory.disabled = review.disabled = true;
    message.textContent = 'Calculando projeção…';
    result.replaceChildren();
    try {
      const projection = await request<Projection>({ action:'project', modelVersion:model.version, inventoried, reviewed });
      const status = projection.gap === 0 ? 'A projeção coincide com a meta fictícia.'
        : projection.gap > 0 ? `Projeção ${projection.gap} ponto(s) abaixo da meta fictícia.`
        : `Projeção ${-projection.gap} ponto(s) acima da meta fictícia.`;
      const format = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1, signDisplay:'exceptZero' });
      message.textContent = status + ` Inventário: ${format.format(projection.inventoryEffect)} ponto(s). Revisão: ${format.format(projection.reviewEffect)} ponto(s).`;
      result.append(el('p', `Base fictícia: ${projection.baseline}/100`),
        el('p', `Projeção fictícia: ${projection.estimate}/100`), el('p', `Meta proposta: ${projection.target}/100`));
    } catch (error) {
      message.textContent = error instanceof Error ? error.message : 'Não foi possível calcular a projeção.';
    } finally { submit.disabled = inventory.disabled = review.disabled = false; }
  });
  document.getElementById('lab-projection')!.hidden = false;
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
    card.append(el('h3', option.label), info, source, actionPlan(scenario.id, option.id, version));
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
  const { cases, version, history, projectionModel } = await request<{ cases: Case[]; version: string; history: Saved[]; projectionModel: ProjectionModel }>();
  setupProjection(projectionModel);
  document.getElementById('lab-cases')!.replaceChildren(...cases.map(scenario => simulate(scenario, version, history.filter(item => item.caseId === scenario.id))));
  status.textContent = '';
}
void load().catch(error => { status.textContent = error.message; });
