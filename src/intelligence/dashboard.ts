import type { Track } from '../discover/content';
import type { CycleResult, recommendNextStep } from '../../worker/intelligence-recommendation';
import { evidenceLimit, statuses } from './progress';
import type { ActivityProgress } from './progress';
import type { scenario, sources } from '../../worker/intelligence-scenario';
type Scenario = typeof scenario & { aiAvailable: boolean };
type Explanation = {
  explanation: string; action: string; risk: string;
  reference: (typeof sources)[keyof typeof sources]; mode: 'ai' | 'editorial' | 'unavailable';
  routing: { specialist: { name: string; version: string } };
  model?: string; scenarioVersion: string; instructionsVersion: string;
};
type References = Pick<Explanation, 'routing' | 'scenarioVersion' | 'instructionsVersion'> & {
  evidence: {
    mode: 'extractive' | 'insufficient';
    citations: { id: string; title: string; publisher: string; kind: string; href: string; revision?: number; excerpt: string }[];
  };
};
type Comparison = {
  routing: Explanation['routing'];
  comparison: {
    status: 'insufficient' | 'incompatible' | 'unscored';
    track: Track; dimension: string;
  } | {
    status: 'comparable'; track: Track; dimension: string;
    latest: { id: string; createdAt: number; score: number };
    earlier: { id: string; createdAt: number; score: number };
    delta: number; questionnaireVersion: string; scoringVersion: string;
  };
};
type Training = {
  routing: Explanation['routing'];
  training: { title: string; competency: string; href: string } | null;
};
const get = (id: string) => document.getElementById('intelligence-' + id)!;
const itemSelect = get('item') as HTMLSelectElement;
const perspective = get('perspective') as HTMLSelectElement;
const intent = get('intent') as HTMLSelectElement;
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
  id: string; track: Track; questionnaireVersion: string; scoringVersion: string; createdAt: number;
  result: CycleResult;
};
type CycleHistory = {
  track: Track;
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
    if (data.track === 'individual') return;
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
  planning.href = '/conta/discovery-intelligence/consulting/?' + new URLSearchParams({ phase: recommendation.phaseId, cycle: data.cycles[0].id }) + '#consulting-initiative-heading';
  const mentoring = el('a', 'Desenvolver competência no Mentoring');
  mentoring.href = '/conta/discovery-intelligence/mentoring/?' + new URLSearchParams({ dimension: recommendation.dimensionId });
  related.append(reading, document.createTextNode(' · '), learning, document.createTextNode(' · '), planning,
    document.createTextNode(' · '), mentoring);
  panel.append(related);
  container.append(panel);
}

const cycleDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
const scoreLabel = (score: number | null) => score === null ? 'Sem nota' : score + '/100';

function changeLabel(current: number | null, previous: number | null | undefined) {
  if (current === null || previous == null) return null;
  const change = current - previous;
  if (change === 0) return 'Sem variação';
  return `${change > 0 ? '+' : '−'}${Math.abs(change)} ${Math.abs(change) === 1 ? 'ponto' : 'pontos'}`;
}

function downloadCycle(id: string) {
  const download = el('a', 'Baixar resultado em CSV');
  download.className = 'cycle-download';
  download.href = '/api/account/intelligence/cycles/export?' + new URLSearchParams({ id });
  return download;
}

function findings(title: string, values: string[]) {
  const group = el('div');
  group.append(el('h5', title));
  const list = el('ul');
  list.append(...values.map(value => el('li', value)));
  group.append(list);
  return group;
}

function renderReport(cycle: Cycle, previous?: Cycle) {
  const report = get('cycle-report');
  const total = cycle.result.total;
  const change = changeLabel(total, previous?.result.total);
  const header = el('div');
  header.className = 'report-score';
  header.append(
    el('h3', 'Relatório do último ciclo'),
    el('p', cycle.track === 'individual' ? 'Perfil individual · demonstração fictícia' : 'Grupo Aurora · demonstração fictícia'),
    el('strong', scoreLabel(total)),
  );
  const explanation = total === null
    ? 'A nota geral exige pelo menos três respostas aplicáveis em cada dimensão.'
    : cycle.track === 'individual'
      ? 'A nota geral sintetiza as práticas individuais nas três dimensões do questionário.'
      : 'A nota geral sintetiza as três dimensões do questionário organizacional.';
  header.append(el('p', explanation));
  if (change) header.append(el('p', change + ' em relação ao ciclo comparável anterior.'));
  else header.append(el('p', 'Comparação geral indisponível para este ciclo.'));
  header.append(el('small', cycleDate.format(cycle.createdAt * 1000) + ' · horário de Brasília'));

  const grid = el('div');
  grid.className = 'report-dimensions';
  const allScores = cycle.result.dimensions.flatMap(item => item.score === null ? [] : [item.score]);
  const lowScore = allScores.length ? Math.min(...allScores) : null;
  for (const dimension of cycle.result.dimensions) {
    const card = el('article');
    card.className = 'report-dimension';
    const priority = dimension.score !== null && dimension.score === lowScore && dimension.score < 100;
    card.append(el('h4', dimension.title), el('strong', scoreLabel(dimension.score)));
    if (dimension.score !== null) {
      const meter = el('meter');
      meter.min = 0;
      meter.max = 100;
      meter.value = dimension.score;
      meter.setAttribute('aria-label', 'Pontuação de ' + dimension.title);
      card.append(meter);
    }
    if (priority) card.append(el('p', 'Área prioritária neste ciclo'));
    if (dimension.valid !== undefined) card.append(el('small', dimension.valid + ' de 5 respostas aplicáveis'));
    const prior = previous?.result.dimensions.find(item => item.id === dimension.id);
    const delta = changeLabel(dimension.score, prior?.score);
    if (delta) card.append(el('p', delta + ' desde o ciclo comparável anterior.'));
    if (dimension.strengths?.length) card.append(findings('Práticas observadas', dimension.strengths));
    if (dimension.recommendations?.length) card.append(findings('O que aprimorar', dimension.recommendations));
    grid.append(card);
  }

  const methodology = el('details');
  methodology.className = 'report-method';
  methodology.append(
    el('summary', 'Como interpretar a pontuação'),
    el('p', 'As respostas aplicáveis de cada dimensão recebem valores de 0 a 4. A média é convertida para a escala de 0 a 100. A nota geral é a média das três notas por dimensão, com os arredondamentos da versão indicada.'),
    el('p', 'Respostas marcadas como “Não sei avaliar / não se aplica” não entram no cálculo. A quantidade de respostas aplicáveis indica a cobertura da nota, não uma validação externa.'),
    el('p', cycle.track === 'individual'
      ? 'O diagnóstico individual é uma autoavaliação de práticas. A comparação exige ciclos individuais com as mesmas versões do instrumento e do cálculo.'
      : 'Os 32/100 iniciais e a meta de 65/100 são premissas de governança do cenário. Compare somente ciclos organizacionais com as mesmas versões do instrumento e do cálculo.'),
    el('small', 'Instrumento ' + cycle.questionnaireVersion + ' · cálculo ' + cycle.scoringVersion),
  );
  if (cycle.result.dimensions.every(item => item.valid === undefined))
    methodology.append(el('p', 'Este ciclo foi salvo antes da inclusão da cobertura e das orientações por dimensão.'));
  const actions = el('div');
  actions.className = 'actions report-actions';
  const print = el('button', 'Imprimir ou salvar como PDF');
  print.type = 'button';
  print.className = 'btn outline';
  print.addEventListener('click', () => {
    const wasOpen = methodology.open;
    methodology.open = true;
    try { window.print(); } finally { methodology.open = wasOpen; }
  });
  actions.append(print, downloadCycle(cycle.id));
  report.replaceChildren(header, grid, methodology, actions);
  report.hidden = false;
}

function renderCycles(cycles: Cycle[]) {
  const history = get('cycle-history');
  if (!cycles.length) {
    get('cycle-report').hidden = true;
    history.replaceChildren(el('p', 'Nenhum ciclo simulado registrado.'));
    return;
  }
  const earlierComparable = (cycle: Cycle, index: number) => cycles.slice(index + 1).find(item =>
    item.track === cycle.track && item.questionnaireVersion === cycle.questionnaireVersion && item.scoringVersion === cycle.scoringVersion);
  renderReport(cycles[0], earlierComparable(cycles[0], 0));
  if (cycles.length === 1) {
    history.replaceChildren();
    return;
  }
  const archive = el('details');
  archive.className = 'report-method';
  archive.append(el('summary', 'Consultar ciclos anteriores'));
  cycles.slice(1).forEach((cycle, index) => {
    const row = el('article');
    const previous = earlierComparable(cycle, index + 1);
    const change = changeLabel(cycle.result.total, previous?.result.total);
    row.append(el('h4', 'Ciclo simulado · ' + cycleDate.format(cycle.createdAt * 1000)));
    const entries: [string, string][] = [['Nota geral', scoreLabel(cycle.result.total)]];
    if (change) entries.push(['Variação desde o ciclo anterior comparável', change]);
    entries.push(...cycle.result.dimensions.map(item => [item.title, scoreLabel(item.score)] as [string, string]));
    row.append(details(entries), el('small', 'Instrumento ' + cycle.questionnaireVersion + ' · cálculo ' + cycle.scoringVersion), downloadCycle(cycle.id));
    archive.append(row);
  });
  history.replaceChildren(archive);
}

async function loadCycles() {
  const feedback = get('cycle-status');
  const editor = get('cycle-editor') as HTMLDetailsElement;
  const cycleForm = get('cycle-form') as HTMLFormElement;
  const track: Track = new URLSearchParams(location.search).get('track') === 'individual' ? 'individual' : 'organization';
  const route = 'cycles?' + new URLSearchParams({ track });
  get('cycle-track-' + track).setAttribute('aria-current', 'page');
  get('cycle-intro').textContent = track === 'individual'
    ? 'Use uma situação fictícia para avaliar sua forma de aprender, aplicar e revisar IA. O histórico individual é separado do organizacional.'
    : 'Responda com base no cenário fictício do Grupo Aurora. Os 32/100 iniciais e a meta de 65/100 são premissas da demonstração de governança.';
  feedback.textContent = 'Carregando ciclos…';
  try {
    const data = await api<CycleHistory>(route);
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
        await api(route, request);
        const updated = await api<CycleHistory>(route);
        renderCycles(updated.cycles);
        renderRecommendation(updated);
        cycleForm.reset();
        cycleId = crypto.randomUUID();
        editor.open = false;
        feedback.textContent = 'Ciclo simulado salvo. Relatório atualizado.';
        get('cycle-report').focus();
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
  itemSelect.disabled = perspective.disabled = intent.disabled = true;
  const label = itemSelect.selectedOptions[0].text + ' · ' + perspective.value;
  result.replaceChildren();
  status.textContent = 'Preparando a explicação…';
  try {
    const data = await api<Explanation | References | Comparison | Training>('explain', {
      itemId: itemSelect.value, perspective: perspective.value, intent: intent.value,
      track: new URLSearchParams(location.search).get('track') === 'individual' ? 'individual' : 'organization',
    });
    const article = el('article');
    article.className = 'explanation';
    if ('comparison' in data) {
      const comparison = data.comparison;
      const trackLabel = comparison.track === 'individual' ? 'Individual' : 'Organizacional';
      article.append(el('h3', 'Comparação de ciclos · ' + trackLabel));
      if (comparison.status === 'comparable') {
        const scope = comparison.dimension === 'total' ? 'Nota geral'
          : { base: 'Base', intelligence: 'Inteligência', organization: 'Organização' }[comparison.dimension] ?? comparison.dimension;
        const current = el('p', `Ciclo mais recente: ${cycleDate.format(comparison.latest.createdAt * 1000)} · ${comparison.latest.score}/100. `);
        const prior = el('p', `Ciclo anterior: ${cycleDate.format(comparison.earlier.createdAt * 1000)} · ${comparison.earlier.score}/100. `);
        current.append(downloadCycle(comparison.latest.id));
        prior.append(downloadCycle(comparison.earlier.id));
        article.append(el('p', scope + ' · ' + changeLabel(comparison.latest.score,comparison.earlier.score)),
          current, prior, el('small', 'Instrumento ' + comparison.questionnaireVersion + ' · cálculo ' + comparison.scoringVersion));
      } else {
        const messages = {
          insufficient:'Ainda não há dois ciclos registrados nessa modalidade.',
          incompatible:'Os dois últimos ciclos usam versões diferentes do instrumento ou do cálculo. Nenhuma variação foi calculada.',
          unscored:'Um dos ciclos está sem nota para esta informação. Nenhuma variação foi calculada.',
        };
        article.append(el('p', messages[comparison.status]));
      }
    } else if ('training' in data) {
      article.append(el('h3', 'Prática da Academy'));
      if (data.training) {
        const link = el('a', 'Abrir aula na Academy');
        link.href = data.training.href;
        article.append(el('strong', data.training.title), el('p', data.training.competency),
          el('p', 'Sugestão baseada na dimensão do elemento selecionado.'), link);
      } else {
        article.append(el('p', 'Ainda não há prática publicada para esta dimensão.'));
      }
    } else if ('evidence' in data) {
      article.append(el('h3', label), el('p', 'Referências recuperadas · ' + data.routing.specialist.name));
      if (data.evidence.mode === 'insufficient') {
        article.append(el('p', 'Não foram encontradas fontes suficientes para este contexto.'));
      }
      for (const evidence of data.evidence.citations) {
        const link = el('a', evidence.title);
        link.href = evidence.href;
        const sourceType = evidence.kind === 'simulação' ? 'Simulação' : evidence.kind === 'autoral' ? 'Conhecimento autoral' : 'Referência externa';
        const heading = el('h4');
        heading.append(link);
        article.append(heading, el('p', evidence.excerpt), el('small',
          [sourceType, evidence.publisher, evidence.revision === undefined ? '' : 'Revisão ' + evidence.revision, evidence.id].filter(Boolean).join(' · ')));
      }
    } else {
      const mode = data.mode === 'ai' ? 'Explicação gerada por IA · ' + data.model
        : data.mode === 'unavailable' ? 'IA indisponível · explicação editorial' : 'Explicação editorial';
      article.append(el('p', mode + ' · ' + data.routing.specialist.name), el('h3', label), details([
        ['O que significa', data.explanation], ['Próxima ação', data.action], ['Risco simulado', data.risk],
        ['Referência', data.reference.title + '. ' + data.reference.detail],
      ]), el('small', 'Cenário ' + data.scenarioVersion + ' · instruções ' + data.instructionsVersion));
    }
    result.append(article);
    status.textContent = 'Explicação disponível.';
    result.focus();
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Explicação indisponível.';
  } finally {
    button.disabled = false;
    itemSelect.disabled = perspective.disabled = intent.disabled = false;
  }
});
void load().catch(error => { get('status').textContent = error.message; });
