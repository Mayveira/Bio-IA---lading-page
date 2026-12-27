import type { recommendNextStep } from '../../worker/intelligence-recommendation';
import { evidenceLimit, statuses } from './progress';
import type { ActivityProgress } from './progress';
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
  if (!response.ok || !json) {
    throw Object.assign(new Error(json?.error ?? 'Recurso indisponível.'), { status: response.status });
  }
  return json;
}
function explainButton(id: string, label: string) {
  const button = el('button', 'Explorar');
  button.type = 'button';
  button.className = 'btn outline';
  button.setAttribute('aria-label', 'Explorar ' + label);
  button.addEventListener('click', () => {
    if (itemSelect.disabled) return;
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
const activityProgress = new Map<string, ActivityProgress>();

function updateSummary(total: number) {
  const finished = Array.from(activityProgress.values()).filter(item => item.status === 'complete').length;
  get('progress-summary').textContent = `${finished} de ${total} atividades concluídas na simulação`;
}

function activityEditor(phaseId: string, label: string, badge: HTMLElement, onSave: () => void) {
  const editor = el('form');
  editor.className = 'activity-editor';
  editor.setAttribute('aria-label', 'Andamento de ' + label);
  const select = el('select');
  for (const [value, text] of Object.entries(statuses)) select.add(new Option(text, value));
  const selectLabel = el('label', 'Andamento');
  selectLabel.append(select);
  const note = el('textarea');
  note.maxLength = evidenceLimit;
  note.rows = 3;
  note.setAttribute('aria-describedby', 'activity-hint-' + phaseId);
  const noteLabel = el('label', 'Evidência fictícia');
  noteLabel.append(note);
  const hint = el('small', 'Use apenas informações simuladas. O registro é obrigatório para concluir.');
  hint.id = 'activity-hint-' + phaseId;
  const save = el('button', 'Salvar andamento');
  save.className = 'btn outline';
  const reload = el('button', 'Carregar versão salva');
  reload.className = 'btn outline';
  reload.type = 'button';
  reload.hidden = true;
  const feedback = el('p');
  feedback.setAttribute('role', 'status');
  let revision = 0;

  const show = (progress?: ActivityProgress) => {
    select.value = progress?.status ?? 'pending';
    note.value = progress?.evidence ?? '';
    revision = progress?.revision ?? 0;
    badge.textContent = statuses[progress?.status ?? 'pending'];
  };
  show(activityProgress.get(phaseId));
  const busy = (value: boolean) => { select.disabled = note.disabled = save.disabled = reload.disabled = value; };
  editor.addEventListener('submit', async event => {
    event.preventDefault();
    if (save.disabled) return;
    const payload = { phaseId, status: select.value, evidence: note.value, revision };
    busy(true);
    feedback.textContent = 'Salvando andamento…';
    try {
      const { progress } = await api<{ progress: ActivityProgress }>('progress', payload);
      activityProgress.set(phaseId, progress);
      show(progress);
      reload.hidden = true;
      feedback.textContent = 'Andamento salvo. A nota da avaliação permanece igual.';
      onSave();
    } catch (error) {
      reload.hidden = !(error instanceof Error && 'status' in error && error.status === 409);
      feedback.textContent = error instanceof Error ? error.message : 'Não foi possível salvar.';
    } finally {
      busy(false);
    }
  });
  reload.addEventListener('click', async () => {
    busy(true);
    try {
      const { progress } = await api<{ progress: ActivityProgress[] }>('progress');
      const latest = progress.find(item => item.phaseId === phaseId);
      if (latest) activityProgress.set(phaseId, latest);
      else activityProgress.delete(phaseId);
      show(latest);
      reload.hidden = true;
      feedback.textContent = 'Versão salva carregada.';
      onSave();
    } catch {
      feedback.textContent = 'Não foi possível carregar a versão salva.';
    } finally {
      busy(false);
    }
  });
  editor.append(selectLabel, noteLabel, hint, save, reload, feedback);
  return editor;
}

function renderRoadmap(scenario: Scenario, canEdit: boolean) {
  const container = el('div');
  container.className = 'roadmap ' + view.value;
  for (const phase of scenario.phases) {
    const card = el('article');
    card.className = 'item';
    card.id = 'intelligence-phase-' + phase.id;
    card.append(el('p', phase.days + ' · Proposta'), el('h3', phase.label), el('p', phase.context));
    const data: [string, string][] = [
      ['Prioridade', phase.priority], ['Responsável sugerido', phase.owner], ['Dependência', phase.depends],
      ['Atividade', phase.action], ['Entregável', phase.deliverable], ['Critério de aceite', phase.accept],
      ['Evidência necessária', phase.evidence], ['Risco simulado', phase.risk], ['Treinamento sugerido', phase.training],
    ];
    const more = el('details');
    more.open = view.value !== 'list' && view.value !== 'board';
    more.append(el('summary', 'Ver detalhes'), details(data));
    const badge = el('p', statuses[activityProgress.get(phase.id)?.status ?? 'pending']);
    badge.className = 'activity-status';
    if (canEdit) {
      const edit = el('details');
      edit.append(el('summary', 'Registrar andamento'), activityEditor(phase.id, phase.label, badge, () => updateSummary(scenario.phases.length)));
      card.append(badge, more, explainButton(phase.id, phase.label), edit);
    } else {
      card.append(more, explainButton(phase.id, phase.label));
    }
    container.append(card);
  }
  get('roadmap').replaceChildren(container);
}
type Cycle = {
  id: string; questionnaireVersion: string; scoringVersion: string; createdAt: number;
  result: { total: number | null; dimensions: { id: string; title: string; score: number | null }[] };
};
type CycleHistory = {
  questionnaireVersion: string; scoringVersion: string;
  questions: { title: string; items: { id: string; label: string }[] }[];
  scale: { value: string; label: string }[];
  cycles: Cycle[];
  recommendation: ReturnType<typeof recommendNextStep>;
};

function renderRecommendation(data: CycleHistory) {
  const container = get('cycle-recommendation');
  const recommendation = data.recommendation;
  container.replaceChildren();
  if (!recommendation) {
    if (data.cycles.length) {
      const hasScores = data.cycles[0].result.dimensions.some(item => item.score !== null);
      container.append(el('p', hasScores
        ? 'As dimensões com nota no último ciclo não indicam uma lacuna na escala aplicada.'
        : 'O último ciclo não tem notas suficientes para sugerir uma atividade.'));
    }
    return;
  }
  const panel = el('article');
  panel.className = 'explanation';
  const link = el('a', 'Ver atividade no roadmap');
  link.href = '#intelligence-phase-' + recommendation.phaseId;
  panel.append(
    el('h3', 'Próxima atividade sugerida'),
    el('p', recommendation.title),
    el('p', `${recommendation.dimension} registrou ${recommendation.score}/100, a menor nota disponível no último ciclo simulado.`),
  );
  if (recommendation.tiedDimensions.length)
    panel.append(el('p', 'Também com a menor nota: ' + recommendation.tiedDimensions.join(', ') + '. A ordem do instrumento definiu a sugestão inicial.'));
  if (recommendation.partial)
    panel.append(el('p', 'O ciclo tem dimensões sem nota. Revise as respostas antes de usar esta prioridade.'));
  const reading = el('a', 'Consultar referências desta dimensão');
  reading.href = '/conta/discovery-intelligence/knowledge/?' + new URLSearchParams({ dimension: recommendation.dimensionId });
  panel.append(details([
    ['Ação', recommendation.action],
    ['Evidência fictícia', recommendation.evidence],
    ['Referência', recommendation.source],
  ]), link);
  const related = el('p');
  const learning = el('a', 'Praticar na Academy');
  learning.href = '/conta/discovery-intelligence/academy/?' + new URLSearchParams({ dimension: recommendation.dimensionId });
  const planning = el('a', 'Planejar no Consulting');
  planning.href = '/conta/discovery-intelligence/consulting/?' + new URLSearchParams({ phase: recommendation.phaseId });
  const mentoring = el('a', 'Desenvolver competência no Mentoring');
  mentoring.href = '/conta/discovery-intelligence/mentoring/?' + new URLSearchParams({ dimension: recommendation.dimensionId });
  related.append(reading, document.createTextNode(' · '), learning, document.createTextNode(' · '), planning,
    document.createTextNode(' · '), mentoring);
  panel.append(related);
  container.append(panel);
}

function renderCycles(cycles: Cycle[]) {
  const history = get('cycle-history');
  if (!cycles.length) {
    history.replaceChildren(el('p', 'Nenhum ciclo simulado registrado.'));
    return;
  }
  const when = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
  const scoreLabel = (score: number | null) => score === null ? 'Sem nota' : score + '/100';
  history.replaceChildren(...cycles.map((cycle, index) => {
    const row = el('article');
    const previous = cycles.slice(index + 1).find(item =>
      item.questionnaireVersion === cycle.questionnaireVersion && item.scoringVersion === cycle.scoringVersion);
    row.append(el('h3', 'Ciclo simulado · ' + when.format(cycle.createdAt * 1000)));
    const entries: [string, string][] = [['Nota geral', scoreLabel(cycle.result.total)]];
    if (previous && cycle.result.total !== null && previous.result.total !== null) {
      const delta = cycle.result.total - previous.result.total;
      entries.push(['Variação desde o ciclo anterior comparável', (delta > 0 ? '+' : '') + delta + ' pontos']);
    }
    entries.push(...cycle.result.dimensions.map(item => [item.title, scoreLabel(item.score)] as [string, string]));
    const download = el('a', 'Baixar resultado em CSV');
    download.className = 'cycle-download';
    download.href = '/api/account/intelligence/cycles/export?' + new URLSearchParams({ id: cycle.id });
    row.append(details(entries), el('small', 'Instrumento ' + cycle.questionnaireVersion + ' · cálculo ' + cycle.scoringVersion), download);
    return row;
  }));
}

async function loadCycles() {
  const feedback = get('cycle-status');
  const editor = get('cycle-editor') as HTMLDetailsElement;
  const cycleForm = get('cycle-form') as HTMLFormElement;
  feedback.textContent = 'Carregando ciclos…';
  try {
    const data = await api<CycleHistory>('cycles');
    const fieldsets = data.questions.map(group => {
      const fieldset = el('fieldset');
      fieldset.append(el('legend', group.title));
      for (const { id, label } of group.items) {
        const wrapper = el('label', label);
        const field = el('select');
        field.name = id;
        field.required = true;
        field.add(new Option('Selecione', ''));
        for (const option of data.scale) field.add(new Option(option.label, option.value));
        wrapper.append(field);
        fieldset.append(wrapper);
      }
      return fieldset;
    });
    get('cycle-questions').replaceChildren(...fieldsets);
    renderCycles(data.cycles);
    renderRecommendation(data);
    feedback.textContent = '';
    editor.hidden = false;
    let cycleId = crypto.randomUUID();
    cycleForm.addEventListener('submit', async event => {
      event.preventDefault();
      const button = cycleForm.querySelector('button')!;
      if (button.disabled) return;
      const answers = Object.fromEntries(new FormData(cycleForm));
      const request = { id: cycleId, answers, questionnaireVersion: data.questionnaireVersion, scoringVersion: data.scoringVersion };
      button.disabled = true;
      for (const fieldset of fieldsets) fieldset.disabled = true;
      feedback.textContent = 'Calculando e salvando o ciclo…';
      try {
        await api('cycles', request);
        const updated = await api<CycleHistory>('cycles');
        renderCycles(updated.cycles);
        renderRecommendation(updated);
        cycleForm.reset();
        cycleId = crypto.randomUUID();
        editor.open = false;
        feedback.textContent = 'Ciclo simulado salvo. O resultado está no histórico.';
      } catch (error) {
        feedback.textContent = error instanceof Error ? error.message : 'Não foi possível salvar o ciclo.';
      } finally {
        button.disabled = false;
        for (const fieldset of fieldsets) fieldset.disabled = false;
      }
    });
  } catch {
    feedback.textContent = 'Histórico indisponível. Você ainda pode explorar o diagnóstico e o roadmap.';
  }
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
  let canEdit = false;
  try {
    const { progress } = await api<{ progress: ActivityProgress[] }>('progress');
    for (const item of progress) activityProgress.set(item.phaseId, item);
    updateSummary(data.phases.length);
    canEdit = true;
  } catch {
    get('progress-summary').textContent = 'Andamento indisponível. Você ainda pode explorar as atividades.';
  }
  renderRoadmap(data, canEdit);
  view.addEventListener('change', () => {
    const roadmap = get('roadmap').firstElementChild!;
    roadmap.className = 'roadmap ' + view.value;
  });
  get('workspace').hidden = false;
  const target = document.getElementById(location.hash.slice(1));
  target?.scrollIntoView();
  void loadCycles();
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
