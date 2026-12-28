export {};

type SavedPlan = { competencyId: string; confidence: string; goal: string; stage: string; reflection: string; revision: number };
type Catalog = {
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

async function request<T>(data?: object): Promise<T> {
  const response = await fetch('/api/account/intelligence/mentoring', data ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  } : {});
  if (response.status === 401) location.assign('/conta/');
  const value = await response.json().catch(() => null);
  if (!response.ok || !value)
    throw Object.assign(new Error(value?.error ?? 'Mentoring indisponível.'), { status: response.status });
  return value;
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
