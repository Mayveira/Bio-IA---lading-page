import { bindFillGuides } from './fill-guide';
import { bindPlanning } from './planning-view';
import { emptyPlanning } from './planning';
import { readPlan, renderPlans, scenarioName } from './finance-view';
import { checkGate, gates, gateStatuses } from './gates';
import { backup, copyInitiative, cycles, fields, newInitiative, parseBackup, recordKinds, statuses } from './project';
import type { Initiative } from './project';
import { instruments } from './instruments';
import { openProjects } from './repository';

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const editor = get<HTMLFormElement>('initiative-edit');
const status = get('toolkit-status');
const error = get('toolkit-error');
const title = get('editor-title');

async function init() {
  let workspace: string | undefined;
  if (get('toolkit-workspace').dataset.paid === 'true') {
    const session = await fetch('/api/toolkit/session');
    if (!session.ok) {
      location.replace('/toolkit/acesso');
      return;
    }
    const data = await session.json() as { workspace?: string };
    if (!data.workspace) throw new Error('Não foi possível identificar o acesso ao Toolkit.');
    workspace = data.workspace;
  }
  const store = await openProjects(workspace);
  let selection: Initiative | undefined;
  const dirty = new Set<HTMLFormElement>();
  let busy = false;

  function discard(except?: HTMLFormElement) {
    return ![...dirty].some(form => form !== except) || confirm('Descartar alterações ainda não salvas em outros formulários?');
  }

  async function action(operation: () => Promise<void>) {
    if (busy) return;
    busy = true;
    error.hidden = true;
    try {
      await operation();
    } catch (cause) {
      error.textContent = cause instanceof Error ? cause.message : 'A operação local falhou.';
      error.hidden = false;
    } finally {
      busy = false;
    }
  }

  function control(name: string) {
    return editor.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
  }

  const recordForm = get<HTMLFormElement>('record-add');
  const gateForms = [...document.querySelectorAll<HTMLFormElement>('[data-gate]')];
  const financeForms = [...document.querySelectorAll<HTMLFormElement>('[data-finance]')];
  const instrumentForms = [...document.querySelectorAll<HTMLFormElement>('[data-instrument]')];

  const renderPlanning = bindPlanning((operation, form) => void action(async () => {
    if (!selection || !discard(form)) return;
    await update({ ...selection, planning: operation(selection.planning ?? emptyPlanning()) });
  }), form => { dirty.add(form); });

  const resetGuides = bindFillGuides();

  async function render(id?: string, focus = true) {
    const projects = (await store.list()).sort((a, b) => b.updated.localeCompare(a.updated));
    selection = projects.find(project => project.id === id);
    dirty.clear();
    resetGuides();
    get('initiative-list').replaceChildren(...projects.map(project => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = project.fields.name + ' · ' + project.status;
      if (project === selection) button.setAttribute('aria-current', 'true');
      button.onclick = () => { if (discard()) void action(() => render(project.id)); };
      item.append(button);
      return item;
    }));
    editor.hidden = !selection;
    get('initiative-tools').hidden = !selection || !projects.some(project => project.id === selection?.id);
    get('initiative-empty').hidden = !!selection;
    if (!selection) return;
    for (const [key, value] of Object.entries(selection.fields)) control(key).value = value;
    control('status').value = selection.status;
    control('cycle').value = String(selection.cycle);
    get('initiative-meta').textContent = 'Versão ' + selection.revision + ' · ' +
      new Date(selection.updated).toLocaleString('pt-BR');
    get('project-records').replaceChildren(...selection.records.map(record => {
      const item = document.createElement('li');
      item.textContent = [record.kind, record.text, record.owner,
        new Date(record.date).toLocaleDateString('pt-BR')].filter(Boolean).join(' · ');
      return item;
    }));
    recordForm.reset();
    for (const form of gateForms) {
      form.reset();
      const gate = Number(form.dataset.gate);
      const decisions = (selection.gates ?? []).filter(value => value.gate === gate).reverse();
      document.querySelector('[data-gate-state="' + gate + '"]')!.textContent = decisions[0]?.state ?? 'Pendente';
      document.querySelector('[data-gate-history="' + gate + '"]')!.replaceChildren(...decisions.map(decision => {
        const item = document.createElement('li');
        item.textContent = [new Date(decision.at).toLocaleString('pt-BR'), decision.state, decision.owner,
          decision.rationale, decision.evidence, decision.conditions, decision.pending].filter(Boolean).join(' · ');
        return item;
      }));
    }
    let filled = 0;
    for (const form of instrumentForms) {
      const definition = instruments.find(item => item.id === form.dataset.instrument)!;
      const response = selection.responses[definition.id] ?? {};
      definition.fields.forEach((_, index) => {
        const key = 'f' + index;
        (form.elements.namedItem(key) as HTMLTextAreaElement).value = response[key] ?? '';
        if (response[key]?.trim()) filled += 1;
      });
    }
    const total = instruments.reduce((count, item) => count + item.fields.length, 0);
    get('instrument-progress').textContent = filled + ' de ' + total + ' campos preenchidos. Indicador de preenchimento.';
    renderPlans(financeForms, selection.financial ?? {});
    renderPlanning(selection.planning ?? emptyPlanning());
    if (focus) title.focus();
  }

  editor.oninput = event => {
    if (!(event.target as Element).closest('[data-fill-guide]')) dirty.add(editor);
  };
  window.addEventListener('beforeunload', event => {
    if (dirty.size) event.preventDefault();
  });
  get('new-initiative').onclick = () => {
    if (!discard() || busy) return;
    selection = newInitiative();
    editor.reset();
    resetGuides();
    editor.hidden = false;
    get('initiative-tools').hidden = true;
    get('initiative-empty').hidden = true;
    get('initiative-meta').textContent = 'Nova iniciativa';
    dirty.clear();
    control('name').focus();
  };

  editor.onsubmit = event => {
    event.preventDefault();
    void action(async () => {
      if (!selection || !discard(editor)) return;
      const data = Object.fromEntries(Object.keys(fields).map(key => [key, control(key).value.trim()]));
      const project = parseBackup(backup({ ...selection, fields: data as Initiative['fields'],
        status: statuses.find(value => value === control('status').value)!,
        cycle: Number(control('cycle').value), updated: new Date().toISOString() }));
      if (project.cycle >= cycles.length) return;
      if (get('initiative-tools').hidden) await store.add(project);
      else await store.save(project);
      await render(project.id);
      status.textContent = 'Prontuário salvo neste navegador.';
    });
  };

  async function update(project: Initiative) {
    await store.save(parseBackup(backup({ ...project, updated: new Date().toISOString() })));
    await render(project.id, false);
    status.textContent = 'Prontuário atualizado.';
  }

  get('project-copy').onclick = () => void action(async () => {
    if (!selection || !discard()) return;
    const name = selection.fields.name.slice(0, 3980) + ' (cópia)';
    const copy = copyInitiative(selection, name);
    await store.add(copy);
    await render(copy.id);
    status.textContent = 'Cópia criada.';
  });
  get('project-archive').onclick = () => void action(async () => {
    if (selection && discard()) await update({ ...selection, status: 'Arquivada' });
  });
  get('project-delete').onclick = () => void action(async () => {
    if (!selection || !confirm('Excluir "' + selection.fields.name + '" deste navegador?')) return;
    await store.remove(selection);
    await render();
    get('new-initiative').focus();
    status.textContent = 'Iniciativa excluída.';
  });
  function download(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  get('project-export').onclick = () => {
    if (!selection) return;
    download(new Blob([backup(selection)], { type: 'application/json' }), 'bio-ia-' + selection.id + '.json');
    status.textContent = 'Backup da versão salva preparado.';
  };
  get('project-pdf').onclick = () => void action(async () => {
    if (!selection) return;
    const project = selection;
    const { projectReport } = await import('./report');
    const bytes = await projectReport(project);
    download(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }), 'bio-ia-' + project.id + '.pdf');
    status.textContent = 'PDF da versão salva preparado.';
  });
  get<HTMLFormElement>('backup-import').onsubmit = event => {
    event.preventDefault();
    void action(async () => {
      const input = get<HTMLInputElement>('backup-file');
      const file = input.files?.[0];
      if (!file || !discard()) return;
      if (file.size > 2_000_000) throw new Error('O backup excede o limite de 2 MB.');
      const imported = parseBackup(await file.text());
      const existing = await store.list();
      const restored = existing.some(project => project.id === imported.id)
        ? copyInitiative(imported, imported.fields.name.slice(0, 3980) + ' (importada)') : imported;
      await store.add(restored);
      input.value = '';
      await render(restored.id);
      status.textContent = 'Backup importado.';
    });
  };
  recordForm.oninput = () => { dirty.add(recordForm); };
  recordForm.onsubmit = event => {
    event.preventDefault();
    void action(async () => {
      if (!selection || !discard(recordForm)) return;
      const data = new FormData(recordForm);
      const kind = recordKinds.find(value => value === data.get('kind'))!;
      await update({ ...selection, records: [...selection.records, {
        id: crypto.randomUUID(), kind, text: String(data.get('text')).trim(),
        owner: String(data.get('owner')).trim(), date: new Date().toISOString(),
      }] });
      recordForm.reset();
    });
  };

  for (const form of gateForms) {
    form.oninput = () => { dirty.add(form); };
    form.onsubmit = event => {
      event.preventDefault();
      void action(async () => {
        if (!selection || !discard(form)) return;
        const data = new FormData(form);
        const gate = Number(form.dataset.gate);
        const value = (key: string) => String(data.get(key)).trim();
        const decision = {
          gate, state: gateStatuses.find(state => state === data.get('state'))!,
          checks: gates[gate][1].map((_, index) => data.has('check' + index)),
          blocker: data.has('blocker'), owner: value('owner'), rationale: value('rationale'),
          evidence: value('evidence'), conditions: value('conditions'), pending: value('pending'),
          at: new Date().toISOString(),
        };
        checkGate(decision);
        await update({ ...selection, gates: [...(selection.gates ?? []), decision] });
        form.reset();
      });
    };
  }
  for (const form of instrumentForms) {
    form.oninput = () => { dirty.add(form); };
    form.onsubmit = event => {
      event.preventDefault();
      void action(async () => {
        if (!selection) return;
        const id = form.dataset.instrument!;
        const response = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, String(value).trim()]));
        if (!discard(form)) return;
        await update({ ...selection, responses: { ...selection.responses, [id]: response } });
      });
    };
  }

  for (const form of financeForms) {
    form.oninput = () => { dirty.add(form); };
    form.onsubmit = event => {
      event.preventDefault();
      void action(async () => {
        if (!selection || !discard(form)) return;
        const name = scenarioName(form);
        await update({ ...selection, financial: { ...selection.financial, [name]: readPlan(form) } });
        status.textContent = 'Cenário ' + name.toLowerCase() + ' salvo.';
      });
    };
  }

  await render();
  get('toolkit-workspace').hidden = false;
  status.textContent = '';
}

void init().catch(() => {
  status.textContent = '';
  error.textContent = 'O navegador não abriu o armazenamento local. Verifique as permissões e recarregue.';
  error.hidden = false;
});
