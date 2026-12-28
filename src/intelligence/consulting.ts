export {};

type Proposal = {
  id: string; title: string; window: string; priority: string; owner: string;
  dependency: string; action: string; deliverable: string; acceptance: string; evidence: string; risk: string;
};
type Draft = { phaseId: string; objective: string; revision: number };
type Initiative = {
  id: string; phaseId: string; title: string; owner: string; priority: 'high' | 'medium' | 'low';
  dueDate: string; risk: string; deliverable: string; acceptance: string; evidence: string;
  approver: string; consulted: string; informed: string; metric: string;
  discoveryCycleId: string | null;
  target: number | null; measured: number | null; measuredOn: string;
  status: 'planned' | 'active' | 'complete' | 'archived'; revision: number;
};
type DiscoveryCycle = { id: string; createdAt: number; score: number | null };
type Plan = { canReview: boolean; discoveryCycles: DiscoveryCycle[]; initiatives: Initiative[]; version: string; proposals: Proposal[]; draft: Draft | null; source: string };
const get = (id: string) => document.getElementById('consulting-' + id)!;
const form = get('form') as HTMLFormElement;
const phase = form.elements.namedItem('phase') as HTMLSelectElement;
const objective = form.elements.namedItem('objective') as HTMLTextAreaElement;
const reload = get('reload') as HTMLButtonElement;
const save = form.querySelector<HTMLButtonElement>('button[type=submit], button:not([type])')!;
const status = get('status');

async function request<T>(data?: object, query = ''): Promise<T> {
  const response = await fetch('/api/account/intelligence/consulting' + query, data ? {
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

function setupInitiatives(plan: Plan) {
  const form = get('initiative-form') as HTMLFormElement;
  const fields = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
  const list = get('initiatives');
  const feedback = get('initiative-status');
  const cancel = get('initiative-reset') as HTMLButtonElement;
  const refresh = get('initiative-refresh') as HTMLButtonElement;
  const save = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
  const phaseName = (id: string) => plan.proposals.find(proposal => proposal.id === id)?.title ?? id;
  const statuses = { planned: 'Planejada', active: 'Em andamento', complete: 'Concluída', archived: 'Arquivada' };
  const priorities = { high: 'Alta', medium: 'Média', low: 'Baixa' };
  const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 10 });
  const dateFormat = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' });
  let selected: Initiative | undefined;
  let pendingId: string = crypto.randomUUID();
  let busy = false;
  fields('phaseId').replaceChildren(...plan.proposals.map(item => new Option(item.title, item.id)));

  const params = new URLSearchParams(location.search);
  const suggestedCycle = params.get('cycle');
  const suggestedPhase = params.get('phase');
  const cycleLabel = (cycle: DiscoveryCycle) => {
    const date = dateFormat.format(new Date(cycle.createdAt * 1000));
    return `${date} · ${cycle.score === null ? 'Sem nota geral' : number.format(cycle.score) + '/100'} · ${cycle.id.slice(0, 8)}`;
  };
  const renderCycles = () => {
    fields('discoveryCycleId').replaceChildren(new Option('Sem diagnóstico vinculado', ''),
      ...plan.discoveryCycles.map(cycle => new Option(cycleLabel(cycle), cycle.id)));
    get('discovery-hint').textContent = plan.discoveryCycles.length
      ? 'Vincule o ciclo organizacional que motivou esta iniciativa.'
      : 'Ao concluir um diagnóstico organizacional no Discovery, você poderá vinculá-lo aqui.';
  };

  const edit = (item?: Initiative) => {
    form.reset();
    selected = item;
    pendingId = item?.id ?? crypto.randomUUID();
    fields('phaseId').value = item?.phaseId ??
      (plan.proposals.some(proposal => proposal.id === suggestedPhase) ? suggestedPhase! : phase.value);
    fields('discoveryCycleId').value = item ? (item.discoveryCycleId ?? '')
      : (plan.discoveryCycles.some(cycle => cycle.id === suggestedCycle) ? suggestedCycle! : '');
    if (item) {
      for (const name of ['title','owner','priority','dueDate','risk','deliverable','acceptance','evidence','status','approver','consulted','informed','metric','target','measured','measuredOn'] as const)
        fields(name).value = String(item[name] ?? '');
    }
    get('initiative-heading').textContent = item ? 'Editar iniciativa' : 'Nova iniciativa';
    cancel.hidden = !item;
  };
  const render = () => {
    const active = plan.initiatives.filter(item => item.status !== 'archived');
    const complete = active.filter(item => item.status === 'complete').length;
    const underway = active.filter(item => item.status === 'active').length;
    get('totals').textContent = active.length
      ? `${complete} de ${active.length} iniciativas concluídas · ${underway} em andamento`
      : 'Nenhuma iniciativa ativa. Cadastre a primeira com um entregável e um critério de aceite.';
    list.replaceChildren(...plan.initiatives.map(item => {
      const card = document.createElement('li');
      const title = document.createElement('strong');
      title.textContent = item.title;
      const detail = document.createElement('p');
      const date = dateFormat.format(new Date(item.dueDate + 'T00:00:00Z'));
      detail.textContent = `${phaseName(item.phaseId)} · ${statuses[item.status]} · Prioridade ${priorities[item.priority].toLowerCase()} · ${item.owner} · ${date}`;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn outline';
      button.textContent = 'Editar';
      button.setAttribute('aria-label', 'Editar ' + item.title);
      button.addEventListener('click', () => {
        if (busy) return;
        edit(item);
        feedback.textContent = '';
        fields('title').focus();
      });
      card.append(title, detail);
      const roles = [
        ['Aprova', item.approver], ['Consulta', item.consulted], ['Informação', item.informed],
      ].filter(([, name]) => name);
      if (roles.length) {
        const responsibility = document.createElement('p');
        responsibility.textContent = roles.map(([role, name]) => `${role} — ${name}`).join(' · ');
        card.append(responsibility);
      }
      if (item.metric && item.target !== null) {
        const measurement = document.createElement('p');
        const result = item.measured === null ? 'Aguardando medição'
          : `Resultado medido ${number.format(item.measured)} em ${dateFormat.format(new Date(item.measuredOn + 'T00:00:00Z'))}`;
        measurement.textContent = `${item.metric} · Meta proposta ${number.format(item.target)} · ${result}`;
        card.append(measurement);
      }
      const linkedCycle = plan.discoveryCycles.find(cycle => cycle.id === item.discoveryCycleId);
      if (linkedCycle) {
        const source = document.createElement('p');
        const link = document.createElement('a');
        link.href = '/api/account/intelligence/cycles/export?' + new URLSearchParams({ id: linkedCycle.id });
        link.textContent = 'Baixar diagnóstico vinculado';
        source.append('Diagnóstico de origem · ' + cycleLabel(linkedCycle) + ' · ', link);
        card.append(source);
      }
      const history = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = 'Histórico de medições';
      const entries = document.createElement('ol');
      const result = document.createElement('p');
      result.setAttribute('role', 'status');
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'btn outline';
      more.textContent = 'Carregar mais';
      more.hidden = true;
      let next: number | null = null;
      let loaded = false;
      const loadHistory = async () => {
        if (more.disabled) return;
        more.disabled = true;
        result.textContent = 'Carregando medições…';
        try {
          const query = new URLSearchParams({ initiative: item.id });
          if (next !== null) query.set('before', String(next));
          const page = await request<{ measurements: {
            metric: string; target: number; measured: number; measuredOn: string; evidence: string;
            revision: number; reviewRequestedAt: number | null; decision: 'approved' | 'changes' | null; comment: string | null;
          }[]; next: number | null }>(undefined, '?' + query);
          for (const row of page.measurements) {
            const entry = document.createElement('li');
            const label = document.createElement('strong');
            label.textContent = row.metric + ' · ' + dateFormat.format(new Date(row.measuredOn + 'T00:00:00Z'));
            const figures = document.createElement('p');
            figures.textContent = `Resultado ${number.format(row.measured)} · Meta na medição ${number.format(row.target)}`;
            const evidence = document.createElement('p');
            evidence.textContent = row.evidence;
            const review = document.createElement('p');
            review.setAttribute('role', 'status');
            entry.append(label, figures, evidence, review);
            if (row.reviewRequestedAt !== null) {
              review.textContent = row.decision === 'approved' ? 'Evidência aprovada.'
                : row.decision === 'changes' ? 'Ajustes solicitados. Envie uma nova revisão da medição.' : 'Aguardando revisão administrativa.';
              if (row.comment) {
                const comment = document.createElement('p');
                comment.textContent = row.comment;
                entry.append(comment);
              }
            } else {
              const submit = document.createElement('button');
              submit.type = 'button';
              submit.className = 'btn outline';
              submit.textContent = 'Enviar evidência para revisão';
              review.textContent = 'O envio compartilha esta medição e sua evidência com a administração.';
              submit.addEventListener('click', async () => {
                submit.disabled = true;
                try {
                  await request({ action: 'submitReview', planVersion: plan.version, initiativeId: item.id, revision: row.revision });
                  review.textContent = 'Evidência enviada. Aguardando revisão administrativa.';
                  submit.remove();
                } catch (error) {
                  review.textContent = error instanceof Error ? error.message : 'Não foi possível enviar a evidência.';
                  submit.disabled = false;
                }
              });
              entry.append(submit);
            }
            entries.append(entry);
          }
          next = page.next;
          loaded = true;
          more.hidden = next === null;
          more.textContent = 'Carregar mais';
          result.textContent = entries.childElementCount ? '' : 'Ainda não há medições registradas.';
        } catch {
          more.textContent = 'Tentar novamente';
          more.hidden = false;
          result.textContent = 'Não foi possível carregar as medições.';
        } finally { more.disabled = false; }
      };
      history.addEventListener('toggle', () => { if (history.open && !loaded) void loadHistory(); });
      more.addEventListener('click', loadHistory);
      history.append(summary, entries, result, more);
      card.append(history, button);
      return card;
    }));
  };
  const setBusy = (value: boolean) => {
    busy = value;
    for (const control of Array.from(form.elements)) {
      if (control instanceof HTMLInputElement || control instanceof HTMLSelectElement ||
          control instanceof HTMLTextAreaElement || control instanceof HTMLButtonElement)
        control.disabled = value;
    }
  };
  cancel.addEventListener('click', () => { edit(); feedback.textContent = ''; });
  refresh.addEventListener('click', async () => {
    if (busy) return;
    setBusy(true);
    try {
      const latest = await request<Plan>();
      plan.initiatives = latest.initiatives;
      plan.discoveryCycles = latest.discoveryCycles;
      renderCycles();
      render();
      edit();
      refresh.hidden = true;
      feedback.textContent = 'Iniciativas salvas carregadas.';
    } catch { feedback.textContent = 'Não foi possível carregar as iniciativas.'; }
    finally { setBusy(false); }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || save.disabled) return;
    const fields = new FormData(form);
    const data = Object.fromEntries(fields);
    const readNumber = (name: string) => fields.get(name) === '' ? null : Number(fields.get(name));
    setBusy(true);
    feedback.textContent = 'Salvando iniciativa…';
    try {
      const { initiative } = await request<{ initiative: Initiative }>({
        ...data, target: readNumber('target'), measured: readNumber('measured'), action: 'initiative', id: pendingId, revision: selected?.revision ?? 0, planVersion: plan.version,
      });
      plan.initiatives = [...plan.initiatives.filter(item => item.id !== initiative.id), initiative]
        .sort((a,b) => a.dueDate.localeCompare(b.dueDate));
      render();
      edit();
      refresh.hidden = true;
      feedback.textContent = 'Iniciativa salva.';
    } catch (error) {
      refresh.hidden = !(error instanceof Error && 'status' in error && error.status === 409);
      feedback.textContent = error instanceof Error ? error.message : 'Não foi possível salvar a iniciativa.';
    } finally { setBusy(false); }
  });
  renderCycles();
  edit();
  render();
}

async function showReviewQueue(plan: Plan, notice = '') {
  const status = get('review-status');
  const list = get('review-list');
  get('review-panel').hidden = false;
  status.textContent = 'Carregando evidências…';
  try {
    const { reviews } = await request<{ reviews: {
      id: string; title: string; metric: string; target: number; measured: number; measuredOn: string; evidence: string;
    }[] }>(undefined, '?reviewQueue=1');
    list.replaceChildren(...reviews.map(item => {
      const form = document.createElement('form');
      form.className = 'panel stack';
      const title = document.createElement('h3');
      title.textContent = item.title;
      const result = document.createElement('p');
      const format = new Intl.NumberFormat('pt-BR');
      const date = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' }).format(new Date(item.measuredOn + 'T00:00:00Z'));
      result.textContent = `${item.metric} · Resultado ${format.format(item.measured)} · Meta ${format.format(item.target)} · ${date}`;
      const evidence = document.createElement('p');
      evidence.textContent = item.evidence;
      const decision = document.createElement('select');
      decision.append(new Option('Aprovar evidência', 'approved'), new Option('Solicitar ajustes', 'changes'));
      const decisionLabel = document.createElement('label');
      decisionLabel.append('Decisão', decision);
      const comment = document.createElement('textarea');
      comment.required = true;
      comment.minLength = 5;
      comment.maxLength = 500;
      const commentLabel = document.createElement('label');
      commentLabel.append('Comentário da revisão', comment);
      const save = document.createElement('button');
      save.className = 'btn';
      save.textContent = 'Registrar decisão';
      const feedback = document.createElement('p');
      feedback.setAttribute('role', 'status');
      form.append(title, result, evidence, decisionLabel, commentLabel, save, feedback);
      form.addEventListener('submit', async event => {
        event.preventDefault();
        if (save.disabled) return;
        save.disabled = true;
        try {
          await request({
            action: 'decideReview', planVersion: plan.version,
            reviewId: item.id, decision: decision.value, comment: comment.value,
          });
          form.remove();
          status.textContent = 'Decisão registrada.';
          await showReviewQueue(plan, 'Decisão registrada. ');
        } catch (error) {
          feedback.textContent = error instanceof Error ? error.message : 'Não foi possível registrar a decisão.';
          save.disabled = false;
        }
      });
      return form;
    }));
    status.textContent = notice + (reviews.length ? 'Evidências enviadas para revisão.' : 'Nenhuma evidência pendente.');
  } catch {
    status.textContent = notice + 'Não foi possível carregar a fila de revisão.';
  }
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
  setupInitiatives(plan);
  get('workspace').hidden = false;
  if (plan.canReview) void showReviewQueue(plan);
  if (location.hash === '#consulting-initiative-heading')
    get('initiative-heading').scrollIntoView();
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
