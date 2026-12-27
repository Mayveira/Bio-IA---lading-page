export {};

type Proposal = {
  id: string; title: string; window: string; priority: string; owner: string;
  dependency: string; action: string; deliverable: string; acceptance: string; evidence: string; risk: string;
};
type Draft = { phaseId: string; objective: string; revision: number };
type Plan = { version: string; proposals: Proposal[]; draft: Draft | null; source: string };
const get = (id: string) => document.getElementById('consulting-' + id)!;
const form = get('form') as HTMLFormElement;
const phase = form.elements.namedItem('phase') as HTMLSelectElement;
const objective = form.elements.namedItem('objective') as HTMLTextAreaElement;
const reload = get('reload') as HTMLButtonElement;
const save = form.querySelector<HTMLButtonElement>('button[type=submit], button:not([type])')!;
const status = get('status');

async function request<T>(data?: object): Promise<T> {
  const response = await fetch('/api/account/intelligence/consulting', data ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  } : {});
  if (response.status === 401) location.assign('/conta/');
  const value = await response.json().catch(() => null);
  if (!response.ok || !value)
    throw Object.assign(new Error(value?.error ?? 'Plano indisponível. Tente novamente.'), { status: response.status });
  return value;
}

function renderProposal(plan: Plan) {
  const proposal = plan.proposals.find(item => item.id === phase.value);
  if (!proposal) return;
  const dl = document.createElement('dl');
  for (const [label, value] of [
    ['Prazo sugerido', proposal.window], ['Prioridade editorial', proposal.priority], ['Responsável sugerido', proposal.owner],
    ['Dependência', proposal.dependency], ['Ação', proposal.action], ['Entregável', proposal.deliverable],
    ['Critério de aceite', proposal.acceptance], ['Evidência fictícia', proposal.evidence], ['Risco simulado', proposal.risk],
    ['Referência', plan.source],
  ]) {
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.textContent = value;
    dl.append(dt, dd);
  }
  get('proposal').replaceChildren(dl);
}

async function load() {
  let plan = await request<Plan>();
  const suggested = new URLSearchParams(location.search).get('phase');
  const show = () => {
    phase.replaceChildren(...plan.proposals.map(item => new Option(item.title, item.id)));
    phase.value = plan.draft?.phaseId ?? plan.proposals.find(item => item.id === suggested)?.id ?? plan.proposals[0].id;
    objective.value = plan.draft?.objective ?? '';
    renderProposal(plan);
  };
  const busy = (value: boolean) => { phase.disabled = objective.disabled = reload.disabled = save.disabled = value; };
  show();
  get('workspace').hidden = false;
  status.textContent = plan.draft ? 'Plano salvo carregado.' : '';
  phase.addEventListener('change', () => renderProposal(plan));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (save.disabled) return;
    const payload = { phaseId: phase.value, objective: objective.value, revision: plan.draft?.revision ?? 0, planVersion: plan.version };
    busy(true);
    status.textContent = 'Salvando plano…';
    try {
      const { draft } = await request<{ draft: Draft }>(payload);
      plan.draft = draft;
      objective.value = draft.objective;
      reload.hidden = true;
      status.textContent = 'Plano simulado salvo.';
    } catch (error) {
      reload.hidden = !(error instanceof Error && 'status' in error && error.status === 409);
      status.textContent = error instanceof Error ? error.message : 'Não foi possível salvar o plano.';
    } finally { busy(false); }
  });
  reload.addEventListener('click', async () => {
    busy(true);
    try {
      plan = await request<Plan>();
      show();
      reload.hidden = true;
      status.textContent = 'Versão salva carregada.';
    } catch { status.textContent = 'Não foi possível carregar a versão salva.'; }
    finally { busy(false); }
  });
}
void load().catch(error => { status.textContent = error.message; });
