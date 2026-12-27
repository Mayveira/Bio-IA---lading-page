import type { scenario, sources } from '../../worker/intelligence-scenario';
type Scenario = typeof scenario & { aiAvailable: boolean };
type Explanation = {
  explanation: string; action: string; risk: string;
  reference: (typeof sources)[keyof typeof sources]; mode: 'ai' | 'editorial' | 'unavailable';
  model?: string; scenarioVersion: string; instructionsVersion: string;
};
const get = (id: string) => document.getElementById('intelligence-' + id)!;
const itemSelect = get('item') as HTMLSelectElement;
const perspective = get('perspective') as HTMLSelectElement;
const view = get('view') as HTMLSelectElement;
const form = get('form') as HTMLFormElement;
const result = get('response');
const status = get('explain-status');
function el<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}
async function api<T>(route: string, data?: object): Promise<T> {
  const response = await fetch('/api/account/intelligence/' + route, data ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  } : {});
  if (response.status === 401) {
    location.assign('/conta/');
    throw new Error('Entre na sua conta.');
  }
  const json = await response.json().catch(() => null);
  if (!response.ok || !json) throw new Error(json?.error ?? 'Recurso indisponível.');
  return json;
}
function explainButton(id: string, label: string) {
  const button = el('button', 'Explorar');
  button.type = 'button';
  button.className = 'btn outline';
  button.setAttribute('aria-label', 'Explorar ' + label);
  button.addEventListener('click', () => {
    itemSelect.value = id;
    result.replaceChildren();
    status.textContent = '';
    itemSelect.focus();
  });
  return button;
}
function details(entries: [string, string][]) {
  const dl = el('dl');
  for (const [key, value] of entries) dl.append(el('dt', key), el('dd', value));
  return dl;
}
function renderRoadmap(scenario: Scenario) {
  const container = el('div');
  container.className = 'roadmap ' + view.value;
  for (const phase of scenario.phases) {
    const card = el('article');
    card.className = 'item';
    card.append(el('p', phase.days + ' · Proposta'), el('h3', phase.label), el('p', phase.context));
    const data: [string, string][] = [
      ['Prioridade', phase.priority], ['Responsável sugerido', phase.owner], ['Dependência', phase.depends],
      ['Atividade', phase.action], ['Entregável', phase.deliverable], ['Critério de aceite', phase.accept],
      ['Evidência necessária', phase.evidence], ['Risco simulado', phase.risk], ['Treinamento sugerido', phase.training],
    ];
    if (view.value === 'list' || view.value === 'board') {
      const more = el('details');
      more.append(el('summary', 'Ver detalhes'), details(data));
      card.append(more);
    } else card.append(details(data));
    card.append(explainButton(phase.id, phase.label));
    container.append(card);
  }
  get('roadmap').replaceChildren(container);
}
async function load() {
  const data = await api<Scenario>('scenario');
  for (const { id, label } of [...data.indicators, ...data.phases]) itemSelect.add(new Option(label, id));
  for (const label of data.perspectives) perspective.add(new Option(label, label));
  for (const item of data.indicators) {
    const article = el('article');
    article.className = 'item';
    const denominator = Number(item.unit.match(/\d+/)?.[0] ?? 100);
    const progress = el('progress');
    progress.max = denominator;
    progress.value = item.current;
    progress.setAttribute('aria-label', item.label + ', valor inicial simulado');
    article.append(el('h3', item.label), el('p', 'Inicial simulado: ' + item.current + item.unit), progress,
      el('p', 'Meta proposta: ' + item.target + item.unit), el('p', item.risk), explainButton(item.id, item.label));
    get('indicators').append(article);
  }
  renderRoadmap(data);
  view.addEventListener('change', () => renderRoadmap(data));
  get('workspace').hidden = false;
  get('status').textContent = data.aiAvailable ? '' : 'Explicações editoriais disponíveis. Provedor de IA ainda não configurado.';
}
form.addEventListener('submit', async event => {
  event.preventDefault();
  const button = form.querySelector('button')!;
  button.disabled = true;
  itemSelect.disabled = perspective.disabled = true;
  const label = itemSelect.selectedOptions[0].text + ' · ' + perspective.value;
  result.replaceChildren();
  status.textContent = 'Preparando a explicação…';
  try {
    const data = await api<Explanation>('explain', { itemId: itemSelect.value, perspective: perspective.value });
    const article = el('article');
    article.className = 'explanation';
    const mode = data.mode === 'ai' ? 'Explicação gerada por IA · ' + data.model
      : data.mode === 'unavailable' ? 'IA indisponível · explicação editorial' : 'Explicação editorial';
    article.append(el('p', mode), el('h3', label), details([
      ['O que significa', data.explanation], ['Próxima ação', data.action], ['Risco simulado', data.risk],
      ['Referência', data.reference.title + '. ' + data.reference.detail],
    ]), el('small', 'Cenário ' + data.scenarioVersion + ' · instruções ' + data.instructionsVersion));
    result.append(article);
    status.textContent = 'Explicação disponível.';
    result.focus();
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Explicação indisponível.';
  } finally {
    button.disabled = false;
    itemSelect.disabled = perspective.disabled = false;
  }
});
void load().catch(error => { get('status').textContent = error.message; });
